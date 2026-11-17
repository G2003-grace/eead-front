import { useState } from 'react'
import type { FormEvent } from 'react'
import { api } from '../lib/http'
import ChampMotDePasse from './ChampMotDePasse'

interface Props {
  emailInitial: string
  /** Retour à l'écran de connexion (avec un message de réussite si le mot de passe a été changé) */
  onRetour: (message?: string, email?: string) => void
}

/** « Mot de passe oublié ? » : 1) email → code à 6 chiffres reçu par email ; 2) code + nouveau mot de passe. */
export default function MotDePasseOublie({ emailInitial, onRetour }: Props) {
  const [etape, setEtape] = useState<1 | 2>(1)
  const [email, setEmail] = useState(emailInitial)
  const [code, setCode] = useState('')
  const [nouveau, setNouveau] = useState('')
  const [confirm, setConfirm] = useState('')
  const [info, setInfo] = useState('')
  const [erreur, setErreur] = useState('')
  const [envoi, setEnvoi] = useState(false)

  const demander = async (e?: FormEvent) => {
    e?.preventDefault()
    setEnvoi(true); setErreur('')
    try {
      const r = await api<{ message: string }>('/auth/mot-de-passe-oublie', { method: 'POST', body: { email: email.trim() } })
      setInfo(r.message); setEtape(2)
    } catch (err) { setErreur(err instanceof Error ? err.message : "Impossible d'envoyer le code.") } finally { setEnvoi(false) }
  }

  const valider = async (e: FormEvent) => {
    e.preventDefault()
    if (!/^\d{6}$/.test(code)) return setErreur('Le code contient 6 chiffres.')
    if (nouveau.length < 8) return setErreur('Le nouveau mot de passe doit contenir au moins 8 caractères.')
    if (nouveau !== confirm) return setErreur('Les deux mots de passe ne sont pas identiques.')
    setEnvoi(true); setErreur('')
    try {
      const r = await api<{ message: string }>('/auth/reinitialiser-mot-de-passe', { method: 'POST', body: { email: email.trim(), code, nouveau } })
      onRetour(r.message, email.trim())
    } catch (err) { setErreur(err instanceof Error ? err.message : 'Échec du changement de mot de passe.') } finally { setEnvoi(false) }
  }

  return (
    <div className="ac">
      <main className="ac-carte">
        <h1>Mot de passe oublié</h1>
        {etape === 1 ? (
          <>
            <p className="ac-sub">Saisissez l'email de votre compte : vous recevrez un code à 6 chiffres pour choisir un nouveau mot de passe.</p>
            <form onSubmit={(e) => void demander(e)}>
              <label>Adresse email
                <input type="email" value={email} onChange={(e) => { setEmail(e.target.value); setErreur('') }} required autoFocus />
              </label>
              {erreur && <p className="ac-err" role="alert">{erreur}</p>}
              <button className="ac-btn" type="submit" disabled={envoi}>{envoi ? 'Envoi…' : 'Recevoir le code'}</button>
            </form>
          </>
        ) : (
          <>
            <p className="ac-sub">{info} Pensez à regarder dans les spams.</p>
            <form onSubmit={(e) => void valider(e)}>
              <label>Code reçu par email
                <input inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} placeholder="123456" className="ac-code"
                  onChange={(e) => { setCode(e.target.value.replace(/\D/g, '')); setErreur('') }} required autoFocus />
              </label>
              <label>Nouveau mot de passe (8 caractères minimum)
                <ChampMotDePasse value={nouveau} autoComplete="new-password" onChange={(e) => { setNouveau(e.target.value); setErreur('') }} required minLength={8} />
              </label>
              <label>Confirmez le nouveau mot de passe
                <ChampMotDePasse value={confirm} autoComplete="new-password" onChange={(e) => { setConfirm(e.target.value); setErreur('') }} required />
              </label>
              {erreur && <p className="ac-err" role="alert">{erreur}</p>}
              <button className="ac-btn" type="submit" disabled={envoi}>{envoi ? 'Enregistrement…' : 'Changer mon mot de passe'}</button>
            </form>
            <button type="button" className="ac-lien" disabled={envoi} onClick={() => void demander()}>Je n'ai rien reçu : renvoyer un code</button>
          </>
        )}
        <button type="button" className="ac-lien" onClick={() => onRetour()}>← Retour à la connexion</button>
      </main>
    </div>
  )
}
