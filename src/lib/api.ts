// Point d'accès unique aux données de l'espace Pasteur : appels à l'API Laravel (dossier EEAD).
// Les écrans gardent leurs formes de données ; ce fichier convertit les réponses de l'API.
import { MODELES, PARAMETRES } from './demo'
import { api, dateLocale, envoyerFichier, heureLocale, ouvrirFichier, telecharger, tout } from './http'
import { nomAuteur } from './apiTypes'
import type { BDepense, BDime, BFidele, BHistorique, BOffrande, BUser } from './apiTypes'
import type { FideleImportPayload } from './importFideles'
import type {
  Collaborateur, DashboardData, Depense, NouvelleDepense, DimesData, EntreeJournal, Fidele, JournalData, MajFidele, ModePaiement,
  NouveauCollaborateur, NouveauFidele, NouveauVersement, NouvelleOffrande, Offrande, OffrandesData, Parametres, Perms,
  RapportData, TypeAction,
} from './types'

const erreur = (e: unknown, defaut: string): string => (e instanceof Error ? e.message : defaut)
const iso = (d: Date): string => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const fcfa = (n: number): string => new Intl.NumberFormat('fr-FR').format(n) + ' FCFA'
const MOIS_COURTS = ['Janv', 'Févr', 'Mars', 'Avr', 'Mai', 'Juin', 'Juil', 'Août', 'Sept', 'Oct', 'Nov', 'Déc']

// ---------------------------------------------------------------- Fidèles
const dimesValides = async (): Promise<BDime[]> => (await tout<BDime>('/dimes')).filter((d) => !d.annulee)

const versFidele = (f: BFidele, dimes: BDime[] = []): Fidele => ({
  id: f.id, carnet: f.numero_carnet, nom: f.nom, prenom: f.prenom, departement: f.departement ?? '',
  telephone: f.telephone ?? '', email: f.email ?? '', adresse: f.adresse ?? f.quartier ?? '',
  membre: f.statut === 'Membre', adhesion: f.date_adhesion ?? f.created_at.slice(0, 10),
  dateBapteme: f.date_bapteme ?? null,
  contributions: dimes.filter((d) => d.fidele_id === f.id).slice(0, 5)
    .map((d) => ({ libelle: `Dîme (${d.mode_paiement})`, date: d.date_collecte.slice(0, 10), montant: Number(d.montant) })),
})

export async function getFideles(): Promise<Fidele[]> {
  const [fideles, dimes] = await Promise.all([tout<BFidele>('/fideles'), dimesValides()])
  return fideles.map((f) => versFidele(f, dimes))
}

export async function addFidele(n: NouveauFidele): Promise<{ ok: boolean; fidele?: Fidele; erreur?: string }> {
  try {
    const f = await api<BFidele>('/fideles', { method: 'POST', sansBanniereErreur: true, body: { nom: n.nom, prenom: n.prenom, numero_carnet: n.carnet, telephone: n.telephone, departement: n.departement, date_bapteme: n.dateBapteme || null, baptise: Boolean(n.dateBapteme) } })
    return { ok: true, fidele: versFidele(f) }
  } catch (e) { return { ok: false, erreur: erreur(e, "L'enregistrement a échoué.") } }
}

export async function updateFidele(id: string, maj: MajFidele): Promise<{ ok: boolean; fidele?: Fidele; erreur?: string }> {
  try {
    const corps: Record<string, unknown> = {}
    if (maj.nom !== undefined) corps.nom = maj.nom
    if (maj.prenom !== undefined) corps.prenom = maj.prenom
    if (maj.carnet !== undefined) corps.numero_carnet = maj.carnet
    if (maj.telephone !== undefined) corps.telephone = maj.telephone
    if (maj.departement !== undefined) corps.departement = maj.departement
    if (maj.email !== undefined) corps.email = maj.email || null
    if (maj.adresse !== undefined) corps.adresse = maj.adresse || null
    if (maj.membre !== undefined) corps.statut = maj.membre ? 'Membre' : null
    if (maj.dateBapteme !== undefined) {
      corps.date_bapteme = maj.dateBapteme || null
      corps.baptise = Boolean(maj.dateBapteme)
    }
    const f = await api<BFidele>(`/fideles/${id}`, { method: 'PUT', sansBanniereErreur: true, body: corps })
    const dimes = (await tout<BDime>('/dimes', { fidele_id: id })).filter((d) => !d.annulee)
    return { ok: true, fidele: versFidele(f, dimes) }
  } catch (e) { return { ok: false, erreur: erreur(e, 'La modification a échoué.') } }
}

export interface ResultatImportFideles {
  importes: number
  ignores: number
  carnetsIgnores: string[]
  fideles: Fidele[]
}

export async function supprimerFidele(id: string): Promise<{ ok: boolean; erreur?: string }> {
  try { await api(`/fideles/${id}`, { method: 'DELETE' }); return { ok: true } } catch (e) { return { ok: false, erreur: erreur(e, 'La suppression a échoué.') } }
}

export async function supprimerDime(id: string): Promise<{ ok: boolean; erreur?: string }> {
  try { await api(`/dimes/${id}`, { method: 'DELETE' }); return { ok: true } } catch (e) { return { ok: false, erreur: erreur(e, 'La suppression a échoué.') } }
}

export async function supprimerOffrande(id: string): Promise<{ ok: boolean; erreur?: string }> {
  try { await api(`/offrandes/${id}`, { method: 'DELETE' }); return { ok: true } } catch (e) { return { ok: false, erreur: erreur(e, 'La suppression a échoué.') } }
}

