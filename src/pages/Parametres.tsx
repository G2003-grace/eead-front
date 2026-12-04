import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { changePassword, getDerniereSauvegarde, getParametres, sauvegarderMaintenant, saveParametres } from '../lib/api'
import type { InfoSauvegarde } from '../lib/api'
import { notifier } from '../lib/dialogue'
import type { Parametres as P } from '../lib/types'
import PlagesHoraires from '../components/PlagesHoraires'
import ReglageSons from '../components/ReglageSons'
import TestEmail from '../components/TestEmail'
import CarteAssistance from '../components/CarteAssistance'
import Chargement from '../components/Chargement'

const SECTIONS = [
  { id: 'eglise', label: "Informations de l'Église" },
  { id: 'securite', label: 'Sécurité & Pasteur' },
  { id: 'horaires', label: "Plages horaires d'accès" },
  { id: 'sauvegardes', label: 'Sauvegardes & Données' },
  { id: 'notifications', label: 'Notifications & Affichage' },
]

function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return <button type="button" role="switch" aria-checked={on} aria-label={label} className="sw" onClick={() => onChange(!on)} />
}
function Champ({ label, value, onChange, type = 'text' }: { label: string; value: string; onChange: (v: string) => void; type?: string }) {
  return <label className="champ">{label}<input type={type} value={value ?? ''} onChange={(e) => onChange(e.target.value)} /></label>
}
function Bloc({ id, titre, sous, children }: { id: string; titre: string; sous: string; children: ReactNode }) {
  return <section id={id} className="card bloc"><h2>{titre}</h2><p className="sub">{sous}</p><hr />{children}</section>
}

// Modal de changement de mot de passe
function ModalMdp({ onClose }: { onClose: () => void }) {
  const [ancien, setAncien] = useState('')
  const [nouveau, setNouveau] = useState('')
  const [confirm, setConfirm] = useState('')
  const [err, setErr] = useState('')
  const [msg, setMsg] = useState('')
  const [envoi, setEnvoi] = useState(false)

  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [onClose])

  const submit = async () => {
    setErr('')
    if (!ancien || !nouveau || !confirm) return setErr('Tous les champs sont obligatoires.')
    if (nouveau.length < 8) return setErr('Le nouveau mot de passe doit contenir au moins 8 caractères.')
    if (nouveau !== confirm) return setErr('La confirmation ne correspond pas au nouveau mot de passe.')
    setEnvoi(true)
    const r = await changePassword(ancien, nouveau)
    setEnvoi(false)
    if (!r.ok) return setErr(r.erreur ?? 'Erreur lors du changement de mot de passe.')
    setMsg('Mot de passe modifié avec succès.')
    setTimeout(onClose, 1500)
  }

  return (
    <div className="overlay" onClick={onClose}>
      <div className="modal" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <div className="mhead"><b>Modifier le mot de passe</b><button className="x" aria-label="Fermer" onClick={onClose}>×</button></div>
        <label className="champ">Mot de passe actuel
          <input type="password" value={ancien} onChange={(e) => setAncien(e.target.value)} autoFocus />
        </label>
        <label className="champ">Nouveau mot de passe <small>(min. 8 caractères)</small>
          <input type="password" value={nouveau} onChange={(e) => setNouveau(e.target.value)} />
        </label>
        <label className="champ">Confirmer le nouveau mot de passe
          <input type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        </label>
        {err && <p className="err" role="alert">{err}</p>}
        {msg && <p className="ok" role="status">{msg}</p>}
        <div className="actions">
          <button className="ghost" onClick={onClose}>Annuler</button>
          <button className="btn" disabled={envoi} onClick={() => void submit()}>{envoi ? 'Modification…' : 'Modifier le mot de passe'}</button>
        </div>
      </div>
    </div>
  )
}

