import { useEffect, useMemo, useState } from 'react'
import { Download, Pencil, Upload } from 'lucide-react'
import { useAuth } from '../lib/auth'
import { aujourdhui, classeDepartement, DEPARTEMENTS, departementDe, fcfa, NON_CLASSE } from '../lib/config'
import { getFideles, importerFideles, supprimerFidele, updateFidele } from '../lib/api'
import { exporterFidelesExcelParDepartement } from '../lib/export'
import { confirmer, notifier } from '../lib/dialogue'
import FideleForm from '../components/FideleForm'
import ImportFidelesModal from '../components/ImportFidelesModal'
import { telechargerModeleImportFideles } from '../lib/importFideles'
import { exporterFidelesPdf, suffixeFichier } from '../lib/exportFideles'
import BoutonExporter from '../components/BoutonExporter'
import Pager from '../components/Pager'
import type { Fidele } from '../lib/types'

const PAGE = 20
const initiales = (f: Fidele): string => (f.nom[0] + (f.prenom[0] ?? '')).toUpperCase()
const dateFr = (d: string): string =>
  // midi local : « AAAA-MM-JJ » seul serait lu en UTC et afficherait la veille selon le fuseau
  new Date(d.slice(0, 10) + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })

export default function Fideles() {
  const { can, isPasteur } = useAuth()
  const [fideles, setFideles] = useState<Fidele[]>([])
  const [q, setQ] = useState('')
  const [dep, setDep] = useState('')
  const [page, setPage] = useState(1)
  const [sel, setSel] = useState<Fidele | null>(null)
  const [ajout, setAjout] = useState(false)
  const [importOuvert, setImportOuvert] = useState(false)
  const [fideleEdit, setFideleEdit] = useState<Fidele | null>(null)
  const [editBapteme, setEditBapteme] = useState(false)
  const [dateBaptemeEdit, setDateBaptemeEdit] = useState('')
  const [savingBapteme, setSavingBapteme] = useState(false)
  const [exportEnCours, setExportEnCours] = useState(false)
  const [msg, setMsg] = useState('')

  useEffect(() => {
    void getFideles().then(setFideles)
  }, [])

  // §5.2 : téléphone, adresse, email visibles seulement avec la permission correspondante
  const sensible = isPasteur || can('fideles', 'modifier')
  const deps = [...DEPARTEMENTS, ...(fideles.some((f) => departementDe(f.departement) === NON_CLASSE) ? [NON_CLASSE] : [])]
  const liste = useMemo(
    () => fideles.filter((f) =>
      (!dep || departementDe(f.departement) === dep) &&
      `${f.nom} ${f.prenom} ${f.carnet}`.toLowerCase().includes(q.toLowerCase())),
    [fideles, q, dep],
  )
  const membres = fideles.filter((f) => f.membre).length
  const pages = Math.max(1, Math.ceil(liste.length / PAGE))
  const pageCourante = Math.min(page, pages)
  const vue = liste.slice((pageCourante - 1) * PAGE, pageCourante * PAGE)

  const handleSaved = (f: Fidele) => {
    if (fideleEdit) {
      // Mode modification : remplacer dans la liste
      setFideles((l) => l.map((x) => x.id === f.id ? f : x))
      setSel(f) // Mettre à jour la fiche ouverte
      setFideleEdit(null)
      setMsg(`${f.nom} ${f.prenom} a été modifié(e).`)
    } else {
      // Mode ajout
      setFideles((l) => [...l, f])
      setAjout(false)
      setMsg(`${f.nom} ${f.prenom} a été ajouté(e) à l'annuaire.`)
    }
    setTimeout(() => setMsg(''), 4000)
  }

  const handleImported = (importes: number, ignores: number) => {
    setImportOuvert(false)
    void getFideles().then(setFideles)
    const detailIgnores = ignores > 0 ? ` (${ignores} doublon${ignores > 1 ? 's' : ''} ignoré${ignores > 1 ? 's' : ''})` : ''
    setMsg(`${importes} fidèle${importes > 1 ? 's' : ''} importé${importes > 1 ? 's' : ''} avec succès${detailIgnores}.`)
    setTimeout(() => setMsg(''), 5000)
  }

  const ouvrirDetails = (f: Fidele) => {
    setEditBapteme(false)
    setDateBaptemeEdit(f.dateBapteme ?? '')
    setSel(f)
  }

  const sauverDateBapteme = async () => {
    if (!sel) return
    setSavingBapteme(true)
    const r = await updateFidele(sel.id, { dateBapteme: dateBaptemeEdit.trim() || null })
    setSavingBapteme(false)
    if (!r.ok || !r.fidele) {
      notifier(false, r.erreur ?? 'Impossible de modifier la date de baptême.')
      return
    }
    setFideles((l) => l.map((x) => (x.id === r.fidele!.id ? r.fidele! : x)))
    setSel(r.fidele)
    setEditBapteme(false)
    notifier(true, 'Date de baptême mise à jour.')
  }

  const supprimer = async (f: Fidele) => {
    if (!(await confirmer(`Êtes-vous sûr de vouloir supprimer le fidèle ${f.nom} ${f.prenom} (carnet ${f.carnet}) ?`, { titre: 'Supprimer le fidèle', confirmer: 'Supprimer', danger: true }))) return
    const r = await supprimerFidele(f.id)
    if (!r.ok) { notifier(false, r.erreur ?? 'La suppression a échoué.'); return }
    setFideles((l) => l.filter((x) => x.id !== f.id))
    if (sel?.id === f.id) setSel(null)
    setMsg(`${f.nom} ${f.prenom} a été supprimé(e).`)
  }

  const exporterExcel = async () => {
    const depSlug = dep ? `-${dep.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-')}` : ''
    setExportEnCours(true)
    try {
      await exporterFidelesExcelParDepartement({
        nomFichier: `fideles-liste-vierge${depSlug}-${aujourdhui()}.xlsx`,
        departementFiltre: dep || undefined,
        recherche: q.trim() || undefined,
        afficherTelephone: sensible,
        lignes: liste.map((f) => ({
          carnet: f.carnet,
          nom: f.nom,
          prenom: f.prenom,
          departement: f.departement,
          telephone: f.telephone,
          statut: f.membre ? 'Membre' : 'Non-membre',
        })),
      })
      notifier(true, 'Excel téléchargé avec succès.')
    } catch {
      notifier(false, 'Erreur lors de l’export Excel.')
    } finally {
      setExportEnCours(false)
    }
  }

  return (
    <div className="page">
      <div className="head">
        <div>
          <h1>Annuaire des fidèles</h1>
          <p className="sub">Membres, départements et historique des contributions.</p>
        </div>
        <div className="btns">
          <BoutonExporter
            chargement={exportEnCours}
            onExcel={exporterExcel}
            onPdf={() => exporterFidelesPdf(liste, [dep ? `Département : ${dep}` : 'Tous les départements', ...(q ? [`Recherche : « ${q} »`] : [])], sensible, suffixeFichier(dep, !!q))}
          />
          {can('fideles', 'ajouter') && (
            <>
              <button className="ghost avec-icone" onClick={() => void telechargerModeleImportFideles()}>
                <Download size={16} aria-hidden="true" />Modèle Excel
              </button>
              <button className="ghost avec-icone" onClick={() => { setMsg(''); setImportOuvert(true) }}>
                <Upload size={16} aria-hidden="true" />Importer
              </button>
              <button className="btn" onClick={() => { setMsg(''); setAjout(true) }}>Ajouter un fidèle</button>
            </>
          )}
        </div>
      </div>

      {msg && <p className="ok" role="status">{msg}</p>}

      <div className="stats stats-ligne">
        <div className="card stat"><span>Fidèles enregistrés</span><b>{fideles.length}</b></div>
        <div className="card stat"><span>Membres (adhésion validée)</span><b>{membres}</b></div>
        <div className="card stat"><span>Départements</span><b>{DEPARTEMENTS.length}</b></div>
      </div>

      <div className="card nopad">
        <div className="tools" style={{ padding: '16px 20px 0' }}>
          <input placeholder="Rechercher par nom ou n° de carnet" value={q} onChange={(e) => { setQ(e.target.value); setPage(1) }} />
          <select value={dep} onChange={(e) => { setDep(e.target.value); setPage(1) }}>
            <option value="">Tous les départements</option>
            {deps.map((d) => <option key={d}>{d}</option>)}
          </select>
        </div>
        <div className="scroll">
          <table>
            <thead><tr><th style={{ position: 'sticky', left: 0, background: '#f8fafc', zIndex: 3 }}>Nom et prénom</th><th>Carnet</th>{sensible && <th>Téléphone</th>}<th>Département</th><th></th></tr></thead>
            <tbody>
              {vue.map((f) => (
                <tr key={f.id} onClick={() => ouvrirDetails(f)} className="click">
                  <td style={{ position: 'sticky', left: 0, background: '#fff', zIndex: 2 }}><div className="cell-user"><span className="av">{initiales(f)}</span><span>{f.nom} {f.prenom}</span></div></td>
                  <td>{f.carnet}</td>
                  {sensible && <td>{f.telephone}</td>}
                  <td><span className={`tag ${classeDepartement(f.departement)}`}>{f.departement || NON_CLASSE}</span></td>
                  <td>›</td>
                </tr>
              ))}
              {!vue.length && <tr><td colSpan={5} className="vide">Aucun fidèle ne correspond à cette recherche.</td></tr>}
            </tbody>
          </table>
        </div>
        <Pager page={pageCourante} pages={pages} onPage={setPage} texte={`Affichage de ${liste.length ? (pageCourante - 1) * PAGE + 1 : 0} à ${Math.min(pageCourante * PAGE, liste.length)} sur ${liste.length} fidèles`} />
      </div>

      {sel && (
        <div className="overlay" onClick={() => setSel(null)}>
          <div className="modal" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <div className="mhead">
              <span className="av big">{initiales(sel)}</span>
              <div><b>{sel.nom} {sel.prenom}</b><br /><span className={`tag ${classeDepartement(sel.departement)}`}>{sel.departement || NON_CLASSE}</span></div>
              <button className="x" aria-label="Fermer" onClick={() => setSel(null)}>×</button>
            </div>
            {sensible && (
              <section><h3>Coordonnées</h3>
                <dl><dt>Téléphone</dt><dd>{sel.telephone}</dd><dt>Email</dt><dd>{sel.email || '—'}</dd><dt>Adresse</dt><dd>{sel.adresse || '—'}</dd></dl>
              </section>
            )}
            <section><h3>Informations ecclésiastiques</h3>
              <dl>
                <dt>N° de carnet</dt><dd>{sel.carnet}</dd>
                <dt>Statut membre</dt><dd className="ok">{sel.membre ? 'Oui' : 'Non'}</dd>
                <dt>Date de baptême</dt>
                <dd>
                  {editBapteme ? (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <input
                        type="date"
                        value={dateBaptemeEdit}
                        onChange={(e) => setDateBaptemeEdit(e.target.value)}
                        disabled={savingBapteme}
                        aria-label="Date de baptême"
                      />
                      <button type="button" className="btn petit" disabled={savingBapteme} onClick={() => void sauverDateBapteme()}>
                        {savingBapteme ? '…' : 'OK'}
                      </button>
                      <button type="button" className="ghost petit" disabled={savingBapteme} onClick={() => setEditBapteme(false)}>
                        Annuler
                      </button>
                    </span>
                  ) : (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                      <span>{sel.dateBapteme ? dateFr(sel.dateBapteme) : '—'}</span>
                      {can('fideles', 'modifier') && (
                        <button
                          type="button"
                          className="icone"
                          aria-label="Modifier la date de baptême"
                          title="Modifier la date de baptême"
                          onClick={() => { setDateBaptemeEdit(sel.dateBapteme ?? ''); setEditBapteme(true) }}
                        >
                          <Pencil size={14} aria-hidden="true" />
                        </button>
                      )}
                    </span>
                  )}
                </dd>
              </dl>
            </section>
            <section><h3>Contributions récentes</h3>
              {sel.contributions.length ? sel.contributions.map((c, i) => (
                <div className="contrib" key={i}><span>{c.libelle}<small>{dateFr(c.date)}</small></span><b>{fcfa(c.montant)}</b></div>
              )) : <p className="vide">Aucune contribution enregistrée.</p>}
            </section>
            <div className="actions">
              {can('fideles', 'supprimer') && (
                <button className="ghost danger" onClick={() => void supprimer(sel)}>Supprimer</button>
              )}
              <button className="ghost" onClick={() => setSel(null)}>Fermer</button>
              {can('fideles', 'modifier') && (
                <button className="btn" onClick={() => { setFideleEdit(sel); setSel(null) }}>Modifier</button>
              )}
            </div>
          </div>
        </div>
      )}

      {ajout && (
        <FideleForm
          fideles={fideles}
          onClose={() => setAjout(false)}
          onSaved={handleSaved}
        />
      )}

      {fideleEdit && (
        <FideleForm
          fideles={fideles}
          fideleAModifier={fideleEdit}
          onClose={() => setFideleEdit(null)}
          onSaved={handleSaved}
        />
      )}

      {importOuvert && (
        <ImportFidelesModal
          carnetsExistants={fideles.map((f) => f.carnet)}
          onImport={async (lignes) => {
            const r = await importerFideles(lignes)
            return r.ok
              ? { ok: true, importes: r.resultat?.importes, ignores: r.resultat?.ignores }
              : { ok: false, erreur: r.erreur }
          }}
          onClose={() => setImportOuvert(false)}
          onImported={handleImported}
        />
      )}
    </div>
  )
}
