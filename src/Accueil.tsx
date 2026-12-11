import { useEffect, useState } from 'react'
import { api } from './lib/http'
import { ChartSpline, ClipboardList, ShieldCheck } from 'lucide-react'

interface Eglise { nom: string; adresse: string; telephone: string; email: string }

// Nom officiel affiché sur l'accueil
const NOM_COMPLET = 'Église Évangélique des Assemblées de Dieu — Temple « La Bénédiction » d\'Akassato'

const CARTES = [
  { icone: ShieldCheck, titre: 'En toute sécurité', texte: 'Les données de finances sont enregistrées avec soin et protégées par un accès personnel.' },
  { icone: ChartSpline, titre: 'Des rapports clairs', texte: 'Le pasteur suit chaque dimanche, chaque mois et chaque année en un coup d\'œil.' },
  { icone: ClipboardList, titre: 'Tout est tracé', texte: 'Chaque opération garde son auteur, sa date et son heure, en toute transparence.' },
]

/** Page d'accueil publique : message de bienvenue et accès à la connexion. */
export default function Accueil({ onConnexion }: { onConnexion: () => void }) {
  const [eglise, setEglise] = useState<Eglise>({ nom: 'EEAD La Bénédiction', adresse: '', telephone: '', email: '' })
  const [logo, setLogo] = useState(true) // public/eead-logo.png s'affiche dès qu'il est déposé
  useEffect(() => { void api<Eglise>('/eglise').then((e) => setEglise((x) => ({ ...x, ...e }))).catch(() => undefined) }, [])

  return (
    <div className="acc">
      <header className="acc-hero">
        <div className="acc-logo">
          {logo
            ? <img src="/eead-logo.png" alt="Logo des Assemblées de Dieu" onError={() => setLogo(false)} />
            : <svg viewBox="0 0 48 48" width="44" height="44" aria-label="Logo de l'église" role="img"><path d="M24 6v36M12 18h24" stroke="currentColor" strokeWidth="5" strokeLinecap="round" /></svg>}
        </div>
        <p className="acc-sur">Église Évangélique des Assemblées de Dieu</p>
        <h1>Temple « La Bénédiction » d'Akassato</h1>
        <p className="acc-msg">Bienvenue dans l'espace de gestion des ressources de l'église.</p>
        <blockquote className="acc-verset">
          « Apportez à la maison du trésor toutes les dîmes, afin qu'il y ait de la nourriture dans ma maison ; mettez-moi de la sorte à l'épreuve, dit l'Éternel des armées. Et vous verrez si je n'ouvre pas pour vous les écluses des cieux, si je ne répands pas sur vous la bénédiction en abondance. »
          <cite>Malachie 3:10 (Louis Segond)</cite>
        </blockquote>
        <button className="acc-btn" onClick={onConnexion}>Se connecter</button>
      </header>

      <section className="acc-cartes">
        {CARTES.map((c) => (
          <article key={c.titre} className="acc-carte">
            <span className="acc-ico" aria-hidden="true"><c.icone size={26} strokeWidth={2} /></span>
            <h2>{c.titre}</h2>
            <p>{c.texte}</p>
          </article>
        ))}
      </section>

      <footer className="acc-pied">
        <b>{NOM_COMPLET}</b>
        {[eglise.adresse, eglise.telephone, eglise.email].filter(Boolean).map((x) => <span key={x}>{x}</span>)}
        <small>Que la paix et la grâce du Seigneur soient avec vous.</small>
      </footer>
    </div>
  )
}
