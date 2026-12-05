import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { addFidele, updateFidele } from '../lib/api'
import { DEPARTEMENTS } from '../lib/config'
import type { Fidele, MajFidele, NouveauFidele } from '../lib/types'

interface Props {
  fideles: Fidele[]
  fideleAModifier?: Fidele // si fourni → mode édition
  onClose: () => void
  onSaved: (f: Fidele) => void
}

type Erreurs = Partial<Record<keyof NouveauFidele | 'general', string>>

export default function FideleForm({ fideles, fideleAModifier, onClose, onSaved }: Props) {
  const estEdition = !!fideleAModifier

  const [v, setV] = useState<NouveauFidele>(
    fideleAModifier
      ? { nom: fideleAModifier.nom, prenom: fideleAModifier.prenom, carnet: fideleAModifier.carnet, telephone: fideleAModifier.telephone, departement: fideleAModifier.departement, dateBapteme: fideleAModifier.dateBapteme ?? '' }
      : { nom: '', prenom: '', carnet: '', telephone: '', departement: '', dateBapteme: '' }
  )

  const [membre, setMembre] = useState(fideleAModifier?.membre ?? false)
  const [err, setErr] = useState<Erreurs>({})
  const [envoi, setEnvoi] = useState(false)

  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [onClose])

  const maj = (k: keyof NouveauFidele, val: string) => { setV({ ...v, [k]: val }); setErr({ ...err, [k]: undefined, general: undefined }) }

  const valider = (): Erreurs => {
    const e: Erreurs = {}
    if (!v.nom.trim()) e.nom = 'Le nom est obligatoire.'
    if (!v.prenom.trim()) e.prenom = 'Le prénom est obligatoire.'
    // Numéro de carnet libre (aucun format imposé), seulement obligatoire et unique
    const carnet = v.carnet.trim()
    if (!carnet) e.carnet = 'Saisissez le numéro de carnet.'
    else if (fideles.some((f) => f.carnet.trim().toLowerCase() === carnet.toLowerCase() && f.id !== fideleAModifier?.id)) e.carnet = 'Ce numéro de carnet existe déjà.'
    if (v.telephone.replace(/\D/g, '').replace(/^229/, '').length < 8) e.telephone = 'Numéro invalide (8 chiffres minimum).'
    if (!v.departement) e.departement = 'Choisissez un département.'
    return e
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const erreurs = valider()
    if (Object.keys(erreurs).length) return setErr(erreurs)
    const tel = v.telephone.trim()
    setEnvoi(true)

    const donnees: NouveauFidele = {
      nom: v.nom.trim().toUpperCase(),
      prenom: v.prenom.trim(),
      carnet: v.carnet.trim(),
      telephone: tel.startsWith('+') ? tel : `+229 ${tel}`,
      departement: v.departement,
      dateBapteme: v.dateBapteme?.trim() || null,
    }

    let r: { ok: boolean; fidele?: Fidele; erreur?: string }
    if (estEdition && fideleAModifier) {
      const majData: MajFidele = { ...donnees, membre }
      r = await updateFidele(fideleAModifier.id, majData)
    } else {
      r = await addFidele(donnees)
    }

    setEnvoi(false)
    if (r.ok && r.fidele) onSaved(r.fidele)
    else setErr({ general: r.erreur ?? "L'opération a échoué. Réessayez." })
  }

  const champ = (k: keyof NouveauFidele, label: string, extra: { type?: string; auto?: boolean; placeholder?: string } = {}) => (
    <label className={err[k] ? 'champ erreur' : 'champ'}>{label}
      <input type={extra.type ?? 'text'} value={v[k] ?? ''} autoFocus={extra.auto} placeholder={extra.placeholder} onChange={(e) => maj(k, e.target.value)} aria-invalid={!!err[k]} />
      {err[k] && <small className="err" role="alert">{err[k]}</small>}
    </label>
  )

  return (
    <div className="overlay" onClick={onClose}>
      <form className="modal" role="dialog" aria-modal="true"
        aria-label={estEdition ? 'Modifier un fidèle' : 'Ajouter un fidèle'}
        onClick={(e) => e.stopPropagation()} onSubmit={(e) => void submit(e)} noValidate>
        <div className="mhead">
          <b>{estEdition ? `Modifier — ${fideleAModifier?.nom} ${fideleAModifier?.prenom}` : 'Ajouter un fidèle'}</b>
          <button type="button" className="x" aria-label="Fermer" onClick={onClose}>×</button>
        </div>
        <div className="duo form">
          {champ('nom', 'Nom', { auto: true })}
          {champ('prenom', 'Prénom')}
        </div>
        <div className="duo form">
          {champ('carnet', 'N° de carnet', { placeholder: 'Numéro écrit sur le carnet' })}
          {champ('telephone', 'Téléphone', { type: 'tel', placeholder: '+229 01 97 00 11 22' })}
        </div>
        <div className="duo form">
          <label className={err.departement ? 'champ erreur' : 'champ'}>Département
            <select value={v.departement} onChange={(e) => maj('departement', e.target.value)} aria-invalid={!!err.departement}>
              <option value="">Choisir un département…</option>
              {DEPARTEMENTS.map((d) => <option key={d}>{d}</option>)}
            </select>
            {err.departement && <small className="err" role="alert">{err.departement}</small>}
          </label>
          {champ('dateBapteme', 'Date de baptême', { type: 'date' })}
        </div>
        {estEdition && (
          <label className="champ inline" style={{ flexDirection: 'row', alignItems: 'center', gap: '0.75rem' }}>
            <input type="checkbox" checked={membre} onChange={(e) => setMembre(e.target.checked)} />
            Statut membre (adhésion validée)
          </label>
        )}
        {err.general && <p className="err" role="alert">{err.general}</p>}
        <div className="actions">
          <button type="button" className="ghost" onClick={onClose}>Annuler</button>
          <button type="submit" className="btn" disabled={envoi}>{envoi ? 'Enregistrement…' : estEdition ? 'Enregistrer les modifications' : 'Enregistrer'}</button>
        </div>
      </form>
    </div>
  )
}
