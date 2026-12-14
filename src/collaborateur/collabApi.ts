// Données de l'espace collaborateur : appels à l'API Laravel (dossier EEAD).
import type { Action, Module, Perms } from '../lib/types'
import { api, dateLocale, heureLocale, tout } from '../lib/http'
import { nomAuteur } from '../lib/apiTypes'
import type { BCloture, BDime, BFidele, BHistorique, BOffrande, BUser } from '../lib/apiTypes'
import type { FideleImportPayload } from '../lib/importFideles'
import type { ActionC, CompteCollab, Dime, FideleC, Mode, ModuleActionC, NouveauFideleC, OffrandeC, Statut, TypeActionC } from './types'

export const SEANCES = ['Dimanche culte', 'Enseignement Mardi', 'Culte Jeudi', "Culte d'actions de grâces", 'Offrande spéciale']

// ---- Session du collaborateur connecté ----
let session: CompteCollab = { id: '', nom: '', prenom: '', email: '', telephone: '', role: 'Collaborateur', depuis: '', actif: true, perms: {} }

/** Construit le compte collaborateur à partir du profil renvoyé par POST /auth/login ou GET /auth/me. */
export function compteDepuis(u: BUser): CompteCollab {
  return {
    id: u.id, nom: u.nom, prenom: u.prenom, email: u.email, telephone: u.telephone ?? '',
    role: u.fonction || 'Collaborateur', depuis: (u.created_at ?? '').slice(0, 10), actif: u.is_active,
    perms: (u.permissions ?? {}) as Perms,
  }
}
/** Ouvre la session après la connexion. */
export function ouvrirSession(u: BUser): CompteCollab { session = compteDepuis(u); return session }
/** Collaborateur actuellement connecté. */
export const collab = (): CompteCollab => session
export const can = (m: Module, a: Action = 'voir'): boolean =>
  !!session.perms[m]?.[a] || (a === 'supprimer' && !!(session.perms[m] as Record<string, boolean> | undefined)?.annuler)

// ---- Conversions API → front ----
const MODES: Mode[] = ['Espèces', 'Mobile Money', 'Virement bancaire']
const versFidele = (f: BFidele): FideleC => ({
  id: f.id, carnet: f.numero_carnet, nom: f.nom, prenom: f.prenom,
  statut: (f.statut === 'Membre' || f.statut === 'Sous discipline' ? f.statut : null) as Statut,
  telephone: f.telephone ?? '', quartier: f.quartier ?? '', departement: f.departement ?? undefined,
  membreDepuis: (f.date_adhesion ?? f.created_at ?? '').slice(0, 7), baptise: !!f.baptise,
  notePastorale: f.note_pastorale ?? undefined,
})
export const versDime = (d: BDime): Dime => ({
  id: d.id, fideleId: d.fidele_id, date: d.date_collecte.slice(0, 10), heure: heureLocale(d.created_at),
  montant: Number(d.montant), mode: (MODES.includes(d.mode_paiement as Mode) ? d.mode_paiement : 'Espèces') as Mode,
  reference: d.reference_paiement ?? undefined,
  culte: d.culte, recu: d.numero_recu ?? '', auteur: d.user_id ?? undefined, auteurNom: nomAuteur(d.enregistre_par),
})
const versOffrande = (o: BOffrande): OffrandeC => ({
  id: o.id, date: o.date_collecte.slice(0, 10), heure: heureLocale(o.created_at).slice(0, 5),
  categorie: o.categorie ?? undefined,
  seance: o.seance ?? o.description ?? o.categorie ?? 'Offrande', montant: Number(o.montant), recu: o.numero_recu ?? '',
  mode: o.mode_paiement, reference: o.reference_paiement ?? undefined,
  auteur: o.user_id ?? undefined, auteurNom: nomAuteur(o.enregistre_par),
})