export async function importerFideles(fideles: FideleImportPayload[]): Promise<{ ok: boolean; resultat?: ResultatImportFideles; erreur?: string }> {
  try {
    const r = await api<{ importes: number; ignores: number; carnets_ignores: string[]; fideles: BFidele[] }>('/fideles/import', {
      method: 'POST',
      body: { fideles },
    })
    return {
      ok: true,
      resultat: {
        importes: r.importes,
        ignores: r.ignores,
        carnetsIgnores: r.carnets_ignores ?? [],
        fideles: (r.fideles ?? []).map((f) => versFidele(f)),
      },
    }
  } catch (e) { return { ok: false, erreur: erreur(e, "L'importation a échoué.") } }
}

// ---------------------------------------------------------------- Collaborateurs
const versCollab = (u: BUser): Collaborateur => ({
  id: u.id, nom: u.nom, prenom: u.prenom, email: u.email, role: u.fonction || 'Collaborateur', actif: u.is_active, admin: false,
  telephone: u.telephone ?? '', permissions: (u.permissions ?? {}) as Perms, derniereConnexion: u.derniere_connexion,
  accesLibre: Boolean(u.acces_libre),
  horaires: (u.horaires as Collaborateur['horaires']) ?? null,
  motDePasse: u.mot_de_passe_temporaire ?? null,
  emailEnvoye: u.email_envoye, emailErreur: u.email_erreur ?? null,
})

export async function getCollaborateurs(): Promise<Collaborateur[]> {
  return (await tout<BUser>('/users')).map(versCollab)
}

/** Le rôle choisi applique son modèle de permissions (§3.3) ; le pasteur ajuste ensuite. */
export async function addCollaborateur(n: NouveauCollaborateur): Promise<{ ok: boolean; collaborateur?: Collaborateur; erreur?: string }> {
  try {
    const u = await api<BUser>('/users', { method: 'POST', sansBanniereErreur: true, body: { nom: n.nom, prenom: n.prenom, email: n.email, telephone: n.telephone, fonction: n.role, permissions: MODELES[n.role] ?? {} } })
    return { ok: true, collaborateur: versCollab(u) }
  } catch (e) { return { ok: false, erreur: erreur(e, "L'ajout a échoué.") } }
}

export async function updateCollaborateur(id: string, n: NouveauCollaborateur): Promise<{ ok: boolean; collaborateur?: Collaborateur; erreur?: string }> {
  try {
    const u = await api<BUser>(`/users/${id}`, {
      method: 'PUT',
      sansBanniereErreur: true,
      body: { nom: n.nom, prenom: n.prenom, email: n.email, telephone: n.telephone ?? null, fonction: n.role },
    })
    return { ok: true, collaborateur: versCollab(u) }
  } catch (e) { return { ok: false, erreur: erreur(e, 'La modification a échoué.') } }
}

export async function updateHorairesCollaborateur(
  id: string,
  accesLibre: boolean,
  horaires: Collaborateur['horaires'],
): Promise<{ ok: boolean; collaborateur?: Collaborateur; erreur?: string }> {
  try {
    const u = await api<BUser>(`/users/${id}`, {
      method: 'PUT',
      sansBanniereErreur: true,
      body: { acces_libre: accesLibre, horaires },
    })
    return { ok: true, collaborateur: versCollab(u) }
  } catch (e) { return { ok: false, erreur: erreur(e, 'La mise à jour des horaires a échoué.') } }
}

export async function getPermissions(c: Collaborateur): Promise<Perms> {
  const u = await api<BUser>(`/users/${c.id}`)
  return structuredClone((u.permissions ?? {}) as Perms)
}

export async function savePermissions(c: Collaborateur, perms: Perms): Promise<{ ok: boolean }> {
  try { await api(`/users/${c.id}/permissions`, { method: 'PUT', body: { permissions: perms } }); return { ok: true } } catch { return { ok: false } }
}

/** Active / désactive un compte (RM-08). */
export async function basculerCollaborateur(c: Collaborateur): Promise<{ ok: boolean; actif?: boolean; erreur?: string }> {
  try { const r = await api<{ is_active: boolean }>(`/users/${c.id}/toggle`, { method: 'PATCH' }); return { ok: true, actif: r.is_active } } catch (e) { return { ok: false, erreur: erreur(e, 'Échec.') } }
}

/** Nouveau mot de passe temporaire à communiquer au collaborateur (§5.5). */
export async function reinitialiserMotDePasse(c: Collaborateur): Promise<{ ok: boolean; motDePasse?: string; emailEnvoye?: boolean; emailErreur?: string | null; erreur?: string }> {
  try { const r = await api<{ mot_de_passe_temporaire: string; email_envoye?: boolean; email_erreur?: string | null }>(`/users/${c.id}/reinitialiser`, { method: 'POST' }); return { ok: true, motDePasse: r.mot_de_passe_temporaire, emailEnvoye: r.email_envoye, emailErreur: r.email_erreur } } catch (e) { return { ok: false, erreur: erreur(e, 'Échec.') } }
}

// ---------------------------------------------------------------- Dîmes
export async function addVersement(v: NouveauVersement): Promise<{ ok: boolean; versement?: { id: string; fideleId: string; date: string; montant: number; mode?: string; reference?: string }; erreur?: string }> {
  try {
    const mode = v.mode ?? 'Espèces'
    const r = await api<BDime>('/dimes', { method: 'POST', sansBanniereErreur: true, body: { fidele_id: v.fideleId, date_collecte: v.date, montant: v.montant, mode_paiement: mode, reference_paiement: mode === 'Espèces' ? null : v.reference?.trim() || null } })
    return { ok: true, versement: { id: r.id, fideleId: r.fidele_id, date: r.date_collecte.slice(0, 10), montant: Number(r.montant), mode: r.mode_paiement, reference: r.reference_paiement ?? undefined } }
  } catch (e) { return { ok: false, erreur: erreur(e, "L'enregistrement a échoué.") } }
}

