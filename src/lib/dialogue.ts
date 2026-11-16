// Fenêtres de confirmation / saisie et messages « ✓ Enregistré » propres à l'application
// (remplacent les fenêtres du navigateur « localhost indique… »).
import { useSyncExternalStore } from 'react'
import { sonErreur, sonSucces } from './son'

export interface OptionsDialogue {
  titre?: string
  /** Libellé du bouton de validation */
  confirmer?: string
  /** Bouton rouge (action irréversible ou sensible) */
  danger?: boolean
}
export interface OptionsSaisie extends OptionsDialogue {
  valeur?: string
  /** Champ montant : chiffres uniquement */
  numerique?: boolean
  /** Le bouton reste grisé tant que le champ est vide */
  requis?: boolean
  libelle?: string
}

export type Dialogue =
  | ({ type: 'confirmer'; message: string; resoudre: (v: boolean) => void } & OptionsDialogue)
  | ({ type: 'saisir'; message: string; resoudre: (v: string | null) => void } & OptionsSaisie)

export interface Toast { id: number; ok: boolean; texte: string }

interface Etat { file: Dialogue[]; toasts: Toast[] }
let etat: Etat = { file: [], toasts: [] }
const ecouteurs = new Set<() => void>()
const changer = (e: Etat) => { etat = e; ecouteurs.forEach((f) => f()) }

export function useDialogues(): Etat {
  return useSyncExternalStore((f) => { ecouteurs.add(f); return () => { ecouteurs.delete(f) } }, () => etat)
}

/** Demande une confirmation. Résout true si l'utilisateur confirme. */
export function confirmer(message: string, opts: OptionsDialogue = {}): Promise<boolean> {
  return new Promise((resoudre) => changer({ ...etat, file: [...etat.file, { type: 'confirmer', message, ...opts, resoudre }] }))
}

/** Demande une saisie (montant, motif…). Résout le texte saisi, ou null si annulé. */
export function saisir(message: string, opts: OptionsSaisie = {}): Promise<string | null> {
  return new Promise((resoudre) => changer({ ...etat, file: [...etat.file, { type: 'saisir', message, ...opts, resoudre }] }))
}

/** Ferme le dialogue affiché (appelé par la fenêtre elle-même). */
export function fermerDialogue(): void {
  changer({ ...etat, file: etat.file.slice(1) })
}

let compteur = 0
/** Message bref en bas de l'écran, accompagné d'un son. */
export function notifier(ok: boolean, texte: string): void {
  const id = ++compteur
  changer({ ...etat, toasts: [...etat.toasts.slice(-2), { id, ok, texte }] })
  if (ok) sonSucces(); else sonErreur()
  setTimeout(() => changer({ ...etat, toasts: etat.toasts.filter((t) => t.id !== id) }), ok ? 2600 : 5000)
}
