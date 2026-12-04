import { useEffect, useRef, useState } from 'react'
import { ChevronDown, Download, FileSpreadsheet, FileText, Printer } from 'lucide-react'

interface Props {
  label?: string
  chargement?: boolean
  onPdf?: () => void | Promise<void>
  onExcel?: () => void | Promise<void>
  onImprimer?: () => void
}

/** Bouton « EXPORTER » avec menu déroulant (PDF, Excel .xlsx et Impression). */
export default function BoutonExporter({ label = 'EXPORTER', chargement = false, onPdf, onExcel, onImprimer }: Props) {
  const [ouvert, setOuvert] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOuvert(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOuvert(false)
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [])

  const lancer = (fn?: () => void | Promise<void>) => {
    setOuvert(false)
    if (fn) void fn()
  }

  return (
    <div className="export-wrap" ref={ref}>
      <button
        type="button"
        className="ghost avec-icone"
        disabled={chargement}
        onClick={() => setOuvert((o) => !o)}
        aria-expanded={ouvert}
        aria-haspopup="menu"
      >
        <Download size={16} aria-hidden="true" />
        <span>{chargement ? 'EXPORT...' : label}</span>
        <ChevronDown size={15} className={ouvert ? 'rot' : ''} aria-hidden="true" />
      </button>
      {ouvert && (
        <div className="export-menu" role="menu" aria-label="Format d'exportation">
          {onPdf && (
            <button type="button" role="menuitem" onClick={() => lancer(onPdf)}>
              <FileText size={16} aria-hidden="true" />
              <span>Exporter en PDF</span>
            </button>
          )}
          {onExcel && (
            <button type="button" role="menuitem" onClick={() => lancer(onExcel)}>
              <FileSpreadsheet size={16} aria-hidden="true" />
              <span>Exporter en Excel</span>
            </button>
          )}
          {onImprimer && (
            <button type="button" role="menuitem" onClick={() => lancer(onImprimer)}>
              <Printer size={16} aria-hidden="true" />
              <span>Imprimer</span>
            </button>
          )}
        </div>
      )}
    </div>
  )
}