export async function updateVersement(id: string, montant: number, motif?: string): Promise<{ ok: boolean; erreur?: string }> {
  try {
    await api(`/dimes/${id}`, { method: 'PUT', sansBanniereErreur: true, body: { montant, ...(motif ? { note_correction: motif } : {}) } })
    return { ok: true }
  } catch (e) { return { ok: false, erreur: erreur(e, 'La correction a échoué.') } }
}

export async function getDimes(): Promise<DimesData> {
  const [fideles, dimes] = await Promise.all([tout<BFidele>('/fideles'), dimesValides()])
  return {
    totalFideles: fideles.length,
    membres: fideles
      .map((f) => ({ id: f.id, carnet: f.numero_carnet, nom: f.nom, prenom: f.prenom, departement: f.departement ?? '' }))
      .sort((a, b) => a.carnet.localeCompare(b.carnet)),
    versements: dimes.map((d) => ({ id: d.id, fideleId: d.fidele_id, date: d.date_collecte.slice(0, 10), montant: Number(d.montant), mode: d.mode_paiement, reference: d.reference_paiement ?? undefined })),
  }
}

// ---------------------------------------------------------------- Tableau de bord (calculé à partir des opérations)
const quand = (isoDate: string): string => {
  const d = new Date(isoDate)
  const auj = iso(new Date())
  const hier = iso(new Date(Date.now() - 86400000))
  const h = d.toTimeString().slice(0, 5)
  const jour = iso(d)
  return jour === auj ? `Aujourd'hui, ${h}` : jour === hier ? `Hier, ${h}` : d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })
}
const initialesDe = (nom: string): string => nom.split(/[\s-]+/).filter(Boolean).map((p) => p[0]).slice(0, 2).join('').toUpperCase()

export async function getDashboard(): Promise<DashboardData> {
  const [dimes, offrandes, histo, deps] = await Promise.all([dimesValides(), tout<BOffrande>('/offrandes'), api<{ data: BHistorique[] }>('/historiques', { query: { per_page: 6 } }), toutesDepenses()])
  const sorties = deps.map((x) => ({ montant: x.montant, date_collecte: x.date_depense }))
  const offr = offrandes.filter((o) => !o.annulee)
  const maintenant = new Date()
  const cleMois = (k: number): string => { const d = new Date(maintenant.getFullYear(), maintenant.getMonth() - k, 1); return iso(d).slice(0, 7) }
  const somme = (l: { montant: string; date_collecte: string }[], mois: string) => l.filter((x) => x.date_collecte.startsWith(mois)).reduce((s, x) => s + Number(x.montant), 0)
  const tend = (l: { montant: string; date_collecte: string }[]) => { const a = somme(l, cleMois(0)), b = somme(l, cleMois(1)); return b ? Math.round(((a - b) / b) * 1000) / 10 : 0 }
  const annee = String(maintenant.getFullYear())
  const totalAnnee = (l: { montant: string; date_collecte: string }[]) => l.filter((x) => x.date_collecte.startsWith(annee)).reduce((s, x) => s + Number(x.montant), 0)

  const transactions = [
    ...dimes.map((d) => ({ id: d.id, nom: d.fidele ? `${d.fidele.prenom} ${d.fidele.nom}` : 'Fidèle', categorie: 'Dîme' as const, t: d.created_at, montant: Number(d.montant) })),
    ...offr.map((o) => {
      const libelle = o.categorie
        ? (o.seance && o.seance !== o.categorie ? `${o.categorie} (${o.seance})` : o.categorie)
        : (o.seance ?? o.description ?? 'culte')
      return { id: o.id, nom: `Offrande — ${libelle}`, categorie: 'Offrande' as const, t: o.created_at, montant: Number(o.montant) }
    }),
  ].sort((a, b) => b.t.localeCompare(a.t)).slice(0, 10).map(({ t, ...x }) => ({ ...x, quand: quand(t) }))

  return {
    dimes: { total: totalAnnee(dimes), tendance: tend(dimes) },
    offrandes: { total: totalAnnee(offr), tendance: tend(offr) },
    dons: { total: 0, tendance: 0 }, // module Dons pas encore disponible dans l'API
    depenses: { total: totalAnnee(sorties), tendance: tend(sorties) },
    solde: { entrees: somme(dimes, cleMois(0)) + somme(offr, cleMois(0)), sorties: somme(sorties, cleMois(0)) },
    mois: Array.from({ length: 12 }, (_, i) => { const k = cleMois(11 - i); return { label: MOIS_COURTS[Number(k.slice(5, 7)) - 1], total: somme(dimes, k) + somme(offr, k), sorties: somme(sorties, k) } }),
    transactions,
    activites: histo.data.map((h) => { const nom = h.user ? `${h.user.prenom} ${h.user.nom}` : 'Système'; return { id: h.id, initiales: initialesDe(nom), nom, action: h.details?.description ?? h.action.replace(/_/g, ' '), quand: quand(h.created_at) } }),
  }
}

// ---------------------------------------------------------------- Paramètres (§5.8)
interface BParametres { eglise: Parametres['eglise']; notifications: Parametres['notifications']; securite: { doubleFacteur: boolean } }

