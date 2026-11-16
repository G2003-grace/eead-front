import { useState } from 'react'
import type { InputHTMLAttributes } from 'react'

/** Champ mot de passe avec un œil pour afficher / masquer ce qui est tapé. */
export default function ChampMotDePasse(props: Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>) {
  const [voir, setVoir] = useState(false)
  return (
    <span className="mdp-champ">
      <input {...props} type={voir ? 'text' : 'password'} />
      <button type="button" className="mdp-oeil" onClick={() => setVoir((v) => !v)}
        aria-label={voir ? 'Masquer le mot de passe' : 'Afficher le mot de passe'} title={voir ? 'Masquer' : 'Afficher'} aria-pressed={voir}>
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
          <circle cx="12" cy="12" r="3" />
          {voir && <line x1="3" y1="3" x2="21" y2="21" />}
        </svg>
      </button>
    </span>
  )
}
