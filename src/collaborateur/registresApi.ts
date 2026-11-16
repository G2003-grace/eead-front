// Calculs des registres (mensuel, annuel) et du tableau de bord collaborateur.
// Fonctions pures : elles resteront valables quand les données viendront du back-end.
import { isoLocal, MOIS } from './util'
import type { Dime, FideleC, OffrandeC } from './types'

export const MOIS_COURTS = ['Janv', 'Févr', 'Mars', 'Avr', 'Mai', 'Juin', 'Juil', 'Août', 'Sept', 'Oct', 'Nov', 'Déc']

// TODO back-end : objectifs fixés par le pasteur dans Paramètres
export const OBJECTIF_MENSUEL = 1_000_000
export const OBJECTIF_TOTAL = 2_500_000

// TODO back-end : dépôt bancaire et visa réels (saisis par le trésorier / le pasteur)
export const DEPOT = { libelle: 'Dépôt bancaire (démo)', detail: 'Bordereau à renseigner', valide: '—' }
export const VISA = { titre: 'Visa du Pasteur', approuve: '—' }

/** Mois courant au format AAAA-MM (heure locale). */
export const moisCourant = (): string => isoLocal(new Date()).slice(0, 7)

/** Mois précédent d'un AAAA-MM (gère le passage de janvier à décembre). */
export function moisPrecedent(mois: string): string {
  const [a, m] = mois.split('-').map(Number)
  return m === 1 ? `${a - 1}-12` : `${a}-${String(m - 1).padStart(2, '0')}`
}

/** Les n mois se terminant par `mois`, du plus ancien au plus récent. */
export function moisPrecedents(mois: string, n: number): string[] {
  const out = [mois]
  while (out.length < n) out.unshift(moisPrecedent(out[0]))
  return out
}

/** « Octobre » pour « 2026-10 ». */
export const nomMois = (mois: string): string => MOIS[Number(mois.slice(5, 7)) - 1] ?? ''

/** Dates (AAAA-MM-JJ) de tous les dimanches d'un mois. */
export function dimanchesDuMois(mois: string): string[] {
  const [a, m] = mois.split('-').map(Number)
  const d = new Date(a, m - 1, 1, 12)
  while (d.getDay() !== 0) d.setDate(d.getDate() + 1)
  const out: string[] = []
  while (d.getMonth() === m - 1) { out.push(isoLocal(d)); d.setDate(d.getDate() + 7) }
  return out
}

export const somme = (l: { montant: number }[]): number => l.reduce((s, x) => s + x.montant, 0)
export const totalMois = (dimes: Dime[], mois: string): number => somme(dimes.filter((d) => d.date.startsWith(mois)))
export const totalOffrandesMois = (offrandes: OffrandeC[], mois: string): number => somme(offrandes.filter((o) => o.date.startsWith(mois)))

/** Dîmes rattachées à un fidèle connu (les dîmes orphelines ne comptent pas dans les registres). */
export function avecHistorique(fideles: FideleC[], dimes: Dime[]): Dime[] {
  const ids = new Set(fideles.map((f) => f.id))
  return dimes.filter((d) => ids.has(d.fideleId))
}

/** Un mois est rapproché quand toutes ses séances de collecte ont été clôturées. */
export const moisClos = (_mois: string, clotures: string[], dates: string[]): boolean =>
  dates.length > 0 && dates.every((d) => clotures.includes(d))
