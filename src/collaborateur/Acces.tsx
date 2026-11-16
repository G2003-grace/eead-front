import type { ReactNode } from 'react'
import { Lock } from 'lucide-react'

export const NON_AUTORISE = 'Action non autorisée. Demandez au pasteur.'

/** Bouton toujours visible ; grisé avec un cadenas quand le pasteur n'a pas accordé l'action. */
export function BoutonAutorise({ autorise, onClick, className = 'cb-btn', children, label }: {
  autorise: boolean; onClick: () => void; className?: string; children: ReactNode; label?: string
}) {
  return (
    <button type="button" className={autorise ? className : `${className} cb-verrou`} disabled={!autorise}
      onClick={autorise ? onClick : undefined} title={autorise ? undefined : NON_AUTORISE}
      aria-label={label} aria-disabled={!autorise}>
      {!autorise && <Lock size={14} aria-hidden="true" className="cb-cadenas-mini" />}{children}
    </button>
  )
}

/** Bloc affiché à la place d'un contenu que le collaborateur n'a pas le droit de consulter. */
export function AccesRefuse({ quoi, compact = false }: { quoi: string; compact?: boolean }) {
  return (
    <div className={compact ? 'cb-card cb-refuse compact' : 'cb-card cb-refuse'} role="note">
      <span className="cb-cadenas" aria-hidden><Lock size={22} /></span>
      <div><b>Vous n'avez pas accès {quoi}.</b><p className="cb-sub">Demandez au pasteur de vous accorder cette permission.</p></div>
    </div>
  )
}
