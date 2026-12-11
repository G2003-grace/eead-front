import { useEffect, useMemo, useRef, useState } from 'react'
import { Camera, Download, Pencil, Trash2, Upload } from 'lucide-react'
import {
  ajouterMembre, clesDoublon, dateFr, deposerPhoto, estBaptise, exporterMembresExcel, exporterMembresPdf, getMembres,
  initialesMembre, modifierMembre, retirerPhoto, supprimerMembre, telechargerModeleMembres, urlPhoto,
} from '../lib/membres'
import type { Membre, MembreSaisie } from '../lib/membres'
import { confirmer, notifier } from '../lib/dialogue'
import MembreForm from '../components/MembreForm'
import ImportMembresModal from '../components/ImportMembresModal'
import BoutonExporter from '../components/BoutonExporter'
import Pager from '../components/Pager'

const PAGE = 20
/** Mois en cours « AAAA-MM » (heure locale). */
const moisEnCours = (): string => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}
const sansAccent = (s: string): string => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

/** Photo d'un membre (chargée avec le jeton), ou ses initiales. */
function Avatar({ m, grand = false }: { m: Membre; grand?: boolean }) {
  const [photo, setPhoto] = useState<{ id: string; url: string } | null>(null)
  const voulue = grand && m.aPhoto
  useEffect(() => {
    if (!voulue) return
    let annule = false
    let cree: string | null = null
    void urlPhoto(m.id).then((u) => { cree = u; if (!annule) setPhoto({ id: m.id, url: u }); else URL.revokeObjectURL(u) }).catch(() => undefined)
    return () => { annule = true; if (cree) URL.revokeObjectURL(cree) }
  }, [m.id, voulue])
  if (voulue && photo?.id === m.id) return <img className="membre-photo" src={photo.url} alt={`Photo de ${m.nom_prenoms}`} />
  return <span className={grand ? 'av big membre-av-grand' : 'av'}>{initialesMembre(m.nom_prenoms)}</span>
}

