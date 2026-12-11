// Base des membres (séparée des fidèles) : appels à l'API, lecture du fichier Excel, modèle et exports.
// Consultation réservée au pasteur ; un collaborateur autorisé peut seulement ajouter un membre.
import { api, envoyerFichier, getJeton, messageHorsLigne, tout } from './http'
import { decoderTexteCsv, lireCsv, lireXlsx, normaliserDate, texte } from './importFideles'
import type { FeuilleLue } from './importFideles'
import { telechargerClasseurExcel, telechargerPdfTableau } from './export'

/** Champs d'un membre, dans l'ordre du fichier « intitulé base.xlsx ». */
export interface MembreSaisie {
  numero: string
  numero_carnet: string
  nom_prenoms: string
  date_naissance: string
  lieu_naissance: string
  sexe: string
  etat_civil: string
  telephone: string
  profession: string
  activite_eglise: string
  annee_conversion: string
  bapteme_eau: string
  annee_membre: string
  bapteme_saint_esprit: string
  annee_arrivee_akassato: string
  contact_nom: string
  contact_telephone: string
  situation_actuelle: string
  date_enregistrement: string
}
export type ChampMembre = keyof MembreSaisie

export interface Membre extends MembreSaisie {
  id: string
  aPhoto: boolean
  enregistrePar: string
  creeLe: string
}

/** Colonnes du fichier Excel (même ordre et mêmes intitulés que la base du pasteur). */
export const COLONNES: { champ: ChampMembre | 'photo'; titre: string }[] = [
  { champ: 'numero', titre: 'N°' },
  { champ: 'numero_carnet', titre: 'N° Carnet de Dime' },
  { champ: 'nom_prenoms', titre: 'Nom et Prénoms' },
  { champ: 'date_naissance', titre: 'Date de naissance' },
  { champ: 'lieu_naissance', titre: 'Lieu de naissance' },
  { champ: 'sexe', titre: 'Sexe' },
  { champ: 'etat_civil', titre: 'Etat Civil' },
  { champ: 'telephone', titre: 'Téléphone' },
  { champ: 'profession', titre: 'Profession' },
  { champ: 'activite_eglise', titre: "Activité dans l'église" },
  { champ: 'annee_conversion', titre: 'Année de conversion' },
  { champ: 'bapteme_eau', titre: "Baptême d'eau" },
  { champ: 'annee_membre', titre: 'Année de Membre' },
  { champ: 'bapteme_saint_esprit', titre: 'Baptême S.Esprit' },
  { champ: 'annee_arrivee_akassato', titre: "Année d'arrivé Akassato" },
  { champ: 'contact_nom', titre: 'Nom et Prénoms Pers à contacter' },
  { champ: 'contact_telephone', titre: 'Téléphone Pers à contacter' },
  { champ: 'situation_actuelle', titre: 'Situation actuelle' },
  { champ: 'photo', titre: 'Photo Profil' },
  { champ: 'date_enregistrement', titre: "Date d'enregistrement" },
]

/** Longueurs maximales acceptées par le serveur. */
const MAX: Record<ChampMembre, number> = {
  numero: 20, numero_carnet: 50, nom_prenoms: 200, date_naissance: 10, lieu_naissance: 100, sexe: 10, etat_civil: 50,
  telephone: 30, profession: 100, activite_eglise: 150, annee_conversion: 20, bapteme_eau: 30, annee_membre: 20,
  bapteme_saint_esprit: 30, annee_arrivee_akassato: 20, contact_nom: 200, contact_telephone: 30, situation_actuelle: 150,
  date_enregistrement: 10,
}
export const CHAMPS = Object.keys(MAX) as ChampMembre[]
const CHAMPS_DATE: ChampMembre[] = ['date_naissance', 'date_enregistrement']
const CHAMPS_ANNEE: ChampMembre[] = ['annee_conversion', 'annee_membre', 'annee_arrivee_akassato']

