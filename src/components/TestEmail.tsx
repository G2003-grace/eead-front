import { useState } from 'react'
import { Mail } from 'lucide-react'
import { testerEmail } from '../lib/api'

/** Paramètres : vérifie que l'application arrive à envoyer des emails (compte Gmail du fichier .env). */
export default function TestEmail() {
  const [etat, setEtat] = useState<{ ok: boolean; message: string } | null>(null)
  const [envoi, setEnvoi] = useState(false)
  const tester = async () => { setEnvoi(true); setEtat(await testerEmail()); setEnvoi(false) }
  return (
    <div className="card test-email">
      <b className="avec-icone"><Mail size={18} aria-hidden="true" />Envoi d'emails</b>
      <p className="sub">Identifiants des collaborateurs et codes « Mot de passe oublié » sont envoyés par email.</p>
      <button className="ghost" onClick={() => void tester()} disabled={envoi}>{envoi ? 'Envoi…' : "Tester l'envoi d'email"}</button>
      {etat && <p className={etat.ok ? 'ok' : 'err'} role="status">{etat.message}</p>}
    </div>
  )
}
