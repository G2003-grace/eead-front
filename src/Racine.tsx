import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { AuthProvider } from './lib/auth'
import type { Profil } from './lib/types'
import type { BUser } from './lib/apiTypes'
import { api, EVT_SESSION_EXPIREE, getJeton, setJeton } from './lib/http'
import App from './App'
import CollaborateurApp from './collaborateur/CollaborateurApp'
import { ouvrirSession } from './collaborateur/collabApi'
import FormMotDePasse from './components/FormMotDePasse'
import ChampMotDePasse from './components/ChampMotDePasse'
import Accueil from './Accueil'
import MotDePasseOublie from './components/MotDePasseOublie'
import Chargement from './components/Chargement'

type Espace = 'admin' | 'collaborateur'
interface Session { espace: Espace; profil: Profil }

const versSession = (u: BUser): Session => {
  if (u.role === 'collaborateur') ouvrirSession(u)
  return { espace: u.role === 'pasteur' ? 'admin' : 'collaborateur', profil: { id: u.id, nom: u.nom, prenom: u.prenom, role: u.role, actif: u.is_active } }
}

export default function Racine() {
  const [session, setSession] = useState<Session | null>(null) // espace ouvert après connexion
  const [verif, setVerif] = useState(() => !!getJeton()) // reprise de session au rechargement de la page
  const [onglet, setOnglet] = useState<Espace>('collaborateur')
  const [email, setEmail] = useState('')
  const [mdp, setMdp] = useState('')
  const [erreur, setErreur] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const [accueil, setAccueil] = useState(true) // page d'accueil avant l'écran de connexion
  const [oubli, setOubli] = useState(false) // écran « Mot de passe oublié »
  const [succes, setSucces] = useState('')
  // Compte avec mot de passe temporaire : il doit choisir le sien avant d'entrer (ancien = mot de passe saisi, si connu)
  const [aChoisir, setAChoisir] = useState<{ user: BUser; ancien?: string } | null>(null)

  // Jeton encore valide → on reprend la session sans redemander le mot de passe
  useEffect(() => {
    if (!getJeton()) return
    api<BUser>('/auth/me')
      .then((u) => (u.doit_changer_mdp ? setAChoisir({ user: u }) : setSession(versSession(u))))
      .catch(() => setJeton(null))
      .finally(() => setVerif(false))
  }, [])

  // Session expirée (401) → retour à l'écran de connexion
  useEffect(() => {
    const expiree = () => { setSession(null); setAChoisir(null); setAccueil(false); setErreur('Votre session a expiré. Reconnectez-vous.') }
    window.addEventListener(EVT_SESSION_EXPIREE, expiree)
    return () => window.removeEventListener(EVT_SESSION_EXPIREE, expiree)
  }, [])

  const deconnecter = () => {
    void api('/auth/logout', { method: 'POST' }).catch(() => undefined).finally(() => setJeton(null))
    setSession(null); setAChoisir(null); setMdp(''); setErreur('')
  }

  if (verif) return <div className="ac"><main className="ac-carte"><Chargement label="Vérification de votre session…" compact /></main></div>
  if (session?.espace === 'admin') return <AuthProvider profilInitial={session.profil} onSignOut={deconnecter}><App /></AuthProvider>
  if (session?.espace === 'collaborateur') return <CollaborateurApp onDeconnexion={deconnecter} />

  if (aChoisir) {
    const u = aChoisir.user
    return (
      <div className="ac">
        <main className="ac-carte">
          <h1>Choisissez votre mot de passe</h1>
          <p className="ac-sub">Bienvenue {u.prenom} {u.nom}. Le mot de passe reçu du pasteur est temporaire : choisissez maintenant votre propre mot de passe. Vous l'utiliserez à chaque connexion.</p>
          <FormMotDePasse theme="ac" ancienConnu={aChoisir.ancien} libelleAncien="Mot de passe reçu du pasteur" texteBouton="Valider et continuer"
            onSucces={() => { setAChoisir(null); setMdp(''); setSession(versSession({ ...u, doit_changer_mdp: false })) }} />
          <button type="button" className="ac-lien" onClick={deconnecter}>Annuler et revenir à la connexion</button>
        </main>
      </div>
    )
  }

  if (accueil) return <Accueil onConnexion={() => setAccueil(false)} />

  if (oubli) return <MotDePasseOublie emailInitial={email} onRetour={(m, e) => { setOubli(false); setErreur(''); setSucces(m ?? ''); setMdp(''); if (e) setEmail(e) }} />

  const choisir = (e: Espace) => { setOnglet(e); setEmail(''); setMdp(''); setErreur('') }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setEnvoi(true)
    try {
      const r = await api<{ user: BUser; token: string }>('/auth/login', { method: 'POST', body: { email: email.trim().toLowerCase(), password: mdp } })
      const espace: Espace = r.user.role === 'pasteur' ? 'admin' : 'collaborateur'
      if (espace !== onglet) {
        setErreur(onglet === 'admin'
          ? "Ce compte n'a pas accès à l'espace administrateur. Utilisez l'onglet Collaborateur."
          : "Ce compte est un compte administrateur. Utilisez l'onglet Administrateur.")
        return
      }
      setJeton(r.token)
      if (r.user.doit_changer_mdp) setAChoisir({ user: r.user, ancien: mdp })
      else setSession(versSession(r.user))
    } catch (err) {
      setErreur(err instanceof Error ? err.message : 'Connexion impossible.')
    } finally {
      setEnvoi(false)
    }
  }

  return (
    <div className="ac">
      <main className="ac-carte">
        <h1>EEAD La Bénédiction</h1>
        <p className="ac-sub">Choisissez votre espace pour vous connecter.</p>

        <div className="ac-onglets" role="tablist">
          <button role="tab" aria-selected={onglet === 'collaborateur'} className={onglet === 'collaborateur' ? 'on' : ''} onClick={() => choisir('collaborateur')}>Collaborateur</button>
          <button role="tab" aria-selected={onglet === 'admin'} className={onglet === 'admin' ? 'on' : ''} onClick={() => choisir('admin')}>Administrateur</button>
        </div>

        <form onSubmit={(e) => void submit(e)}>
          <label>Adresse email
            <input type="email" value={email} onChange={(e) => { setEmail(e.target.value); setErreur('') }} required autoFocus />
          </label>
          <label>Mot de passe
            <ChampMotDePasse value={mdp} autoComplete="current-password" onChange={(e) => { setMdp(e.target.value); setErreur('') }} required />
          </label>
          {succes && !erreur && <p className="ac-ok" role="status">{succes}</p>}
          {erreur && <p className="ac-err" role="alert">{erreur}</p>}
          <button className="ac-btn" type="submit" disabled={envoi}>{envoi ? 'Connexion…' : 'Se connecter'}</button>
        </form>
        <button type="button" className="ac-lien" onClick={() => { setOubli(true); setErreur(''); setSucces('') }}>Mot de passe oublié ?</button>
        <button type="button" className="ac-lien" onClick={() => { setAccueil(true); setErreur('') }}>← Retour à l'accueil</button>
      </main>
    </div>
  )
}
