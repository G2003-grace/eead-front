import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { addOffrande, updateOffrande } from '../lib/api'
import { aujourdhui } from '../lib/config'
import type { Categorie, ModePaiement, NouvelleOffrande, Offrande } from '../lib/types'

const CATS: Categorie[] = ['Culte Principal', 'Projet / Construction', 'Culte Jeunesse', 'Action de grâce']
const MODES: ModePaiement[] = ['Mobile Money', 'Espèces', 'Virement bancaire']

interface Props {
  offrande?: Offrande // si fourni → mode édition
  onClose: () => void
  onSaved: () => void
}

type Erreurs = Partial<Record<keyof NouvelleOffrande | 'general', string>>

const vide = (): NouvelleOffrande => ({
  date: aujourdhui(),
  categorie: 'Culte Principal',
  detail: '',
  montant: 0,
  mode: 'Mobile Money',
  note: '',
})

export default function OffradeForm({ offrande, onClose, onSaved }: Props) {
  const estEdition = !!offrande
  const [v, setV] = useState<NouvelleOffrande>(() =>
    offrande
      ? { date: offrande.date, categorie: offrande.categorie, detail: offrande.detail, montant: offrande.montant, mode: offrande.mode, note: offrande.note }
      : vide()
  )
  const [err, setErr] = useState<Erreurs>({})
  const [envoi, setEnvoi] = useState(false)

  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [onClose])

  const maj = <K extends keyof NouvelleOffrande>(k: K, val: NouvelleOffrande[K]) => {
    setV({ ...v, [k]: val })
    setErr({ ...err, [k]: undefined, general: undefined })
  }

  const valider = (): Erreurs => {
    const e: Erreurs = {}
    if (!v.date) e.date = 'La date est obligatoire.'
    if (!v.categorie) e.categorie = 'Sélectionnez une catégorie.'
    if (!v.montant || v.montant <= 0) e.montant = 'Le montant doit être supérieur à 0.'
    if (!v.mode) e.mode = 'Sélectionnez un mode de paiement.'
    return e
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const erreurs = valider()
    if (Object.keys(erreurs).length) return setErr(erreurs)
    setEnvoi(true)
    const r = estEdition && offrande
      ? await updateOffrande(offrande.id, v)
      : await addOffrande(v)
    setEnvoi(false)
    if (r.ok) onSaved()
    else setErr({ general: r.erreur ?? "L'opération a échoué. Réessayez." })
  }

  return (
    <div className="overlay" onClick={onClose}>
      <form className="modal" role="dialog" aria-modal="true"
        aria-label={estEdition ? "Modifier l'offrande" : 'Nouvelle offrande'}
        onClick={(e) => e.stopPropagation()} onSubmit={(e) => void submit(e)} noValidate>
        <div className="mhead">
          <b>{estEdition ? "Modifier l'offrande" : 'Nouvelle offrande'}</b>
          <button type="button" className="x" aria-label="Fermer" onClick={onClose}>×</button>
        </div>

        <div className="duo form">
          <label className={err.date ? 'champ erreur' : 'champ'}>Date
            <input type="date" value={v.date} onChange={(e) => maj('date', e.target.value)} aria-invalid={!!err.date} />
            {err.date && <small className="err" role="alert">{err.date}</small>}
          </label>
          <label className={err.montant ? 'champ erreur' : 'champ'}>Montant (FCFA)
            <input type="number" min={1} step={1000} value={v.montant || ''} placeholder="Ex : 150000"
              onChange={(e) => maj('montant', Number(e.target.value))} aria-invalid={!!err.montant} />
            {err.montant && <small className="err" role="alert">{err.montant}</small>}
          </label>
        </div>

        <div className="duo form">
          <label className={err.categorie ? 'champ erreur' : 'champ'}>Catégorie
            <select value={v.categorie} onChange={(e) => maj('categorie', e.target.value as Categorie)} aria-invalid={!!err.categorie}>
              {CATS.map((c) => <option key={c}>{c}</option>)}
            </select>
            {err.categorie && <small className="err" role="alert">{err.categorie}</small>}
          </label>
          <label className={err.mode ? 'champ erreur' : 'champ'}>Mode de paiement
            <select value={v.mode} onChange={(e) => maj('mode', e.target.value as ModePaiement)} aria-invalid={!!err.mode}>
              {MODES.map((m) => <option key={m}>{m}</option>)}
            </select>
            {err.mode && <small className="err" role="alert">{err.mode}</small>}
          </label>
        </div>

        <label className="champ">Détail / libellé du culte
          <input type="text" value={v.detail} placeholder="Ex : Célébration dominicale"
            onChange={(e) => maj('detail', e.target.value)} />
        </label>
        <label className="champ">Notes
          <input type="text" value={v.note} placeholder="Ex : Don spécial famille Kouassi"
            onChange={(e) => maj('note', e.target.value)} />
        </label>

        {err.general && <p className="err" role="alert">{err.general}</p>}
        <div className="actions">
          <button type="button" className="ghost" onClick={onClose}>Annuler</button>
          <button type="submit" className="btn" disabled={envoi}>
            {envoi ? 'Enregistrement…' : estEdition ? 'Enregistrer les modifications' : 'Enregistrer'}
          </button>
        </div>
      </form>
    </div>
  )
}
