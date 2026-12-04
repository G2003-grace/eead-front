import { useState } from 'react'
import type { LucideIcon } from 'lucide-react'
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
import { initiales } from './util'
import EnteteImpression from '../components/EnteteImpression'
import Chargement from '../components/Chargement'
import { Gift, HandCoins, LayoutDashboard, LogOut, Menu, User, Users, Wallet, X } from 'lucide-react'

type Page = 'dashboard' | 'fideles' | 'dimes' | 'offrandes' | 'depenses' | 'profil'
// Menu identique pour tous les collaborateurs ; chaque écran applique ensuite les permissions accordées par le pasteur
const NAV: { id: Page; label: string; icone: LucideIcon }[] = [
  { id: 'dashboard', label: 'Tableau de bord', icone: LayoutDashboard },
  { id: 'fideles', label: 'Fidèles', icone: Users },
  { id: 'dimes', label: 'Dîmes', icone: HandCoins },
  { id: 'offrandes', label: 'Offrandes', icone: Gift },
  { id: 'depenses', label: 'Dépenses', icone: Wallet },
  { id: 'profil', label: 'Mon profil', icone: User },
]

export default function CollaborateurApp({ onDeconnexion }: { onDeconnexion: () => void }) {
  const donnees = useDonnees()
  const moi = collab()
  const items = NAV
  const [page, setPage] = useState<Page>('dashboard')
  const [fiche, setFiche] = useState<string | null>(null)
  const [menuOuvert, setMenuOuvert] = useState(false)
  const aller = (p: Page) => { setPage(p); setFiche(null); setMenuOuvert(false) }

  let contenu
  if (donnees.chargement) contenu = <div className="cb-page"><Chargement label="Chargement de votre espace…" /></div>
  else if (page === 'dashboard') contenu = <TableauDeBord {...donnees} aller={aller} />
  else if (page === 'fideles' && fiche !== null) contenu = <FicheFidele id={fiche} {...donnees} retour={() => setFiche(null)} />
  else if (page === 'fideles') contenu = <ListeFideles {...donnees} ouvrirFiche={setFiche} />
  else if (page === 'dimes') contenu = <Dimes {...donnees} />
  else if (page === 'offrandes') contenu = <OffrandesC {...donnees} />
  else if (page === 'depenses') contenu = can('depenses', 'voir')
    ? <VueDepenses peutAjouter={can('depenses', 'ajouter')} peutModifier={can('depenses', 'modifier')} estPasteur={false} />
    : <div className="cb-page"><h1>Dépenses</h1><AccesRefuse quoi="aux dépenses" /></div>
  else if (page === 'profil') contenu = <Profil />
  else contenu = <div className="cb-page"><h1>{NAV.find((n) => n.id === page)?.label}</h1><p className="cb-sub">Cet écran sera réalisé quand sa maquette sera disponible.</p></div>

  const nomPage = fiche !== null ? 'Fiche fidèle' : (NAV.find((n) => n.id === page)?.label ?? 'Tableau de bord')

  return (
    <div className="cb">
      {menuOuvert && <div className="cb-side-backdrop" onClick={() => setMenuOuvert(false)} aria-hidden="true" />}
      <aside className={`cb-side ${menuOuvert ? 'ouvert' : ''}`}>
        <div className="cb-side-head">
          <div className="cb-brand">EEAD La Bénédiction</div>
          <button className="cb-side-fermer" onClick={() => setMenuOuvert(false)} aria-label="Fermer le menu"><X size={20} /></button>
        </div>
        <nav>{items.map((n) => <button key={n.id} className={n.id === page ? 'on' : ''} onClick={() => aller(n.id)}><n.icone size={18} strokeWidth={2} aria-hidden="true" />{n.label}</button>)}</nav>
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
          <button className="cb-moi" onClick={() => aller('profil')} title="Mon profil">
            <div className="cb-moi-info"><b>{moi.prenom} {moi.nom}</b><small>{moi.role}</small></div>
            <span className="cb-avatar">{initiales(moi.prenom, moi.nom)}</span>
          </button>
        </header>
        {donnees.erreur && <p className="cb-err cb-bandeau" role="alert">{donnees.erreur} <button className="cb-lien" onClick={() => void donnees.recharger()}>Réessayer</button></p>}
        {contenu}
      </div>
    </div>
  )
}
