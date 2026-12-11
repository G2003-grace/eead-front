import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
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

function EcranDemarrage({ sortie }: { sortie: boolean }) {
  return (
    <div className={`splash-ecran${sortie ? ' sortie' : ''}`} role="status" aria-label="Chargement de Bénédiction">
      <img className="splash-logo" src="/eead-logo.png" alt="Logo EEAD La Bénédiction" />
    </div>
  )
}

type Espace = 'admin' | 'collaborateur'
interface Session { espace: Espace; profil: Profil }
interface NavState { from?: string; erreur?: string; succes?: string; email?: string }

const versSession = (u: BUser): Session => {
  if (u.role === 'collaborateur') ouvrirSession(u)
  return { espace: u.role === 'pasteur' ? 'admin' : 'collaborateur', profil: { id: u.id, nom: u.nom, prenom: u.prenom, role: u.role, actif: u.is_active } }
}

const accueilDe = (espace: Espace): string =>
  espace === 'admin' ? '/admin/tableau-de-bord' : '/collaborateur/tableau-de-bord'

/** Vérifie qu'une redirection post-connexion reste bien dans l'espace autorisé pour le rôle. */
function destinationAutorisee(espace: Espace, from?: string): string {
  if (!from) return accueilDe(espace)
  if (espace === 'admin' && from.startsWith('/admin/')) return from
  if (espace === 'collaborateur' && from.startsWith('/collaborateur/')) return from
  return accueilDe(espace)
}

function EcranConnexion({ onSucces, onMotDePasseTemporaire }: {
  onSucces: (s: Session) => void
  onMotDePasseTemporaire: (u: BUser, mdpSaisi: string) => void
}) {
  const navigate = useNavigate()
  const location = useLocation()
  const navState = (location.state ?? null) as NavState | null

  const [onglet, setOnglet] = useState<Espace>('collaborateur')
  const [email, setEmail] = useState(() => navState?.email ?? '')
  const [mdp, setMdp] = useState('')
  const [erreur, setErreur] = useState(() => navState?.erreur ?? '')
  const [succes, setSucces] = useState(() => navState?.succes ?? '')
  const [envoi, setEnvoi] = useState(false)

  const choisir = (e: Espace) => { setOnglet(e); setEmail(''); setMdp(''); setErreur(''); setSucces('') }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setEnvoi(true)
    setErreur('')
    setSucces('')
    try {
      const r = await api<{ user: BUser; token: string }>('/auth/login', {
        method: 'POST',
        body: { email: email.trim().toLowerCase(), password: mdp },
      })
      const espace: Espace = r.user.role === 'pasteur' ? 'admin' : 'collaborateur'
      if (espace !== onglet) {
        setErreur(onglet === 'admin'
          ? "Ce compte n'a pas accès à l'espace administrateur. Utilisez l'onglet Collaborateur."
          : "Ce compte est un compte administrateur. Utilisez l'onglet Administrateur.")
        return
      }
      setJeton(r.token)
      if (r.user.doit_changer_mdp) {
        onMotDePasseTemporaire(r.user, mdp)
        return
      }
      const s = versSession(r.user)
      onSucces(s)
      navigate(destinationAutorisee(s.espace, navState?.from), { replace: true })
    } catch (err) {
      setErreur(err instanceof Error ? err.message : 'Connexion impossible.')
    } finally {
      setEnvoi(false)
    }
  }

  return (
    <div className="ac">
      <main className="ac-carte">
        <h1>Bénédiction</h1>
        <p className="ac-sub">EEAD La Bénédiction — Choisissez votre espace pour vous connecter.</p>

        <div className="ac-onglets" role="tablist">
          <button type="button" role="tab" aria-selected={onglet === 'collaborateur'} className={onglet === 'collaborateur' ? 'on' : ''} onClick={() => choisir('collaborateur')}>Collaborateur</button>
          <button type="button" role="tab" aria-selected={onglet === 'admin'} className={onglet === 'admin' ? 'on' : ''} onClick={() => choisir('admin')}>Administrateur</button>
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
        <button type="button" className="ac-lien" onClick={() => navigate('/mot-de-passe-oublie', { state: { email } })}>Mot de passe oublié ?</button>
        <button type="button" className="ac-lien" onClick={() => navigate('/')}>← Retour à l'accueil</button>
      </main>
    </div>
  )
}

