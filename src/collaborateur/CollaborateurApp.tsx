import { useEffect, useState } from 'react'
import type { LucideIcon } from 'lucide-react'
import { Link, NavLink, Navigate, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom'
import './collab.css' // en premier : les autres feuilles de style le complètent
import './collab-suite.css'
import { can, collab } from './collabApi'
import { AccesRefuse } from './Acces'
import { VueDepenses } from '../pages/Depenses'
import { useDonnees } from './useDonnees'
import Dimes from './pages/Dimes'
import TableauDeBord from './pages/TableauDeBord'
import ListeFideles from './pages/ListeFideles'
import FicheFidele from './pages/FicheFidele'
import OffrandesC from './pages/OffrandesC'
import Profil from './pages/Profil'
import AjoutMembre from './pages/AjoutMembre'
import Rapports from '../pages/Rapports'
import Budget from '../pages/Budget'
import { initiales } from './util'
import EnteteImpression from '../components/EnteteImpression'
import Chargement from '../components/Chargement'
import type { Dime, FideleC } from './types'
import { ChartLine, Contact, Gift, HandCoins, LayoutDashboard, LogOut, Menu, User, Users, Wallet, X } from 'lucide-react'

type Page = 'dashboard' | 'fideles' | 'dimes' | 'offrandes' | 'depenses' | 'budgets' | 'rapports' | 'membres' | 'profil'
// Menu identique pour tous les collaborateurs ; chaque écran applique ensuite les permissions accordées par le pasteur
const NAV: { id: Page; path: string; label: string; icone: LucideIcon }[] = [
  { id: 'dashboard', path: '/collaborateur/tableau-de-bord', label: 'Tableau de bord', icone: LayoutDashboard },
  { id: 'fideles', path: '/collaborateur/fideles', label: 'Fidèles', icone: Users },
  { id: 'dimes', path: '/collaborateur/dimes', label: 'Dîmes', icone: HandCoins },
  { id: 'offrandes', path: '/collaborateur/offrandes', label: 'Offrandes', icone: Gift },
  { id: 'depenses', path: '/collaborateur/depenses', label: 'Dépenses', icone: Wallet },
  { id: 'budgets', path: '/collaborateur/budget', label: 'Budget', icone: Wallet },
  { id: 'rapports', path: '/collaborateur/rapports', label: 'Rapports', icone: ChartLine },
  // Visible seulement avec « Membres → ajouter » : le collaborateur ajoute un membre sans voir la base
  { id: 'membres', path: '/collaborateur/membres', label: 'Ajouter un membre', icone: Contact },
  { id: 'profil', path: '/collaborateur/profil', label: 'Mon profil', icone: User },
]

function FicheFideleRoute(props: { fideles: FideleC[]; dimes: Dime[]; clotures: string[]; recharger: () => Promise<void> }) {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  if (!can('fideles')) {
    return (
      <div className="cb-page">
        <h1>Fiche fidèle</h1>
        <AccesRefuse quoi="aux fiches des fidèles" />
      </div>
    )
  }
  return <FicheFidele id={decodeURIComponent(id)} {...props} retour={() => navigate('/collaborateur/fideles')} />
}

function PageIntrouvableCollab() {
  return (
    <div className="cb-page">
      <div className="cb-card">
        <h1>Page introuvable</h1>
        <p className="cb-sub">L'adresse demandée n'existe pas dans votre espace collaborateur.</p>
        <p style={{ marginTop: 16 }}>
          <Link className="cb-btn" style={{ display: 'inline-block', textDecoration: 'none' }} to="/collaborateur/tableau-de-bord">
            Retour au tableau de bord
          </Link>
        </p>
      </div>
    </div>
  )
}

export default function CollaborateurApp({ onDeconnexion }: { onDeconnexion: () => void }) {
  const donnees = useDonnees()
  const moi = collab()
  const location = useLocation()
  const navigate = useNavigate()
  const [menuOuvert, setMenuOuvert] = useState(false)
  const [photoMoi, setPhotoMoi] = useState<string | null>(() => (moi as { photo?: string | null }).photo ?? null)
  useEffect(() => {
    const onPhoto = (e: Event) => setPhotoMoi((e as CustomEvent<string>).detail ?? null)
    window.addEventListener('eead-photo-maj', onPhoto)
    return () => window.removeEventListener('eead-photo-maj', onPhoto)
  }, [])

  const estFiche = /^\/collaborateur\/fideles\/.+/.test(location.pathname)
  const itemActif = NAV.find((n) => location.pathname === n.path || location.pathname.startsWith(`${n.path}/`))
  const nomPage = estFiche ? 'Fiche fidèle' : (itemActif?.label ?? 'Page introuvable')

  useEffect(() => {
    document.title = `${nomPage} — Bénédiction`
  }, [nomPage])

  const aller = (p: 'dimes' | 'offrandes') => {
    navigate(p === 'dimes' ? '/collaborateur/dimes/saisie' : '/collaborateur/offrandes')
    setMenuOuvert(false)
  }

  return (
    <div className="cb">
      {menuOuvert && <div className="cb-side-backdrop" onClick={() => setMenuOuvert(false)} aria-hidden="true" />}
      <aside className={`cb-side ${menuOuvert ? 'ouvert' : ''}`}>
        <div className="cb-side-head">
          <div className="cb-brand">Bénédiction</div>
          <button className="cb-side-fermer" onClick={() => setMenuOuvert(false)} aria-label="Fermer le menu"><X size={20} /></button>
        </div>
        <nav>
          {NAV.filter((n) => n.id !== 'membres' || can('membres', 'ajouter')).map((n) => (
            <NavLink key={n.id} to={n.path} className={({ isActive }) => (isActive ? 'on' : '')} onClick={() => setMenuOuvert(false)}>
              <n.icone size={18} strokeWidth={2} aria-hidden="true" />{n.label}
            </NavLink>
          ))}
        </nav>
        <button className="cb-out" onClick={onDeconnexion}><LogOut size={18} aria-hidden="true" />Déconnexion</button>
      </aside>
      <div className="cb-main">
        <EnteteImpression page={nomPage} />
        <header className="cb-top">
          <div className="cb-top-gauche">
            <button className="cb-burger" onClick={() => setMenuOuvert(!menuOuvert)} aria-label="Menu navigation">
              {menuOuvert ? <X size={20} /> : <Menu size={20} />}
            </button>
            <div className="cb-top-titres">
              <strong className="cb-top-espace">Espace Collaborateur</strong>
              <span className="cb-top-page">{nomPage}</span>
            </div>
          </div>
          <button className="cb-moi" onClick={() => { navigate('/collaborateur/profil'); setMenuOuvert(false) }} title="Mon profil">
            <div className="cb-moi-info"><b>{moi.prenom} {moi.nom}</b><small>{moi.role}</small></div>
            {photoMoi ? (
              <img src={photoMoi} alt={`${moi.prenom} ${moi.nom}`} className="cb-avatar" style={{ objectFit: 'cover', padding: 0 }} />
            ) : (
              <span className="cb-avatar">{initiales(moi.prenom, moi.nom)}</span>
            )}
          </button>
        </header>
        {donnees.erreur && <p className="cb-err cb-bandeau" role="alert">{donnees.erreur} <button className="cb-lien" onClick={() => void donnees.recharger()}>Réessayer</button></p>}
        {donnees.chargement ? (
          <div className="cb-page"><Chargement label="Chargement de votre espace…" /></div>
        ) : (
          <Routes>
            <Route index element={<Navigate to="tableau-de-bord" replace />} />
            <Route path="tableau-de-bord" element={<TableauDeBord {...donnees} aller={aller} />} />
            <Route path="fideles" element={<ListeFideles {...donnees} ouvrirFiche={(id) => navigate(`/collaborateur/fideles/${encodeURIComponent(id)}`)} />} />
            <Route path="fideles/:id" element={<FicheFideleRoute {...donnees} />} />
            <Route path="dimes/*" element={<Dimes {...donnees} />} />
            <Route path="offrandes" element={<OffrandesC {...donnees} />} />
            <Route
              path="depenses"
              element={can('depenses', 'voir')
                ? <VueDepenses peutAjouter={can('depenses', 'ajouter')} peutModifier={can('depenses', 'modifier')} peutSupprimer={can('depenses', 'supprimer')} estPasteur={false} />
                : <div className="cb-page"><h1>Dépenses</h1><AccesRefuse quoi="aux dépenses" /></div>}
            />
            <Route
              path="budget"
              element={can('budgets', 'voir')
                ? <Budget peutAjouter={can('budgets', 'ajouter')} peutSupprimer={can('budgets', 'supprimer')} />
                : <div className="cb-page"><h1>Budget</h1><AccesRefuse quoi="aux budgets" /></div>}
            />
            <Route
              path="rapports/*"
              element={can('rapports', 'voir')
                ? <Rapports />
                : <div className="cb-page"><h1>Rapports</h1><AccesRefuse quoi="aux rapports" /></div>}
            />
            <Route path="membres" element={can('membres', 'ajouter') ? <AjoutMembre /> : <div className="cb-page"><h1>Membres</h1><AccesRefuse quoi="à l'ajout de membres" /></div>} />
            <Route path="profil" element={<Profil />} />
            <Route path="*" element={<PageIntrouvableCollab />} />
          </Routes>
        )}
      </div>
    </div>
  )
}
