import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { addFideleC } from '../collabApi'
import { DEPARTEMENTS } from '../../lib/config'
import type { FideleC, NouveauFideleC } from '../types'

interface Props { fideles: FideleC[]; onClose: () => void; onSaved: (nom: string) => void }
type Erreurs = Partial<Record<keyof NouveauFideleC | 'general', string>>

export default function FormFidele({ fideles, onClose, onSaved }: Props) {
  // Numéro de carnet libre : saisi tel qu'il est écrit sur le carnet
  const [v, setV] = useState<NouveauFideleC>({ nom: '', prenom: '', carnet: '', telephone: '', departement: '' })
  const [err, setErr] = useState<Erreurs>({})
  const [envoi, setEnvoi] = useState(false)
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [onClose])

  const maj = (k: keyof NouveauFideleC, val: string) => { setV({ ...v, [k]: val }); setErr({ ...err, [k]: undefined, general: undefined }) }
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const c = v.carnet.trim()
    const x: Erreurs = {}
    if (!v.nom.trim()) x.nom = 'Le nom est obligatoire.'
    if (!v.prenom.trim()) x.prenom = 'Le prénom est obligatoire.'
    if (!c) x.carnet = 'Saisissez le numéro de carnet.'
    else if (fideles.some((f) => f.carnet.trim().toLowerCase() === c.toLowerCase())) x.carnet = 'Ce numéro de carnet existe déjà.'
    if (v.telephone.replace(/\D/g, '').replace(/^229/, '').length < 8) x.telephone = 'Numéro invalide (8 chiffres minimum).'
    if (!v.departement) x.departement = 'Choisissez un département.'
    if (Object.keys(x).length) return setErr(x)
    if (envoi) return
    setEnvoi(true)
    const tel = v.telephone.trim()
    const r = await addFideleC({ ...v, nom: v.nom.trim().toUpperCase(), prenom: v.prenom.trim(), carnet: c, telephone: tel.startsWith('+') ? tel : `+229 ${tel}` })
    setEnvoi(false)
    if (r.ok) onSaved(`${v.nom.trim().toUpperCase()} ${v.prenom.trim()}`)
    else setErr({ general: r.erreur })
  }
  const champ = (k: keyof NouveauFideleC, label: string, type = 'text') => (
    <label className="cb-champ">{label}<input type={type} value={v[k]} onChange={(e) => maj(k, e.target.value)} aria-invalid={!!err[k]} />{err[k] && <small className="cb-err" role="alert">{err[k]}</small>}</label>
  )
  return (
    <div className="cb-overlay" onClick={onClose}>
      <form className="cb-modal" role="dialog" aria-modal="true" aria-label="Ajouter un fidèle" onClick={(e) => e.stopPropagation()} onSubmit={(e) => void submit(e)} noValidate>
        <h2>Ajouter un fidèle</h2>
        <div className="cb-duo">{champ('nom', 'Nom')}{champ('prenom', 'Prénom')}</div>
        <div className="cb-duo">{champ('carnet', 'N° de carnet')}{champ('telephone', 'Téléphone', 'tel')}</div>
        <label className="cb-champ">Département
          <select value={v.departement} onChange={(e) => maj('departement', e.target.value)} aria-invalid={!!err.departement}><option value="">Choisir…</option>{DEPARTEMENTS.map((d) => <option key={d}>{d}</option>)}</select>
          {err.departement && <small className="cb-err" role="alert">{err.departement}</small>}</label>
        {err.general && <p className="cb-err" role="alert">{err.general}</p>}
        <div className="cb-row"><button type="button" className="cb-btn clair" onClick={onClose} disabled={envoi}>Annuler</button><button type="submit" className="cb-btn" disabled={envoi}>{envoi ? 'Enregistrement…' : 'Enregistrer'}</button></div>
      </form>
    </div>
  )
}
