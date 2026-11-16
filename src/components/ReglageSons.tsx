import { useState } from 'react'
import { setSonsActives, sonsActives, sonSucces } from '../lib/son'
import { Volume2 } from 'lucide-react'

/** Case « Sons de l'application » (réglage propre à cet appareil). */
export default function ReglageSons({ className }: { className?: string }) {
  const [actif, setActif] = useState(sonsActives())
  const changer = (v: boolean) => { setSonsActives(v); setActif(v); if (v) sonSucces() }
  return (
    <div className={`reglage-sons ${className ?? ''}`}>
      <label>
        <input type="checkbox" checked={actif} onChange={(e) => changer(e.target.checked)} />
        <Volume2 size={18} strokeWidth={2} aria-hidden="true" /><span>Sons de l'application</span>
      </label>
      <small>Un son confirme chaque enregistrement réussi ; un son grave signale une erreur. Réglage propre à cet appareil.</small>
    </div>
  )
}