function normaliserParametres(x: BParametres, me: Pick<BUser, 'nom' | 'prenom' | 'email' | 'telephone'>): Parametres {
  const e = x.eglise ?? ({} as Partial<Parametres['eglise']>)
  const n = x.notifications ?? ({} as Partial<Parametres['notifications']>)
  return {
    ...structuredClone(PARAMETRES),
    eglise: {
      nom: e.nom ?? PARAMETRES.eglise.nom,
      enregistrement: e.enregistrement ?? '',
      adresse: e.adresse ?? '',
      email: e.email ?? '',
      telephone: e.telephone ?? '',
    },
    notifications: {
      alerteDon: Boolean(n.alerteDon ?? PARAMETRES.notifications.alerteDon),
      rapportHebdo: Boolean(n.rapportHebdo ?? PARAMETRES.notifications.rapportHebdo),
    },
    pasteur: {
      nom: me.nom ?? '',
      prenom: me.prenom ?? '',
      email: me.email ?? '',
      telephone: me.telephone ?? '',
      doubleFacteur: Boolean(x.securite?.doubleFacteur),
    },
  }
}

export async function getParametres(): Promise<Parametres> {
  const [x, me] = await Promise.all([api<BParametres>('/parametres'), api<BUser>('/auth/me')])
  return normaliserParametres(x, me)
}

/** Enregistre les paramètres de l'église et, s'ils ont changé, le nom / prénom / email de connexion du pasteur. */
export async function saveParametres(p: Parametres, avant?: Parametres): Promise<{ ok: boolean; erreur?: string; emailModifie?: boolean; parametres?: Parametres }> {
  try {
    const egliseNettoyee = {
      nom: p.eglise.nom.trim(),
      enregistrement: p.eglise.enregistrement.trim(),
      adresse: p.eglise.adresse.trim(),
      email: p.eglise.email.trim().toLowerCase(),
      telephone: p.eglise.telephone.trim(),
    }
    const majParams = await api<BParametres>('/parametres', {
      method: 'PUT',
      body: { eglise: egliseNettoyee, notifications: p.notifications, securite: { doubleFacteur: p.pasteur.doubleFacteur } },
    })
    const a = avant?.pasteur
    const champs = ['nom', 'prenom', 'email', 'telephone'] as const
    const pasteurNettoye = {
      nom: p.pasteur.nom.trim(),
      prenom: p.pasteur.prenom.trim(),
      email: p.pasteur.email.trim().toLowerCase(),
      telephone: p.pasteur.telephone.trim(),
    }
    let majProfil: Pick<BUser, 'nom' | 'prenom' | 'email' | 'telephone'> = pasteurNettoye
    if (!a || champs.some((k) => p.pasteur[k] !== a[k])) {
      majProfil = await api<BUser>('/auth/profil', {
        method: 'PUT',
        body: { ...pasteurNettoye, telephone: pasteurNettoye.telephone || null },
      })
    }
    return {
      ok: true,
      emailModifie: !!a && a.email.trim().toLowerCase() !== pasteurNettoye.email,
      parametres: normaliserParametres(majParams, majProfil),
    }
  } catch (e) { return { ok: false, erreur: erreur(e, "Les paramètres n'ont pas pu être enregistrés.") } }
}
// ---------------------------------------------------------------- Sauvegarde (pasteur)
export interface InfoSauvegarde { date: string | null; par: string | null }
export async function getDerniereSauvegarde(): Promise<InfoSauvegarde> {
  try { return await api<InfoSauvegarde>('/sauvegardes/derniere') } catch { return { date: null, par: null } }
}
/** Le serveur prépare l'archive complète ; elle se télécharge sur l'appareil du pasteur. */
export async function sauvegarderMaintenant(): Promise<{ ok: boolean; fichier?: string; erreur?: string }> {
  try { return { ok: true, fichier: await telecharger('/sauvegardes', 'POST', 'sauvegarde-eead.zip') } } catch (e) { return { ok: false, erreur: erreur(e, 'La sauvegarde a échoué.') } }
}

// ---------------------------------------------------------------- Plages horaires (pasteur)
export interface Plage { id: string; jour_semaine: number; jour: string; heure_debut: string; heure_fin: string; is_active: boolean }
export interface EtatHoraires { actif: boolean; plages: Plage[] }
type R<T = undefined> = Promise<{ ok: boolean; erreur?: string; valeur?: T }>
const essayer = async <T,>(f: () => Promise<T>, defaut: string): R<T> => {
  try { return { ok: true, valeur: await f() } } catch (e) { return { ok: false, erreur: erreur(e, defaut) } }
}
export const getHoraires = (): Promise<EtatHoraires> => api<EtatHoraires>('/horaires')
export const definirControleHoraires = (actif: boolean): R<EtatHoraires> =>
  essayer(() => api<EtatHoraires>('/horaires/controle/etat', { method: 'PUT', body: { actif } }), 'Échec de la modification.')
export const ajouterPlage = (p: { jour_semaine: number; heure_debut: string; heure_fin: string }): R<Plage> =>
  essayer(() => api<Plage>('/horaires', { method: 'POST', body: p }), "L'ajout de la plage a échoué.")
export const modifierPlage = (id: string, p: { jour_semaine: number; heure_debut: string; heure_fin: string }): R<Plage> =>
  essayer(() => api<Plage>(`/horaires/${id}`, { method: 'PUT', body: p }), 'La modification a échoué.')
export const basculerPlage = (id: string): R<Plage> =>
  essayer(() => api<Plage>(`/horaires/${id}/toggle`, { method: 'PATCH' }), 'La modification a échoué.')
export const supprimerPlage = (id: string): R<unknown> =>
  essayer(() => api(`/horaires/${id}`, { method: 'DELETE' }), 'La suppression a échoué.')

export async function changePassword(ancien: string, nouveau: string): Promise<{ ok: boolean; erreur?: string }> {
  try { await api('/auth/mot-de-passe', { method: 'PUT', sansBanniereErreur: true, body: { ancien, nouveau } }); return { ok: true } } catch (e) { return { ok: false, erreur: erreur(e, 'Échec du changement de mot de passe.') } }
}

