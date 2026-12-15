import { useEffect, useMemo, useRef, useState } from 'react'
import type { ChangeEvent } from 'react'
import { collab, getMesActions } from '../collabApi'
import { envoyerFichier } from '../../lib/http'
import { notifier } from '../../lib/dialogue'
import { telechargerCsv } from '../../lib/export'
import Pager from '../../components/Pager'
import { dateCourte, initiales, MOIS, num } from '../util'
import type { Action, Module } from '../../lib/types'
import type { ActionC, ModuleActionC, TypeActionC } from '../types'
import FormMotDePasse from '../../components/FormMotDePasse'
import ReglageSons from '../../components/ReglageSons'
import CarteAssistance from '../../components/CarteAssistance'
import '../collab-suite.css'

const PAGE = 20
const MODULES: { id: Module; label: string }[] = [
  { id: 'dimes', label: 'Dîmes' }, { id: 'offrandes', label: 'Offrandes' }, { id: 'dons', label: 'Dons' },
  { id: 'fideles', label: 'Fidèles' }, { id: 'rapports', label: 'Rapports' }, { id: 'depenses', label: 'Dépenses' },
  { id: 'membres', label: 'Membres' },
]
const ACTIONS: { id: Action; label: string }[] = [
  { id: 'voir', label: 'Voir' }, { id: 'ajouter', label: 'Ajouter' }, { id: 'modifier', label: 'Modifier' }, { id: 'supprimer', label: 'Supprimer' },
]
const TYPES: TypeActionC[] = ['Connexion', 'Ajout', 'Modification', 'Annulation', 'Clôture', 'Autre']
const MODS: ModuleActionC[] = ['Session', 'Dîmes', 'Offrandes', 'Fidèles', 'Membres', 'Comptes']
const CLASSE: Record<TypeActionC, string> = { Connexion: 'cb-tag gris', Ajout: 'cb-tag vert', Modification: 'cb-tag orange', Annulation: 'cb-tag rouge', Clôture: 'cb-tag', Autre: 'cb-tag gris' }

