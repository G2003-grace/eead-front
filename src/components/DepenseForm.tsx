import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Paperclip } from 'lucide-react'
import { ajouterDepense, getCategoriesDepenses, modifierDepense } from '../lib/api'
import type { Depense, NouvelleDepense } from '../lib/types'

const SUGGESTIONS = [
  'SOUTIEN PASTEUR',
  'CARBURANT',
  'LOYER',
  'FOSPA',
  'CNSS',
  'SOINS MEDICAUX',
  'TELEPHONES',
  'DEPLACEMENTS',
  'ELECTRICITE ET EAUX',
  'ENTRETIEN MOYEN ROULANT',
  'BUREAUTIQUE',
  'SOUTIEN AUX FIDELES EPLORES',
  'ASSISTANCE SOCIALES',
  'SEMINAIRES ET CONFERENCES',
  'ENTRETIEN DU TEMPLE',
  'SOUTIEN ELEVES PASTEURS',
  'RECEPTION DIVERSES',
  'SAINTE SCENE',
  'EMPHASE SPIRITUELLE',
  'Subvention aux Pasteurs',
  'ECOLE DE DIMANCHE',
  'DONS AUX PREDICATEURS',
  'CONSTRUCTION DU TEMPLE',
  'EPARGNE',
  '15% ECOLE DE DIMANCHE',
  '20% DIMES ET OFFRANDE',
  'EVANGELISATION',
  'DNAM',
  'MATERIELS ET MOBILIERS DU TEMPLE',
  'MARIAGES',
  'SOUTIEN AUX ANNEXES',
  'RECONNAISSANCE PASTORALE',
  'CHORALES',
  'ACHAT PARCELLE',
  'GROUPE ELECTROGENE',
  'FOND DE CAISSE',
  'GARDIENNAGE',
  'AUTRES DEPENSES',
]
const FORMATS = '.jpg,.jpeg,.png,.webp,.pdf'
const aujourdhui = (): string => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }

interface Props {
  depense?: Depense
  /** Collaborateur : la correction doit être justifiée (motif gardé dans le journal) */
  motifRequis?: boolean
  onClose: () => void
  onSaved: (avertissement?: string) => void
}