export const VIDE: MembreSaisie = Object.fromEntries(CHAMPS.map((c) => [c, ''])) as unknown as MembreSaisie

/** Suggestions proposées dans le formulaire (saisie libre possible). */
export const SUGGESTIONS = {
  sexe: ['M', 'F'],
  etat_civil: ['Célibataire', 'Marié(e)', 'Fiancé(e)', 'Veuf / Veuve', 'Divorcé(e)'],
  bapteme: ['Oui', 'Non'],
  situation_actuelle: ['Actif', 'Inactif', 'Muté(e)', 'Voyage', 'Décédé(e)'],
}

// ---------------------------------------------------------------- API

interface BMembre extends Partial<Record<ChampMembre, string | null>> {
  id: string
  a_photo?: boolean
  created_at?: string
  enregistre_par?: { prenom?: string; nom?: string } | null
  /** Fidèles passés au statut « Membre » par cette opération (lien avec la page Fidèles) */
  fideles_mis_a_jour?: number
}

const versMembre = (b: BMembre): Membre => ({
  ...(Object.fromEntries(CHAMPS.map((c) => [c, String(b[c] ?? '').slice(0, CHAMPS_DATE.includes(c) ? 10 : undefined)])) as unknown as MembreSaisie),
  id: b.id,
  aPhoto: !!b.a_photo,
  enregistrePar: b.enregistre_par ? `${b.enregistre_par.prenom ?? ''} ${b.enregistre_par.nom ?? ''}`.trim() : '',
  creeLe: (b.created_at ?? '').slice(0, 10),
})

/** Corps envoyé au serveur : textes nettoyés, champs vides → null. */
const versCorps = (m: Partial<MembreSaisie>): Record<string, string | null> =>
  Object.fromEntries(CHAMPS.filter((c) => c in m).map((c) => [c, (m[c] ?? '').trim() || null]))

const message = (e: unknown, defaut: string): string => (e instanceof Error ? e.message : defaut)

export async function getMembres(): Promise<Membre[]> {
  return (await tout<BMembre>('/membres')).map(versMembre)
}

/** Ajout par le pasteur : renvoie la fiche créée. */
export async function ajouterMembre(m: MembreSaisie): Promise<{ ok: boolean; membre?: Membre; fidelesMisAJour?: number; erreur?: string }> {
  try {
    const b = await api<BMembre>('/membres', { method: 'POST', sansBanniereErreur: true, body: versCorps(m) })
    return { ok: true, membre: versMembre(b), fidelesMisAJour: b.fideles_mis_a_jour ?? 0 }
  } catch (e) { return { ok: false, erreur: message(e, "L'enregistrement a échoué.") } }
}

/** Ajout par un collaborateur autorisé : le serveur renvoie seulement une confirmation. */
export async function ajouterMembreCollab(m: MembreSaisie): Promise<{ ok: boolean; erreur?: string }> {
  try {
    await api('/membres', { method: 'POST', sansBanniereErreur: true, body: versCorps(m) })
    return { ok: true }
  } catch (e) { return { ok: false, erreur: message(e, "L'enregistrement a échoué.") } }
}

export async function modifierMembre(id: string, m: MembreSaisie): Promise<{ ok: boolean; membre?: Membre; fidelesMisAJour?: number; erreur?: string }> {
  try {
    const b = await api<BMembre>(`/membres/${id}`, { method: 'PUT', sansBanniereErreur: true, body: versCorps(m) })
    return { ok: true, membre: versMembre(b), fidelesMisAJour: b.fideles_mis_a_jour ?? 0 }
  } catch (e) { return { ok: false, erreur: message(e, 'La modification a échoué.') } }
}

export async function supprimerMembre(id: string): Promise<{ ok: boolean; erreur?: string }> {
  try { await api(`/membres/${id}`, { method: 'DELETE' }); return { ok: true } } catch (e) { return { ok: false, erreur: message(e, 'La suppression a échoué.') } }
}