// Page « Mon profil » : identité, rôle, permissions accordées par le pasteur et historique de ses propres actions
export default function Profil() {
  const moi = collab()
  const [actions, setActions] = useState<ActionC[]>([])
  const [type, setType] = useState('')
  const [module, setModule] = useState('')
  const [q, setQ] = useState('')
  const [du, setDu] = useState('')
  const [au, setAu] = useState('')
  const [page, setPage] = useState(1)
  const [mdpOk, setMdpOk] = useState(false)
  const [photoUrl, setPhotoUrl] = useState<string | null>(() => (moi as { photo?: string | null }).photo ?? null)
  const [envoiPhoto, setEnvoiPhoto] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  useEffect(() => { void getMesActions().then(setActions) }, [])

  const changerPhoto = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    if (!f) return
    setEnvoiPhoto(true)
    try {
      const res = await envoyerFichier<{ photo: string }>('/auth/photo', 'photo', f)
      setPhotoUrl(res.photo)
      window.dispatchEvent(new CustomEvent('eead-photo-maj', { detail: res.photo }))
      notifier(true, 'Photo de profil mise à jour.')
    } catch (err) {
      notifier(false, err instanceof Error ? err.message : "Impossible d'envoyer la photo.")
    } finally {
      setEnvoiPhoto(false)
      e.target.value = ''
    }
  }

  const liste = useMemo(() => actions.filter((a) =>
    (!type || a.type === type) && (!module || a.module === module) &&
    (!du || a.date >= du) && (!au || a.date <= au) &&
    `${a.description} ${a.ref ?? ''}`.toLowerCase().includes(q.toLowerCase())), [actions, type, module, du, au, q])

  const ajouts = (m: ModuleActionC) => actions.filter((a) => a.type === 'Ajout' && a.module === m)
  const dimes = ajouts('Dîmes')
  const offrandes = ajouts('Offrandes')
  const total = (l: ActionC[]) => l.reduce((s, a) => s + (a.montant ?? 0), 0)
  const connexions = actions.filter((a) => a.type === 'Connexion')
  const precedente = connexions[1] // [0] = la connexion en cours
  const pages = Math.max(1, Math.ceil(liste.length / PAGE))
  const vue = liste.slice((page - 1) * PAGE, page * PAGE)
  const filtre = (f: () => void) => { f(); setPage(1) }
  const depuis = `${MOIS[Number(moi.depuis.slice(5, 7)) - 1]} ${moi.depuis.slice(0, 4)}`

  const exporter = () => telechargerCsv(`actions-${moi.nom.toLowerCase()}-${moi.prenom.toLowerCase()}.csv`, [
    ['Date', 'Heure', 'Action', 'Module', 'Description', 'Ancien montant', 'Nouveau montant', 'Référence'],
    ...liste.map((a) => [a.date, a.heure, a.type, a.module, a.description, a.ancien ?? '', a.nouveau ?? '', a.ref ?? '']),
  ])

  return (
    <div className="cb-page">
      <div className="cb-head"><div><h1>Mon profil</h1><p className="cb-sub">Vos informations, vos accès et l'historique de vos actions.</p></div></div>

      <div className="cb-card cb-profil" style={{ padding: 16 }}>
        <div className="cb-profil-top" style={{ gap: 14, marginBottom: 12, alignItems: 'center' }}>
          {photoUrl ? (
            <img src={photoUrl} alt={`${moi.prenom} ${moi.nom}`} className="cb-ini grand" style={{ width: 88, height: 88, borderRadius: 16, objectFit: 'cover', padding: 0 }} />
          ) : (
            <span className="cb-ini grand" style={{ width: 88, height: 88, borderRadius: 16, fontSize: 28 }}>{initiales(moi.prenom, moi.nom)}</span>
          )}
          <div className="cb-profil-identite" style={{ gap: 4 }}>
            <h2 style={{ margin: 0 }}>{moi.prenom} {moi.nom}</h2>
            <div className="cb-profil-badges" style={{ gap: 6 }}>
              <span className="cb-tag">{moi.role}</span>
              <span className={moi.actif ? 'cb-tag vert' : 'cb-tag rouge'}></span>
            </div>
            <div style={{ marginTop: 6 }}>
              <input ref={fileRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={(e) => void changerPhoto(e)} />
              <button type="button" className="cb-btn clair" style={{ padding: '4px 10px', fontSize: 12 }} disabled={envoiPhoto} onClick={() => fileRef.current?.click()}>
                {envoiPhoto ? 'Envoi…' : photoUrl ? 'Modifier la photo' : 'Ajouter une photo'}
              </button>
            </div>
          </div>
        </div>
        <div className="cb-profil-grid" style={{ gap: 8 }}>
          <div className="cb-profil-item"><span>Nom</span><b>{moi.nom}</b></div>
          <div className="cb-profil-item"><span>Prénom</span><b>{moi.prenom}</b></div>
          <div className="cb-profil-item"><span>Rôle</span><b>{moi.role}</b></div>
          <div className="cb-profil-item"><span>Email</span><b title={moi.email}>{moi.email}</b></div>
          <div className="cb-profil-item"><span>Téléphone</span><b>{moi.telephone || '—'}</b></div>
          <div className="cb-profil-item"><span>Collaborateur depuis</span><b>{depuis}</b></div>
        </div>
        <p className="cb-info cb-profil-note">Ces informations et vos permissions sont gérées par le pasteur. Pour toute correction, adressez-vous à lui.</p>
      </div>

      <div className="cb-profil-duo">
        <div className="cb-card">
          <h2>Mes permissions</h2>
          <p className="cb-sub">Actions accordées par le pasteur, module par module.</p>
          <div className="cb-perms">
            {MODULES.map((m) => {
              const ok = ACTIONS.filter((a) => moi.perms[m.id]?.[a.id])
              return (
                <div key={m.id} className="cb-perm"><b>{m.label}</b>
                  {ok.length ? ok.map((a) => <span key={a.id} className="cb-tag">{a.label}</span>) : <span className="cb-tag gris">Aucun accès</span>}
                </div>
              )
            })}
          </div>
        </div>

        <div className="cb-card">
          <h2>Changer mon mot de passe</h2>
          <p className="cb-sub">Choisissez un mot de passe que vous seul connaissez (8 caractères minimum). Vos autres appareils connectés seront déconnectés.</p>
          {mdpOk && <p className="cb-ok row">Votre mot de passe a été modifié. <button type="button" aria-label="Fermer" onClick={() => setMdpOk(false)}>×</button></p>}
          <FormMotDePasse theme="cb" texteBouton="Changer mon mot de passe" onSucces={() => setMdpOk(true)} />
        </div>
      </div>

      <div className="cb-profil-duo">
        <div className="cb-card"><ReglageSons /></div>
        <CarteAssistance theme="cb" />
      </div>

      <div className="cb-stats">
        <div className="cb-card"><small>Actions enregistrées</small><b>{actions.length}</b><small>Depuis l'ouverture du compte</small></div>
        <div className="cb-card"><small>Dîmes saisies</small><b>{dimes.length}</b><small>{num(total(dimes))} FCFA au total</small></div>
        <div className="cb-card"><small>Offrandes saisies</small><b>{offrandes.length}</b><small>{num(total(offrandes))} FCFA au total</small></div>
        <div className="cb-card"><small>Connexion précédente</small><b className="moy">{precedente ? dateCourte(precedente.date) : '—'}</b><small>{precedente ? `à ${precedente.heure.slice(0, 5)}` : 'Première connexion'}</small></div>
      </div>

      <div className="cb-card">
        <div className="cb-row cb-row-head"><div><h2>Historique de mes actions</h2><p className="cb-sub">Chaque opération est tracée : qui, quoi, quand, ancien et nouveau montant.</p></div>
          <button className="cb-btn clair" onClick={exporter} disabled={!liste.length}>Exporter CSV</button></div>
        <div className="cb-tools cb-tools-profil">
          <input placeholder="Rechercher (fidèle, n° de reçu…)" value={q} onChange={(e) => filtre(() => setQ(e.target.value))} aria-label="Recherche" />
          <select value={type} onChange={(e) => filtre(() => setType(e.target.value))} aria-label="Type d'action"><option value="">Toutes les actions</option>{TYPES.map((t) => <option key={t}>{t}</option>)}</select>
          <select value={module} onChange={(e) => filtre(() => setModule(e.target.value))} aria-label="Module"><option value="">Tous les modules</option>{MODS.map((m) => <option key={m}>{m}</option>)}</select>
          <label className="cb-champ-inline">Du<input type="date" value={du} onChange={(e) => filtre(() => setDu(e.target.value))} /></label>
          <label className="cb-champ-inline">Au<input type="date" value={au} onChange={(e) => filtre(() => setAu(e.target.value))} /></label>
        </div>
      </div>

      <div className="cb-card nopad">
        <div className="cb-scroll"><table>
          <thead><tr><th>Date &amp; heure</th><th>Action</th><th>Module</th><th>Description</th><th className="r">Montant</th></tr></thead>
          <tbody>
            {vue.map((a) => (
              <tr key={a.id}>
                <td className="nw"><b>{dateCourte(a.date)}</b><small>{a.heure.slice(0, 5)}</small></td>
                <td><span className={CLASSE[a.type]}>{a.type}</span></td>
                <td>{a.module}</td>
                <td className="cb-desc">{a.description}{a.ref && <small>Réf. {a.ref}</small>}</td>
                <td className="r nw">{a.ancien !== undefined && a.nouveau !== undefined
                  ? <><small>{num(a.ancien)} →</small><b>{num(a.nouveau)} FCFA</b></>
                  : a.montant ? <b>{num(a.montant)} FCFA</b> : '—'}</td>
              </tr>
            ))}
            {!vue.length && <tr><td colSpan={5} className="cb-vide">Aucune action ne correspond à ces critères.</td></tr>}
          </tbody>
        </table></div>
        <Pager page={page} pages={pages} onPage={setPage} texte={`Affichage de ${liste.length ? (page - 1) * PAGE + 1 : 0} à ${Math.min(page * PAGE, liste.length)} sur ${liste.length} actions`} />
      </div>
    </div>
  )
}