export default function Parametres() {
  const [saved, setSaved] = useState<P | null>(null)
  const [p, setP] = useState<P | null>(null)
  const [actif, setActif] = useState('eglise')
  const [etatMsg, setEtatMsg] = useState<{ ok: boolean; texte: string } | null>(null)
  const [enregistrement, setEnregistrement] = useState(false)
  const [modalMdp, setModalMdp] = useState(false)
  const [sauvegarde, setSauvegarde] = useState<InfoSauvegarde>({ date: null, par: null })
  const [enCours, setEnCours] = useState(false)
  const [msgSauv, setMsgSauv] = useState('')

  useEffect(() => { void getParametres().then((x) => { setSaved(x); setP(structuredClone(x)) }) }, [])
  useEffect(() => { void getDerniereSauvegarde().then(setSauvegarde) }, [])
  if (!p || !saved) return <Chargement label="Chargement des paramètres…" />
  const modifie = JSON.stringify(p) !== JSON.stringify(saved)

  const maj = <K extends 'eglise' | 'pasteur' | 'notifications'>(k: K, champ: keyof P[K], v: string | boolean) =>
    setP({ ...p, [k]: { ...p[k], [champ]: v } })
  const aller = (id: string) => { setActif(id); document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' }) }
  const enregistrer = async () => {
    setEtatMsg(null)
    const signaleErreur = (texte: string) => {
      setEtatMsg({ ok: false, texte })
      notifier(false, texte)
    }
    if (!p.eglise.nom.trim()) return signaleErreur("Le nom de l'assemblée est obligatoire.")
    if (p.eglise.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p.eglise.email.trim())) {
      return signaleErreur("L'adresse email officielle de l'église n'est pas valide.")
    }
    if (!p.pasteur.nom.trim() || !p.pasteur.prenom.trim()) return signaleErreur('Le nom et le prénom du pasteur sont obligatoires.')
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p.pasteur.email.trim())) return signaleErreur("L'email de connexion du pasteur n'est pas valide.")

    setEnregistrement(true)
    const r = await saveParametres(p, saved)
    setEnregistrement(false)
    if (r.ok) {
      const etatEnregistre = r.parametres ?? structuredClone(p)
      setSaved(structuredClone(etatEnregistre))
      setP(structuredClone(etatEnregistre))
      setEtatMsg({
        ok: true,
        texte: r.emailModifie ? `Paramètres enregistrés. Votre nouvel email de connexion est ${etatEnregistre.pasteur.email}.` : 'Paramètres enregistrés.',
      })
    } else {
      setEtatMsg({ ok: false, texte: r.erreur ?? "Les paramètres n'ont pas pu être enregistrés. Réessayez." })
    }
  }
  const annuler = () => {
    setP(structuredClone(saved))
    setEtatMsg(null)
    notifier(true, 'Modifications annulées.')
  }

  const sauvegarder = async () => {
    setEnCours(true); setMsgSauv('')
    const r = await sauvegarderMaintenant()
    setEnCours(false)
    if (!r.ok) return setMsgSauv(r.erreur ?? 'La sauvegarde a échoué.')
    setMsgSauv(`Sauvegarde téléchargée : ${r.fichier}. Rangez ce fichier dans un endroit sûr (Google Drive, clé USB…).`)
    setSauvegarde(await getDerniereSauvegarde())
  }
  const derniere = sauvegarde.date
    ? `${new Date(sauvegarde.date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })} à ${new Date(sauvegarde.date).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}${sauvegarde.par ? ` par ${sauvegarde.par}` : ''}`
    : 'Aucune sauvegarde pour le moment.'

  return (
    <div className="page">
      <div className="hero">
        <div><h1>Paramètres de l'Application</h1><p>Configurez les paramètres généraux de l'église, la sécurité du compte pastoral et les préférences de notification.</p></div>
        {modifie && (
          <div className="btns">
            <button type="button" className="blanc" disabled={enregistrement} onClick={annuler}>Annuler les changements</button>
            <button type="button" className="clair" disabled={enregistrement} onClick={() => void enregistrer()}>{enregistrement ? 'Enregistrement…' : 'Enregistrer les modifications'}</button>
          </div>
        )}
      </div>

      {etatMsg && (
        <p className={etatMsg.ok ? 'ok' : 'err'} role={etatMsg.ok ? 'status' : 'alert'} style={{ marginBottom: 14 }}>
          {etatMsg.texte}
        </p>
      )}

      <div className="set">
        <aside>
          <div className="card info-eglise-card"><b>{p.eglise.nom}</b><dl><dt>Fuseau horaire</dt><dd>{saved.fuseau}</dd></dl></div>
          <nav className="card snav">
            {SECTIONS.map((s) => <button key={s.id} className={actif === s.id ? 'on' : ''} onClick={() => aller(s.id)}>{s.label}</button>)}
          </nav>
          <div className="set-annexes">
            <ReglageSons className="card" />
            <TestEmail />
            <CarteAssistance theme="admin" />
          </div>
        </aside>

        <div className="blocs">
          <Bloc id="eglise" titre="Informations de l'Église" sous="Coordonnées officielles affichées sur les reçus et rapports financiers.">
            <div className="duo">
              <Champ label="Nom de l'Assemblée" value={p.eglise.nom} onChange={(v) => maj('eglise', 'nom', v)} />
              <Champ label="Numéro d'enregistrement / affiliation" value={p.eglise.enregistrement} onChange={(v) => maj('eglise', 'enregistrement', v)} />
            </div>
            <Champ label="Adresse physique" value={p.eglise.adresse} onChange={(v) => maj('eglise', 'adresse', v)} />
            <div className="duo">
              <Champ label="Adresse email officielle" type="email" value={p.eglise.email} onChange={(v) => maj('eglise', 'email', v)} />
              <Champ label="Téléphone du secrétariat" type="tel" value={p.eglise.telephone} onChange={(v) => maj('eglise', 'telephone', v)} />
            </div>
          </Bloc>

          <Bloc id="securite" titre="Sécurité et compte du pasteur" sous="Informations de connexion de l'administrateur. Elles servent à vous connecter à l'application.">
            <div className="duo">
              <Champ label="Nom" value={p.pasteur.nom} onChange={(v) => maj('pasteur', 'nom', v)} />
              <Champ label="Prénom" value={p.pasteur.prenom} onChange={(v) => maj('pasteur', 'prenom', v)} />
            </div>
            <div className="duo">
              <Champ label="Email de connexion" type="email" value={p.pasteur.email} onChange={(v) => maj('pasteur', 'email', v)} />
              <Champ label="Téléphone" type="tel" value={p.pasteur.telephone} onChange={(v) => maj('pasteur', 'telephone', v)} />
            </div>
            {p.pasteur.email.trim().toLowerCase() !== saved.pasteur.email && <p className="note">⚠ Après l'enregistrement, vous devrez utiliser ce nouvel email pour vous connecter.</p>}
            <div className="ligne">
              <div><b>Authentification à double facteur (2FA)</b><p>Préférence enregistrée. La demande d'un code à la connexion sera activée dans une prochaine version.</p></div>
              <Switch on={p.pasteur.doubleFacteur} onChange={(v) => maj('pasteur', 'doubleFacteur', v)} label="Authentification à double facteur" />
            </div>
            <div className="between">
              <div><b>Mot de passe administrateur</b><p className="sub">Changez le mot de passe par défaut dès la première connexion.</p></div>
              <button className="ghost" onClick={() => setModalMdp(true)}>Modifier le mot de passe</button>
            </div>
          </Bloc>

          <Bloc id="horaires" titre="Plages horaires d'accès" sous="Jours et heures pendant lesquels les collaborateurs peuvent utiliser l'application. Les modifications sont appliquées immédiatement.">
            <PlagesHoraires />
          </Bloc>

          <Bloc id="sauvegardes" titre="Sauvegardes des données" sous="Téléchargez une copie complète des données de l'église (fidèles, dîmes, offrandes, collaborateurs, journal) sur votre appareil.">
            <div className="ligne">
              <div><b>Dernière sauvegarde</b><p>{derniere}</p></div>
              <button className="btn" disabled={enCours} onClick={() => void sauvegarder()}>{enCours ? 'Préparation…' : 'Sauvegarder maintenant'}</button>
            </div>
            {msgSauv && <p className={msgSauv.startsWith('Sauvegarde téléchargée') ? 'ok' : 'err'} role="status">{msgSauv}</p>}
            <p className="note">Le fichier .zip contient des tableaux lisibles avec Excel et une copie complète pour un technicien. Les mots de passe n'y figurent jamais. Conservez-le dans un endroit privé (Google Drive, clé USB…) : il contient des données personnelles et financières.</p>
          </Bloc>

          <Bloc id="notifications" titre="Notifications et préférences d'affichage" sous="Personnalisez les alertes financières et l'interface de l'application.">
            <div className="ligne">
              <div><b>Alerte nouveau don / dîme</b><p>Recevoir une notification immédiate lors de l'enregistrement d'une offrande importante.</p></div>
              <Switch on={p.notifications.alerteDon} onChange={(v) => maj('notifications', 'alerteDon', v)} label="Alerte nouveau don ou dîme" />
            </div>
            <div className="ligne">
              <div><b>Rapport hebdomadaire par email</b><p>Envoyer un récapitulatif des finances au pasteur chaque lundi à 08:00.</p></div>
              <Switch on={p.notifications.rapportHebdo} onChange={(v) => maj('notifications', 'rapportHebdo', v)} label="Rapport hebdomadaire par email" />
            </div>
          </Bloc>

          {(modifie || etatMsg) && (
            <div className="fin">
              {etatMsg && <span className={etatMsg.ok ? 'ok' : 'err'} role={etatMsg.ok ? 'status' : 'alert'}>{etatMsg.texte}</span>}
              {modifie && (
                <>
                  <button type="button" className="ghost" disabled={enregistrement} onClick={annuler}>Annuler</button>
                  <button type="button" className="btn" disabled={enregistrement} onClick={() => void enregistrer()}>{enregistrement ? 'Enregistrement…' : 'Enregistrer tous les paramètres'}</button>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {modalMdp && <ModalMdp onClose={() => setModalMdp(false)} />}
    </div>
  )
}