export async function importerMembres(membres: Partial<MembreSaisie>[]): Promise<{ ok: boolean; importes?: number; ignores?: number; fidelesMisAJour?: number; erreur?: string }> {
  try {
    const r = await api<{ importes: number; ignores: number; fideles_mis_a_jour?: number }>('/membres/import', { method: 'POST', sansBanniereErreur: true, body: { membres: membres.map(versCorps) } })
    return { ok: true, importes: r.importes, ignores: r.ignores, fidelesMisAJour: r.fideles_mis_a_jour ?? 0 }
  } catch (e) { return { ok: false, erreur: message(e, "L'importation a échoué.") } }
}

export async function deposerPhoto(id: string, fichier: File): Promise<{ ok: boolean; membre?: Membre; erreur?: string }> {
  try {
    return { ok: true, membre: versMembre(await envoyerFichier<BMembre>(`/membres/${id}/photo`, 'photo', fichier, { sansBanniereErreur: true })) }
  } catch (e) { return { ok: false, erreur: message(e, "La photo n'a pas pu être envoyée.") } }
}

export async function retirerPhoto(id: string): Promise<{ ok: boolean; membre?: Membre; erreur?: string }> {
  try {
    return { ok: true, membre: versMembre(await api<BMembre>(`/membres/${id}/photo`, { method: 'DELETE' })) }
  } catch (e) { return { ok: false, erreur: message(e, "La photo n'a pas pu être retirée.") } }
}

const BASE = (import.meta.env.VITE_API_URL as string | undefined) || '/api'

/** Photo protégée : chargée avec le jeton, puis affichée depuis une adresse locale (blob:). */
export async function urlPhoto(id: string): Promise<string> {
  const jeton = getJeton()
  let rep: Response
  try {
    rep = await fetch(`${BASE}/membres/${id}/photo`, { headers: jeton ? { Authorization: `Bearer ${jeton}` } : {} })
  } catch { throw new Error(messageHorsLigne()) }
  if (!rep.ok) throw new Error("La photo n'a pas pu être chargée.")
  return URL.createObjectURL(await rep.blob())
}

// ---------------------------------------------------------------- Outils

export const initialesMembre = (nom: string): string =>
  nom.trim().split(/\s+/).slice(0, 2).map((m) => m[0] ?? '').join('').toUpperCase() || '?'

/** « 1980-04-12 » → « 12/04/1980 ». */
export const dateFr = (iso: string): string => (/^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso.split('-').reverse().join('/') : iso)

const sansAccent = (s: string): string => s.normalize('NFD').replace(/[̀-ͯ]/g, '')

/** Clés d'un membre pour repérer un doublon (même règle que le serveur). */
export function clesDoublon(m: Pick<MembreSaisie, 'numero_carnet' | 'nom_prenoms' | 'telephone'>): string[] {
  const cles: string[] = []
  const carnet = m.numero_carnet.trim().toLowerCase()
  if (carnet) cles.push(`c:${carnet}`)
  const nom = m.nom_prenoms.trim().replace(/\s+/g, ' ').toLowerCase()
  const tel = m.telephone.replace(/\D/g, '').slice(-8)
  if (nom && tel) cles.push(`n:${nom}|${tel}`)
  return cles
}

/** Le membre est-il baptisé d'eau ? (« Oui », une année ou une date comptent comme oui). */
export const estBaptise = (v: string): boolean => {
  const n = sansAccent(v).trim().toLowerCase()
  return n !== '' && !/^(non|n|no|-|0)$/.test(n)
}

// ---------------------------------------------------------------- Lecture du fichier Excel / CSV

const normaliserEntete = (s: string): string =>
  sansAccent(s).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

