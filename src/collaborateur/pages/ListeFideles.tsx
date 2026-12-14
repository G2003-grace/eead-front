import { useMemo, useState } from 'react'
import { can, importerFidelesC, supprimerFideleC } from '../collabApi'
import { moisCourant } from '../registresApi'
import { dateCourte, num } from '../util'
import { aujourdhui, DEPARTEMENTS, departementDe, NON_CLASSE } from '../../lib/config'
import { exporterFidelesExcelParDepartement } from '../../lib/export'
import { confirmer, notifier } from '../../lib/dialogue'
import Pager from '../../components/Pager'
import FormFidele from './FormFidele'
import ImportFidelesModal from '../../components/ImportFidelesModal'
import { telechargerModeleImportFideles } from '../../lib/importFideles'
import { exporterFidelesPdf, suffixeFichier } from '../../lib/exportFideles'
import BoutonExporter from '../../components/BoutonExporter'
import { AccesRefuse, BoutonAutorise } from '../Acces'

import type { Dime, FideleC } from '../types'
import { Download, Pencil, Trash2, Upload } from 'lucide-react'

interface Props { fideles: FideleC[]; dimes: Dime[]; recharger: () => Promise<void>; ouvrirFiche: (id: string) => void }
const PAGE = 20

export default function ListeFideles({ fideles, dimes, recharger, ouvrirFiche }: Props) {
  const [q, setQ] = useState('')
  const [tri, setTri] = useState('az')
  const [statut, setStatut] = useState('')
  const [dep, setDep] = useState('')
  const [page, setPage] = useState(1)
  const [ajout, setAjout] = useState(false)
  const [importOuvert, setImportOuvert] = useState(false)
  const [exportEnCours, setExportEnCours] = useState(false)
  const [msg, setMsg] = useState('')

  // Dernière dîme de chaque fidèle, calculée une seule fois
  const dernieres = useMemo(() => {
    const m = new Map<string, Dime>()
    for (const d of dimes) {
      const x = m.get(d.fideleId)
      if (!x || d.date + d.heure > x.date + x.heure) m.set(d.fideleId, d)
    }
    return m
  }, [dimes])
  const derniere = (id: string): Dime | undefined => dernieres.get(id)
  const lignes = useMemo(() => fideles
    .filter((f) => `${f.nom} ${f.prenom} ${f.carnet}`.toLowerCase().includes(q.toLowerCase()) &&
      (!statut || (statut === 'aucun' ? f.statut === null : f.statut === statut)) &&
      (!dep || departementDe(f.departement) === dep))
    .sort((a, b) => tri === 'recent' ? (dernieres.get(b.id)?.date ?? '').localeCompare(dernieres.get(a.id)?.date ?? '')
      : tri === 'za' ? b.nom.localeCompare(a.nom) : a.nom.localeCompare(b.nom)),
  [fideles, dernieres, q, tri, statut, dep])

  const pages = Math.max(1, Math.ceil(lignes.length / PAGE))
  const vue = lignes.slice((page - 1) * PAGE, page * PAGE)
  const dernierEnreg = dimes.map((d) => d.date).sort().at(-1)
  // §10 du cahier des charges : distinguer « Total fidèles » et « Membres »
  const nbMembres = fideles.filter((f) => f.statut === 'Membre').length
  const mc = moisCourant()
  const actifsMois = new Set(dimes.filter((d) => d.date.startsWith(mc)).map((d) => d.fideleId)).size
  const filtre = (f: () => void) => { f(); setPage(1) }
  const voitDimes = can('dimes') // §5.2 : sans accès aux dîmes, ni montants ni dates de versement

  const handleImported = (importes: number, ignores: number) => {
    setImportOuvert(false)
    const detailIgnores = ignores > 0 ? ` (${ignores} doublon${ignores > 1 ? 's' : ''} ignoré${ignores > 1 ? 's' : ''})` : ''
    setMsg(`${importes} fidèle${importes > 1 ? 's' : ''} importé${importes > 1 ? 's' : ''} avec succès${detailIgnores}.`)
    void recharger()
  }

  const supprimer = async (f: FideleC) => {
    if (!(await confirmer(`Êtes-vous sûr de vouloir supprimer le fidèle ${f.nom} ${f.prenom} (carnet ${f.carnet}) ?`, { titre: 'Supprimer le fidèle', confirmer: 'Supprimer', danger: true }))) return
    try {
      await supprimerFideleC(f.id)
      setMsg(`${f.nom} ${f.prenom} a été supprimé(e).`)
      await recharger()
    } catch (e) {
      notifier(false, e instanceof Error ? e.message : 'La suppression a échoué.')
    }
  }

  const exporterExcel = async () => {
    setExportEnCours(true)
    try {
      await exporterFidelesExcelParDepartement({
        nomFichier: `fideles-liste-vierge${suffixeFichier(dep, !!(q || statut))}-${aujourdhui()}.xlsx`,
        departementFiltre: dep || undefined,
        recherche: q.trim() || undefined,
        afficherTelephone: can('fideles', 'modifier'),
        lignes: lignes.map((f) => ({
          carnet: f.carnet,
          nom: f.nom,
          prenom: f.prenom,
          departement: f.departement,
          telephone: f.telephone,
          statut: f.statut,
        })),
      })
      notifier(true, 'Excel téléchargé avec succès.')
    } catch {
      notifier(false, 'Erreur lors de l’export Excel.')
    } finally {
      setExportEnCours(false)
    }
  }

  if (!can('fideles')) return (
    <div className="cb-page">
      <div className="cb-head">
        <div><h1>Fidèles</h1><p className="cb-sub">Liste des membres enregistrés.</p></div>
        <div className="cb-btns">
          <BoutonAutorise autorise={can('fideles', 'ajouter')} className="cb-btn clair avec-icone" onClick={() => void telechargerModeleImportFideles()}><Download size={16} aria-hidden="true" />Modèle Excel</BoutonAutorise>
          <BoutonAutorise autorise={can('fideles', 'ajouter')} className="cb-btn clair avec-icone" onClick={() => { setMsg(''); setImportOuvert(true) }}><Upload size={16} aria-hidden="true" />Importer</BoutonAutorise>
          <BoutonAutorise autorise={can('fideles', 'ajouter')} onClick={() => { setMsg(''); setAjout(true) }}>+ Ajouter un fidèle</BoutonAutorise>
        </div>
      </div>
      {msg && <p className="cb-ok" role="status">{msg}</p>}
      <AccesRefuse quoi="à la liste des fidèles" />
      {ajout && <FormFidele fideles={fideles} onClose={() => setAjout(false)} onSaved={(n) => { setAjout(false); setMsg(`${n} a été ajouté(e) à l'annuaire.`); void recharger() }} />}
      {importOuvert && <ImportFidelesModal carnetsExistants={fideles.map((f) => f.carnet)} onImport={importerFidelesC} onClose={() => setImportOuvert(false)} onImported={handleImported} />}
    </div>
  )

  return (
    <div className="cb-page">
      <div className="cb-head">
        <div><h1>Fidèles</h1><p className="cb-sub">Consultez la liste des membres enregistrés et accédez à leur carnet de dîmes.</p></div>
        <div className="cb-btns">
          <BoutonExporter
            chargement={exportEnCours}
            onExcel={exporterExcel}
            onPdf={() => exporterFidelesPdf(lignes, [dep ? `Département : ${dep}` : 'Tous les départements', ...(statut ? [`Statut : ${statut === 'aucun' ? 'sans statut' : statut}`] : []), ...(q ? [`Recherche : « ${q} »`] : [])], can('fideles', 'modifier'), suffixeFichier(dep, !!(q || statut)))}
          />
          <BoutonAutorise autorise={can('fideles', 'ajouter')} className="cb-btn clair avec-icone" onClick={() => void telechargerModeleImportFideles()}><Download size={16} aria-hidden="true" />Modèle Excel</BoutonAutorise>
          <BoutonAutorise autorise={can('fideles', 'ajouter')} className="cb-btn clair avec-icone" onClick={() => { setMsg(''); setImportOuvert(true) }}><Upload size={16} aria-hidden="true" />Importer</BoutonAutorise>
          <BoutonAutorise autorise={can('fideles', 'ajouter')} onClick={() => { setMsg(''); setAjout(true) }}>+ Ajouter un fidèle</BoutonAutorise>
        </div>
      </div>
      {msg && <p className="cb-ok" role="status">{msg}</p>}
      <div className="cb-stats">
        <div className="cb-card"><small>Total des fidèles</small><b>{fideles.length}</b><small>Toutes les fiches enregistrées</small></div>
        <div className="cb-card"><small>Membres</small><b>{nbMembres}</b><small>Statut « Membre »</small></div>
        {voitDimes && <div className="cb-card"><small>Carnets actifs ce mois</small><b>{actifsMois}</b><small>Au moins une dîme ce mois-ci</small></div>}
        {voitDimes && <div className="cb-card"><small>Dernier enregistrement</small><b className="moy">{dernierEnreg ? dateCourte(dernierEnreg) : '—'}</b></div>}
      </div>
      <div className="cb-card cb-tools">
        <input placeholder="Rechercher par nom, prénom ou numéro de carnet" value={q} onChange={(e) => filtre(() => setQ(e.target.value))} aria-label="Recherche" />
        <select value={tri} onChange={(e) => filtre(() => setTri(e.target.value))} aria-label="Tri"><option value="az">Nom (A → Z)</option><option value="za">Nom (Z → A)</option><option value="recent">Dernière dîme récente</option></select>
        <select value={statut} onChange={(e) => filtre(() => setStatut(e.target.value))} aria-label="Statut"><option value="">Tous les statuts</option><option>Membre</option><option>Sous discipline</option><option value="aucun">Sans statut</option></select>
        <select value={dep} onChange={(e) => filtre(() => setDep(e.target.value))} aria-label="Département">
          <option value="">Tous les départements</option>
          {[...DEPARTEMENTS, ...(fideles.some((f) => departementDe(f.departement) === NON_CLASSE) ? [NON_CLASSE] : [])].map((d) => <option key={d}>{d}</option>)}
        </select>
        <small>{lignes.length} fidèle{lignes.length > 1 ? 's' : ''} affiché{lignes.length > 1 ? 's' : ''}</small>
      </div>
      <div className="cb-card nopad">
        <div className="cb-scroll"><table>
          <thead><tr><th style={{ position: 'sticky', left: 0, background: '#f8fafc', zIndex: 3 }}>N° carnet</th><th>Nom</th><th>Prénom</th>{voitDimes && <th>Dernière dîme enregistrée</th>}<th>Statut</th><th className="r">Actions</th></tr></thead>
          <tbody>
            {vue.map((f) => { const d = derniere(f.id); return (
              <tr key={f.id}><td style={{ position: 'sticky', left: 0, background: '#fff', zIndex: 2 }}><code>{f.carnet}</code></td><td><b>{f.nom}</b></td><td>{f.prenom}</td>
                {voitDimes && <td>{d ? <>{dateCourte(d.date)}<small className="bleu">{num(d.montant)} FCFA</small></> : '—'}</td>}
                <td>{f.statut && <span className={f.statut === 'Membre' ? 'cb-tag' : 'cb-tag rouge'}>● {f.statut}</span>}</td>
                <td className="r"><button className="cb-lien" onClick={() => ouvrirFiche(f.id)}>{voitDimes ? 'Historique' : 'Fiche'}</button><button className="cb-ic" aria-label="Modifier" title="Modification à venir" disabled><Pencil size={16} aria-hidden="true" /></button>{can('fideles', 'supprimer') && <button className="cb-ic" aria-label="Supprimer" title="Supprimer" onClick={() => void supprimer(f)}><Trash2 size={16} aria-hidden="true" /></button>}</td></tr>) })}
            {!vue.length && <tr><td colSpan={voitDimes ? 6 : 5} className="cb-vide">Aucun fidèle ne correspond à ces critères.</td></tr>}
          </tbody></table></div>
        <Pager page={page} pages={pages} onPage={setPage} texte={`Affichage de ${lignes.length ? (page - 1) * PAGE + 1 : 0} à ${Math.min(page * PAGE, lignes.length)} sur ${lignes.length} fidèles`} />
      </div>
      {ajout && <FormFidele fideles={fideles} onClose={() => setAjout(false)} onSaved={(n) => { setAjout(false); setMsg(`${n} a été ajouté(e) à l'annuaire.`); void recharger() }} />}
      {importOuvert && <ImportFidelesModal carnetsExistants={fideles.map((f) => f.carnet)} onImport={importerFidelesC} onClose={() => setImportOuvert(false)} onImported={handleImported} />}
    </div>
  )
}
