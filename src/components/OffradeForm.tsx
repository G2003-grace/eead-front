import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { addOffrande, updateOffrande } from '../lib/api'
import { CATEGORIES_OFFRANDES, OFFRANDE_AUTRE, OFFRANDE_SUPPLEMENTAIRE, aujourdhui } from '../lib/config'
import type { Categorie, ModePaiement, NouvelleOffrande, Offrande } from '../lib/types'

const MODES: ModePaiement[] = ['Mobile Money', 'Espèces', 'Virement bancaire']
const estDansListe = (c: string): boolean =>
  c !== OFFRANDE_AUTRE && (CATEGORIES_OFFRANDES as readonly string[]).includes(c)

interface Props {
  offrande?: Offrande // si fourni → mode édition
  onClose: () => void
  onSaved: () => void
}

type Erreurs = Partial<Record<keyof NouvelleOffrande | 'autreCategorie' | 'general', string>>

const vide = (): NouvelleOffrande => ({
  date: aujourdhui(),
  categorie: CATEGORIES_OFFRANDES[0],
  detail: '',
  montant: 0,
  mode: 'Mobile Money',
  note: '',
})

export default function OffradeForm({ offrande, onClose, onSaved }: Props) {
  const estEdition = !!offrande
  const [v, setV] = useState<NouvelleOffrande>(() => {
    if (!offrande) return vide()
    return {
      date: offrande.date,
      categorie: estDansListe(offrande.categorie) ? offrande.categorie : OFFRANDE_AUTRE,
      detail: offrande.detail,
      montant: offrande.montant,
      mode: offrande.mode,
      reference: offrande.reference ?? '',
      note: offrande.note,
    }
  })
  const [autreCategorie, setAutreCategorie] = useState(() =>
    offrande && !estDansListe(offrande.categorie) ? offrande.categorie : ''
  )
  const [err, setErr] = useState<Erreurs>({})
  const [envoi, setEnvoi] = useState(false)

  const estSupplementaire = v.categorie === OFFRANDE_SUPPLEMENTAIRE
  const estAutre = v.categorie === OFFRANDE_AUTRE

  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [onClose])

  const maj = <K extends keyof NouvelleOffrande>(k: K, val: NouvelleOffrande[K]) => {
    setV({ ...v, [k]: val })
    setErr({ ...err, [k]: undefined, ...(k === 'categorie' ? { autreCategorie: undefined, detail: undefined } : {}), general: undefined })
  }

  const valider = (): Erreurs => {
    const e: Erreurs = {}
    if (!v.date) e.date = 'La date est obligatoire.'
    if (!v.categorie) e.categorie = 'Sélectionnez une catégorie.'
    if (estAutre && !autreCategorie.trim()) e.autreCategorie = 'Veuillez préciser la catégorie d’offrande.'
    if (estSupplementaire && !v.detail.trim()) e.detail = "Veuillez préciser la nature de l'offrande supplémentaire."
    if (!v.montant || v.montant <= 0) e.montant = 'Le montant doit être supérieur à 0.'
    if (!v.mode) e.mode = 'Sélectionnez un mode de paiement.'
    return e
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const erreurs = valider()
    if (Object.keys(erreurs).length) return setErr(erreurs)
    const payload: NouvelleOffrande = {
      ...v,
      categorie: estAutre ? autreCategorie.trim() : v.categorie,
    }
    setEnvoi(true)
    const r = estEdition && offrande
      ? await updateOffrande(offrande.id, payload)
      : await addOffrande(payload)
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
          <label className={err.categorie ? 'champ erreur' : 'champ'}>Catégorie d'offrande
            <select value={v.categorie} onChange={(e) => maj('categorie', e.target.value as Categorie)} aria-invalid={!!err.categorie}>
              {CATEGORIES_OFFRANDES.map((c) => <option key={c} value={c}>{c}</option>)}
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

        {v.mode !== 'Espèces' && (
          <label className="champ">Référence de la transaction (facultatif)
            <input type="text" maxLength={100} value={v.reference ?? ''} autoComplete="off"
              placeholder={v.mode === 'Mobile Money' ? 'Ex : ID de la transaction MoMo' : 'Ex : référence du virement'}
              onChange={(e) => maj('reference', e.target.value)} />
          </label>
        )}

        {estAutre && (
          <label className={err.autreCategorie ? 'champ erreur' : 'champ'}>Préciser la catégorie *
            <input type="text" maxLength={60} value={autreCategorie} placeholder="Ex : Journée des femmes, Convention, Camp…"
              onChange={(e) => { setAutreCategorie(e.target.value); setErr({ ...err, autreCategorie: undefined, general: undefined }) }}
              aria-invalid={!!err.autreCategorie} autoFocus />
            {err.autreCategorie && <small className="err" role="alert">{err.autreCategorie}</small>}
          </label>
        )}

        {estSupplementaire ? (
          <label className={err.detail ? 'champ erreur' : 'champ'}>Préciser l'offrande supplémentaire *
            <input type="text" maxLength={60} value={v.detail} placeholder="Ex : Travaux du temple, soutien mission, action de grâce…"
              onChange={(e) => maj('detail', e.target.value)} aria-invalid={!!err.detail} autoFocus />
            {err.detail && <small className="err" role="alert">{err.detail}</small>}
          </label>
        ) : (
          <label className="champ">Détail / libellé (facultatif)
            <input type="text" maxLength={60} value={v.detail} placeholder="Ex : 1er culte, célébration spéciale…"
              onChange={(e) => maj('detail', e.target.value)} />
          </label>
        )}

        <label className="champ">Notes (facultatif)
          <input type="text" maxLength={500} value={v.note} placeholder="Ex : Don spécial famille Kouassi"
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