/** Reconnaît une colonne d'après son intitulé (accents, majuscules et ponctuation ignorés). */
function champDepuisEntete(brut: string): ChampMembre | 'photo' | null {
  const e = normaliserEntete(brut)
  if (!e) return null
  const a = (...mots: string[]) => mots.every((m) => e.includes(m))
  if (a('contact') || a('urgence')) return a('tel') ? 'contact_telephone' : 'contact_nom'
  if (a('photo')) return 'photo'
  if (a('carnet')) return 'numero_carnet'
  if (a('enregistr')) return 'date_enregistrement'
  if (a('naissance')) return a('lieu') ? 'lieu_naissance' : 'date_naissance'
  if (a('bapteme') || a('bapt')) return a('esprit') ? 'bapteme_saint_esprit' : 'bapteme_eau'
  if (a('esprit')) return 'bapteme_saint_esprit'
  if (a('conversion')) return 'annee_conversion'
  if (a('akassato') || a('arriv')) return 'annee_arrivee_akassato'
  if (a('annee', 'membre') || e === 'membre depuis') return 'annee_membre'
  if (a('activite') || a('ministere') || a('departement')) return 'activite_eglise'
  if (a('situation')) return 'situation_actuelle'
  if (a('profession') || a('metier')) return 'profession'
  if (a('etat', 'civil') || a('matrimonial')) return 'etat_civil'
  if (a('sexe') || e === 'genre') return 'sexe'
  if (a('tel') || a('contact')) return 'telephone'
  if (a('nom')) return 'nom_prenoms'
  if (/^(n|no|num|numero|n o|ordre)$/.test(e)) return 'numero'
  return null
}

type Colonnes = Map<number, ChampMembre | 'photo'>

function detecterEntete(rows: unknown[][]): { ligne: number; colonnes: Colonnes } | null {
  for (let i = 0; i < Math.min(rows.length, 20); i++) {
    const colonnes: Colonnes = new Map()
    ;(rows[i] ?? []).forEach((c, j) => {
      const champ = champDepuisEntete(texte(c))
      if (champ && ![...colonnes.values()].includes(champ)) colonnes.set(j, champ)
    })
    if (colonnes.size >= 3 && [...colonnes.values()].includes('nom_prenoms')) return { ligne: i, colonnes }
  }
  return null
}

export interface LigneImportMembre {
  ligne: number
  feuille: string
  donnees: MembreSaisie
  etat: 'valide' | 'doublon' | 'erreur'
  message?: string
  avertissements: string[]
}
export interface AnalyseImportMembres {
  lignes: LigneImportMembre[]
  valides: MembreSaisie[]
  doublons: number
  erreurs: number
  avertissements: number
  photosIgnorees: boolean
}

const anneeDepuis = (v: string): string => {
  const iso = /^(\d{4})-\d{2}-\d{2}$/.exec(v)
  if (iso) return iso[1]
  const fr = /^\d{1,2}[/-]\d{1,2}[/-](\d{4})$/.exec(v)
  return fr ? fr[1] : v
}

const normaliserSexe = (v: string): string => {
  const n = sansAccent(v).trim().toLowerCase()
  if (/^(m|masculin|homme|h|garcon)$/.test(n)) return 'M'
  if (/^(f|feminin|femme|fille)$/.test(n)) return 'F'
  return v
}

const ouiNon = (v: string): string => {
  const n = sansAccent(v).trim().toLowerCase()
  if (/^(oui|o|yes|x)$/.test(n)) return 'Oui'
  if (/^(non|n|no)$/.test(n)) return 'Non'
  return /^\d{4}-\d{2}-\d{2}$/.test(v) ? dateFr(v) : v
}

/** Vraie date du calendrier (refuse « 32/13/1988 »). */
const dateReelle = (iso: string): boolean => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  if (!m) return false
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
  return d.getFullYear() === Number(m[1]) && d.getMonth() === Number(m[2]) - 1 && d.getDate() === Number(m[3]) && Number(m[1]) >= 1900
}

const aujourdhuiIso = (): string => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/**
 * Lit la base des membres (.xlsx ou .csv) et prépare l'aperçu avant import.
 * Les membres déjà présents (même carnet, ou même nom + téléphone) sont signalés et ne seront pas importés.
 */