// ---------------------------------------------------------------- Offrandes
const versOffrande = (o: BOffrande): Offrande => ({
  id: o.id, date: o.date_collecte.slice(0, 10),
  categorie: o.categorie || o.seance || 'Non catégorisée',
  detail: o.seance ?? '', montant: Number(o.montant), mode: o.mode_paiement as ModePaiement, reference: o.reference_paiement ?? undefined, note: o.description ?? '',
  annulee: o.annulee, motifAnnulation: o.motif_annulation ?? undefined,
})
const versCorpsOffrande = (n: NouvelleOffrande) => ({
  date_collecte: n.date,
  categorie: n.categorie.trim(),
  seance: n.detail.trim() || null,
  montant: n.montant,
  mode_paiement: n.mode,
  reference_paiement: n.mode === 'Espèces' ? null : n.reference?.trim() || null,
  description: n.note.trim() || null,
})

export async function getOffrandes(): Promise<OffrandesData> {
  const entrees = (await tout<BOffrande>('/offrandes')).map(versOffrande)
  // Les indicateurs du mois sont recalculés par l'écran ; projetsPct = avancement de campagne (à paramétrer)
  return { total: entrees.length, stats: { totalMois: 0, tendance: 0, culte: 0, nbCultes: 0, projets: 0, projetsPct: 0, mobilePct: 0 }, entrees }
}
export async function addOffrande(n: NouvelleOffrande): Promise<{ ok: boolean; erreur?: string }> {
  try { await api('/offrandes', { method: 'POST', sansBanniereErreur: true, body: versCorpsOffrande(n) }); return { ok: true } } catch (e) { return { ok: false, erreur: erreur(e, "L'enregistrement a échoué.") } }
}
export async function updateOffrande(id: string, n: NouvelleOffrande): Promise<{ ok: boolean; erreur?: string }> {
  try { await api(`/offrandes/${id}`, { method: 'PUT', sansBanniereErreur: true, body: versCorpsOffrande(n) }); return { ok: true } } catch (e) { return { ok: false, erreur: erreur(e, 'La modification a échoué.') } }
}
/** Annulation avec motif, jamais de suppression (§3.3). */
export async function annulerOffrande(id: string, motif: string): Promise<{ ok: boolean; erreur?: string }> {
  try { await api(`/offrandes/${id}/annuler`, { method: 'POST', body: { motif } }); return { ok: true } } catch (e) { return { ok: false, erreur: erreur(e, "L'annulation a échoué.") } }
}

// ---------------------------------------------------------------- Journal d'activité
const MODULES: Record<string, string> = { Dime: 'Dîmes', Offrande: 'Offrandes', Fidele: 'Fidèles', Membre: 'Membres', User: 'Comptes', Cloture: 'Dîmes', Depense: 'Dépenses' }
const typeAction = (a: string): TypeAction =>
  a === 'connexion' ? 'Connexion' : a.endsWith('_annulee') || a.endsWith('_supprime') ? 'Annulation' : a === 'caisse_cloturee' ? 'Validation'
    : /(enregistree|cree|creee)$/.test(a) ? 'Création' : 'Modification'

export async function getJournal(): Promise<JournalData> {
  const h = await tout<BHistorique>('/historiques')
  const entrees: EntreeJournal[] = h.map((x) => ({
    id: x.id, date: `${dateLocale(x.created_at)}T${heureLocale(x.created_at).slice(0, 5)}`,
    utilisateur: x.user ? `${x.user.prenom} ${x.user.nom}` : 'Système', email: x.user?.email ?? '',
    action: typeAction(x.action), module: MODULES[(x.model_type ?? '').split('\\').pop() ?? ''] ?? 'Autre',
    description: x.details?.description ?? x.action.replace(/_/g, ' '),
  }))
  const auj = iso(new Date())
  return {
    total: entrees.length,
    stats: {
      aujourdhui: entrees.filter((e) => e.date.startsWith(auj)).length,
      critiques: entrees.filter((e) => e.action === 'Modification' || e.action === 'Annulation').length,
      actifs: new Set(entrees.filter((e) => e.date >= iso(new Date(Date.now() - 30 * 86400000))).map((e) => e.utilisateur)).size,
    },
    entrees,
  }
}

// ---------------------------------------------------------------- Rapports (mois)
export async function getRapport(mois: string): Promise<RapportData> {
  const [a, m] = mois.split('-')
  const q = { annee: a, mois: Number(m) }
  const [dimes, offrandes, deps] = await Promise.all([tout<BDime>('/dimes', q), tout<BOffrande>('/offrandes', q), toutesDepenses(q)])
  const d = dimes.filter((x) => !x.annulee)
  const o = offrandes.filter((x) => !x.annulee)
  const semaine = (date: string) => Math.min(4, Math.floor((Number(date.slice(8, 10)) - 1) / 7))
  const semaines = [0, 0, 0, 0, 0]
  d.forEach((x) => { semaines[semaine(x.date_collecte)] += Number(x.montant) })
  o.forEach((x) => { semaines[semaine(x.date_collecte)] += Number(x.montant) })
  const semainesSorties = [0, 0, 0, 0, 0]
  deps.forEach((x) => { semainesSorties[semaine(x.date_depense)] += Number(x.montant) })
  const transactions = [
    ...d.map((x) => ({ id: x.id, date: `${x.date_collecte.slice(0, 10)}T${heureLocale(x.created_at).slice(0, 5)}`, type: 'Dîme' as const,
      donateur: x.fidele ? `${x.fidele.prenom} ${x.fidele.nom}` : 'Fidèle', detail: x.fidele ? `Carnet ${x.fidele.numero_carnet}` : undefined,
      collaborateur: nomAuteur(x.enregistre_par), methode: x.mode_paiement, reference: x.reference_paiement ?? undefined, montant: Number(x.montant) })),
    ...o.map((x) => ({ id: x.id, date: `${x.date_collecte.slice(0, 10)}T${heureLocale(x.created_at).slice(0, 5)}`, type: 'Offrande' as const,
      donateur: x.categorie || 'Offrande du culte', detail: x.seance ?? x.description ?? undefined,
      collaborateur: nomAuteur(x.enregistre_par), methode: x.mode_paiement, reference: x.reference_paiement ?? undefined, montant: Number(x.montant) })),
    ...deps.map((x) => ({ id: `dep-${x.id}`, date: `${x.date_depense.slice(0, 10)}T00:00`, type: 'Dépense' as const,
      donateur: x.titre, detail: x.categorie || undefined,
      collaborateur: x.beneficiaire || '—', methode: 'Dépense', reference: undefined, montant: Number(x.montant) })),
  ].sort((x, y) => y.date.localeCompare(x.date))
  const total = (l: { montant: string }[]) => l.reduce((s, x) => s + Number(x.montant), 0)
  return {
    total: transactions.length,
    totaux: { dimes: total(d), offrandes: total(o), dons: 0, depenses: total(deps) },
    semaines,
    semainesSorties,
    tauxValidation: dimes.length + offrandes.length ? Math.round(((d.length + o.length) / (dimes.length + offrandes.length)) * 1000) / 10 : 100,
    transactions,
  }
}