export default function Racine() {
  const navigate = useNavigate()
  const location = useLocation()
  const [session, setSession] = useState<Session | null>(null)
  const [verif, setVerif] = useState(() => !!getJeton())
  const [introFini, setIntroFini] = useState(false)
  const [splashSortie, setSplashSortie] = useState(false)
  const [splashVisible, setSplashVisible] = useState(true)
  // Compte avec mot de passe temporaire : verrouille toute navigation jusqu'au changement
  const [aChoisir, setAChoisir] = useState<{ user: BUser; ancien?: string } | null>(null)

  useEffect(() => {
    const reduit = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const t = setTimeout(() => setIntroFini(true), reduit ? 150 : 950)
    return () => clearTimeout(t)
  }, [])

  useEffect(() => {
    if (verif || !introFini) return
    const tSortie = setTimeout(() => setSplashSortie(true), 0)
    const tFin = setTimeout(() => setSplashVisible(false), 280)
    return () => {
      clearTimeout(tSortie)
      clearTimeout(tFin)
    }
  }, [verif, introFini])

  // Jeton encore valide → reprise de session sans perdre l'URL demandée (rechargement F5)
  useEffect(() => {
    if (!getJeton()) return
    api<BUser>('/auth/me')
      .then((u) => (u.doit_changer_mdp ? setAChoisir({ user: u }) : setSession(versSession(u))))
      .catch(() => setJeton(null))
      .finally(() => setVerif(false))
  }, [])

  // Session expirée (401) → vidage complet et retour sécurisé à la connexion
  useEffect(() => {
    const expiree = () => {
      setSession(null)
      setAChoisir(null)
      navigate('/connexion', { replace: true, state: { erreur: 'Votre session a expiré. Reconnectez-vous.' } })
    }
    window.addEventListener(EVT_SESSION_EXPIREE, expiree)
    return () => window.removeEventListener(EVT_SESSION_EXPIREE, expiree)
  }, [navigate])

  const deconnecter = () => {
    void api('/auth/logout', { method: 'POST' }).catch(() => undefined).finally(() => setJeton(null))
    setSession(null)
    setAChoisir(null)
    navigate('/connexion', { replace: true })
  }

  if (verif) {
    return <EcranDemarrage sortie={false} />
  }

  const splash = splashVisible ? <EcranDemarrage sortie={splashSortie} /> : null

  if (aChoisir) {
    const u = aChoisir.user
    return (
      <>
        <div className="ac">
          <main className="ac-carte">
            <h1>Choisissez votre mot de passe</h1>
            <p className="ac-sub">Bienvenue {u.prenom} {u.nom}. Le mot de passe reçu du pasteur est temporaire : choisissez maintenant votre propre mot de passe. Vous l'utiliserez à chaque connexion.</p>
            <FormMotDePasse
              theme="ac"
              ancienConnu={aChoisir.ancien}
              libelleAncien="Mot de passe reçu du pasteur"
              texteBouton="Valider et continuer"
              onSucces={() => {
                const s = versSession({ ...u, doit_changer_mdp: false })
                setAChoisir(null)
                setSession(s)
                navigate(accueilDe(s.espace), { replace: true })
              }}
            />
            <button type="button" className="ac-lien" onClick={deconnecter}>Annuler et revenir à la connexion</button>
          </main>
        </div>
        {splash}
      </>
    )
  }

  const fromCourant = `${location.pathname}${location.search}`

  if (!session) {
    const emailOubli = ((location.state ?? null) as NavState | null)?.email ?? ''
    return (
      <>
        <Routes>
          <Route path="/" element={<Accueil onConnexion={() => navigate('/connexion')} />} />
          <Route
            path="/connexion"
            element={(
              <EcranConnexion
                onSucces={setSession}
                onMotDePasseTemporaire={(u, ancien) => setAChoisir({ user: u, ancien })}
              />
            )}
          />
          <Route
            path="/mot-de-passe-oublie"
            element={(
              <MotDePasseOublie
                emailInitial={emailOubli}
                onRetour={(m, e) => navigate('/connexion', { replace: true, state: { succes: m, email: e } })}
              />
            )}
          />
          <Route path="/admin/*" element={<Navigate to="/connexion" replace state={{ from: fromCourant }} />} />
          <Route path="/collaborateur/*" element={<Navigate to="/connexion" replace state={{ from: fromCourant }} />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        {splash}
      </>
    )
  }

  const accueilEspace = accueilDe(session.espace)

  return (
    <>
      <Routes>
        <Route path="/" element={<Navigate to={accueilEspace} replace />} />
        <Route path="/connexion" element={<Navigate to={accueilEspace} replace />} />
        <Route path="/mot-de-passe-oublie" element={<Navigate to={accueilEspace} replace />} />
        <Route
          path="/admin/*"
          element={session.espace === 'admin'
            ? <AuthProvider profilInitial={session.profil} onSignOut={deconnecter}><App /></AuthProvider>
            : <Navigate to="/collaborateur/tableau-de-bord" replace />}
        />
        <Route
          path="/collaborateur/*"
          element={session.espace === 'collaborateur'
            ? <CollaborateurApp onDeconnexion={deconnecter} />
            : <Navigate to="/admin/tableau-de-bord" replace />}
        />
        <Route path="*" element={<Navigate to={accueilEspace} replace />} />
      </Routes>
      {splash}
    </>
  )
}