export async function lireFichierMembres(fichier: File, existants: Membre[]): Promise<AnalyseImportMembres> {
  const nom = fichier.name.toLowerCase()
  if (nom.endsWith('.xls')) throw new Error("L'ancien format .xls n'est pas pris en charge. Dans Excel : Fichier → Enregistrer sous → Classeur Excel (.xlsx).")
  if (!nom.endsWith('.xlsx') && !nom.endsWith('.csv')) throw new Error('Choisissez un fichier Excel (.xlsx) ou CSV (.csv).')

  const feuilles: FeuilleLue[] = nom.endsWith('.csv')
    ? [{ nom: fichier.name, rows: lireCsv(decoderTexteCsv(new Uint8Array(await fichier.arrayBuffer()))) }]
    : await lireXlsx(fichier)

  const dejaVus = new Map<string, string>()
  existants.forEach((m) => clesDoublon(m).forEach((k) => dejaVus.set(k, 'base')))

  const lignes: LigneImportMembre[] = []
  let enteteTrouvee = false
  let photosIgnorees = false
  const auj = aujourdhuiIso()

  for (const f of feuilles) {
    const entete = detecterEntete(f.rows)
    if (!entete) continue
    enteteTrouvee = true
    if ([...entete.colonnes.values()].includes('photo')) photosIgnorees = true

    for (let i = entete.ligne + 1; i < f.rows.length; i++) {
      const row = f.rows[i] ?? []
      const d: MembreSaisie = { ...VIDE }
      const avertissements: string[] = []
      let rempli = false
      entete.colonnes.forEach((champ, j) => {
        const v = texte(row[j])
        if (!v || champ === 'photo') return
        rempli = true
        d[champ] = v
      })
      if (!rempli) continue

      for (const c of CHAMPS_DATE) {
        if (!d[c]) continue
        const r = normaliserDate(d[c])
        if (!r.ok || !r.valeur || !dateReelle(r.valeur)) {
          avertissements.push(`${c === 'date_naissance' ? 'Date de naissance' : "Date d'enregistrement"} « ${d[c]} » non reconnue : laissée vide`)
          d[c] = ''
        } else if (c === 'date_naissance' && r.valeur > auj) {
          avertissements.push('Date de naissance dans le futur : laissée vide')
          d[c] = ''
        } else {
          d[c] = r.valeur
        }
      }
      for (const c of CHAMPS_ANNEE) if (d[c]) d[c] = anneeDepuis(d[c])
      d.sexe = normaliserSexe(d.sexe)
      d.bapteme_eau = ouiNon(d.bapteme_eau)
      d.bapteme_saint_esprit = ouiNon(d.bapteme_saint_esprit)
      d.nom_prenoms = d.nom_prenoms.replace(/\s+/g, ' ')
      for (const c of CHAMPS) {
        if (d[c].length > MAX[c]) {
          avertissements.push(`${COLONNES.find((x) => x.champ === c)?.titre ?? c} raccourci (${MAX[c]} caractères max.)`)
          d[c] = d[c].slice(0, MAX[c])
        }
      }

      const ligne: LigneImportMembre = { ligne: i + 1, feuille: f.nom, donnees: d, etat: 'valide', avertissements }
      if (!d.nom_prenoms) {
        ligne.etat = 'erreur'
        ligne.message = 'Nom et prénoms manquants'
      } else {
        const cles = clesDoublon(d)
        const deja = cles.map((k) => dejaVus.get(k)).find(Boolean)
        if (deja) {
          ligne.etat = 'doublon'
          ligne.message = deja === 'base' ? 'Déjà dans la base' : `En double (ligne ${deja})`
        } else {
          cles.forEach((k) => dejaVus.set(k, String(i + 1)))
        }
      }
      lignes.push(ligne)
    }
  }

  if (!enteteTrouvee) {
    throw new Error("Colonnes non reconnues. Le fichier doit avoir une ligne d'en-têtes avec au moins « Nom et Prénoms » (utilisez le modèle).")
  }
  if (!lignes.length) throw new Error("Aucun membre trouvé dans ce fichier : il n'y a que les en-têtes.")

  return {
    lignes,
    valides: lignes.filter((l) => l.etat === 'valide').map((l) => l.donnees),
    doublons: lignes.filter((l) => l.etat === 'doublon').length,
    erreurs: lignes.filter((l) => l.etat === 'erreur').length,
    avertissements: lignes.filter((l) => l.etat === 'valide' && l.avertissements.length).length,
    photosIgnorees,
  }
}

