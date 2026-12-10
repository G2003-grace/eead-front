import type { Action, Module } from './types'

export const MODULES: Module[] = ['dimes', 'offrandes', 'dons', 'fideles', 'rapports', 'depenses', 'membres']
/** Actions réservées au pasteur par l'API (non délégables) */
// Base des membres : un collaborateur peut seulement ajouter ; la consultation reste au pasteur
export const RESERVE_PASTEUR: Partial<Record<Module, Action[]>> = { depenses: ['annuler'], membres: ['voir', 'modifier', 'annuler'] }
export const ACTIONS: Action[] = ['voir', 'ajouter', 'modifier', 'annuler']
export const fcfa = (n: number): string => new Intl.NumberFormat('fr-FR').format(n) + ' FCFA'
/** Tendance signée : « +12,4 % » ou « -3,0 % ». */
export const tendance = (n: number): string => `${n > 0 ? '+' : ''}${n.toFixed(1).replace('.', ',')} %`
/** Date du jour AAAA-MM-JJ en heure locale (toISOString donnerait la date UTC). */
export const aujourdhui = (): string => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** Départements de l'église (valeur enregistrée pour chaque fidèle). */
export const DEPARTEMENTS = ['Homme', 'Femme', 'Jeune garçon', 'Jeune fille', 'Enfants et ados']

/** Catégories d'offrandes proposées lors de la saisie et du filtrage. */
export const OFFRANDE_SUPPLEMENTAIRE = 'Offrandes supplémentaires'
export const OFFRANDE_AUTRE = 'Autre'
export const CATEGORIES_OFFRANDES = [
  'Offrandes Dimanche',
  'Offrandes mardi',
  'Offrandes du jeudi',
  'Journée JAD',
  'Journée ASC',
  'Journée AHC',
  'Journée EDL',
  'Journée des enfants',
  OFFRANDE_SUPPLEMENTAIRE,
  OFFRANDE_AUTRE,
] as const
/** Libellés au pluriel utilisés dans les rapports. */
export const LIBELLES_DEPARTEMENTS: Record<string, string> = {
  Homme: 'Hommes', Femme: 'Femmes', 'Jeune garçon': 'Jeunes garçons', 'Jeune fille': 'Jeunes filles', 'Enfants et ados': 'Enfants et ados',
}
/** Groupe des fidèles sans département ou avec un ancien département (ex. « Jeune ») à préciser. */
export const NON_CLASSE = 'À classer'
/** Département reconnu d'un fidèle, ou « À classer ». */
export const departementDe = (d?: string | null): string => {
  if (d === 'Enfant' || d === 'Ado') return 'Enfants et ados'
  return d && DEPARTEMENTS.includes(d) ? d : NON_CLASSE
}
/** Libellé pluriel d'un département pour les rapports. */
export const libelleDepartement = (d: string): string => LIBELLES_DEPARTEMENTS[d] ?? d
/** Classe CSS de l'étiquette d'un département (sans espace ni accent). */
export const classeDepartement = (d?: string | null): string =>
  'dep-' + departementDe(d).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z]+/g, '-')
