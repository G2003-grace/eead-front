import { BookOpen, Download, FileText } from 'lucide-react'

const URL_GUIDE = '/guide-utilisation.pdf'

/** Carte « Besoin d'assistance ? » donnant accès au manuel d'utilisation complet en PDF. */
export default function CarteAssistance({ theme = 'admin' }: { theme?: 'admin' | 'cb' }) {
  const estCb = theme === 'cb'
  const classeCarte = estCb ? 'cb-card cb-aide' : 'card aide'
  const classeVoir = estCb ? 'cb-btn avec-icone' : 'btn avec-icone'
  const classeTelecharger = estCb ? 'cb-btn clair avec-icone' : 'ghost avec-icone'

  return (
    <div className={classeCarte}>
      <b className="avec-icone">
        <BookOpen size={17} aria-hidden="true" />
        <span>Besoin d'assistance ?</span>
      </b>
      <p>
        Consultez le manuel d'utilisation complet du système ou contactez le support technique pour toute modification majeure de structure.
      </p>
      <div className="aide-actions">
        <a className={classeVoir} href={URL_GUIDE} target="_blank" rel="noopener noreferrer">
          <FileText size={15} aria-hidden="true" />
          <span>Consulter le guide (PDF)</span>
        </a>
        <a className={classeTelecharger} href={URL_GUIDE} download="Guide-utilisation-EEAD.pdf">
          <Download size={15} aria-hidden="true" />
          <span>Télécharger</span>
        </a>
      </div>
    </div>
  )
}