// ---------------------------------------------------------------- Modèle et exports

const ligneExcel = (m: Membre): string[] =>
  COLONNES.map(({ champ }) => (champ === 'photo' ? (m.aPhoto ? 'Oui' : '') : CHAMPS_DATE.includes(champ) ? dateFr(m[champ]) : m[champ]))

/** Modèle vide, avec la même ligne d'en-têtes que la base du pasteur. */
export async function telechargerModeleMembres(): Promise<void> {
  await telechargerClasseurExcel('modele-base-membres.xlsx', [
    {
      nom: 'Membres',
      lignes: [
        ['BASE DES MEMBRES — EEAD La Bénédiction'],
        ['Une ligne par membre. Seule la colonne « Nom et Prénoms » est obligatoire. Dates au format JJ/MM/AAAA.'],
        COLONNES.map((c) => c.titre),
      ],
    },
    {
      nom: 'Instructions',
      lignes: [
        ['IMPORTER LA BASE DES MEMBRES'],
        ['Colonne', 'Obligatoire', 'Exemple / remarque'],
        ['Nom et Prénoms', 'Oui', 'DOSSOU Paul'],
        ['N° Carnet de Dime', 'Non', 'Sert à éviter les doublons lors d’un nouvel import'],
        ['Date de naissance', 'Non', '12/04/1980'],
        ['Sexe', 'Non', 'M ou F'],
        ["Baptême d'eau / Baptême S.Esprit", 'Non', 'Oui ou Non'],
        ['Années (conversion, membre, arrivée)', 'Non', '2005'],
        ["Date d'enregistrement", 'Non', 'Vide : date du jour de l’import'],
        ['Photo Profil', 'Non', 'Ignorée à l’import : la photo s’ajoute ensuite sur la fiche du membre'],
        ['Doublons', '', 'Un membre déjà présent (même carnet, ou même nom et même téléphone) est ignoré : rien n’est écrasé'],
      ],
    },
  ])
}

export async function exporterMembresExcel(membres: Membre[], suffixe = ''): Promise<void> {
  await telechargerClasseurExcel(`base-membres${suffixe}.xlsx`, [{
    nom: 'Membres',
    lignes: [
      ['BASE DES MEMBRES — EEAD La Bénédiction'],
      [`${membres.length} membre${membres.length > 1 ? 's' : ''} — exporté le ${new Date().toLocaleDateString('fr-FR')} — document confidentiel`],
      COLONNES.map((c) => c.titre),
      ...membres.map(ligneExcel),
    ],
  }])
}

export async function exporterMembresPdf(membres: Membre[], resume: string[], suffixe = ''): Promise<void> {
  await telechargerPdfTableau({
    nomFichier: `base-membres${suffixe}.pdf`,
    titreDocument: 'Base des membres',
    resume: [...resume, `Membres : ${membres.length}`, 'Document confidentiel'],
    entetes: ['N°', 'Carnet', 'Nom et prénoms', 'Sexe', 'Téléphone', 'Profession', "Activité dans l'église", "Baptême d'eau", 'Situation'],
    lignes: membres.map((m) => [m.numero, m.numero_carnet, m.nom_prenoms, m.sexe, m.telephone, m.profession, m.activite_eglise, m.bapteme_eau, m.situation_actuelle]),
    messageVide: 'Aucun membre.',
    paysage: true,
  })
}
