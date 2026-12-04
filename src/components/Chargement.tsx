interface Props {
  label?: string
  compact?: boolean
}

/** Animation de chargement moderne (anneau animé + squelette chatoyant). */
export default function Chargement({ label = 'Chargement des données…', compact = false }: Props) {
  if (compact) {
    return (
      <div className="loader-inline" role="status" aria-live="polite">
        <span className="loader-ring" aria-hidden="true" />
        <span>{label}</span>
      </div>
    )
  }

  return (
    <div className="page loader-page" role="status" aria-live="polite">
      <div className="loader-head">
        <span className="loader-ring" aria-hidden="true" />
        <div className="loader-txt">
          <b>{label}</b>
          <small>Préparation de votre espace en cours</small>
        </div>
      </div>

      <div className="loader-kpis" aria-hidden="true">
        <div className="loader-skel loader-kpi" />
        <div className="loader-skel loader-kpi" />
        <div className="loader-skel loader-kpi" />
        <div className="loader-skel loader-kpi" />
      </div>

      <div className="card loader-table" aria-hidden="true">
        <div className="loader-skel loader-bar" />
        <div className="loader-skel loader-row" />
        <div className="loader-skel loader-row" />
        <div className="loader-skel loader-row" />
        <div className="loader-skel loader-row short" />
      </div>
    </div>
  )
}
