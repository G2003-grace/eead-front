import { useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent, KeyboardEvent as KE } from 'react'
import { addVersement } from '../lib/api'
import { aujourdhui } from '../lib/config'
import type { MembreDime, ModePaiement, NouveauVersement } from '../lib/types'

interface Props {
  membres: MembreDime[]
  onClose: () => void
  onSaved: (v: NouveauVersement) => void
}

type Erreurs = Partial<Record<keyof NouveauVersement | 'general', string>>
const MODES: ModePaiement[] = ['Espèces', 'Mobile Money', 'Virement bancaire'] // RM-13

// Ignore majuscules et accents : « kouame » trouve « KOUAMÉ »
const norm = (s: string): string => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

export default function VersementForm({ membres, onClose, onSaved }: Props) {
  const [v, setV] = useState<NouveauVersement>(() => ({ fideleId: '', date: aujourdhui(), montant: 0, mode: 'Espèces' }))
  const [q, setQ] = useState('')
  const [actif, setActif] = useState(0) // résultat surligné (flèches du clavier)
  const [err, setErr] = useState<Erreurs>({})
  const [envoi, setEnvoi] = useState(false)
  const champMontant = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [onClose])

  const membre = membres.find((m) => m.id === v.fideleId)
  // Recherche par nom, prénom ou numéro de carnet (avec ou sans le « A » et les zéros : « 15 » trouve A0015)
  const resultats = useMemo(() => {
    const t = norm(q.trim())
    if (!t || membre) return []
    const chiffres = t.replace(/\D/g, '')
    return membres.filter((m) => {
      const carnet = norm(m.carnet)
      return norm(`${m.nom} ${m.prenom}`).includes(t) || norm(`${m.prenom} ${m.nom}`).includes(t) || carnet.includes(t) ||
        (chiffres.length > 0 && chiffres === t && Number(carnet.replace(/\D/g, '')) === Number(chiffres))
    }).slice(0, 8)
  }, [q, membres, membre])

  const choisir = (m: MembreDime) => {
    setV({ ...v, fideleId: m.id })
    setQ(`${m.nom} ${m.prenom}`)
    setErr({ ...err, fideleId: undefined, general: undefined })
    setTimeout(() => champMontant.current?.focus(), 0)
  }
  const changerRecherche = (t: string) => {
    setQ(t); setActif(0)
    if (v.fideleId) setV({ ...v, fideleId: '' })
  }
  const clavier = (e: KE<HTMLInputElement>) => {
    if (!resultats.length) return
    if (e.key === 'ArrowDown') { e.preventDefault(); setActif((a) => Math.min(a + 1, resultats.length - 1)) }
    if (e.key === 'ArrowUp') { e.preventDefault(); setActif((a) => Math.max(a - 1, 0)) }
    if (e.key === 'Enter') { e.preventDefault(); choisir(resultats[actif] ?? resultats[0]) }
  }

  const valider = (): Erreurs => {
    const e: Erreurs = {}
    if (!v.fideleId) e.fideleId = 'Recherchez puis sélectionnez un fidèle.'
    if (!v.date) e.date = 'La date est obligatoire.'
    if (!v.montant || v.montant <= 0) e.montant = 'Le montant doit être supérieur à 0.'
    return e
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const erreurs = valider()
    if (Object.keys(erreurs).length) return setErr(erreurs)
    setEnvoi(true)
    const r = await addVersement(v)
    setEnvoi(false)
    if (r.ok) onSaved(v)
    else setErr({ general: r.erreur ?? "L'enregistrement a échoué. Réessayez." })
  }

  const maj = <K extends keyof NouveauVersement>(k: K, val: NouveauVersement[K]) => {
    setV({ ...v, [k]: val })
    setErr({ ...err, [k]: undefined, general: undefined })
  }

  return (
    <div className="overlay" onClick={onClose}>
      <form className="modal" role="dialog" aria-modal="true" aria-label="Enregistrer un versement"
        onClick={(e) => e.stopPropagation()} onSubmit={(e) => void submit(e)} noValidate>
        <div className="mhead">
          <b>Enregistrer un versement de dîme</b>
          <button type="button" className="x" aria-label="Fermer" onClick={onClose}>×</button>
        </div>

        <label className={err.fideleId ? 'champ erreur' : 'champ'}>Fidèle (nom, prénom ou n° de carnet)
          <input type="search" value={q} autoFocus placeholder="Ex : Kouamé, Jean ou A0015" autoComplete="off"
            onChange={(e) => changerRecherche(e.target.value)} onKeyDown={clavier}
            aria-invalid={!!err.fideleId} aria-autocomplete="list" aria-controls="resultats-fideles" />
          {err.fideleId && <small className="err" role="alert">{err.fideleId}</small>}
        </label>

        {resultats.length > 0 && (
          <ul className="resultats" id="resultats-fideles" role="listbox">
            {resultats.map((m, i) => (
              <li key={m.id} role="option" aria-selected={i === actif}>
                <button type="button" className={i === actif ? 'on' : ''} onClick={() => choisir(m)} onMouseEnter={() => setActif(i)}>
                  <b>{m.nom} {m.prenom}</b><span className="mono">{m.carnet}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {q.trim() && !membre && !resultats.length && <p className="note">Aucun fidèle ne correspond à « {q.trim()} ».</p>}

        {membre && (
          <p className="choisi">
            <span>✓ <b>{membre.nom} {membre.prenom}</b></span>
            <span>Carnet N° <strong>{membre.carnet}</strong></span>
          </p>
        )}

        <div className="duo form">
          <label className={err.date ? 'champ erreur' : 'champ'}>Date du versement
            <input type="date" value={v.date} onChange={(e) => maj('date', e.target.value)} aria-invalid={!!err.date} />
            {err.date && <small className="err" role="alert">{err.date}</small>}
          </label>
          <label className={err.montant ? 'champ erreur' : 'champ'}>Montant (FCFA)
            <input ref={champMontant} type="number" min={1} step={500} value={v.montant || ''} placeholder="Ex : 25000"
              onChange={(e) => maj('montant', Number(e.target.value))} aria-invalid={!!err.montant} />
            {err.montant && <small className="err" role="alert">{err.montant}</small>}
          </label>
        </div>

        <label className="champ">Mode de paiement
          <select value={v.mode} onChange={(e) => maj('mode', e.target.value as ModePaiement)}>
            {MODES.map((m) => <option key={m}>{m}</option>)}
          </select>
        </label>
        {v.mode && v.mode !== 'Espèces' && (
          <label className="champ">Référence de la transaction (facultatif)
            <input type="text" maxLength={100} value={v.reference ?? ''} autoComplete="off"
              placeholder={v.mode === 'Mobile Money' ? 'Ex : ID de la transaction MoMo' : 'Ex : référence du virement'}
              onChange={(e) => maj('reference', e.target.value)} />
          </label>
        )}

        {err.general && <p className="err" role="alert">{err.general}</p>}
        <div className="actions">
          <button type="button" className="ghost" onClick={onClose}>Annuler</button>
          <button type="submit" className="btn" disabled={envoi}>{envoi ? 'Enregistrement…' : 'Enregistrer'}</button>
        </div>
      </form>
    </div>
  )
}
