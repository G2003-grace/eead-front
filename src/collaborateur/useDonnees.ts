import { useCallback, useEffect, useState } from 'react'
import { can, getClotures, getDimes, getFideles, getOffrandes } from './collabApi'
import type { Dime, FideleC, OffrandeC } from './types'

interface Donnees { fideles: FideleC[]; dimes: Dime[]; offrandes: OffrandeC[]; clotures: string[] }
const VIDE: Donnees = { fideles: [], dimes: [], offrandes: [], clotures: [] }

/** Charge depuis l'API uniquement ce que le collaborateur a le droit de voir. */
export function useDonnees() {
  const [d, setD] = useState<Donnees>(VIDE)
  const [chargement, setChargement] = useState(true)
  const [erreur, setErreur] = useState('')
  const recharger = useCallback(async () => {
    try {
      const voitDimes = can('dimes') || can('dimes', 'ajouter')
      const [fideles, dimes, offrandes, clotures] = await Promise.all([
        can('fideles') || voitDimes ? getFideles() : Promise.resolve([]),
        can('dimes') ? getDimes() : Promise.resolve([]),
        can('offrandes') ? getOffrandes() : Promise.resolve([]),
        voitDimes ? getClotures() : Promise.resolve([]),
      ])
      setD({ fideles, dimes, offrandes, clotures })
      setErreur('')
    } catch (e) {
      setErreur(e instanceof Error ? e.message : 'Chargement impossible.')
    } finally {
      setChargement(false)
    }
  }, [])
  // Chargement lancé juste après l'affichage (et annulé si le composant disparaît entre-temps)
  useEffect(() => { const t = setTimeout(() => { void recharger() }, 0); return () => clearTimeout(t) }, [recharger])
  return { ...d, recharger, chargement, erreur }
}
