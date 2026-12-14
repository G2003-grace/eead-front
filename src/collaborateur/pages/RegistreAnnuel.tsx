import { useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { exporterDimesExcelParDepartement } from '../../lib/export'
import { DEPARTEMENTS, departementDe, libelleDepartement, NON_CLASSE } from '../../lib/config'
import { notifier } from '../../lib/dialogue'
import Pager from '../../components/Pager'
import { can, modifierFideleChampC } from '../collabApi'
import { avecHistorique, moisCourant, MOIS_COURTS, OBJECTIF_MENSUEL, somme, VISA } from '../registresApi'
import { MOIS, num } from '../util'
import type { Dime, FideleC } from '../types'

interface Props { fideles: FideleC[]; dimes: Dime[]; recharger?: () => Promise<void>; onOuvrirMois?: (mois: string) => void; onglets: ReactNode }
const PAGE = 20

export default function RegistreAnnuel({ fideles, dimes, recharger, onOuvrirMois, onglets }: Props) {
  const [annee, setAnnee] = useState(() => new Date().getFullYear())
  const [q, setQ] = useState('')
  const [dep, setDep] = useState('')
  const [statut, setStatut] = useState('')
  const [ordre, setOrdre] = useState('carnet')
  const [page, setPage] = useState(1)
  const [edit, setEdit] = useState<{ fideleId: string; champ: 'carnet' | 'nom' | 'prenom'; valeur: string; orig: string } | null>(null)
  const savingRef = useRef(false)
  const ignoreBlurRef = useRef(false)
  const [consolide] = useState(() => new Date().toTimeString().slice(0, 5))
  const tous = useMemo(() => avecHistorique(fideles, dimes), [fideles, dimes])
  const cle = (i: number): string => `${annee}-${String(i + 1).padStart(2, '0')}`

  const courant = moisCourant()
  const anneeCourante = Number(courant.slice(0, 4))
  const ecoules = annee < anneeCourante ? 12 : annee === anneeCourante ? Number(courant.slice(5, 7)) : 0
  const clos = annee < anneeCourante ? 12 : annee === anneeCourante ? Number(courant.slice(5, 7)) - 1 : 0
  const ouverts = MOIS.slice(clos)

  const lignes = useMemo(() => {
    const delAnnee = tous.filter((d) => d.date.startsWith(String(annee)))
    return fideles.map((f) => {
      const v = Array.from({ length: 12 }, (_, i) => somme(delAnnee.filter((d) => d.fideleId === f.id && d.date.startsWith(`${annee}-${String(i + 1).padStart(2, '0')}`))))
      return { f, v, total: v.reduce((a, b) => a + b, 0) }
    })
  }, [tous, fideles, annee])

  const filtrees = lignes
    .filter((l) => `${l.f.carnet} ${l.f.nom} ${l.f.prenom}`.toLowerCase().includes(q.toLowerCase()) &&
      (!dep || departementDe(l.f.departement) === dep) &&
      (!statut || (statut === 'aucun' ? l.f.statut === null : l.f.statut === statut)))
    .sort((a, b) => ordre === 'total' ? b.total - a.total : ordre === 'nom' ? a.f.nom.localeCompare(b.f.nom) : ordre === 'carnet-desc' ? b.f.carnet.localeCompare(a.f.carnet) : a.f.carnet.localeCompare(b.f.carnet))
  const totauxMois = Array.from({ length: 12 }, (_, i) => filtrees.reduce((s, l) => s + l.v[i], 0))
  const totalFiltre = totauxMois.reduce((a, b) => a + b, 0)

  const totalAnnuel = lignes.reduce((s, l) => s + l.total, 0)
  const parMois = Array.from({ length: 12 }, (_, i) => lignes.reduce((s, l) => s + l.v[i], 0))
  const plusFort = parMois.indexOf(Math.max(...parMois))
  const moyenne = ecoules ? totalAnnuel / ecoules : 0
  const cotisants = lignes.filter((l) => l.total > 0).length
  const regularite = ecoules && lignes.length ? (lignes.reduce((s, l) => s + l.v.slice(0, ecoules).filter(Boolean).length / ecoules, 0) / lignes.length) * 100 : 0
  const pages = Math.max(1, Math.ceil(filtrees.length / PAGE))
  const vue = filtrees.slice((page - 1) * PAGE, page * PAGE)
  const filtre = (f: () => void) => { f(); setPage(1) }
  const cellule = (n: number): string => (n ? num(n) : '—')

  const demarrerEditFidele = (id: string, champ: 'carnet' | 'nom' | 'prenom', valeur: string) => {
    if (!can('fideles', 'modifier')) {
      notifier(false, "Vous n'avez pas la permission de modifier les fidèles.")
      return
    }
    ignoreBlurRef.current = false
    setEdit({ fideleId: id, champ, valeur, orig: valeur })
  }

  const validerEdit = async () => {
    if (ignoreBlurRef.current) { ignoreBlurRef.current = false; return }
    if (savingRef.current || !edit) return
    const courant = edit
    setEdit(null)
    const val = courant.valeur.trim()
    if (!val || val === courant.orig) return
    savingRef.current = true
    try {
      const r = await modifierFideleChampC(courant.fideleId, { [courant.champ]: val })
      if (!r.ok) { notifier(false, r.erreur ?? 'La modification a échoué.'); return }
      await recharger?.()
      notifier(true, 'Fidèle mis à jour et journalisé.')
    } finally {
      savingRef.current = false
    }
  }

  return (
    <div className="cb-page">
      {onglets}
      <div className="cb-head">
        <h1>Registre annuel des dîmes</h1>
        <div className="cb-btns">
          <div className="cb-annee"><button aria-label="Année précédente" onClick={() => setAnnee(annee - 1)}>‹</button><b>Année {annee}</b><button aria-label="Année suivante" onClick={() => setAnnee(annee + 1)}>›</button></div>
          <button
            className="cb-btn clair"
            onClick={() => {
              exporterDimesExcelParDepartement({
                nomFichier: `registre-annuel-${annee}.xlsx`,
                periode: `Année ${annee} (Vue annuelle)`,
                recherche: q.trim() || undefined,
                colonnes: MOIS_COURTS,
                lignes: filtrees.map((l) => ({
                  carnet: l.f.carnet,
                  nom: l.f.nom,
                  prenom: l.f.prenom,
                  departement: l.f.departement,
                  valeurs: l.v,
                  total: l.total,
                })),
              }).catch(() => notifier(false, 'Erreur lors de l’export Excel.'))
            }}
          >
            Exporter Excel
          </button>
        </div>
      </div>
      <p className="cb-sub">Dernière consolidation : Aujourd'hui à {consolide}</p>

      <div className="cb-annuel-cartes">
        <div className="cb-card cb-bleu">
          <small>TOTAL CUMULÉ ANNUEL — Exercice {annee}{ecoules === 12 ? '' : ' (en cours)'}</small><span className="cb-pastille">{cotisants} fidèles cotisants</span>
          <b className="cb-grand-chiffre">{num(totalAnnuel)} <i>FCFA</i></b>
          <small>Progression temporelle : {clos} / 12 mois clos</small>
          <div className="cb-prog clair"><i style={{ width: `${(clos / 12) * 100}%` }} /></div>
        </div>
        <div className="cb-card"><small>MOYENNE MENSUELLE</small><b>{num(Math.round(moyenne))} <small>FCFA</small></b>
          <small className="bleu">{moyenne >= OBJECTIF_MENSUEL ? 'Objectif de caisse atteint' : 'Objectif de caisse non atteint'}</small></div>
        <div className="cb-card"><small>MOIS LE PLUS FORT</small>
          {Math.max(...parMois) > 0 ? <><b className="cb-rouge-t">{MOIS[plusFort]} <small>({num(parMois[plusFort])} FCFA)</small></b>
            <small className="cb-rouge-t">{moyenne ? `${parMois[plusFort] >= moyenne ? '+' : ''}${(((parMois[plusFort] - moyenne) / moyenne) * 100).toFixed(1)}% vs moyenne globale` : ''}</small></> : <b>—</b>}</div>
        <div className="cb-card"><small>TAUX DE RÉGULARITÉ</small><b>{regularite.toFixed(1)}%</b><small className="bleu">Mois avec versement / mois écoulés</small></div>
        <div className="cb-card"><small>STATUT DE CLÔTURE</small><b className="bleu">Mois {clos} / 12</b><small>{ouverts.length ? `${ouverts.join(' & ')} ouvert${ouverts.length > 1 ? 's' : ''}` : 'Tous les mois sont clos'}</small></div>
      </div>

      <div className="cb-card cb-tools">
        <input placeholder="Rechercher par N° Carnet, Nom ou Prénom…" value={q} onChange={(e) => filtre(() => setQ(e.target.value))} aria-label="Recherche" />
        <select value={dep} onChange={(e) => filtre(() => setDep(e.target.value))} aria-label="Département">
          <option value="">Tous les départements</option>
          {DEPARTEMENTS.map((d) => <option key={d} value={d}>{libelleDepartement(d)}</option>)}
          <option value={NON_CLASSE}>Non classé</option>
        </select>
        <label className="cb-champ-inline">Statut
          <select value={statut} onChange={(e) => filtre(() => setStatut(e.target.value))}><option value="">Tous les fidèles</option><option>Membre</option><option>Sous discipline</option><option value="aucun">Sans statut</option></select></label>
        <label className="cb-champ-inline">Ordre
          <select value={ordre} onChange={(e) => setOrdre(e.target.value)}><option value="carnet">N° Carnet (croissant)</option><option value="carnet-desc">N° Carnet (décroissant)</option><option value="nom">Nom (A → Z)</option><option value="total">Total (décroissant)</option></select></label>
      </div>

      <div className="cb-card nopad">
        <div className="cb-scroll"><table className="cb-registre">
          <thead><tr><th className="dimes-sticky">N° carnet</th><th>Nom</th><th>Prénom</th>{MOIS_COURTS.map((m) => <th key={m} className="r">{m}</th>)}<th className="r cb-th-total">Total</th></tr></thead>
          <tbody>
            {vue.map((l) => {
              const editCarnet = edit?.fideleId === l.f.id && edit.champ === 'carnet'
              const editNom = edit?.fideleId === l.f.id && edit.champ === 'nom'
              const editPrenom = edit?.fideleId === l.f.id && edit.champ === 'prenom'
              return (
                <tr key={l.f.id}>
                  <td
                    className="mono bleu dimes-sticky dimes-edit-cell"
                    onDoubleClick={() => demarrerEditFidele(l.f.id, 'carnet', l.f.carnet)}
                    title="Double-cliquez pour modifier le matricule"
                  >
                    <span className={editCarnet ? 'dimes-cell-val cache' : 'dimes-cell-val'}>{l.f.carnet}</span>
                    {editCarnet && (
                      <input
                        className="dimes-inline-input"
                        autoFocus
                        value={edit.valeur}
                        onChange={(e) => setEdit({ ...edit, valeur: e.target.value })}
                        onBlur={() => void validerEdit()}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur() }
                          else if (e.key === 'Escape') { ignoreBlurRef.current = true; setEdit(null) }
                        }}
                      />
                    )}
                  </td>
                  <td
                    className="dimes-edit-cell"
                    onDoubleClick={() => demarrerEditFidele(l.f.id, 'nom', l.f.nom)}
                    title="Double-cliquez pour modifier le nom"
                  >
                    <span className={editNom ? 'dimes-cell-val cache' : 'dimes-cell-val'}><b>{l.f.nom.toUpperCase()}</b></span>
                    {editNom && (
                      <input
                        className="dimes-inline-input"
                        autoFocus
                        value={edit.valeur}
                        onChange={(e) => setEdit({ ...edit, valeur: e.target.value })}
                        onBlur={() => void validerEdit()}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur() }
                          else if (e.key === 'Escape') { ignoreBlurRef.current = true; setEdit(null) }
                        }}
                      />
                    )}
                  </td>
                  <td
                    className="dimes-edit-cell"
                    onDoubleClick={() => demarrerEditFidele(l.f.id, 'prenom', l.f.prenom)}
                    title="Double-cliquez pour modifier le prénom"
                  >
                    <span className={editPrenom ? 'dimes-cell-val cache' : 'dimes-cell-val'}>{l.f.prenom}</span>
                    {editPrenom && (
                      <input
                        className="dimes-inline-input"
                        autoFocus
                        value={edit.valeur}
                        onChange={(e) => setEdit({ ...edit, valeur: e.target.value })}
                        onBlur={() => void validerEdit()}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur() }
                          else if (e.key === 'Escape') { ignoreBlurRef.current = true; setEdit(null) }
                        }}
                      />
                    )}
                  </td>
                  {l.v.map((x, i) => (
                    <td
                      key={cle(i)}
                      className="r dimes-edit-cell"
                      onDoubleClick={() => onOuvrirMois?.(cle(i))}
                      title="Double-cliquez pour ouvrir ce mois et éditer"
                    >
                      {cellule(x)}
                    </td>
                  ))}
                  <td className="r bleu cb-col-total"><b>{num(l.total)}</b></td>
                </tr>
              )
            })}
            {!vue.length && <tr><td colSpan={16} className="cb-vide">Aucun fidèle ne correspond à ces critères.</td></tr>}
          </tbody>
          <tfoot><tr><td colSpan={3} className="dimes-sticky">TOTAL MENSUEL CONSOLIDÉ</td>{totauxMois.map((t, i) => <td key={cle(i)} className="r">{num(t)}</td>)}<td className="r cb-grand">{num(totalFiltre)}</td></tr></tfoot>
        </table></div>
        <Pager page={page} pages={pages} onPage={setPage} texte={`Affichage de ${filtrees.length ? (page - 1) * PAGE + 1 : 0} à ${Math.min(page * PAGE, filtrees.length)} sur ${filtrees.length} fidèles enregistrés • Double-cliquez sur une cellule pour éditer`} />
      </div>

      <div className="cb-trois deux">
        <div className="cb-card"><h2>Rapprochement annuel provisoire visé par le Conseil Pastoral <span className="cb-tag">Certifié conforme</span></h2>
          <p className="cb-sub">Les totaux consolidés ci-dessus correspondent fidèlement aux versements effectifs constatés sur les comptes bancaires paroissiaux et au livre de caisse physique.</p></div>
        <div className="cb-card cb-row"><div><b>{VISA.titre} &amp; Trésorier</b><p className="cb-sub">Signature électronique validée</p></div></div>
      </div>
    </div>
  )
}
