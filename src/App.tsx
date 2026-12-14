import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { Link, NavLink, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { tout } from './lib/http'
import type { LucideIcon } from 'lucide-react'
import { useAuth } from './lib/auth'
import type { Module } from './lib/types'
import Fideles from './pages/Fideles'
import Membres from './pages/Membres'
import Collaborateurs from './pages/Collaborateurs'
import Dashboard from './pages/Dashboard'
import Dimes from './pages/Dimes'
import Parametres from './pages/Parametres'
import Offrandes from './pages/Offrandes'
import Depenses from './pages/Depenses'
import Budget from './pages/Budget'
import Rapports from './pages/Rapports'
import Journal from './pages/Journal'
import EnteteImpression from './components/EnteteImpression'
import { ChartLine, Contact, Gift, HandCoins, History, LayoutDashboard, LogOut, Menu, Settings, UserCog, Users, Wallet, X } from 'lucide-react'

interface NavItem {
  id: string
  path: string
  label: string
  icone: LucideIcon
  modules?: Module[]
  adminOnly?: boolean
}

const NAV: NavItem[] = [
  { id: 'tableau', path: '/admin/tableau-de-bord', label: 'Tableau de bord', icone: LayoutDashboard },
  { id: 'dimes', path: '/admin/dimes', label: 'Dîmes', icone: HandCoins, modules: ['dimes'] },
  { id: 'offrandes', path: '/admin/offrandes', label: 'Offrandes et dons', icone: Gift, modules: ['offrandes', 'dons'] },
  { id: 'depenses', path: '/admin/depenses', label: 'Dépenses', icone: Wallet, modules: ['depenses'] },
  { id: 'budget', path: '/admin/budget', label: 'Budget', icone: Wallet, modules: ['budgets'] },
  { id: 'fideles', path: '/admin/fideles', label: 'Fidèles', icone: Users, modules: ['fideles'] },
  // Base des membres : réservée au pasteur (séparée des fidèles)
  { id: 'membres', path: '/admin/membres', label: 'Membres', icone: Contact, adminOnly: true },
  { id: 'collaborateurs', path: '/admin/collaborateurs', label: 'Collaborateurs', icone: UserCog, adminOnly: true },
  { id: 'rapports', path: '/admin/rapports', label: 'Rapports', icone: ChartLine, modules: ['rapports'] },
  { id: 'journal', path: '/admin/journal', label: "Journal d'activité", icone: History, adminOnly: true },
  { id: 'parametres', path: '/admin/parametres', label: 'Paramètres', icone: Settings, adminOnly: true },
]

function GardeAdmin({ item, children }: { item: NavItem; children: ReactNode }) {
  const { isPasteur, can } = useAuth()
  const autorise = item.adminOnly ? isPasteur : item.modules ? item.modules.some((m) => can(m, 'voir')) : true
  if (!autorise) {
    return (
      <div className="page">
        <div className="card">
          <h1>Accès refusé</h1>
          <p className="sub">Vous n'avez pas les permissions nécessaires pour accéder à « {item.label} ».</p>
          <p style={{ marginTop: 16 }}>
            <Link className="btn" style={{ display: 'inline-block', textDecoration: 'none' }} to="/admin/tableau-de-bord">
              Retour au tableau de bord
            </Link>
          </p>
        </div>
      </div>
    )
  }
  return <>{children}</>
}

function PageIntrouvableAdmin() {
  return (
    <div className="page">
      <div className="card">
        <h1>Page introuvable</h1>
        <p className="sub">L'adresse demandée n'existe pas dans l'espace administrateur.</p>
        <p style={{ marginTop: 16 }}>
          <Link className="btn" style={{ display: 'inline-block', textDecoration: 'none' }} to="/admin/tableau-de-bord">
            Retour au tableau de bord
          </Link>
        </p>
      </div>
    </div>
  )
}

export default function App() {
  const { profil, isPasteur, can, signOut } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [menuOuvert, setMenuOuvert] = useState(false)

  useEffect(() => {
    if (!profil) return
    void tout('/fideles').catch(() => undefined)
    void tout('/offrandes').catch(() => undefined)
  }, [profil])

  const items = NAV.filter((n) => (n.adminOnly ? isPasteur : n.modules ? n.modules.some((m) => can(m, 'voir')) : true))
  const current = NAV.find((n) => location.pathname === n.path || location.pathname.startsWith(`${n.path}/`))
  const currentLabel = current?.label ?? 'Page introuvable'

  useEffect(() => {
    document.title = `${currentLabel} — Bénédiction`
  }, [currentLabel])

  if (!profil) return null // la connexion se fait dans Racine

  const navParId = (id: string): NavItem => NAV.find((n) => n.id === id)!

  return (
    <div className="shell">
      {menuOuvert && <div className="side-backdrop" onClick={() => setMenuOuvert(false)} aria-hidden="true" />}
      <aside className={`side ${menuOuvert ? 'ouvert' : ''}`}>
        <div className="side-head">
          <div className="brand">Bénédiction</div>
          <button className="side-fermer" onClick={() => setMenuOuvert(false)} aria-label="Fermer le menu"><X size={20} /></button>
        </div>
        <nav>
          {items.map((n) => (
            <NavLink key={n.id} to={n.path} className={({ isActive }) => (isActive ? 'nav on' : 'nav')} onClick={() => setMenuOuvert(false)}>
              <n.icone size={18} strokeWidth={2} aria-hidden="true" />{n.label}
            </NavLink>
          ))}
        </nav>
      </aside>
      <div className="main">
        <EnteteImpression page={currentLabel} />
        <header className="top">
          <div className="top-gauche">
            <button className="burger-btn" onClick={() => setMenuOuvert(!menuOuvert)} aria-label="Menu navigation">
              {menuOuvert ? <X size={20} /> : <Menu size={20} />}
            </button>
            <div className="top-titres">
              <strong className="top-espace">{isPasteur ? 'Espace Pasteur' : 'Espace Collaborateur'}</strong>
              <span className="top-page">{currentLabel}</span>
            </div>
          </div>
          <button className="ghost avec-icone deconnexion-btn" onClick={signOut}><LogOut size={16} aria-hidden="true" /><span>Se déconnecter</span></button>
        </header>
        <Routes>
          <Route index element={<Navigate to="tableau-de-bord" replace />} />
          <Route path="tableau-de-bord" element={<GardeAdmin item={navParId('tableau')}><Dashboard onVoirJournal={isPasteur ? () => navigate('/admin/journal') : undefined} /></GardeAdmin>} />
          <Route path="dimes" element={<GardeAdmin item={navParId('dimes')}><Dimes /></GardeAdmin>} />
          <Route path="offrandes" element={<GardeAdmin item={navParId('offrandes')}><Offrandes /></GardeAdmin>} />
          <Route path="depenses" element={<GardeAdmin item={navParId('depenses')}><Depenses /></GardeAdmin>} />
          <Route path="budget" element={<GardeAdmin item={navParId('budget')}><Budget /></GardeAdmin>} />
          <Route path="fideles" element={<GardeAdmin item={navParId('fideles')}><Fideles /></GardeAdmin>} />
          <Route path="membres" element={<GardeAdmin item={navParId('membres')}><Membres /></GardeAdmin>} />
          <Route path="collaborateurs" element={<GardeAdmin item={navParId('collaborateurs')}><Collaborateurs /></GardeAdmin>} />
          <Route path="rapports/*" element={<GardeAdmin item={navParId('rapports')}><Rapports /></GardeAdmin>} />
          <Route path="journal" element={<GardeAdmin item={navParId('journal')}><Journal /></GardeAdmin>} />
          <Route path="parametres" element={<GardeAdmin item={navParId('parametres')}><Parametres /></GardeAdmin>} />
          <Route path="*" element={<PageIntrouvableAdmin />} />
        </Routes>
      </div>
    </div>
  )
}