/** Fenêtre d'enregistrement / de modification d'une dépense (justificatif facultatif). */
export default function DepenseForm({ depense, motifRequis = false, onClose, onSaved }: Props) {
  const edition = !!depense
  const [v, setV] = useState<NouvelleDepense>(depense
    ? { titre: depense.titre, montant: depense.montant, date: depense.date, categorie: depense.categorie, beneficiaire: depense.beneficiaire, description: depense.description }
    : { titre: '', montant: 0, date: aujourdhui(), categorie: '', beneficiaire: '', description: '' })
  const [fichier, setFichier] = useState<File | null>(null)
  const [motif, setMotif] = useState('')
  const [cats, setCats] = useState<string[]>(SUGGESTIONS)
  const [err, setErr] = useState<Record<string, string>>({})
  const [envoi, setEnvoi] = useState(false)

  useEffect(() => { void getCategoriesDepenses().then((l) => setCats([...new Set([...l, ...SUGGESTIONS])])) }, [])
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [onClose])

  const maj = <K extends keyof NouvelleDepense>(k: K, x: NouvelleDepense[K]) => { setV((p) => ({ ...p, [k]: x })); setErr((e) => ({ ...e, [k]: '', general: '' })) }

  const choisirFichier = (f: File | null) => {
    setErr((e) => ({ ...e, fichier: '' }))
    if (f && f.size > 5 * 1024 * 1024) { setFichier(null); setErr((e) => ({ ...e, fichier: 'Le fichier ne doit pas dépasser 5 Mo.' })); return }
    setFichier(f)
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const x: Record<string, string> = {}
    if (!v.titre.trim()) x.titre = 'Indiquez le libellé de la dépense.'
    if (!v.montant || v.montant <= 0) x.montant = 'Saisissez un montant supérieur à 0.'
    if (!v.date) x.date = 'Choisissez la date.'
    else if (v.date > aujourdhui()) x.date = 'La date ne peut pas être dans le futur.'
    if (edition && motifRequis && !motif.trim()) x.motif = 'Indiquez le motif de la correction.'
    if (Object.keys(x).length) return setErr(x)
    setEnvoi(true)
    const r = edition && depense ? await modifierDepense(depense.id, v, fichier, motif) : await ajouterDepense(v, fichier)
    setEnvoi(false)
    if (r.ok) onSaved(r.erreur)
    else setErr({ general: r.erreur ?? "L'opération a échoué. Réessayez." })
  }

  const champ = (k: string) => (err[k] ? 'champ erreur' : 'champ')
  const msg = (k: string) => err[k] ? <small className="err" role="alert">{err[k]}</small> : null

  return (
    <div className="overlay" onClick={onClose}>
      <form className="modal" role="dialog" aria-modal="true" aria-label={edition ? 'Modifier la dépense' : 'Enregistrer une dépense'}
        onClick={(e) => e.stopPropagation()} onSubmit={(e) => void submit(e)} noValidate>
        <div className="mhead">
          <b>{edition ? 'Modifier la dépense' : 'Enregistrer une dépense'}</b>
          <button type="button" className="x" aria-label="Fermer" onClick={onClose}>×</button>
        </div>

        <label className={champ('titre')}>Libellé
          <input type="text" value={v.titre} maxLength={150} placeholder="Ex : Facture d'électricité d'octobre" onChange={(e) => maj('titre', e.target.value)} aria-invalid={!!err.titre} autoFocus />
          {msg('titre')}
        </label>
        <div className="duo form">
          <label className={champ('montant')}>Montant (FCFA)
            <input type="text" inputMode="numeric" value={v.montant ? new Intl.NumberFormat('fr-FR').format(v.montant) : ''} placeholder="Ex : 25 000"
              onChange={(e) => maj('montant', Number(e.target.value.replace(/\D/g, '')))} aria-invalid={!!err.montant} />
            {msg('montant')}
          </label>
          <label className={champ('date')}>Date
            <input type="date" value={v.date} max={aujourdhui()} onChange={(e) => maj('date', e.target.value)} aria-invalid={!!err.date} />
            {msg('date')}
          </label>
        </div>
        <div className="duo form">
          <label className="champ">Catégorie
            <select value={v.categorie} onChange={(e) => maj('categorie', e.target.value)}>
              <option value="">Choisir une catégorie</option>
              {cats.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </label>
          <label className="champ">Bénéficiaire (facultatif)
            <input type="text" value={v.beneficiaire} maxLength={150} placeholder="Ex : SBEE, quincaillerie…" onChange={(e) => maj('beneficiaire', e.target.value)} />
          </label>
        </div>
        <label className="champ">Description (facultatif)
          <input type="text" value={v.description} maxLength={1000} placeholder="Précisions utiles" onChange={(e) => maj('description', e.target.value)} />
        </label>
        <label className={champ('fichier')}>Justificatif (facultatif) — photo ou PDF de la facture, 5 Mo max.
          <span className="fichier">
            <Paperclip size={16} aria-hidden="true" />
            <input type="file" accept={FORMATS} onChange={(e) => choisirFichier(e.target.files?.[0] ?? null)} />
          </span>
          {edition && depense?.justificatif && !fichier && <small>Un justificatif est déjà joint ; choisissez un fichier seulement pour le remplacer.</small>}
          {msg('fichier')}
        </label>

        {edition && (
          <label className={champ('motif')}>Motif de la correction{motifRequis ? ' (obligatoire)' : ' (facultatif)'}
            <input type="text" value={motif} maxLength={255} placeholder="Ex : erreur de montant sur la facture"
              onChange={(e) => { setMotif(e.target.value); setErr((x) => ({ ...x, motif: '' })) }} aria-invalid={!!err.motif} />
            {msg('motif')}
            <small>Gardé dans le journal avec l'ancien et le nouveau montant.</small>
          </label>
        )}

        {err.general && <p className="err" role="alert">{err.general}</p>}
        <div className="actions">
          <button type="button" className="ghost" onClick={onClose}>Annuler</button>
          <button type="submit" className="btn" disabled={envoi}>{envoi ? 'Enregistrement…' : edition ? 'Enregistrer les modifications' : 'Enregistrer la dépense'}</button>
        </div>
      </form>
    </div>
  )
}
