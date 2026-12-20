import { useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { exporterDimesExcelParDepartement } from '../../lib/export'
import { DEPARTEMENTS, departementDe, libelleDepartement, NON_CLASSE } from '../../lib/config'
import { confirmer, notifier } from '../../lib/dialogue'
import Pager from '../../components/Pager'
import { addDime, can, modifierDime, modifierFideleChampC, supprimerDimeC } from '../collabApi'
import { avecHistorique, DEPOT, dimanchesDuMois, MOIS_COURTS, moisClos, moisCourant, nomMois, VISA } from '../registresApi'
import { num } from '../util'
import type { Dime, FideleC } from '../types'
import { BadgeCheck } from 'lucide-react'

type CelluleEdit =
  | { kind: 'fidele'; fideleId: string; champ: 'carnet' | 'nom' | 'prenom'; valeur: string; orig: string }
  | { kind: 'montant'; fideleId: string; date: string; valeur: string; orig: number }

interface Props {
  fideles: FideleC[]
  dimes: Dime[]
  clotures: string[]
  recharger?: () => Promise<void>
  mois?: string
  onMoisChange?: (m: string) => void
  onglets: ReactNode
}
const PAGE = 20
const court = (iso: string): string => `${iso.slice(8, 10)} ${MOIS_COURTS[Number(iso.slice(5, 7)) - 1]}`
const cellule = (n: number): string => (n ? num(n) : '—')

export default function RegistreMensuel({ fideles, dimes, clotures, recharger, mois: moisProp, onMoisChange, onglets }: Props) {
  const [moisInterne, setMoisInterne] = useState(moisCourant)
  const mois = moisProp ?? moisInterne
  const setMois = (m: string) => {
    setMoisInterne(m)
    onMoisChange?.(m)
  }
  const [q, setQ] = useState('')
  const [dep, setDep] = useState('')
  const [page, setPage] = useState(1)
  const [edit, setEdit] = useState<CelluleEdit | null>(null)
  const savingRef = useRef(false)
  const ignoreBlurRef = useRef(false)
  const tous = useMemo(() => avecHistorique(fideles, dimes), [fideles, dimes])
  const dim = useMemo(() => dimanchesDuMois(mois), [mois])

  const { lignes, duMois } = useMemo(() => {
    const duMois = tous.filter((d) => d.date.startsWith(mois))
    const lignes = [...fideles].sort((a, b) => a.carnet.localeCompare(b.carnet)).map((f) => {
      const v = dim.map((date) => duMois.filter((d) => d.fideleId === f.id && d.date === date).reduce((s, d) => s + d.montant, 0))
      return { f, v, total: v.reduce((a, b) => a + b, 0) }
    })
    return { lignes, duMois }
  }, [tous, fideles, mois, dim])

  const filtrees = lignes.filter((l) =>
    `${l.f.carnet} ${l.f.nom} ${l.f.prenom}`.toLowerCase().includes(q.toLowerCase()) &&
    (!dep || departementDe(l.f.departement) === dep),
  )
  const totauxDates = dim.map((_, i) => filtrees.reduce((s, l) => s + l.v[i], 0))
  const totalGeneral = totauxDates.reduce((a, b) => a + b, 0)
  const [exportEnCours, setExportEnCours] = useState(false)
  const [impression, setImpression] = useState(false)

  const imprimer = () => {
    setImpression(true)
    setTimeout(() => {
      window.print()
      setImpression(false)
    }, 60)
  }

  const exporterExcel = async () => {
    setExportEnCours(true)
    try {
      await exporterDimesExcelParDepartement({
        nomFichier: `registre-dimes-${mois}.xlsx`,
        periode: `Mois ${mois} (Vue mensuelle)`,
        recherche: q.trim() || undefined,
        colonnes: dim.map(court),
        lignes: filtrees.map((l) => ({
          carnet: l.f.carnet,
          nom: l.f.nom,
          prenom: l.f.prenom,
          departement: l.f.departement,
          valeurs: l.v,
          total: l.total,
        })),
      })
    } catch {
      notifier(false, 'Erreur lors de l’export Excel.')
    } finally {
      setExportEnCours(false)
    }
  }
  const total = duMois.reduce((s, d) => s + d.montant, 0)
  const dates = [...new Set(duMois.map((d) => d.date))]
  const actifs = lignes.filter((l) => l.total > 0).length
  const regularite = lignes.length && dim.length ? (lignes.reduce((s, l) => s + l.v.filter(Boolean).length / dim.length, 0) / lignes.length) * 100 : 0
  const rapproche = moisClos(mois, clotures, dates)
  const pages = Math.max(1, Math.ceil(filtrees.length / PAGE))
  const pageCourante = Math.min(page, pages)
  const vue = filtrees.slice((pageCourante - 1) * PAGE, pageCourante * PAGE)
  const annee = mois.slice(0, 4)

  const demarrerEditFidele = (id: string, champ: 'carnet' | 'nom' | 'prenom', valeur: string) => {
    if (!can('fideles', 'modifier')) {
      notifier(false, "Vous n'avez pas la permission de modifier les fidèles.")
      return
    }
    ignoreBlurRef.current = false
    setEdit({ kind: 'fidele', fideleId: id, champ, valeur, orig: valeur })
  }

  const demarrerEditMontant = (id: string, date: string, montantActuel: number) => {
    if (montantActuel === 0 && !can('dimes', 'ajouter')) {
      notifier(false, "Vous n'avez pas la permission d'ajouter une dîme.")
      return
    }
    if (montantActuel > 0 && !can('dimes', 'modifier')) {
      notifier(false, "Vous n'avez pas la permission de modifier une dîme.")
      return
    }
    ignoreBlurRef.current = false
    setEdit({ kind: 'montant', fideleId: id, date, valeur: montantActuel ? String(montantActuel) : '', orig: montantActuel })
  }

  const validerEdit = async () => {
    if (ignoreBlurRef.current) {
      ignoreBlurRef.current = false
      return
    }
    if (savingRef.current || !edit) return
    const courant = edit
    setEdit(null)

    if (courant.kind === 'fidele') {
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
      return
    }

    const brut = courant.valeur.trim()
    if (!brut && courant.orig === 0) return
    const n = Number(brut.replace(/\s+/g, ''))
    if (n === courant.orig) return
    if (courant.orig > 0 && n === 0) {
      if (!can('dimes', 'supprimer')) {
        notifier(false, "Vous n'avez pas la permission de supprimer une dîme.")
        return
      }
      const existants = duMois.filter((d) => d.fideleId === courant.fideleId && d.date === courant.date)
      const cible = existants[existants.length - 1]
      if (!cible) {
        notifier(false, 'Versement introuvable pour cette date.')
        return
      }
      const ok = await confirmer(
        `Êtes-vous sûr de vouloir supprimer ce versement de ${num(cible.montant)} FCFA ?`,
        { titre: 'Supprimer le versement', confirmer: 'Supprimer', danger: true },
      )
      if (!ok) return
      savingRef.current = true
      try {
        await supprimerDimeC(cible.id)
        void recharger?.()
        notifier(true, 'Versement supprimé.')
      } catch (e) {
        notifier(false, e instanceof Error ? e.message : 'La suppression a échoué.')
      } finally {
        savingRef.current = false
      }
      return
    }
    if (!Number.isFinite(n) || n <= 0) {
      notifier(false, 'Saisissez un montant supérieur à 0.')
      return
    }

    if (courant.orig === 0) {
      savingRef.current = true
      try {
        await addDime({ fideleId: courant.fideleId, date: courant.date, montant: n, mode: 'Espèces', culte: 'Dimanche culte' })
        void recharger?.()
        notifier(true, `Dîme de ${num(n)} FCFA enregistrée.`)
      } catch (e) {
        notifier(false, e instanceof Error ? e.message : "L'enregistrement a échoué.")
      } finally {
        savingRef.current = false
      }
      return
    }

    const existants = duMois.filter((d) => d.fideleId === courant.fideleId && d.date === courant.date)
    const cible = existants[existants.length - 1]
    if (!cible) {
      notifier(false, 'Versement introuvable pour cette date.')
      return
    }
    const autres = existants.slice(0, -1).reduce((s, d) => s + d.montant, 0)
    const nouveauMontantCible = n - autres
    if (nouveauMontantCible <= 0) {
      notifier(false, 'Plusieurs versements existent pour ce jour : le total ne peut pas être inférieur aux autres saisies.')
      return
    }

    savingRef.current = true
    try {
      await modifierDime(cible.id, nouveauMontantCible)
      await recharger?.()
      notifier(true, `Montant mis à jour : ${num(n)} FCFA.`)
    } catch (e) {
      notifier(false, e instanceof Error ? e.message : 'La modification a échoué.')
    } finally {
      savingRef.current = false
    }
  }

  return (
    <div className="cb-page">
      {onglets}
      <div className="cb-card cb-row cb-reg-tete">
        <div><h1 className="no-print">Registre mensuel des dîmes</h1><h1 className="print-only">Registre du mois de {nomMois(mois)}</h1>
          <input className="no-print" type="month" value={mois} onChange={(e) => { if (e.target.value) { setMois(e.target.value); setPage(1) } }} aria-label="Mois du registre" /></div>
        <div className="cb-droite no-print">
          <div className="cb-cumul"><small>CUMUL CONSOLIDÉ DU MOIS</small><b>{num(total)} <i>FCFA</i></b></div>
          <div className="cb-btns">
            <button className="cb-btn clair" disabled={exportEnCours} onClick={exporterExcel}>{exportEnCours ? 'Export…' : 'Exporter Excel'}</button>
            <button className="cb-btn clair" onClick={imprimer}>Imprimer</button>
          </div>
        </div>
      </div>

      <div className="cb-stats">
        <div className="cb-card"><small>Fidèles audités</small><b>{lignes.length}</b><small className="bleu">{lignes.length ? Math.round((actifs / lignes.length) * 100) : 0}% actifs</small></div>
        <div className="cb-card"><small>Séances enregistrées ({nomMois(mois)})</small><b>{dates.length} cultes</b></div>
        <div className="cb-card"><small>Moyenne par versement</small><b>{num(duMois.length ? Math.round(total / duMois.length) : 0)} <small>FCFA</small></b></div>
        <div className="cb-card"><small>Contrôle de caisse</small><b className={rapproche ? 'cb-vert' : 'cb-rouge-t'}>{dates.length === 0 ? 'Aucune donnée' : rapproche ? 'Rapproché' : 'À rapprocher'}</b></div>
      </div>

      <div className="cb-card cb-tools">
        <input placeholder="Rechercher par N° Carnet, Nom ou Prénom…" value={q} onChange={(e) => { setQ(e.target.value); setPage(1) }} aria-label="Recherche" />
        <select value={dep} onChange={(e) => { setDep(e.target.value); setPage(1) }} aria-label="Département">
          <option value="">Tous les départements</option>
          {DEPARTEMENTS.map((d) => <option key={d} value={d}>{libelleDepartement(d)}</option>)}
          <option value={NON_CLASSE}>Non classé</option>
        </select>
        <small><b>{lignes.length}</b> fidèles inscrits au registre ce mois</small>
      </div>

      <div className="cb-card nopad">
        <div className="cb-scroll"><table className="cb-registre">
          <thead><tr><th className="dimes-sticky">N° carnet</th><th>Nom</th><th>Prénom</th>{dim.map((d) => <th key={d} className="r">Dim. {d.slice(8, 10)}</th>)}<th className="r cb-th-total">Total mois</th></tr></thead>
          <tbody>
            {(impression ? filtrees : vue).map((l) => {
              const editCarnet = edit?.kind === 'fidele' && edit.fideleId === l.f.id && edit.champ === 'carnet'
              const editNom = edit?.kind === 'fidele' && edit.fideleId === l.f.id && edit.champ === 'nom'
              const editPrenom = edit?.kind === 'fidele' && edit.fideleId === l.f.id && edit.champ === 'prenom'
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
                  {l.v.map((x, i) => {
                    const colDate = dim[i]
                    const enEdition = edit?.kind === 'montant' && edit.fideleId === l.f.id && edit.date === colDate
                    return (
                      <td
                        key={colDate}
                        className="r mono dimes-edit-cell"
                        onDoubleClick={() => demarrerEditMontant(l.f.id, colDate, x)}
                        title={clotures.includes(colDate) ? 'Séance clôturée' : 'Double-cliquez pour modifier le montant'}
                      >
                        <span className={enEdition ? 'dimes-cell-val cache' : 'dimes-cell-val'}>{cellule(x)}</span>
                        {enEdition && (
                          <input
                            type="number"
                            min={1}
                            className="dimes-inline-input num"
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
                    )
                  })}
                  <td className="r mono bleu cb-col-total"><b>{num(l.total)}</b></td>
                </tr>
              )
            })}
            {!vue.length && <tr><td colSpan={dim.length + 4} className="cb-vide">Aucun fidèle ne correspond à cette recherche.</td></tr>}
          </tbody>
          <tfoot><tr><td colSpan={3} className="dimes-sticky">Σ TOTAL CONSOLIDÉ PAR DATE</td>{totauxDates.map((t, i) => <td key={i} className="r mono">{num(t)}</td>)}<td className="r mono cb-grand">{num(totalGeneral)}</td></tr></tfoot>
        </table></div>
        <div className="print-only" style={{ padding: '14px 18px', borderTop: '1px solid #e2e8f0', textAlign: 'right', fontSize: 15 }}>
          <b>Cumul consolidé du mois : {num(totalGeneral)} FCFA</b>
        </div>
        <Pager page={pageCourante} pages={pages} onPage={setPage} texte={`Affichage de ${filtrees.length ? (pageCourante - 1) * PAGE + 1 : 0} à ${Math.min(pageCourante * PAGE, filtrees.length)} sur ${filtrees.length} fidèles inscrits • Double-cliquez sur une cellule pour éditer`} />
      </div>

      <div className="cb-trois">
        <div className="cb-card"><small>DÉPÔT BANCAIRE ASSOCIÉ</small><h2>{DEPOT.libelle}</h2><small>{DEPOT.detail} • Validé le {DEPOT.valide}</small></div>
        <div className="cb-card no-print"><small>RÉGULARITÉ DES FIDÈLES</small><h2>{regularite.toFixed(1)}%</h2>
          <div className="cb-prog"><i style={{ width: `${regularite}%` }} /></div><small>sur {dim.length} dimanches en {nomMois(mois).toLowerCase()} {annee}</small></div>
        <div className="cb-card cb-row"><div><small>SIGNATURE &amp; VISAS</small><h2>{VISA.titre}</h2><small>Approuvé le {VISA.approuve}</small></div><span className="cb-vert" aria-hidden><BadgeCheck size={28} /></span></div>
      </div>

      <div className="print-signatures">
        <div><b>Le Pasteur</b><br /><small>Signature et cachet</small></div>
        <div style={{ textAlign: 'right' }}><b>Le Collaborateur</b><br /><small>Signature</small></div>
      </div>
    </div>
  )
}