export interface RapportPeriodeData extends RapportData {
  series: { label: string; entrees: number; sorties: number }[]
  depensesParCategorie: Record<string, number>
  soldeTresorerie: number
  soldeActuel: number
}

const MOIS_COURTS_FR = ['Janv', 'Févr', 'Mars', 'Avr', 'Mai', 'Juin', 'Juil', 'Août', 'Sept', 'Oct', 'Nov', 'Déc']

export async function getRapportPeriode(
  mode: 'annee' | 'semestre' | 'trimestre' | 'mois',
  annee: number,
  valeur: number,
): Promise<RapportPeriodeData> {
  const moisFin = mode === 'trimestre' ? valeur * 3 : mode === 'semestre' ? valeur * 6 : mode === 'mois' ? valeur : 12
  const dateFin = `${annee}-${String(moisFin).padStart(2, '0')}-31`

  const [allDimes, allOffrandes, allDeps] = await Promise.all([tout<BDime>('/dimes'), tout<BOffrande>('/offrandes'), toutesDepenses()])
  const soldeActuel =
    allDimes.filter((x) => !x.annulee).reduce((s, x) => s + Number(x.montant), 0) +
    allOffrandes.filter((x) => !x.annulee).reduce((s, x) => s + Number(x.montant), 0) -
    allDeps.reduce((s, x) => s + Number(x.montant), 0)
  const soldeTresorerie =
    allDimes.filter((x) => !x.annulee && x.date_collecte.slice(0, 10) <= dateFin).reduce((s, x) => s + Number(x.montant), 0) +
    allOffrandes.filter((x) => !x.annulee && x.date_collecte.slice(0, 10) <= dateFin).reduce((s, x) => s + Number(x.montant), 0) -
    allDeps.filter((x) => x.date_depense.slice(0, 10) <= dateFin).reduce((s, x) => s + Number(x.montant), 0)

  if (mode === 'mois') {
    const moisStr = `${annee}-${String(valeur).padStart(2, '0')}`
    const [r, deps] = await Promise.all([getRapport(moisStr), toutesDepenses({ annee: String(annee), mois: valeur })])
    const depensesParCategorie: Record<string, number> = {}
    deps.forEach((x) => { const k = x.categorie || 'Autres'; depensesParCategorie[k] = (depensesParCategorie[k] ?? 0) + Number(x.montant) })
    return {
      ...r,
      series: r.semaines.map((e, i) => ({ label: `Sem. ${i + 1}`, entrees: e, sorties: r.semainesSorties[i] ?? 0 })),
      depensesParCategorie,
      soldeTresorerie,
      soldeActuel,
    }
  }

  const q = { annee: String(annee) }
  const [dimes, offrandes, deps] = await Promise.all([tout<BDime>('/dimes', q), tout<BOffrande>('/offrandes', q), toutesDepenses(q)])

  const moisDebut = mode === 'trimestre' ? (valeur - 1) * 3 + 1 : mode === 'semestre' ? (valeur - 1) * 6 + 1 : 1
  const dansPeriode = (dateStr: string) => {
    const m = Number(dateStr.slice(5, 7))
    return m >= moisDebut && m <= moisFin
  }

  const d = dimes.filter((x) => !x.annulee && dansPeriode(x.date_collecte))
  const o = offrandes.filter((x) => !x.annulee && dansPeriode(x.date_collecte))
  const dp = deps.filter((x) => dansPeriode(x.date_depense))

  const series: { label: string; entrees: number; sorties: number }[] = []
  for (let m = moisDebut; m <= moisFin; m++) {
    series.push({ label: MOIS_COURTS_FR[m - 1], entrees: 0, sorties: 0 })
  }
  d.forEach((x) => { const idx = Number(x.date_collecte.slice(5, 7)) - moisDebut; if (series[idx]) series[idx].entrees += Number(x.montant) })
  o.forEach((x) => { const idx = Number(x.date_collecte.slice(5, 7)) - moisDebut; if (series[idx]) series[idx].entrees += Number(x.montant) })
  dp.forEach((x) => { const idx = Number(x.date_depense.slice(5, 7)) - moisDebut; if (series[idx]) series[idx].sorties += Number(x.montant) })

  const transactions = [
    ...d.map((x) => ({ id: x.id, date: `${x.date_collecte.slice(0, 10)}T${heureLocale(x.created_at).slice(0, 5)}`, type: 'Dîme' as const,
      donateur: x.fidele ? `${x.fidele.prenom} ${x.fidele.nom}` : 'Fidèle', detail: x.fidele ? `Carnet ${x.fidele.numero_carnet}` : undefined,
      collaborateur: nomAuteur(x.enregistre_par), methode: x.mode_paiement, reference: x.reference_paiement ?? undefined, montant: Number(x.montant) })),
    ...o.map((x) => ({ id: x.id, date: `${x.date_collecte.slice(0, 10)}T${heureLocale(x.created_at).slice(0, 5)}`, type: 'Offrande' as const,
      donateur: x.categorie || 'Offrande du culte', detail: x.seance ?? x.description ?? undefined,
      collaborateur: nomAuteur(x.enregistre_par), methode: x.mode_paiement, reference: x.reference_paiement ?? undefined, montant: Number(x.montant) })),
    ...deps.map((x) => ({ id: `dep-${x.id}`, date: `${x.date_depense.slice(0, 10)}T00:00`, type: 'Dépense' as const,
      donateur: x.titre, detail: x.categorie || undefined,
      collaborateur: x.beneficiaire || '—', methode: 'Dépense', reference: undefined, montant: Number(x.montant) })),
  ].sort((x, y) => y.date.localeCompare(x.date))

  const total = (l: { montant: string }[]) => l.reduce((s, x) => s + Number(x.montant), 0)
  const totalBrut = dimes.filter((x) => dansPeriode(x.date_collecte)).length + offrandes.filter((x) => dansPeriode(x.date_collecte)).length
  const depensesParCategorie: Record<string, number> = {}
  dp.forEach((x) => { const k = x.categorie || 'Autres'; depensesParCategorie[k] = (depensesParCategorie[k] ?? 0) + Number(x.montant) })

  return {
    total: transactions.length,
    totaux: { dimes: total(d), offrandes: total(o), dons: 0, depenses: total(dp) },
    semaines: [],
    semainesSorties: [],
    tauxValidation: totalBrut ? Math.round(((d.length + o.length) / totalBrut) * 1000) / 10 : 100,
    transactions,
    series,
    depensesParCategorie,
    soldeTresorerie,
    soldeActuel,
  }
}

