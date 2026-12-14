import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { addCollaborateur, updateCollaborateur } from '../lib/api'
import { MODELES } from '../lib/demo'
import type { Collaborateur, NouveauCollaborateur } from '../lib/types'

interface Props {
  collaborateurAModifier?: Collaborateur
  onClose: () => void
  onSaved: (c: Collaborateur) => void
}

type Erreurs = Partial<Record<keyof NouveauCollaborateur | 'general', string>>

const vide: NouveauCollaborateur = { nom: '', prenom: '', email: '', role: '', telephone: '' }

export default function CollaborateurForm({ collaborateurAModifier, onClose, onSaved }: Props) {
  const estEdition = !!collaborateurAModifier
  const [v, setV] = useState<NouveauCollaborateur>(
    collaborateurAModifier
      ? {
          nom: collaborateurAModifier.nom,
          prenom: collaborateurAModifier.prenom,
          email: collaborateurAModifier.email,
          role: collaborateurAModifier.role,
          telephone: collaborateurAModifier.telephone ?? '',
        }
      : vide,
  )
  const [err, setErr] = useState<Erreurs>({})
  const [envoi, setEnvoi] = useState(false)

  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [onClose])

  const maj = (k: keyof NouveauCollaborateur, val: string) => {
    setV({ ...v, [k]: val })
    setErr({ ...err, [k]: undefined, general: undefined })
  }

  const valider = (): Erreurs => {
    const e: Erreurs = {}
    if (!v.nom.trim()) e.nom = 'Le nom est obligatoire.'
    if (!v.prenom.trim()) e.prenom = 'Le prénom est obligatoire.'
    if (!v.email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email)) e.email = 'Email invalide.'
    if (!v.role) e.role = 'Sélectionnez un rôle.'
    return e
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (envoi) return
    const erreurs = valider()
    if (Object.keys(erreurs).length) return setErr(erreurs)
    setEnvoi(true)
    const payload: NouveauCollaborateur = {
      nom: v.nom.trim().toUpperCase(),
      prenom: v.prenom.trim(),
      email: v.email.trim().toLowerCase(),
      role: v.role,
      telephone: v.telephone?.trim() || undefined,
    }
    const r = estEdition && collaborateurAModifier
      ? await updateCollaborateur(collaborateurAModifier.id, payload)
      : await addCollaborateur(payload)
    setEnvoi(false)
    if (r.ok && r.collaborateur) onSaved(r.collaborateur)
    else setErr({ general: r.erreur ?? (estEdition ? 'La modification a échoué.' : "L'ajout a échoué. Réessayez.") })
  }

  const champ = (k: keyof NouveauCollaborateur, label: string, extra: { type?: string; placeholder?: string; auto?: boolean } = {}) => (
    <label className={err[k] ? 'champ erreur' : 'champ'}>{label}
      <input type={extra.type ?? 'text'} value={v[k] ?? ''} autoFocus={extra.auto} placeholder={extra.placeholder}
        onChange={(e) => maj(k, e.target.value)} aria-invalid={!!err[k]} />
      {err[k] && <small className="err" role="alert">{err[k]}</small>}
    </label>
  )

  const roles = Array.from(new Set([...Object.keys(MODELES), ...(v.role ? [v.role] : [])]))

  return (
    <div className="overlay" onClick={onClose}>
      <form className="modal" role="dialog" aria-modal="true" aria-label={estEdition ? 'Modifier un collaborateur' : 'Ajouter un collaborateur'}
        onClick={(e) => e.stopPropagation()} onSubmit={(e) => void submit(e)} noValidate>
        <div className="mhead">
          <b>{estEdition ? `Modifier — ${collaborateurAModifier?.prenom} ${collaborateurAModifier?.nom}` : 'Ajouter un collaborateur'}</b>
          <button type="button" className="x" aria-label="Fermer" onClick={onClose}>×</button>
        </div>

        <div className="duo form">
          {champ('nom', 'Nom', { auto: true })}
          {champ('prenom', 'Prénom')}
        </div>
        <div className="duo form">
          {champ('email', 'Email', { type: 'email', placeholder: 'prenom.nom@gmail.com' })}
          {champ('telephone', 'Téléphone WhatsApp (facultatif)', { type: 'tel', placeholder: '01 97 00 00 00' })}
        </div>

        <label className={err.role ? 'champ erreur' : 'champ'}>Rôle / Fonction
          <select value={v.role} onChange={(e) => maj('role', e.target.value)} aria-invalid={!!err.role}>
            <option value="">Choisir un rôle…</option>
            {roles.map((r) => <option key={r}>{r}</option>)}
          </select>
          {err.role && <small className="err" role="alert">{err.role}</small>}
        </label>

        {!estEdition && (
          <p className="note">Les permissions seront initialisées selon le modèle du rôle. Vous pourrez les modifier ensuite.</p>
        )}

        {err.general && <p className="err" role="alert">{err.general}</p>}
        <div className="actions">
          <button type="button" className="ghost" onClick={onClose}>Annuler</button>
          <button type="submit" className="btn" disabled={envoi}>{envoi ? 'Enregistrement…' : estEdition ? 'Enregistrer' : 'Ajouter'}</button>
        </div>
      </form>
    </div>
  )
}
