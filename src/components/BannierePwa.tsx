import { useEffect, useState } from 'react'
import { Download, X } from 'lucide-react'

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

const CLE_MASQUEE = 'eead.pwa.masquee'

const dejaInstallee = (): boolean =>
  typeof window !== 'undefined' &&
  (window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true)

/** Bannière discrète proposant d'installer l'application sur l'appareil (PWA). */
export default function BannierePwa() {
  const [evenement, setEvenement] = useState<BeforeInstallPromptEvent | null>(null)
  const [masquee, setMasquee] = useState(() => {
    try {
      return sessionStorage.getItem(CLE_MASQUEE) === '1'
    } catch {
      return false
    }
  })

  useEffect(() => {
    if (dejaInstallee()) return

    const onPrompt = (e: Event) => {
      e.preventDefault()
      setEvenement(e as BeforeInstallPromptEvent)
    }
    const onInstalled = () => {
      setEvenement(null)
    }

    window.addEventListener('beforeinstallprompt', onPrompt)
    window.addEventListener('appinstalled', onInstalled)
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])

  if (!evenement || masquee) return null

  const installer = async () => {
    try {
      await evenement.prompt()
      const choix = await evenement.userChoice
      if (choix.outcome === 'accepted') setEvenement(null)
    } catch {
      setEvenement(null)
    }
  }

  const fermer = () => {
    setMasquee(true)
    try {
      sessionStorage.setItem(CLE_MASQUEE, '1')
    } catch {
      /* stockage session indisponible */
    }
  }

  return (
    <div className="pwa-ban no-print" role="region" aria-label="Installation de l'application">
      <div className="pwa-ban-txt">
        <b>Installer EEAD Finances</b>
        <small>Accédez directement à l'application depuis votre écran d'accueil.</small>
      </div>
      <div className="pwa-ban-acts">
        <button type="button" className="btn pwa-btn" onClick={() => void installer()}>
          <Download size={15} aria-hidden="true" />
          <span>Installer</span>
        </button>
        <button type="button" className="pwa-close" onClick={fermer} aria-label="Plus tard" title="Plus tard">
          <X size={16} aria-hidden="true" />
        </button>
      </div>
    </div>
  )
}