// ---- Fonctions d'accès ----
export async function getFideles(): Promise<FideleC[]> {
  return (await tout<BFidele>('/fideles')).map(versFidele)
}
export async function addFideleC(n: NouveauFideleC): Promise<{ ok: boolean; erreur?: string }> {
  try {
    await api('/fideles', { method: 'POST', sansBanniereErreur: true, body: { nom: n.nom, prenom: n.prenom, numero_carnet: n.carnet, telephone: n.telephone, departement: n.departement } })
    return { ok: true }
  } catch (e) { return { ok: false, erreur: e instanceof Error ? e.message : "L'enregistrement a échoué." } }
}
export async function importerFidelesC(fideles: FideleImportPayload[]): Promise<{ ok: boolean; importes?: number; ignores?: number; erreur?: string }> {
  try {
    const r = await api<{ importes: number; ignores: number }>('/fideles/import', { method: 'POST', body: { fideles } })
    return { ok: true, importes: r.importes, ignores: r.ignores }
  } catch (e) { return { ok: false, erreur: e instanceof Error ? e.message : "L'importation a échoué." } }
}
/** Prochain numéro de carnet libre, proposé par le serveur. */
/** Dîmes validées et non annulées (RM-14). */
export async function getDimes(): Promise<Dime[]> {
  return (await tout<BDime>('/dimes')).filter((d) => !d.annulee).map(versDime)
}
export async function addDime(d: { fideleId: string; date: string; montant: number; mode: Mode; reference?: string; culte: string }): Promise<Dime> {
  const r = await api<BDime>('/dimes', { method: 'POST', sansBanniereErreur: true, body: { fidele_id: d.fideleId, date_collecte: d.date, montant: d.montant, mode_paiement: d.mode, reference_paiement: d.mode === 'Espèces' ? null : d.reference?.trim() || null, culte: d.culte } })
  return versDime(r)
}
/** Modification d'un fidèle (carnet, nom, prénom) depuis le registre, tracée dans le journal. */
export async function modifierFideleChampC(id: string, maj: { carnet?: string; nom?: string; prenom?: string }): Promise<{ ok: boolean; erreur?: string }> {
  try {
    const corps: Record<string, string> = {}
    if (maj.carnet !== undefined) corps.numero_carnet = maj.carnet.trim()
    if (maj.nom !== undefined) corps.nom = maj.nom.trim()
    if (maj.prenom !== undefined) corps.prenom = maj.prenom.trim()
    await api(`/fideles/${id}`, { method: 'PUT', sansBanniereErreur: true, body: corps })
    return { ok: true }
  } catch (e) { return { ok: false, erreur: e instanceof Error ? e.message : 'La modification a échoué.' } }
}
/** Correction avec motif optionnel, tracée dans le journal (RM-06). */
export async function modifierDime(id: string, montant: number, motif?: string): Promise<void> {
  await api(`/dimes/${id}`, { method: 'PUT', sansBanniereErreur: true, body: { montant, ...(motif?.trim() ? { note_correction: motif.trim() } : {}) } })
}
export async function supprimerDimeC(id: string): Promise<void> {
  await api(`/dimes/${id}`, { method: 'DELETE' })
}
export async function supprimerFideleC(id: string): Promise<void> {
  await api(`/fideles/${id}`, { method: 'DELETE' })
}

export async function getOffrandes(): Promise<OffrandeC[]> {
  return (await tout<BOffrande>('/offrandes')).filter((o) => !o.annulee).map(versOffrande)
}
export async function addOffrande(o: { date: string; categorie: string; seance?: string; montant: number }): Promise<OffrandeC> {
  return versOffrande(await api<BOffrande>('/offrandes', {
    method: 'POST',
    sansBanniereErreur: true,
    body: { date_collecte: o.date, categorie: o.categorie, seance: o.seance?.trim() || null, montant: o.montant },
  }))
}
export async function modifierOffrande(id: string, montant: number): Promise<void> {
  await api(`/offrandes/${id}`, { method: 'PUT', sansBanniereErreur: true, body: { montant } })
}
export async function supprimerOffrandeC(id: string): Promise<void> {
  await api(`/offrandes/${id}`, { method: 'DELETE' })
}

export async function getClotures(): Promise<string[]> {
  return (await api<BCloture[]>('/clotures')).map((c) => c.date_collecte.slice(0, 10))
}
export async function cloturerSeance(date: string): Promise<void> {
  await api('/clotures', { method: 'POST', body: { date_collecte: date } })
}

// ---- Historique personnel (« Mon profil ») ----
const TYPES: Record<string, [TypeActionC, ModuleActionC]> = {
  connexion: ['Connexion', 'Session'], mot_de_passe_modifie: ['Modification', 'Session'],
  dime_enregistree: ['Ajout', 'Dîmes'], dime_corrigee: ['Modification', 'Dîmes'], dime_annulee: ['Annulation', 'Dîmes'], caisse_cloturee: ['Clôture', 'Dîmes'],
  offrande_enregistree: ['Ajout', 'Offrandes'], offrande_modifiee: ['Modification', 'Offrandes'], offrande_annulee: ['Annulation', 'Offrandes'],
  fidele_cree: ['Ajout', 'Fidèles'], fidele_modifie: ['Modification', 'Fidèles'],
  membre_cree: ['Ajout', 'Membres'],
  utilisateur_cree: ['Ajout', 'Comptes'], permissions_modifiees: ['Modification', 'Comptes'],
}
const nombre = (v: unknown): number | undefined => (v === undefined || v === null || v === '' ? undefined : Number(v))

export const versAction = (h: BHistorique): ActionC => {
  const [type, module] = TYPES[h.action] ?? ['Autre', 'Session']
  const d = h.details ?? {}
  return {
    id: h.id, auteur: h.user_id ?? '', date: dateLocale(h.created_at), heure: heureLocale(h.created_at), type, module,
    description: d.description ?? h.action.replace(/_/g, ' '),
    ancien: nombre(d.ancien_montant), nouveau: nombre(d.nouveau_montant), montant: nombre(d.montant), ref: d.numero_recu,
  }
}
export async function getMesActions(): Promise<ActionC[]> {
  return (await tout<BHistorique>('/auth/activites')).map(versAction)
}
