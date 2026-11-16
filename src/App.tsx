import { useState } from 'react'
import type { ComponentType } from 'react'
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
import { ChartLine, Gift, HandCoins, History, LayoutDashboard, LogOut, Settings, UserCog, Users, Wallet } from 'lucide-react'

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

  if (!profil) return null // la connexion se fait dans Racine

  const items = NAV.filter((n) => (n.adminOnly ? isPasteur : n.modules ? n.modules.some((m) => can(m, 'voir')) : true))
  const current = items.find((n) => n.id === page) ?? items[0]
  const Page = PAGES[current.id]

  return (
    <div className="shell">
      <aside className="side">
        <div className="brand">EEAD La Bénédiction</div>
        <nav>
          {items.map((n) => (
            <button key={n.id} className={n.id === current.id ? 'nav on' : 'nav'} onClick={() => setPage(n.id)}>
              <n.icone size={18} strokeWidth={2} aria-hidden="true" />{n.label}
            </button>
          ))}
        </nav>
      </aside>
      <div className="main">
        <header className="top">
          <strong>{isPasteur ? 'Espace Pasteur' : 'Espace Collaborateur'}</strong>
          <button className="ghost avec-icone" onClick={signOut}><LogOut size={16} aria-hidden="true" />Se déconnecter</button>
        </header>
        {Page ? <Page /> : <ARealiser titre={current.label} />}
      </div>
    </div>
  )
}