export default function Membres() {
  const [membres, setMembres] = useState<Membre[] | null>(null)
  const [erreur, setErreur] = useState('')
  const [q, setQ] = useState('')
  const [sexe, setSexe] = useState('')
  const [situation, setSituation] = useState('')
  const [page, setPage] = useState(1)
  const [sel, setSel] = useState<Membre | null>(null)
  const [form, setForm] = useState<{ membre?: Membre } | null>(null)
  const [importOuvert, setImportOuvert] = useState(false)
  const [msg, setMsg] = useState('')
  const [photoEnvoi, setPhotoEnvoi] = useState(false)
  const choixPhoto = useRef<HTMLInputElement>(null)

  const charger = () => getMembres().then((l) => { setMembres(l); setErreur('') }).catch((e: unknown) => setErreur(e instanceof Error ? e.message : 'Chargement impossible.'))
  useEffect(() => { void charger() }, [])

  const tous = useMemo(() => membres ?? [], [membres])
  const situations = useMemo(() => [...new Set(tous.map((m) => m.situation_actuelle).filter(Boolean))].sort(), [tous])
  const liste = useMemo(() => {
    const r = sansAccent(q.trim())
    return tous.filter((m) =>
      (!sexe || m.sexe === sexe) && (!situation || m.situation_actuelle === situation) &&
      (!r || sansAccent(`${m.nom_prenoms} ${m.numero_carnet} ${m.telephone} ${m.numero} ${m.profession} ${m.activite_eglise}`).includes(r)))
  }, [tous, q, sexe, situation])
  const pages = Math.max(1, Math.ceil(liste.length / PAGE))
  const pageCourante = Math.min(page, pages)
  const vue = liste.slice((pageCourante - 1) * PAGE, pageCourante * PAGE)
  const ajoutesCeMois = useMemo(() => tous.filter((m) => m.creeLe.startsWith(moisEnCours())).length, [tous])

  const afficher = (t: string) => { setMsg(t); setTimeout(() => setMsg(''), 5000) }
  const remplacer = (m: Membre) => { setMembres((l) => (l ?? []).map((x) => (x.id === m.id ? m : x))); setSel((s) => (s?.id === m.id ? m : s)) }

  const doublon = (exclu?: string) => (v: MembreSaisie): string | null => {
    const cles = new Set(clesDoublon(v))
    const autre = tous.find((m) => m.id !== exclu && clesDoublon(m).some((k) => cles.has(k)))
    if (!autre) return null
    return autre.numero_carnet && v.numero_carnet.trim().toLowerCase() === autre.numero_carnet.trim().toLowerCase()
      ? `Ce numéro de carnet est déjà attribué à ${autre.nom_prenoms}.`
      : `${autre.nom_prenoms} est déjà enregistré(e) avec ce téléphone.`
  }

  const enregistrer = async (v: MembreSaisie) => {
    const enModif = form?.membre
    const r = enModif ? await modifierMembre(enModif.id, v) : await ajouterMembre(v)
    if (r.ok && r.membre) {
      const lien = r.fidelesMisAJour ? ' Sa fiche dans Fidèles est passée au statut « Membre ».' : ''
      if (enModif) { remplacer(r.membre); afficher(`La fiche de ${r.membre.nom_prenoms} a été modifiée.${lien}`) }
      else { setMembres((l) => [...(l ?? []), r.membre!].sort((a, b) => a.nom_prenoms.localeCompare(b.nom_prenoms, 'fr'))); afficher(`${r.membre.nom_prenoms} a été ajouté(e) à la base des membres.${lien}`) }
      setForm(null)
    }
    return r
  }

  const supprimer = async (m: Membre) => {
    if (!await confirmer(`Supprimer définitivement ${m.nom_prenoms} de la base des membres ? Sa fiche et sa photo seront effacées.`, { titre: 'Supprimer un membre', confirmer: 'Supprimer', danger: true })) return
    const r = await supprimerMembre(m.id)
    if (!r.ok) return notifier(false, r.erreur ?? 'La suppression a échoué.')
    setMembres((l) => (l ?? []).filter((x) => x.id !== m.id))
    setSel(null)
    afficher(`${m.nom_prenoms} a été supprimé(e) de la base des membres.`)
  }

  const envoyerPhoto = async (f: File | null) => {
    if (!f || !sel) return
    setPhotoEnvoi(true)
    const r = await deposerPhoto(sel.id, f)
    setPhotoEnvoi(false)
    if (choixPhoto.current) choixPhoto.current.value = ''
    if (r.ok && r.membre) remplacer(r.membre); else notifier(false, r.erreur ?? "La photo n'a pas pu être envoyée.")
  }

  const enleverPhoto = async () => {
    if (!sel || !await confirmer(`Retirer la photo de ${sel.nom_prenoms} ?`, { confirmer: 'Retirer' })) return
    const r = await retirerPhoto(sel.id)
    if (r.ok && r.membre) remplacer(r.membre)
  }

  const filtres = [q.trim() && `Recherche : « ${q.trim()} »`, sexe && `Sexe : ${sexe}`, situation && `Situation : ${situation}`].filter(Boolean) as string[]
  const suffixe = filtres.length ? '-filtre' : ''

  const ligne = (label: string, val: string) => <><dt>{label}</dt><dd>{val || '—'}</dd></>

  return (
    <div className="page">
      <div className="head">
        <div>
          <h1>Base des membres</h1>
        </div>
        <div className="btns">
          <button className="ghost avec-icone" onClick={() => void telechargerModeleMembres()}><Download size={16} aria-hidden="true" />Modèle Excel</button>
          <button className="ghost avec-icone" onClick={() => { setMsg(''); setImportOuvert(true) }} disabled={!membres}><Upload size={16} aria-hidden="true" />Importer</button>
          <BoutonExporter
            onExcel={() => exporterMembresExcel(liste, suffixe)}
            onPdf={() => exporterMembresPdf(liste, filtres.length ? filtres : ['Tous les membres'], suffixe)}
          />
          <button className="btn" onClick={() => { setMsg(''); setForm({}) }} disabled={!membres}>Ajouter un membre</button>
        </div>
      </div>

      {msg && <p className="ok" role="status">{msg}</p>}
      {erreur && <p className="err" role="alert">{erreur} <button className="ghost petit" onClick={() => void charger()}>Réessayer</button></p>}

      <div className="stats stats-ligne">
        <div className="card stat"><span>Membres enregistrés</span><b>{tous.length}</b></div>
        <div className="card stat"><span>Baptisés d'eau</span><b>{tous.filter((m) => estBaptise(m.bapteme_eau)).length}</b></div>
        <div className="card stat"><span>Ajoutés ce mois-ci</span><b>{ajoutesCeMois}</b></div>
      </div>

      <div className="card nopad">
        <div className="tools" style={{ padding: '16px 20px 0' }}>
          <input placeholder="Rechercher : nom, carnet, téléphone, profession…" value={q} onChange={(e) => { setQ(e.target.value); setPage(1) }} aria-label="Rechercher un membre" />
          <select value={sexe} onChange={(e) => { setSexe(e.target.value); setPage(1) }} aria-label="Sexe">
            <option value="">Hommes et femmes</option><option value="M">Hommes (M)</option><option value="F">Femmes (F)</option>
          </select>
          {situations.length > 0 && (
            <select value={situation} onChange={(e) => { setSituation(e.target.value); setPage(1) }} aria-label="Situation actuelle">
              <option value="">Toutes les situations</option>{situations.map((s) => <option key={s}>{s}</option>)}
            </select>
          )}
        </div>
        <div className="scroll">
          <table>
            <thead><tr><th>N°</th><th>Nom et prénoms</th><th>Carnet</th><th>Sexe</th><th>Téléphone</th><th>Activité dans l'église</th><th>Situation</th><th></th></tr></thead>
            <tbody>
              {vue.map((m) => (
                <tr key={m.id} className="click" onClick={() => setSel(m)}>
                  <td>{m.numero || '—'}</td>
                  <td><div className="cell-user"><Avatar m={m} /><span>{m.nom_prenoms}</span></div></td>
                  <td>{m.numero_carnet || '—'}</td>
                  <td>{m.sexe || '—'}</td>
                  <td>{m.telephone || '—'}</td>
                  <td>{m.activite_eglise || '—'}</td>
                  <td>{m.situation_actuelle ? <span className="tag role">{m.situation_actuelle}</span> : '—'}</td>
                  <td>›</td>
                </tr>
              ))}
              {!vue.length && (
                <tr><td colSpan={8} className="vide">
                  {membres === null ? 'Chargement…' : tous.length ? 'Aucun membre ne correspond à cette recherche.' : 'Aucun membre pour le moment. Importez votre fichier Excel ou ajoutez un membre.'}
                </td></tr>
              )}
            </tbody>
          </table>
        </div>
        <Pager page={pageCourante} pages={pages} onPage={setPage} texte={`Affichage de ${liste.length ? (pageCourante - 1) * PAGE + 1 : 0} à ${Math.min(pageCourante * PAGE, liste.length)} sur ${liste.length} membres`} />
      </div>

      {sel && (
        <div className="overlay" onClick={() => setSel(null)}>
          <div className="modal modal-large membre-fiche" role="dialog" aria-modal="true" aria-label={`Fiche de ${sel.nom_prenoms}`} onClick={(e) => e.stopPropagation()}>
            <div className="mhead">
              <Avatar m={sel} grand />
              <div>
                <b>{sel.nom_prenoms}</b><br />
                <small className="note">{[sel.numero && `N° ${sel.numero}`, sel.numero_carnet && `Carnet ${sel.numero_carnet}`].filter(Boolean).join(' · ') || 'Sans numéro'}</small>
              </div>
              <button className="x" aria-label="Fermer" onClick={() => setSel(null)}>×</button>
            </div>
            <div className="membre-photo-btns">
              <input ref={choixPhoto} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => void envoyerPhoto(e.target.files?.[0] ?? null)} />
              <button className="ghost petit avec-icone" disabled={photoEnvoi} onClick={() => choixPhoto.current?.click()}>
                <Camera size={14} aria-hidden="true" />{photoEnvoi ? 'Envoi…' : sel.aPhoto ? 'Changer la photo' : 'Ajouter une photo'}
              </button>
              {sel.aPhoto && <button className="ghost petit" onClick={() => void enleverPhoto()}>Retirer la photo</button>}
            </div>
            <div className="membre-sections">
              <section><h3>Identité</h3><dl>
                {ligne('Date de naissance', dateFr(sel.date_naissance))}{ligne('Lieu de naissance', sel.lieu_naissance)}
                {ligne('Sexe', sel.sexe)}{ligne('État civil', sel.etat_civil)}{ligne('Téléphone', sel.telephone)}{ligne('Profession', sel.profession)}
              </dl></section>
              <section><h3>Vie dans l'église</h3><dl>
                {ligne("Activité dans l'église", sel.activite_eglise)}{ligne('Année de conversion', sel.annee_conversion)}
                {ligne("Baptême d'eau", sel.bapteme_eau)}{ligne('Année de membre', sel.annee_membre)}
                {ligne('Baptême du Saint-Esprit', sel.bapteme_saint_esprit)}{ligne("Arrivée à Akassato", sel.annee_arrivee_akassato)}
                {ligne('Situation actuelle', sel.situation_actuelle)}
              </dl></section>
              <section><h3>Personne à contacter</h3><dl>{ligne('Nom et prénoms', sel.contact_nom)}{ligne('Téléphone', sel.contact_telephone)}</dl></section>
              <section><h3>Enregistrement</h3><dl>{ligne("Date d'enregistrement", dateFr(sel.date_enregistrement))}{ligne('Saisi par', sel.enregistrePar)}</dl></section>
            </div>
            <div className="actions">
              <button className="ghost avec-icone danger-texte" onClick={() => void supprimer(sel)}><Trash2 size={16} aria-hidden="true" />Supprimer</button>
              <button className="btn avec-icone" onClick={() => { setForm({ membre: sel }); setSel(null) }}><Pencil size={16} aria-hidden="true" />Modifier</button>
            </div>
          </div>
        </div>
      )}

      {form && (
        <div className="overlay" onClick={() => setForm(null)}>
          <div className="modal modal-large" role="dialog" aria-modal="true" aria-label={form.membre ? 'Modifier un membre' : 'Ajouter un membre'} onClick={(e) => e.stopPropagation()}>
            <div className="mhead">
              <b>{form.membre ? `Modifier : ${form.membre.nom_prenoms}` : 'Ajouter un membre'}</b>
              <button type="button" className="x" aria-label="Fermer" onClick={() => setForm(null)}>×</button>
            </div>
            <MembreForm variante="pasteur" initial={form.membre} texteBouton={form.membre ? 'Enregistrer les modifications' : 'Ajouter'}
              doublon={doublon(form.membre?.id)} onSubmit={enregistrer} onAnnuler={() => setForm(null)} />
          </div>
        </div>
      )}

      {importOuvert && (
        <ImportMembresModal existants={tous} onClose={() => setImportOuvert(false)}
          onImported={(importes, ignores, lies) => {
            setImportOuvert(false)
            void charger()
            afficher(`${importes} membre${importes > 1 ? 's' : ''} importé${importes > 1 ? 's' : ''}${ignores ? ` (${ignores} déjà présent${ignores > 1 ? 's' : ''} ou invalide${ignores > 1 ? 's' : ''}, ignoré${ignores > 1 ? 's' : ''})` : ''}.${lies ? ` ${lies} fidèle${lies > 1 ? 's sont passés' : ' est passé'} au statut « Membre » dans Fidèles.` : ''}`)
          }} />
      )}
    </div>
  )
}
