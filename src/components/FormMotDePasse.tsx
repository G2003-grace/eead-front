import { useState } from 'react'
import type { FormEvent } from 'react'
import { api } from '../lib/http'
import ChampMotDePasse from './ChampMotDePasse'

interface Props {
  /** Mot de passe actuel déjà connu (juste saisi à la connexion) : on ne le redemande pas */
  ancienConnu?: string
  /** Libellé du champ « actuel » (ex. « Mot de passe temporaire ») */
  libelleAncien?: string
  texteBouton?: string
  /** Classes du thème : écran de connexion (ac) ou espace collaborateur (cb) */
  theme: 'ac' | 'cb'
  onSucces: () => void
}

/** Formulaire de changement de mot de passe (PUT /auth/mot-de-passe), partagé par le premier choix et « Mon profil ». */
export default function FormMotDePasse({ ancienConnu, libelleAncien = 'Mot de passe actuel', texteBouton = 'Enregistrer', theme, onSucces }: Props) {
  const [ancien, setAncien] = useState('')
  const [nouveau, setNouveau] = useState('')
  const [confirm, setConfirm] = useState('')
  const [erreur, setErreur] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const champ = theme === 'cb' ? 'cb-champ' : undefined

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (nouveau.length < 8) return setErreur('Le nouveau mot de passe doit contenir au moins 8 caractères.')
    if (nouveau !== confirm) return setErreur('Les deux mots de passe ne sont pas identiques.')
    setEnvoi(true)
    try {
      await api('/auth/mot-de-passe', { method: 'PUT', body: { ancien: ancienConnu ?? ancien, nouveau } })
      setAncien(''); setNouveau(''); setConfirm(''); setErreur('')
      onSucces()
    } catch (err) {
      setErreur(err instanceof Error ? err.message : 'Modification impossible.')
    } finally {
      setEnvoi(false)
    }
  }
  const modif = (f: (v: string) => void) => (e: { target: { value: string } }) => { f(e.target.value); setErreur('') }

  return (
    <form onSubmit={(e) => void submit(e)} className={theme === 'cb' ? 'cb-mdp' : undefined}>
      {ancienConnu === undefined && (
        <label className={champ}>{libelleAncien}
          <ChampMotDePasse value={ancien} onChange={modif(setAncien)} required autoComplete="current-password" />
        </label>
      )}
      <label className={champ}>Nouveau mot de passe (8 caractères minimum)
        <ChampMotDePasse value={nouveau} onChange={modif(setNouveau)} required minLength={8} autoComplete="new-password" autoFocus={ancienConnu !== undefined} />
      </label>
      <label className={champ}>Confirmez le nouveau mot de passe
        <ChampMotDePasse value={confirm} onChange={modif(setConfirm)} required autoComplete="new-password" />
      </label>
      {erreur && <p className={theme === 'cb' ? 'cb-err' : 'ac-err'} role="alert">{erreur}</p>}
      <button className={theme === 'cb' ? 'cb-btn' : 'ac-btn'} type="submit" disabled={envoi}>{envoi ? 'Enregistrement…' : texteBouton}</button>
    </form>
  )
}
