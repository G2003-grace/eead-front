import { useEffect, useState } from 'react'
import type { ComponentType } from 'react'
import { tout } from './lib/http'
import type { LucideIcon } from 'lucide-react'
import { useAuth } from './lib/auth'
import type { Module } from './lib/types'
import Fideles from './pages/Fideles'
import Collaborateurs from './pages/Collaborateurs'
import Dashboard from './pages/Dashboard'
import Dimes from './pages/Dimes'
import Parametres from './pages/Parametres'
import Offrandes from './pages/Offrandes'
import Depenses from './pages/Depenses'
import Rapports from './pages/Rapports'
import Journal from './pages/Journal'
import EnteteImpression from './components/EnteteImpression'
import { ChartLine, Gift, HandCoins, History, LayoutDashboard, LogOut, Menu, Settings, UserCog, Users, Wallet, X } from 'lucide-react'

interface NavItem { id: string; label: string; icone: LucideIcon; modules?: Module[]; adminOnly?: boolean }

const NAV: NavItem[] = [
  { id: 'tableau', label: 'Tableau de bord', icone: LayoutDashboard },
  { id: 'dimes', label: 'Dîmes', icone: HandCoins, modules: ['dimes'] },
  { id: 'offrandes', label: 'Offrandes et dons', icone: Gift, modules: ['offrandes', 'dons'] },
  { id: 'depenses', label: 'Dépenses', icone: Wallet, modules: ['depenses'] },
  { id: 'fideles', label: 'Fidèles', icone: Users, modules: ['fideles'] },
  { id: 'collaborateurs', label: 'Collaborateurs', icone: UserCog, adminOnly: true },
  { id: 'rapports', label: 'Rapports', icone: ChartLine, modules: ['rapports'] },
  { id: 'journal', label: "Journal d'activité", icone: History, adminOnly: true },
  { id: 'parametres', label: 'Paramètres', icone: Settings, adminOnly: true },
]

const PAGES: Record<string, ComponentType> = { tableau: Dashboard, dimes: Dimes, offrandes: Offrandes, depenses: Depenses, rapports: Rapports, journal: Journal, fideles: Fideles, collaborateurs: Collaborateurs, parametres: Parametres }

function ARealiser({ titre }: { titre: string }) {
  return (
    <div className="page">
      <h1>{titre}</h1>
      <p className="sub">Cet écran sera réalisé à l'étape suivante, d'après le cahier des charges v2.0.</p>
    </div>
  )
}

export default function App() {
  const { profil, isPasteur, can, signOut } = useAuth()
  const [page, setPage] = useState('tableau')
  const [menuOuvert, setMenuOuvert] = useState(false)

  useEffect(() => {
    if (!profil) return
    void tout('/fideles').catch(() => undefined)
    void tout('/offrandes').catch(() => undefined)
  }, [profil])

  if (!profil) return null // la connexion se fait dans Racine

  const items = NAV.filter((n) => (n.adminOnly ? isPasteur : n.modules ? n.modules.some((m) => can(m, 'voir')) : true))
  const current = items.find((n) => n.id === page) ?? items[0]
  const Page = PAGES[current.id]

  return (
    <div className="shell">
      {menuOuvert && <div className="side-backdrop" onClick={() => setMenuOuvert(false)} aria-hidden="true" />}
      <aside className={`side ${menuOuvert ? 'ouvert' : ''}`}>
        <div className="side-head">
          <div className="brand">EEAD La Bénédiction</div>
          <button className="side-fermer" onClick={() => setMenuOuvert(false)} aria-label="Fermer le menu"><X size={20} /></button>
        </div>
        <nav>
          {items.map((n) => (
            <button key={n.id} className={n.id === current.id ? 'nav on' : 'nav'} onClick={() => { setPage(n.id); setMenuOuvert(false) }}>
              <n.icone size={18} strokeWidth={2} aria-hidden="true" />{n.label}
            </button>
          ))}
        </nav>
      </aside>
      <div className="main">
        <EnteteImpression page={current.label} />
        <header className="top">
          <div className="top-gauche">
            <button className="burger-btn" onClick={() => setMenuOuvert(!menuOuvert)} aria-label="Menu navigation">
              {menuOuvert ? <X size={20} /> : <Menu size={20} />}
            </button>
            <div className="top-titres">
              <strong className="top-espace">{isPasteur ? 'Espace Pasteur' : 'Espace Collaborateur'}</strong>
              <span className="top-page">{current.label}</span>
            </div>
          </div>
          <button className="ghost avec-icone deconnexion-btn" onClick={signOut}><LogOut size={16} aria-hidden="true" /><span>Se déconnecter</span></button>
        </header>
        {current.id === 'tableau'
          ? <Dashboard onVoirJournal={isPasteur ? () => setPage('journal') : undefined} />
          : Page ? <Page /> : <ARealiser titre={current.label} />}
      </div>
    </div>
  )
}
