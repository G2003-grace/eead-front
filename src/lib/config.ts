import type { Action, Module } from './types'

export const MODULES: Module[] = ['dimes', 'offrandes', 'dons', 'fideles', 'rapports', 'depenses']
/** Actions réservées au pasteur par l'API (non délégables) */
export const RESERVE_PASTEUR: Partial<Record<Module, Action[]>> = { depenses: ['annuler'] }
export const ACTIONS: Action[] = ['voir', 'ajouter', 'modifier', 'annuler']
export const fcfa = (n: number): string => new Intl.NumberFormat('fr-FR').format(n) + ' FCFA'
/** Tendance signée : « +12,4 % » ou « -3,0 % ». */
export const tendance = (n: number): string => `${n > 0 ? '+' : ''}${n.toFixed(1).replace('.', ',')} %`
/** Date du jour AAAA-MM-JJ en heure locale (toISOString donnerait la date UTC). */
export const aujourdhui = (): string => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export const DEPARTEMENTS = ['Homme', 'Femme', 'Jeune', 'Ado', 'Enfant']
