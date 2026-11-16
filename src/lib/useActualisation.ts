import { useEffect, useRef } from 'react'
import { EVT_DONNEES_MODIFIEES } from './http'

/**
 * Recharge les données automatiquement :
 * dès qu'une opération est enregistrée / modifiée / supprimée, toutes les 30 s, et au retour sur l'onglet.
 */
export function useActualisation(recharger: () => void, intervalleMs = 30000): void {
  const ref = useRef(recharger)
  useEffect(() => { ref.current = recharger })
  useEffect(() => {
    const go = () => ref.current()
    const visible = () => { if (document.visibilityState === 'visible') go() }
    window.addEventListener(EVT_DONNEES_MODIFIEES, go)
    document.addEventListener('visibilitychange', visible)
    const t = setInterval(() => { if (document.visibilityState === 'visible') go() }, intervalleMs)
    return () => { window.removeEventListener(EVT_DONNEES_MODIFIEES, go); document.removeEventListener('visibilitychange', visible); clearInterval(t) }
  }, [intervalleMs])
}
