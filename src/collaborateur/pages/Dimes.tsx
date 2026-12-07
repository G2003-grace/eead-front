import { useState } from 'react'
import type { ReactNode } from 'react'
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import SaisieDimes from './SaisieDimes'
import RegistreMensuel from './RegistreMensuel'
import RegistreAnnuel from './RegistreAnnuel'
import OngletsDimes from './OngletsDimes'
import type { Onglet } from './OngletsDimes'
import { moisCourant } from '../registresApi'
import type { Dime, FideleC } from '../types'
import '../collab-suite.css'
import { can } from '../collabApi'
import { AccesRefuse } from '../Acces'

interface Props { fideles: FideleC[]; dimes: Dime[]; clotures: string[]; recharger: () => Promise<void> }

// Page « Dîmes » : saisie rapide, registre mensuel et registre annuel
export default function Dimes(props: Props) {
  const location = useLocation()
  const navigate = useNavigate()
  const [moisRegistre, setMoisRegistre] = useState(moisCourant)

  const onglet: Onglet = location.pathname.endsWith('/mensuel')
    ? 'mensuel'
    : location.pathname.endsWith('/annuel')
      ? 'annuel'
      : 'saisie'

  const onglets = <OngletsDimes actif={onglet} onChange={(o) => navigate(`/collaborateur/dimes/${o}`)} />

  const protegeRegistre = (element: ReactNode) =>
    can('dimes') ? element : <div className="cb-page">{onglets}<AccesRefuse quoi="aux registres des dîmes" /></div>

  return (
    <Routes>
      <Route index element={<Navigate to="saisie" replace />} />
      <Route path="saisie" element={<SaisieDimes {...props} onglets={onglets} />} />
      <Route
        path="mensuel"
        element={protegeRegistre(
          <RegistreMensuel {...props} mois={moisRegistre} onMoisChange={setMoisRegistre} onglets={onglets} />,
        )}
      />
      <Route
        path="annuel"
        element={protegeRegistre(
          <RegistreAnnuel
            {...props}
            onOuvrirMois={(m) => {
              setMoisRegistre(m)
              navigate('/collaborateur/dimes/mensuel')
            }}
            onglets={onglets}
          />,
        )}
      />
      <Route path="*" element={<Navigate to="saisie" replace />} />
    </Routes>
  )
}
