import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { fermerDialogue, useDialogues } from '../lib/dialogue'
import type { Dialogue } from '../lib/dialogue'
import { Check, CircleAlert } from 'lucide-react'

/** Affiche la fenêtre en attente (confirmation ou saisie) et les messages brefs. Monté une seule fois. */
export default function Dialogues() {
  const { file, toasts } = useDialogues()
  const d = file[0]
  return (
    <>
      {d && <Fenetre key={`${d.titre ?? ''}|${d.message}`} d={d} />}
      <div className="toasts" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.ok ? 'ok' : 'ko'}`} role={t.ok ? 'status' : 'alert'}>
            <span aria-hidden="true">{t.ok ? <Check size={14} strokeWidth={3} /> : <CircleAlert size={14} strokeWidth={3} />}</span>{t.texte}
          </div>
        ))}
      </div>
    </>
  )
}

function Fenetre({ d }: { d: Dialogue }) {
  const [valeur, setValeur] = useState(d.type === 'saisir' ? d.valeur ?? '' : '')
  const champ = useRef<HTMLInputElement>(null)
  const bouton = useRef<HTMLButtonElement>(null)

  const finir = (ok: boolean) => {
    fermerDialogue()
    if (d.type === 'confirmer') d.resoudre(ok)
    else d.resoudre(ok ? valeur.trim() : null)
  }
  // Focus une seule fois à l'ouverture (sinon le texte serait resélectionné à chaque frappe)
  useEffect(() => {
    if (d.type === 'saisir') { champ.current?.focus(); champ.current?.select() } else bouton.current?.focus()
  }, [d.type])
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') finir(false) }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  })

  const vide = d.type === 'saisir' && d.requis && !valeur.trim()
  const submit = (e: FormEvent) => { e.preventDefault(); if (!vide) finir(true) }
  const titre = d.titre ?? (d.type === 'confirmer' ? 'Confirmation' : 'Saisie')

  return (
    <div className="dlg-fond" onClick={() => finir(false)}>
      <form className="dlg" role="dialog" aria-modal="true" aria-labelledby="dlg-titre" onClick={(e) => e.stopPropagation()} onSubmit={submit}>
        <div className="dlg-tete">
          <img src="/logo.png" alt="" onError={(e) => { e.currentTarget.style.display = 'none' }} />
          <h2 id="dlg-titre">{titre}</h2>
        </div>
        <p className="dlg-msg">{d.message}</p>
        {d.type === 'saisir' && (
          <label className="dlg-champ">{d.libelle && <span>{d.libelle}</span>}
            <input ref={champ} value={valeur} inputMode={d.numerique ? 'numeric' : undefined}
              onChange={(e) => setValeur(d.numerique ? e.target.value.replace(/\D/g, '') : e.target.value)} />
          </label>
        )}
        <div className="dlg-actions">
          <button type="button" className="dlg-annuler" onClick={() => finir(false)}>Annuler</button>
          <button ref={bouton} type="submit" className={d.danger ? 'dlg-ok danger' : 'dlg-ok'} disabled={vide}>{d.confirmer ?? (d.type === 'confirmer' ? 'Confirmer' : 'Valider')}</button>
        </div>
      </form>
    </div>
  )
}
