import { useState } from 'react'
import SaisieDimes from './SaisieDimes'
import RegistreMensuel from './RegistreMensuel'
import RegistreAnnuel from './RegistreAnnuel'
import OngletsDimes from './OngletsDimes'
import type { Onglet } from './OngletsDimes'
import type { Dime, FideleC } from '../types'
import '../collab-suite.css'
import { can } from '../collabApi'
import { AccesRefuse } from '../Acces'

interface Props { fideles: FideleC[]; dimes: Dime[]; clotures: string[]; recharger: () => Promise<void> }

// Page « Dîmes » : saisie rapide, registre mensuel et registre annuel
export default function Dimes(props: Props) {
  const [onglet, setOnglet] = useState<Onglet>('saisie')
  const onglets = <OngletsDimes actif={onglet} onChange={setOnglet} />
  if (onglet !== 'saisie' && !can('dimes')) return <div className="cb-page">{onglets}<AccesRefuse quoi="aux registres des dîmes" /></div>
  if (onglet === 'mensuel') return <RegistreMensuel {...props} onglets={onglets} />
  if (onglet === 'annuel') return <RegistreAnnuel {...props} onglets={onglets} />
  return <SaisieDimes {...props} onglets={onglets} />
}