interface BBudget { id: string; annee: number; categorie: string; montant_prevu: number | string; note?: string | null }

export async function getBudgets(annee: number): Promise<import('./types').Budget[]> {
  const rows = await api<BBudget[]>(`/budgets?annee=${annee}`)
  return rows.map((b) => ({ id: b.id, annee: b.annee, categorie: b.categorie, montantPrevu: Number(b.montant_prevu), note: b.note }))
}

export async function saveBudget(annee: number, categorie: string, montantPrevu: number, note?: string): Promise<{ ok: boolean; erreur?: string }> {
  try {
    await api('/budgets', { method: 'POST', sansBanniereErreur: true, body: { annee, categorie, montant_prevu: montantPrevu, note: note || null } })
    return { ok: true }
  } catch (e) { return { ok: false, erreur: erreur(e, "L'enregistrement du budget a échoué.") } }
}

export async function deleteBudget(id: string): Promise<{ ok: boolean; erreur?: string }> {
  try {
    await api(`/budgets/${id}`, { method: 'DELETE', sansBanniereErreur: true })
    return { ok: true }
  } catch (e) { return { ok: false, erreur: erreur(e, 'La suppression a échoué.') } }
}

export interface RepartitionCaisse {
  microfinance_vert: number
  microfinance_jaune: number
  banque: number
  caisse_physique: number
}

export async function getRepartitionCaisse(): Promise<RepartitionCaisse> {
  return api<RepartitionCaisse>('/repartition-caisse')
}

export async function saveRepartitionCaisse(data: RepartitionCaisse): Promise<{ ok: boolean; data?: RepartitionCaisse; erreur?: string }> {
  try {
    const res = await api<RepartitionCaisse>('/repartition-caisse', { method: 'POST', sansBanniereErreur: true, body: data })
    return { ok: true, data: res }
  } catch (e) { return { ok: false, erreur: erreur(e, "L'enregistrement de la répartition a échoué.") } }
}

/** Montant formaté (utilisé par les messages). */
export const formatFcfa = fcfa

