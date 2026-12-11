import { useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { SUGGESTIONS, VIDE } from '../lib/membres'
import type { ChampMembre, MembreSaisie } from '../lib/membres'

type Erreurs = Partial<Record<ChampMembre | 'general', string>>

interface Props {
  /** « pasteur » : fenêtre de l'espace administrateur ; « collab » : page de l'espace collaborateur */
  variante: 'pasteur' | 'collab'
  initial?: MembreSaisie
  texteBouton?: string
  /** Vérification locale des doublons (pasteur seulement, qui a la liste) */
  doublon?: (v: MembreSaisie) => string | null
  onSubmit: (v: MembreSaisie) => Promise<{ ok: boolean; erreur?: string }>
  onAnnuler: () => void
}

const aujourdhui = (): string => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const ANNEES: ChampMembre[] = ['annee_conversion', 'annee_membre', 'annee_arrivee_akassato']

/** Formulaire complet d'un membre (mêmes champs que le fichier « intitulé base.xlsx »). */
export default function MembreForm({ variante, initial, texteBouton = 'Enregistrer', doublon, onSubmit, onAnnuler }: Props) {
  const [v, setV] = useState<MembreSaisie>(() => initial ?? { ...VIDE, date_enregistrement: aujourdhui() })
  const [err, setErr] = useState<Erreurs>({})
  const [envoi, setEnvoi] = useState(false)
  const cb = variante === 'collab'
  const cls = { champ: cb ? 'cb-champ' : 'champ', duo: cb ? 'cb-duo membre-duo' : 'duo form membre-duo', err: cb ? 'cb-err' : 'err' }

  const maj = (k: ChampMembre, val: string) => {
    setV((x) => ({ ...x, [k]: val }))
    setErr((e) => ({ ...e, [k]: undefined, general: undefined }))
  }

  const valider = (): Erreurs => {
    const e: Erreurs = {}
    if (!v.nom_prenoms.trim()) e.nom_prenoms = 'Le nom et les prénoms sont obligatoires.'
    if (v.date_naissance && v.date_naissance > aujourdhui()) e.date_naissance = 'La date de naissance ne peut pas être dans le futur.'
    const annee = new Date().getFullYear()
    for (const k of ANNEES) {
      const a = v[k].trim()
      // Un texte importé (ex. « vers 2005 ») est accepté ; un nombre doit être une vraie année
      if (/^\d+$/.test(a) && (a.length !== 4 || Number(a) < 1900 || Number(a) > annee)) e[k] = `Année sur 4 chiffres (1900 à ${annee}).`
    }
    if (!Object.keys(e).length && doublon) {
      const d = doublon(v)
      if (d) e.numero_carnet = d
    }
    return e
  }

  const submit = async (ev: FormEvent) => {
    ev.preventDefault()
    const e = valider()
    if (Object.keys(e).length) return setErr(e)
    setEnvoi(true)
    const r = await onSubmit({ ...v, nom_prenoms: v.nom_prenoms.trim().replace(/\s+/g, ' ') })
    setEnvoi(false)
    if (!r.ok) setErr({ general: r.erreur ?? "L'enregistrement a échoué." })
  }

  const champ = (k: ChampMembre, label: string, o: { type?: string; liste?: string; place?: string; numerique?: boolean; auto?: boolean } = {}) => (
    <label className={err[k] && !cb ? `${cls.champ} erreur` : cls.champ}>{label}
      <input type={o.type ?? 'text'} value={v[k]} list={o.liste} placeholder={o.place} autoFocus={o.auto}
        inputMode={o.numerique ? 'numeric' : undefined} max={o.type === 'date' && k === 'date_naissance' ? aujourdhui() : undefined}
        onChange={(e) => maj(k, e.target.value)} aria-invalid={!!err[k]} />
      {err[k] && <small className={cls.err} role="alert">{err[k]}</small>}
    </label>
  )
  const duo = (a: ReactNode, b: ReactNode) => <div className={cls.duo}>{a}{b}</div>
  const titre = (t: string) => <h3 className="membre-section">{t}</h3>

  return (
    <form className="membre-form" onSubmit={(e) => void submit(e)} noValidate>
      <datalist id="membre-etat-civil">{SUGGESTIONS.etat_civil.map((s) => <option key={s} value={s} />)}</datalist>
      <datalist id="membre-oui-non">{SUGGESTIONS.bapteme.map((s) => <option key={s} value={s} />)}</datalist>
      <datalist id="membre-situation">{SUGGESTIONS.situation_actuelle.map((s) => <option key={s} value={s} />)}</datalist>

      {titre('Identité')}
      {champ('nom_prenoms', 'Nom et prénoms *', { place: 'Ex : DOSSOU Paul', auto: true })}
      {duo(champ('numero', 'N°', { place: 'N° dans le registre' }), champ('numero_carnet', 'N° carnet de dîme'))}
      {duo(champ('date_naissance', 'Date de naissance', { type: 'date' }), champ('lieu_naissance', 'Lieu de naissance'))}
      {duo(
        <label className={cls.champ}>Sexe
          <select value={v.sexe} onChange={(e) => maj('sexe', e.target.value)}>
            <option value="">—</option>
            {[...SUGGESTIONS.sexe, ...(v.sexe && !SUGGESTIONS.sexe.includes(v.sexe) ? [v.sexe] : [])].map((s) => <option key={s} value={s}>{s === 'M' ? 'Masculin (M)' : s === 'F' ? 'Féminin (F)' : s}</option>)}
          </select>
        </label>,
        champ('etat_civil', 'État civil', { liste: 'membre-etat-civil' }),
      )}
      {duo(champ('telephone', 'Téléphone', { type: 'tel', place: '01 97 00 00 00' }), champ('profession', 'Profession'))}

      {titre("Vie dans l'église")}
      {champ('activite_eglise', "Activité dans l'église", { place: 'Ex : chorale, intercession…' })}
      {duo(champ('annee_conversion', 'Année de conversion', { numerique: true, place: 'AAAA' }), champ('annee_membre', 'Année de membre', { numerique: true, place: 'AAAA' }))}
      {duo(champ('bapteme_eau', "Baptême d'eau", { liste: 'membre-oui-non', place: 'Oui / Non' }), champ('bapteme_saint_esprit', 'Baptême du Saint-Esprit', { liste: 'membre-oui-non', place: 'Oui / Non' }))}
      {duo(champ('annee_arrivee_akassato', "Année d'arrivée à Akassato", { numerique: true, place: 'AAAA' }), champ('situation_actuelle', 'Situation actuelle', { liste: 'membre-situation' }))}

      {titre('Personne à contacter')}
      {duo(champ('contact_nom', 'Nom et prénoms'), champ('contact_telephone', 'Téléphone', { type: 'tel' }))}

      {duo(champ('date_enregistrement', "Date d'enregistrement", { type: 'date' }), <span />)}

      {err.general && <p className={cls.err} role="alert">{err.general}</p>}
      <div className={cb ? 'cb-row membre-actions' : 'actions'}>
        <button type="button" className={cb ? 'cb-btn clair' : 'ghost'} onClick={onAnnuler} disabled={envoi}>Annuler</button>
        <button type="submit" className={cb ? 'cb-btn' : 'btn'} disabled={envoi}>{envoi ? 'Enregistrement…' : texteBouton}</button>
      </div>
    </form>
  )
}