// ---------------------------------------------------------------- Dépenses (sorties)
/** Dépenses de la période ; liste vide si l'utilisateur n'a pas la permission de les voir. */
const toutesDepenses = async (q: Record<string, string | number> = {}): Promise<BDepense[]> => {
  try { return await tout<BDepense>('/depenses', q) } catch { return [] }
}
const versDepense = (x: BDepense): Depense => ({
  id: x.id, titre: x.titre, montant: Number(x.montant), date: x.date_depense.slice(0, 10), categorie: x.categorie ?? '',
  beneficiaire: x.beneficiaire ?? '', description: x.description ?? '', justificatif: !!x.justificatif_path,
  auteurId: x.user_id, auteur: nomAuteur(x.enregistre_par),
})
/** Dépenses d'un mois (« 2026-11 »), les plus récentes d'abord. */
export async function getDepenses(mois: string): Promise<Depense[]> {
  const [a, m] = mois.split('-')
  return (await tout<BDepense>('/depenses', { annee: a, mois: Number(m) })).map(versDepense)
}
/** Catégories déjà utilisées (proposées pendant la saisie). */
export async function getCategoriesDepenses(): Promise<string[]> {
  try { return await api<string[]>('/depenses/categories') } catch { return [] }
}
const corpsDepense = (n: NouvelleDepense) => ({
  titre: n.titre.trim(), montant: n.montant, date_depense: n.date, categorie: n.categorie.trim() || null,
  beneficiaire: n.beneficiaire.trim() || null, description: n.description.trim() || null,
})
export async function ajouterDepense(n: NouvelleDepense, fichier?: File | null): Promise<{ ok: boolean; erreur?: string }> {
  try {
    const d = await api<BDepense>('/depenses', { method: 'POST', sansBanniereErreur: true, body: corpsDepense(n) })
    if (fichier) { try { await envoyerFichier(`/depenses/${d.id}/justificatif`, 'fichier', fichier, { sansBanniereErreur: true }) } catch (e) { return { ok: true, erreur: `Dépense enregistrée, mais le justificatif n'a pas pu être joint : ${erreur(e, 'échec')}` } } }
    return { ok: true }
  } catch (e) { return { ok: false, erreur: erreur(e, "L'enregistrement a échoué.") } }
}
export async function modifierDepense(id: string, n: NouvelleDepense, fichier?: File | null, motif?: string): Promise<{ ok: boolean; erreur?: string }> {
  try {
    await api(`/depenses/${id}`, { method: 'PUT', sansBanniereErreur: true, body: { ...corpsDepense(n), motif: motif?.trim() || null } })
    if (fichier) await envoyerFichier(`/depenses/${id}/justificatif`, 'fichier', fichier, { sansBanniereErreur: true })
    return { ok: true }
  } catch (e) { return { ok: false, erreur: erreur(e, 'La modification a échoué.') } }
}
export async function supprimerDepense(id: string): Promise<{ ok: boolean; erreur?: string }> {
  try { await api(`/depenses/${id}`, { method: 'DELETE' }); return { ok: true } } catch (e) { return { ok: false, erreur: erreur(e, 'La suppression a échoué.') } }
}
/** Envoie un email d'essai au pasteur (vérifie la configuration Gmail). */
export async function testerEmail(): Promise<{ ok: boolean; message: string }> {
  try { const r = await api<{ message: string }>('/parametres/test-email', { method: 'POST' }); return { ok: true, message: r.message } } catch (e) { return { ok: false, message: erreur(e, "L'email n'a pas pu être envoyé.") } }
}
export const voirJustificatif = (id: string): Promise<void> => ouvrirFichier(`/depenses/${id}/justificatif`)

/** Total des dépenses de chacun des 12 derniers mois (le plus ancien d'abord ; le dernier = mois en cours). */
export async function getDepensesParMois(): Promise<{ cle: string; label: string; total: number }[]> {
  const toutes = await tout<BDepense>('/depenses')
  const m = new Date()
  return Array.from({ length: 12 }, (_, i) => {
    const d = new Date(m.getFullYear(), m.getMonth() - (11 - i), 1)
    const cle = iso(d).slice(0, 7)
    return { cle, label: MOIS_COURTS[d.getMonth()], total: toutes.filter((x) => x.date_depense.startsWith(cle)).reduce((s, x) => s + Number(x.montant), 0) }
  })
}

export interface ExportGlobalDashboard {
  fideles: Fidele[]
  dimes: {
    date: string; carnet: string; fidele: string; departement: string
    mode: string; culte: string; recu: string; auteur: string
    annulee: boolean; motifAnnulation: string; montant: number
  }[]
  offrandes: Offrande[]
  depenses: Depense[]
  collaborateurs: Collaborateur[]
  journal: EntreeJournal[]
}

/** Charge toutes les données globales de la plateforme pour l'export multi-onglets du tableau de bord. */
export async function getExportGlobalDashboard(): Promise<ExportGlobalDashboard> {
  const [fidelesRaw, dimesRaw, offrandesRaw, depensesRaw, usersRaw, histoRaw] = await Promise.all([
    tout<BFidele>('/fideles').catch(() => [] as BFidele[]),
    tout<BDime>('/dimes').catch(() => [] as BDime[]),
    tout<BOffrande>('/offrandes').catch(() => [] as BOffrande[]),
    toutesDepenses(),
    tout<BUser>('/users').catch(() => [] as BUser[]),
    tout<BHistorique>('/historiques').catch(() => [] as BHistorique[]),
  ])

  const fideleMap = new Map(fidelesRaw.map((f) => [f.id, f]))
  const dimesValidesListe = dimesRaw.filter((d) => !d.annulee)

  return {
    fideles: fidelesRaw.map((f) => versFidele(f, dimesValidesListe)),
    dimes: dimesRaw.map((d) => {
      const f = d.fidele ?? fideleMap.get(d.fidele_id)
      return {
        date: d.date_collecte.slice(0, 10),
        carnet: f?.numero_carnet ?? '',
        fidele: f ? `${f.nom} ${f.prenom}` : 'Fidèle inconnu',
        departement: f?.departement ?? '',
        mode: d.mode_paiement,
        culte: d.culte,
        recu: d.numero_recu ?? '',
        auteur: nomAuteur(d.enregistre_par),
        annulee: d.annulee,
        motifAnnulation: d.motif_annulation ?? '',
        montant: Number(d.montant),
      }
    }),
    offrandes: offrandesRaw.map(versOffrande),
    depenses: depensesRaw.map(versDepense),
    collaborateurs: usersRaw.map(versCollab),
    journal: histoRaw.map((x) => ({
      id: x.id,
      date: `${dateLocale(x.created_at)} ${heureLocale(x.created_at).slice(0, 5)}`,
      utilisateur: x.user ? `${x.user.prenom} ${x.user.nom}` : 'Système',
      email: x.user?.email ?? '',
      action: typeAction(x.action),
      module: MODULES[(x.model_type ?? '').split('\\').pop() ?? ''] ?? 'Autre',
      description: x.details?.description ?? x.action.replace(/_/g, ' '),
    })),
  }
}
