import { DEPARTEMENTS } from './config'
import { telechargerClasseurExcel } from './export'

export interface FideleImportPayload {
  numero_carnet: string
  nom: string
  prenom: string
  telephone?: string | null
  departement?: string | null
  statut?: string | null
  sexe?: string | null
  email?: string | null
  adresse?: string | null
  quartier?: string | null
  date_adhesion?: string | null
  baptise?: boolean
  date_bapteme?: string | null
  note_pastorale?: string | null
}

export interface LigneImportFidele {
  ligne: number
  feuille?: string
  donnees: FideleImportPayload
  etat: 'valide' | 'doublon' | 'erreur'
  message?: string
}

export interface ResultatAnalyseImport {
  lignes: LigneImportFidele[]
  valides: FideleImportPayload[]
  doublons: LigneImportFidele[]
  erreurs: LigneImportFidele[]
  colonnesTrouvees: string[]
  lignesIgnorees?: number
  feuillesLues?: number
}

type ChampColonne = keyof FideleImportPayload | 'nom_complet'

const normaliser = (s: string): string =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

const ALIAS_COLONNES: Record<ChampColonne, string[]> = {
  numero_carnet: [
    'carnet', 'n carnet', 'n de carnet', 'no carnet', 'no de carnet', 'numero carnet',
    'numero de carnet', 'num carnet', 'numero_carnet', 'n', 'no', 'num', 'numero',
    'matricule', 'code', 'code fidele', 'code membre', 'ref', 'reference', 'id',
    'identifiant', 'carte', 'n carte', 'numero carte', 'fiche', 'n fiche', 'ordre', 'n ordre',
  ],
  nom_complet: [
    'nom prenoms', 'nom et prenoms', 'nom et prenom', 'noms et prenoms', 'noms prenoms',
    'nom prenom', 'nom complet', 'noms complets', 'identite', 'nom du fidele',
    'fidele', 'fideles', 'membre', 'membres', 'personne', 'contributeur', 'donateur',
    'beneficiaire', 'full name', 'fullname', 'name',
  ],
  nom: ['nom', 'noms', 'nom de famille', 'patronyme', 'lastname', 'last name', 'surname'],
  prenom: ['prenom', 'prenoms', 'prenom s', 'firstname', 'first name', 'given name'],
  telephone: [
    'telephone', 'tel', 'contact', 'contacts', 'portable', 'mobile', 'gsm',
    'numero telephone', 'numero de telephone', 'num telephone', 'n telephone', 'phone',
    'cel', 'cellulaire', 'whatsapp', 'tel whatsapp', 'numero whatsapp',
  ],
  departement: [
    'departement', 'departements', 'groupe', 'groupes', 'categorie', 'categories',
    'section', 'mouvement', 'classe', 'tranche', 'association',
  ],
  statut: ['statut', 'statut membre', 'etat', 'situation', 'qualite', 'adhesion statut'],
  sexe: ['sexe', 'genre', 'civ', 'civilite', 'm f', 'h f'],
  email: ['email', 'e mail', 'mail', 'courriel', 'adresse email', 'adresse mail'],
  adresse: ['adresse', 'domicile', 'residence', 'habitation', 'lieu de residence'],
  quartier: ['quartier', 'zone', 'secteur', 'localite', 'village', 'arrondissement', 'commune'],
  date_adhesion: [
    'date adhesion', 'date d adhesion', 'adhesion', 'date_adhesion',
    'date entree', 'membre depuis', 'depuis', 'date inscription', 'date',
  ],
  baptise: ['baptise', 'baptise e', 'bapteme', 'baptise d eau'],
  date_bapteme: ['date bapteme', 'date de bapteme', 'bapteme date', 'date_bapteme'],
  note_pastorale: ['note pastorale', 'note', 'notes', 'observation', 'observations', 'remarque', 'remarques', 'commentaire', 'commentaires', 'suivi'],
}

const ALIAS_DEPARTEMENTS: Record<string, string> = {
  homme: 'Homme',
  hommes: 'Homme',
  h: 'Homme',
  papa: 'Homme',
  papas: 'Homme',
  femme: 'Femme',
  femmes: 'Femme',
  f: 'Femme',
  maman: 'Femme',
  mamans: 'Femme',
  dame: 'Femme',
  dames: 'Femme',
  'jeune garcon': 'Jeune garçon',
  'jeunes garcons': 'Jeune garçon',
  jg: 'Jeune garçon',
  'j g': 'Jeune garçon',
  'jeune fille': 'Jeune fille',
  'jeunes filles': 'Jeune fille',
  jf: 'Jeune fille',
  'j f': 'Jeune fille',
  ado: 'Enfants et ados',
  ados: 'Enfants et ados',
  adolescent: 'Enfants et ados',
  adolescents: 'Enfants et ados',
  adolescant: 'Enfants et ados',
  adolescants: 'Enfants et ados',
  enfant: 'Enfants et ados',
  enfants: 'Enfants et ados',
  ecodim: 'Enfants et ados',
  'enfant et ado': 'Enfants et ados',
  'enfants et ado': 'Enfants et ados',
  'enfant et ados': 'Enfants et ados',
  'enfants et ados': 'Enfants et ados',
  'enfants et adolescents': 'Enfants et ados',
  'enfants et adolescants': 'Enfants et ados',
}

/** Détecte un département existant uniquement si le nom de l'onglet Excel correspond à l'un des départements de la base (sinon null, sans créer d'autre département). */
const detecterDepartementClasseur = (nomFeuille: string): string | null => {
  const exact = normaliserDepartement(nomFeuille)
  if (exact.ok && exact.valeur) return exact.valeur

  const n = normaliser(nomFeuille)
  if (!n) return null
  if (/\bjeunes?\s+garcons?\b/.test(n) || /\bj\s*g\b/.test(n)) return 'Jeune garçon'
  if (/\bjeunes?\s+filles?\b/.test(n) || /\bj\s*f\b/.test(n)) return 'Jeune fille'
  if (/\bfemmes?\b/.test(n) || /\bdames?\b/.test(n) || /\bmamans?\b/.test(n)) return 'Femme'
  if (/\bhommes?\b/.test(n) || /\bpapas?\b/.test(n)) return 'Homme'
  if (/\benfants?\b/.test(n) || /\bados?\b/.test(n) || /\badolesc[ae]nts?\b/.test(n) || /\becodim\b/.test(n)) return 'Enfants et ados'
  return null
}

const COLONNES_FINANCIERES_A_IGNORER = /^(1er|2e|2eme|3e|3eme|4e|4eme|5e|5eme|dimanche|total|totaux|montant|somme|janv|janvier|fevr|fevrier|mars|avr|avril|mai|juin|juil|juillet|aout|sept|septembre|oct|octobre|nov|novembre|dec|decembre|s\d+|semaine\s*\d*)$/i

const LIBELLES_CHAMPS: Record<ChampColonne, string> = {
  numero_carnet: 'N° de carnet',
  nom_complet: 'Nom & Prénoms',
  nom: 'Nom',
  prenom: 'Prénom',
  telephone: 'Téléphone',
  departement: 'Département',
  statut: 'Statut',
  sexe: 'Sexe',
  email: 'Email',
  adresse: 'Adresse',
  quartier: 'Quartier',
  date_adhesion: "Date d'adhésion",
  baptise: 'Baptisé',
  date_bapteme: 'Date de baptême',
  note_pastorale: 'Note pastorale',
}

const formatDateLocale = (d: Date): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

export const normaliserDate = (val: unknown): { ok: boolean; valeur: string | null } => {
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    return { ok: true, valeur: formatDateLocale(val) }
  }
  const s = String(val ?? '').trim()
  if (!s) return { ok: true, valeur: null }
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return { ok: true, valeur: s }
  const fr = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/)
  if (fr) {
    const [, j, m, a] = fr
    return { ok: true, valeur: `${a}-${m.padStart(2, '0')}-${j.padStart(2, '0')}` }
  }
  const d = new Date(s)
  if (!Number.isNaN(d.getTime()) && /\d{4}/.test(s)) return { ok: true, valeur: formatDateLocale(d) }
  return { ok: false, valeur: null }
}

const extraireCellule = (v: unknown): unknown => {
  if (v === null || v === undefined) return ''
  if (v instanceof Date) return v
  if (typeof v === 'object') {
    const obj = v as Record<string, unknown>
    if (Array.isArray(obj.richText)) {
      return obj.richText.map((r) => String((r as { text?: unknown }).text ?? '')).join('')
    }
    if ('result' in obj && obj.result !== undefined) return extraireCellule(obj.result)
    if ('text' in obj && obj.text !== undefined) return String(obj.text)
    if ('hyperlink' in obj && obj.hyperlink !== undefined) return String(obj.hyperlink)
  }
  return v
}

export const texte = (v: unknown): string => String(extraireCellule(v) ?? '').trim()

const normaliserDepartement = (val: string): { ok: boolean; valeur: string | null } => {
  if (!val) return { ok: true, valeur: null }
  const exact = DEPARTEMENTS.find((d) => normaliser(d) === normaliser(val))
  if (exact) return { ok: true, valeur: exact }
  const alias = ALIAS_DEPARTEMENTS[normaliser(val)]
  if (alias) return { ok: true, valeur: alias }
  return { ok: false, valeur: null }
}

const normaliserStatut = (val: string): string | null => {
  if (!val) return null
  const n = normaliser(val)
  if (n === 'membre' || n === 'oui' || n === '1' || n === 'vrai') return 'Membre'
  if (n === 'sous discipline' || n === 'discipline') return 'Sous discipline'
  return val.slice(0, 30)
}

const normaliserSexe = (val: string): string | null => {
  if (!val) return null
  const n = normaliser(val)
  if (n === 'm' || n === 'h' || n === 'homme' || n === 'masculin' || n === 'garcon') return 'M'
  if (n === 'f' || n === 'femme' || n === 'feminin' || n === 'fille') return 'F'
  return val.slice(0, 10)
}

const normaliserBaptise = (val: unknown): boolean => {
  if (typeof val === 'boolean') return val
  const n = normaliser(String(val ?? ''))
  return n === 'oui' || n === 'yes' || n === 'true' || n === '1' || n === 'vrai' || n === 'x'
}

const estToutEnMajuscules = (mot: string): boolean => {
  const lettres = mot.replace(/[^A-Za-zÀ-ÖØ-öø-ÿ]/g, '')
  return lettres.length > 0 && lettres === lettres.toUpperCase() && lettres !== lettres.toLowerCase()
}

const estInitiale = (mot: string): boolean => /^[A-ZÀ-ÖØ-Þ]\.?$/.test(mot)

/** Sépare intelligemment « NOM & Prénoms » (ex. « AKPA KOGBEDJI Desire », « KPEHOUNDJE AGBANNON T. Lisette », « ASOCHUKWU EMEKA »). */
const separerNomPrenom = (complet: string): { nom: string; prenom: string } => {
  const propre = complet.trim().replace(/\s+/g, ' ')
  if (!propre) return { nom: '', prenom: '' }

  const mots = propre.split(' ')
  if (mots.length === 1) {
    return { nom: mots[0].toUpperCase(), prenom: '' }
  }

  let k = 0
  while (k < mots.length && estToutEnMajuscules(mots[k])) {
    if (k >= 1 && k + 1 < mots.length && estInitiale(mots[k])) break
    k++
  }

  if (k >= 1 && k < mots.length) {
    return {
      nom: mots.slice(0, k).join(' '),
      prenom: mots.slice(k).join(' '),
    }
  }

  return {
    nom: mots[0].toUpperCase(),
    prenom: mots.slice(1).join(' '),
  }
}

export const decoderTexteCsv = (bytes: Uint8Array): string => {
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    return new TextDecoder('utf-16le').decode(bytes.subarray(2))
  }
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    return new TextDecoder('utf-16be').decode(bytes.subarray(2))
  }
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return new TextDecoder('windows-1252').decode(bytes)
  }
}

const detecterSeparateurCsv = (contenu: string): string => {
  const echantillon = contenu.split(/\r?\n/).filter((l) => l.trim() !== '').slice(0, 15).join('\n')
  const candidats = [';', ',', '\t', '|']
  let meilleur = ','
  let maxScore = -1
  for (const sep of candidats) {
    let dansGuillemets = false
    let count = 0
    for (let i = 0; i < echantillon.length; i++) {
      const ch = echantillon[i]
      if (ch === '"') dansGuillemets = !dansGuillemets
      else if (!dansGuillemets && ch === sep) count++
    }
    if (count > maxScore) {
      maxScore = count
      meilleur = sep
    }
  }
  return maxScore > 0 ? meilleur : ';'
}

export const lireCsv = (contenu: string): unknown[][] => {
  const propre = contenu.replace(/^\uFEFF/, '')
  const sep = detecterSeparateurCsv(propre)
  const lignes: string[][] = []
  let ligne: string[] = []
  let cellule = ''
  let dansGuillemets = false

  for (let i = 0; i < propre.length; i++) {
    const ch = propre[i]
    if (dansGuillemets) {
      if (ch === '"' && propre[i + 1] === '"') {
        cellule += '"'
        i++
      } else if (ch === '"') {
        dansGuillemets = false
      } else {
        cellule += ch
      }
    } else if (ch === '"') {
      dansGuillemets = true
    } else if (ch === sep) {
      ligne.push(cellule)
      cellule = ''
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && propre[i + 1] === '\n') i++
      ligne.push(cellule)
      lignes.push(ligne)
      ligne = []
      cellule = ''
    } else {
      cellule += ch
    }
  }
  if (cellule.length > 0 || ligne.length > 0) {
    ligne.push(cellule)
    lignes.push(ligne)
  }
  return lignes
}

interface EntreeZip {
  methode: number
  tailleCompressee: number
  offsetLocal: number
}

const lireIndexZip = (bytes: Uint8Array): Map<string, EntreeZip> => {
  if (bytes.length < 22 || bytes[0] !== 0x50 || bytes[1] !== 0x4b) {
    throw new Error('Ce fichier ne semble pas être un classeur Excel (.xlsx) valide.')
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let eocd = -1
  const minOffset = Math.max(0, bytes.length - 65557)
  for (let i = bytes.length - 22; i >= minOffset; i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocd = i
      break
    }
  }
  if (eocd < 0) throw new Error('Structure ZIP du fichier .xlsx invalide.')

  const nbEntrees = view.getUint16(eocd + 10, true)
  let pos = view.getUint32(eocd + 16, true)
  const dec = new TextDecoder('utf-8')
  const map = new Map<string, EntreeZip>()

  for (let k = 0; k < nbEntrees && pos + 46 <= bytes.length; k++) {
    if (view.getUint32(pos, true) !== 0x02014b50) break
    const methode = view.getUint16(pos + 10, true)
    const tailleCompressee = view.getUint32(pos + 20, true)
    const lenNom = view.getUint16(pos + 28, true)
    const lenExtra = view.getUint16(pos + 30, true)
    const lenCom = view.getUint16(pos + 32, true)
    const offsetLocal = view.getUint32(pos + 42, true)
    const nom = dec.decode(bytes.subarray(pos + 46, pos + 46 + lenNom)).replace(/\\/g, '/').replace(/^\/+/, '')
    map.set(nom.toLowerCase(), { methode, tailleCompressee, offsetLocal })
    pos += 46 + lenNom + lenExtra + lenCom
  }
  return map
}

const extraireTexteZip = async (bytes: Uint8Array, entree: EntreeZip): Promise<string> => {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const p = entree.offsetLocal
  if (view.getUint32(p, true) !== 0x04034b50) throw new Error('Entrée ZIP corrompue dans le fichier .xlsx.')
  const lenNom = view.getUint16(p + 26, true)
  const lenExtra = view.getUint16(p + 28, true)
  const debut = p + 30 + lenNom + lenExtra
  const comp = bytes.subarray(debut, debut + entree.tailleCompressee)

  let clair: Uint8Array
  if (entree.methode === 0) {
    clair = comp
  } else if (entree.methode === 8 && typeof DecompressionStream !== 'undefined') {
    const flux = new Blob([comp as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
    clair = new Uint8Array(await new Response(flux).arrayBuffer())
  } else {
    throw new Error('Méthode de compression ZIP non prise en charge par ce navigateur.')
  }
  return new TextDecoder('utf-8').decode(clair)
}

const parseXml = (xml: string): Document =>
  new DOMParser().parseFromString(xml, 'application/xml')

const elsParNom = (racine: Document | Element, nomLocal: string): Element[] => {
  const ns = racine.getElementsByTagNameNS('*', nomLocal)
  if (ns.length > 0) return Array.from(ns)
  return Array.from(racine.getElementsByTagName(nomLocal))
}

const enfantsDirects = (parent: Element, nomLocal: string): Element[] =>
  Array.from(parent.children).filter((c) => c.localName === nomLocal)

const colDepuisRef = (ref: string): number => {
  let n = 0
  for (let i = 0; i < ref.length; i++) {
    const code = ref.charCodeAt(i)
    if (code >= 65 && code <= 90) n = n * 26 + (code - 64)
    else if (code >= 97 && code <= 122) n = n * 26 + (code - 96)
    else break
  }
  return n - 1
}

const FORMATS_DATE_STANDARDS = new Set([
  14, 15, 16, 17, 18, 19, 20, 21, 22,
  27, 28, 29, 30, 31, 32, 33, 34, 35, 36,
  45, 46, 47, 50, 51, 52, 53, 54, 55, 56, 57, 58,
])

const estFormatDateCode = (code: string): boolean => {
  const nettoye = code.replace(/\[[^\]]*\]|"[^"]*"|\\./g, '')
  return /[ymd]/i.test(nettoye)
}

const serieExcelVersIso = (serie: number, date1904: boolean): string => {
  const baseUtc = date1904
    ? Date.UTC(1904, 0, 1)
    : serie < 60
      ? Date.UTC(1899, 11, 31)
      : Date.UTC(1899, 11, 30)
  const d = new Date(baseUtc + Math.floor(serie) * 86400000)
  const a = d.getUTCFullYear()
  const m = String(d.getUTCMonth() + 1).padStart(2, '0')
  const j = String(d.getUTCDate()).padStart(2, '0')
  return `${a}-${m}-${j}`
}

export interface FeuilleLue {
  nom: string
  rows: unknown[][]
  estClasseurExcel?: boolean
}

export const lireXlsx = async (fichier: File): Promise<FeuilleLue[]> => {
  const bytes = new Uint8Array(await fichier.arrayBuffer())
  const index = lireIndexZip(bytes)

  const lireXml = async (chemin: string): Promise<Document | null> => {
    const entree = index.get(chemin.toLowerCase().replace(/^\/+/, ''))
    if (!entree) return null
    return parseXml(await extraireTexteZip(bytes, entree))
  }

  // 1. Workbook & liste de toutes les feuilles visibles
  const docWb = await lireXml('xl/workbook.xml')
  let date1904 = false
  const feuillesCibles: { nom: string; chemin: string }[] = []

  if (docWb) {
    const wbPr = elsParNom(docWb, 'workbookPr')[0]
    const attr1904 = wbPr?.getAttribute('date1904')
    date1904 = attr1904 === '1' || attr1904 === 'true'

    const docRels = await lireXml('xl/_rels/workbook.xml.rels')
    const rels = docRels ? elsParNom(docRels, 'Relationship') : []

    for (const s of elsParNom(docWb, 'sheet')) {
      const etat = s.getAttribute('state')
      if (etat === 'hidden' || etat === 'veryHidden') continue
      const nom = s.getAttribute('name') || 'Feuille'
      const rId = s.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id')
        || s.getAttribute('r:id')
        || s.getAttribute('id')
      if (rId) {
        const rel = rels.find((r) => r.getAttribute('Id') === rId)
        const target = rel?.getAttribute('Target')
        if (target) {
          const t = target.replace(/\\/g, '/').replace(/^\/+/, '')
          const chemin = t.startsWith('xl/') ? t : `xl/${t}`
          if (index.has(chemin.toLowerCase())) {
            feuillesCibles.push({ nom, chemin })
          }
        }
      }
    }
  }

  if (!feuillesCibles.length) {
    const trouvees = Array.from(index.keys())
      .filter((k) => /^xl\/worksheets\/sheet\d+\.xml$/.test(k))
      .sort()
    if (!trouvees.length) throw new Error('Le classeur Excel ne contient aucune feuille.')
    trouvees.forEach((chemin, i) => feuillesCibles.push({ nom: `Feuille ${i + 1}`, chemin }))
  }

  // 2. Chaînes partagées
  const sharedStrings: string[] = []
  const docSs = await lireXml('xl/sharedStrings.xml')
  if (docSs) {
    for (const si of elsParNom(docSs, 'si')) {
      const runs = enfantsDirects(si, 'r')
      if (runs.length > 0) {
        sharedStrings.push(runs.map((r) => enfantsDirects(r, 't').map((t) => t.textContent ?? '').join('')).join(''))
      } else {
        sharedStrings.push(enfantsDirects(si, 't').map((t) => t.textContent ?? '').join(''))
      }
    }
  }

  // 3. Styles (pour détecter les colonnes de dates Excel)
  const stylesDate: boolean[] = []
  const docStyles = await lireXml('xl/styles.xml')
  if (docStyles) {
    const customFmts = new Map<number, string>()
    for (const nf of elsParNom(docStyles, 'numFmt')) {
      const id = Number(nf.getAttribute('numFmtId'))
      const code = nf.getAttribute('formatCode') ?? ''
      if (!Number.isNaN(id)) customFmts.set(id, code)
    }
    const cellXfs = elsParNom(docStyles, 'cellXfs')[0]
    if (cellXfs) {
      for (const xf of enfantsDirects(cellXfs, 'xf')) {
        const fmtId = Number(xf.getAttribute('numFmtId') ?? '0')
        const custom = customFmts.get(fmtId)
        stylesDate.push(FORMATS_DATE_STANDARDS.has(fmtId) || (custom ? estFormatDateCode(custom) : false))
      }
    }
  }

  // 4. Lecture de chaque feuille visible
  const resultat: FeuilleLue[] = []
  for (const f of feuillesCibles) {
    const docFeuille = await lireXml(f.chemin)
    if (!docFeuille) continue

    const rows: unknown[][] = []
    for (const rowEl of elsParNom(docFeuille, 'row')) {
      const rAttr = Number(rowEl.getAttribute('r'))
      const rowIdx = Number.isFinite(rAttr) && rAttr > 0 ? rAttr - 1 : rows.length
      while (rows.length < rowIdx) rows.push([])

      const ligne: unknown[] = []
      let colCourante = 0
      for (const c of enfantsDirects(rowEl, 'c')) {
        const ref = c.getAttribute('r')
        const colIdx = ref ? colDepuisRef(ref) : colCourante
        if (colIdx < 0) continue
        colCourante = colIdx + 1
        while (ligne.length <= colIdx) ligne.push('')

        const type = c.getAttribute('t')
        const styleIdx = Number(c.getAttribute('s') ?? '-1')
        const vEl = enfantsDirects(c, 'v')[0]
        const v = vEl?.textContent ?? ''

        let val: unknown = ''
        if (type === 's') {
          val = v !== '' ? (sharedStrings[Number(v)] ?? '') : ''
        } else if (type === 'inlineStr') {
          const isEl = enfantsDirects(c, 'is')[0]
          if (isEl) {
            val = elsParNom(isEl, 't').map((t) => t.textContent ?? '').join('')
          }
        } else if (type === 'str' || type === 'd') {
          val = v
        } else if (type === 'b') {
          val = v === '1' ? 'Oui' : 'Non'
        } else if (type === 'e') {
          val = ''
        } else if (v !== '') {
          const num = Number(v)
          if (!Number.isNaN(num) && styleIdx >= 0 && stylesDate[styleIdx]) {
            val = serieExcelVersIso(num, date1904)
          } else {
            val = v
          }
        }
        ligne[colIdx] = val
      }
      rows[rowIdx] = ligne
    }

    if (rows.some((r) => r.some((c) => texte(c) !== ''))) {
      resultat.push({ nom: f.nom, rows, estClasseurExcel: true })
    }
  }

  return resultat
}

const trouverChamp = (entete: string): ChampColonne | null => {
  const n = normaliser(entete)
  if (!n || COLONNES_FINANCIERES_A_IGNORER.test(n)) return null
  for (const [champ, aliases] of Object.entries(ALIAS_COLONNES) as [ChampColonne, string[]][]) {
    if (aliases.includes(n)) return champ
  }
  return null
}

const detecterLigneEntete = (r: unknown[]): Map<number, ChampColonne> | null => {
  if (!r || r.every((c) => texte(c) === '')) return null
  const map = new Map<number, ChampColonne>()
  const pris = new Set<ChampColonne>()

  r.forEach((cell, idx) => {
    const champ = trouverChamp(texte(cell))
    if (champ && !pris.has(champ)) {
      map.set(idx, champ)
      pris.add(champ)
    }
  })

  if (map.size === 0) return null
  const aNom = pris.has('nom') || pris.has('nom_complet')
  if (map.size >= 2 && (aNom || pris.has('numero_carnet') || pris.has('prenom') || map.size >= 3)) {
    return map
  }
  return null
}

const estLigneBanniere = (r: unknown[]): boolean => {
  const nonVides = r.map(texte).filter(Boolean)
  if (!nonVides.length) return false
  if (nonVides.length <= 2) {
    const joint = normaliser(nonVides.join(' '))
    if (/\b(eglise|region|section|fiche|liste|registre|mois|annee|temple|paroisse|assemblee|rapport|etat)\b/.test(joint)) {
      return true
    }
  }
  return false
}

const estLigneTotaux = (r: unknown[]): boolean => {
  const premier = r.map(texte).find(Boolean) ?? ''
  return /^(total|totaux|sous[- ]?total|somme|moyenne|effectif|nb\b|nombre\b)/i.test(normaliser(premier))
}

const estLigneSousEntete = (r: unknown[]): boolean => {
  const nonVides = r.map(texte).filter(Boolean)
  if (!nonVides.length) return true
  return nonVides.every((v) => COLONNES_FINANCIERES_A_IGNORER.test(normaliser(v)))
}

const estEmail = (s: string): boolean => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)
const estTelephone = (s: string): boolean => {
  if (!/^[+\d\s().\-/]+$/.test(s)) return false
  const chiffres = s.replace(/\D/g, '')
  if (chiffres.length < 8 || chiffres.length > 15) return false
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return false
  return true
}
const estCodeCarnet = (s: string): boolean => {
  if (!s || s.length > 20 || /\s{2,}/.test(s)) return false
  if (/^[A-Za-z]{1,6}[-_/]?[A-Za-z0-9]*\d{1,6}$/.test(s)) return true
  if (/^\d{1,6}$/.test(s)) return true
  return false
}
const estNomTexte = (s: string): boolean => {
  if (!s || s.length < 2 || estEmail(s) || estTelephone(s)) return false
  if (COLONNES_FINANCIERES_A_IGNORER.test(normaliser(s))) return false
  const lettres = (s.match(/[A-Za-zÀ-ÖØ-öø-ÿ]/g) ?? []).length
  const chiffres = (s.match(/\d/g) ?? []).length
  return lettres >= 2 && chiffres <= 2
}

/** Déduit le rôle des colonnes non reconnues à partir du contenu réel des lignes. */
const infererColonnesParContenu = (
  lignes: unknown[][],
  dejaMappees: Map<number, ChampColonne>,
  ignorerCols: Set<number>,
): Map<number, ChampColonne> => {
  const out = new Map(dejaMappees)
  const champsPris = new Set(out.values())
  const maxCols = Math.max(0, ...lignes.map((r) => r.length))

  interface StatsCol {
    idx: number
    n: number
    email: number
    tel: number
    dep: number
    sexe: number
    date: number
    bapt: number
    carnet: number
    nomScore: number
    motsMoy: number
    majRatio: number
  }

  const stats: StatsCol[] = []
  for (let c = 0; c < maxCols; c++) {
    if (out.has(c) || ignorerCols.has(c)) continue
    const vals = lignes
      .map((r) => texte(r[c]))
      .filter(Boolean)
      .slice(0, 40)
    if (vals.length < 2) continue

    let email = 0, tel = 0, dep = 0, sexe = 0, date = 0, bapt = 0, carnet = 0, nom = 0, mots = 0, maj = 0
    for (const v of vals) {
      if (estEmail(v)) email++
      else if (estTelephone(v)) tel++
      const nDep = normaliser(v)
      if (normaliserDepartement(v).ok && !estCodeCarnet(v) && nDep !== 'h' && nDep !== 'f') dep++
      if (/^(m|f|h|masculin|feminin|féminin)$/i.test(v.trim())) sexe++
      if (normaliserDate(v).ok && /[-/]/.test(v)) date++
      if (/^(oui|non|yes|no|vrai|faux)$/i.test(v.trim())) bapt++
      if (estCodeCarnet(v)) carnet++
      if (estNomTexte(v) && !normaliserDepartement(v).ok) {
        nom++
        mots += v.split(/\s+/).length
        if (estToutEnMajuscules(v)) maj++
      }
    }

    const uniqRatio = new Set(vals.map((v) => v.toLowerCase())).size / vals.length
    const n = vals.length
    stats.push({
      idx: c,
      n,
      email: email / n,
      tel: tel / n,
      dep: dep / n,
      sexe: sexe / n,
      date: date / n,
      bapt: bapt / n,
      carnet: (carnet / n) * (0.4 + 0.6 * uniqRatio),
      nomScore: nom / n,
      motsMoy: nom ? mots / nom : 0,
      majRatio: nom ? maj / nom : 0,
    })
  }

  const assignerMeilleur = (champ: ChampColonne, score: (s: StatsCol) => number, seuil: number) => {
    if (champsPris.has(champ)) return
    const cand = stats
      .filter((s) => !out.has(s.idx) && score(s) >= seuil)
      .sort((a, b) => score(b) - score(a))[0]
    if (cand) {
      out.set(cand.idx, champ)
      champsPris.add(champ)
    }
  }

  assignerMeilleur('email', (s) => s.email, 0.5)
  assignerMeilleur('telephone', (s) => s.tel, 0.45)
  assignerMeilleur('departement', (s) => s.dep, 0.5)
  assignerMeilleur('sexe', (s) => s.sexe, 0.6)
  assignerMeilleur('date_adhesion', (s) => s.date, 0.5)
  assignerMeilleur('baptise', (s) => s.bapt, 0.6)
  assignerMeilleur('numero_carnet', (s) => s.carnet, 0.65)

  if (!champsPris.has('nom') && !champsPris.has('nom_complet')) {
    const candidatsNom = stats
      .filter((s) => !out.has(s.idx) && s.nomScore >= 0.5)
      .sort((a, b) => b.nomScore - a.nomScore || b.motsMoy - a.motsMoy)

    if (candidatsNom.length >= 2 && candidatsNom[0].motsMoy < 1.6 && candidatsNom[1].motsMoy < 1.6 && !champsPris.has('prenom')) {
      const [c1, c2] = candidatsNom[0].idx < candidatsNom[1].idx
        ? [candidatsNom[0], candidatsNom[1]]
        : [candidatsNom[1], candidatsNom[0]]
      if (c2.majRatio > c1.majRatio + 0.3) {
        out.set(c2.idx, 'nom')
        out.set(c1.idx, 'prenom')
      } else {
        out.set(c1.idx, 'nom')
        out.set(c2.idx, 'prenom')
      }
      champsPris.add('nom')
      champsPris.add('prenom')
    } else if (candidatsNom.length >= 1) {
      const principal = candidatsNom[0]
      if (principal.motsMoy >= 1.4 || champsPris.has('prenom')) {
        out.set(principal.idx, principal.motsMoy >= 1.4 && !champsPris.has('prenom') ? 'nom_complet' : 'nom')
      } else {
        out.set(principal.idx, 'nom_complet')
      }
    }
  }

  return out
}

interface LigneBruteExtraite {
  ligne: number
  feuille: string
  brut: Partial<Record<ChampColonne, unknown>>
  departementOnglet: string | null
}

/** Extrait toutes les sections/tableaux d'une feuille (avec ou sans en-têtes connus). */
const extraireLignesFeuille = (
  feuille: FeuilleLue,
): { lignes: LigneBruteExtraite[]; colonnesTrouvees: string[]; lignesIgnorees: number } => {
  const rows = feuille.rows
  const departementOnglet = feuille.estClasseurExcel ? detecterDepartementClasseur(feuille.nom) : null
  let mapCourante: Map<number, ChampColonne> | null = null
  let colonnesIgnorer = new Set<number>()
  let lignesIgnorees = 0
  const extraites: LigneBruteExtraite[] = []
  const nomsColonnes = new Set<string>()
  const sansEnteteBuffer: { idx: number; row: unknown[] }[] = []

  const memoriserColonnes = (map: Map<number, ChampColonne>, rowHeader?: unknown[]) => {
    map.forEach((champ, colIdx) => {
      const brut = rowHeader ? texte(rowHeader[colIdx]) : ''
      nomsColonnes.add(brut || LIBELLES_CHAMPS[champ])
    })
  }

  const promouvoirNomSiComplet = (map: Map<number, ChampColonne>, debutIdx: number) => {
    const champs = new Set(map.values())
    if (!champs.has('nom') || champs.has('prenom') || champs.has('nom_complet')) return
    let colNom = -1
    map.forEach((c, idx) => { if (c === 'nom') colNom = idx })
    if (colNom < 0) return

    const echantillon: string[] = []
    for (let j = debutIdx; j < rows.length && echantillon.length < 15; j++) {
      const r = rows[j]
      if (!r || detecterLigneEntete(r) || estLigneBanniere(r) || estLigneTotaux(r)) break
      const v = texte(r[colNom])
      if (v) echantillon.push(v)
    }
    const nbMultiMots = echantillon.filter((v) => v.split(/\s+/).length >= 2).length
    if (echantillon.length > 0 && nbMultiMots / echantillon.length >= 0.4) {
      map.set(colNom, 'nom_complet')
    }
  }

  const collecterSectionSansEntete = () => {
    if (!sansEnteteBuffer.length) return
    const candidates = sansEnteteBuffer.filter((b) => !estLigneSousEntete(b.row))
    if (!candidates.length) {
      sansEnteteBuffer.length = 0
      return
    }
    // Si la 1re ligne ressemble à des en-têtes textuels inconnus, on la saute lors de l'extraction
    const premiere = candidates[0].row
    const deuxieme = candidates[1]?.row
    const premiereEstEnteteInconnu = Boolean(
      deuxieme
      && premiere.map(texte).filter(Boolean).length >= 2
      && premiere.every((c) => { const t = texte(c); return !t || (!estEmail(t) && !estTelephone(t) && !/^\d+$/.test(t)) })
      && deuxieme.some((c) => { const t = texte(c); return estCodeCarnet(t) || estTelephone(t) || estEmail(t) }),
    )
    const debut = premiereEstEnteteInconnu ? 1 : 0
    const donnees = candidates.slice(debut)
    if (!donnees.length) {
      sansEnteteBuffer.length = 0
      return
    }
    const mapInferee = infererColonnesParContenu(donnees.map((d) => d.row), new Map(), new Set())
    if (!Array.from(mapInferee.values()).some((c) => c === 'nom' || c === 'nom_complet')) {
      lignesIgnorees += candidates.length
      sansEnteteBuffer.length = 0
      return
    }
    memoriserColonnes(mapInferee, premiereEstEnteteInconnu ? premiere : undefined)
    for (const item of donnees) {
      const brut: Partial<Record<ChampColonne, unknown>> = {}
      mapInferee.forEach((champ, colIdx) => { brut[champ] = item.row[colIdx] })
      extraites.push({ ligne: item.idx + 1, feuille: feuille.nom, brut, departementOnglet })
    }
    sansEnteteBuffer.length = 0
  }

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i]
    if (!r || r.every((c) => texte(c) === '')) continue

    // 1. Nouvelle ligne d'en-têtes ?
    const entete = detecterLigneEntete(r)
    if (entete) {
      collecterSectionSansEntete()
      colonnesIgnorer = new Set<number>()
      r.forEach((cell, idx) => {
        if (!entete.has(idx) && COLONNES_FINANCIERES_A_IGNORER.test(normaliser(texte(cell)))) {
          colonnesIgnorer.add(idx)
        }
      })
      promouvoirNomSiComplet(entete, i + 1)

      // Compléter les colonnes non reconnues par analyse de contenu sur les premières lignes de cette section
      const echantillonSection: unknown[][] = []
      for (let j = i + 1; j < rows.length && echantillonSection.length < 25; j++) {
        const rj = rows[j]
        if (!rj || rj.every((c) => texte(c) === '')) continue
        if (detecterLigneEntete(rj) || estLigneBanniere(rj) || estLigneTotaux(rj)) break
        if (!estLigneSousEntete(rj)) echantillonSection.push(rj)
      }
      mapCourante = echantillonSection.length >= 2
        ? infererColonnesParContenu(echantillonSection, entete, colonnesIgnorer)
        : entete
      memoriserColonnes(mapCourante, r)
      continue
    }

    // 2. Ligne bannière / titre de section (ex. « EGLISE EVANGELIQUE... », « FICHE DE DIME DES FEMMES »)
    if (estLigneBanniere(r)) {
      const texteLigne = r.map(texte).filter(Boolean).join(' ')
      const n = normaliser(texteLigne)
      if (/\b(eglise|fiche|liste|registre)\b/.test(n)) {
        collecterSectionSansEntete()
        mapCourante = null
      }
      lignesIgnorees++
      continue
    }

    // 3. Ligne de totaux ou sous-en-têtes (ex. « TOTAUX », « Dimanche, Dimanche… »)
    if (estLigneTotaux(r) || estLigneSousEntete(r)) {
      lignesIgnorees++
      continue
    }

    // 4. Ligne de données sous un en-tête connu
    if (mapCourante) {
      const brut: Partial<Record<ChampColonne, unknown>> = {}
      mapCourante.forEach((champ, colIdx) => {
        brut[champ] = r[colIdx]
      })
      extraites.push({ ligne: i + 1, feuille: feuille.nom, brut, departementOnglet })
    } else {
      sansEnteteBuffer.push({ idx: i, row: r })
    }
  }

  collecterSectionSansEntete()

  return {
    lignes: extraites,
    colonnesTrouvees: Array.from(nomsColonnes),
    lignesIgnorees,
  }
}

/** Analyse un fichier Excel (.xlsx) ou CSV de fidèles, quelle que soit sa mise en forme ou les noms de colonnes. */
export async function lireFichierFideles(fichier: File, carnetsExistants: Set<string>): Promise<ResultatAnalyseImport> {
  const nom = fichier.name.toLowerCase()
  if (nom.endsWith('.xls')) {
    throw new Error("L'ancien format .xls n'est pas pris en charge. Dans Excel, utilisez « Enregistrer sous » → Classeur Excel (.xlsx) ou CSV.")
  }
  if (!nom.endsWith('.xlsx') && !nom.endsWith('.csv')) {
    throw new Error('Format non supporté. Choisissez un fichier Excel (.xlsx) ou CSV (.csv).')
  }

  const feuilles: FeuilleLue[] = nom.endsWith('.csv')
    ? [{ nom: fichier.name.replace(/\.csv$/i, ''), rows: lireCsv(decoderTexteCsv(new Uint8Array(await fichier.arrayBuffer()))) }]
    : await lireXlsx(fichier)

  if (!feuilles.length || feuilles.every((f) => !f.rows.length)) {
    throw new Error('Le fichier est vide.')
  }

  const toutesBrutes: LigneBruteExtraite[] = []
  const toutesColonnes = new Set<string>()
  let totalIgnorees = 0

  for (const f of feuilles) {
    const res = extraireLignesFeuille(f)
    toutesBrutes.push(...res.lignes)
    res.colonnesTrouvees.forEach((c) => toutesColonnes.add(c))
    totalIgnorees += res.lignesIgnorees
  }

  if (!toutesBrutes.length) {
    throw new Error('Aucun fidèle détecté dans ce fichier. Vérifiez que le tableau contient au moins les noms des fidèles.')
  }

  const carnetsFichier = new Set<string>()
  const lignes: LigneImportFidele[] = []
  const valides: FideleImportPayload[] = []
  const doublons: LigneImportFidele[] = []
  const erreurs: LigneImportFidele[] = []

  for (const item of toutesBrutes) {
    const { brut } = item
    const carnetBrut = texte(brut.numero_carnet)
    const nomCompletBrut = texte(brut.nom_complet)
    const nomBrut = texte(brut.nom)
    const prenomBrut = texte(brut.prenom)

    // Ligne de registre avec carnet réservé mais aucun nom (ex : « JG085,,,,,,, » ou « JF0001,,,,,,, ») → ignorée proprement
    if (!nomCompletBrut && !nomBrut && !prenomBrut) {
      totalIgnorees++
      continue
    }

    let nomFidele = nomBrut.toUpperCase()
    let prenom = prenomBrut

    if (nomCompletBrut && (!nomFidele || !prenom)) {
      const separe = separerNomPrenom(nomCompletBrut)
      if (!nomFidele) nomFidele = separe.nom
      if (!prenom) prenom = separe.prenom
    } else if (nomFidele && !prenom && nomFidele.includes(' ') && brut.prenom === undefined) {
      const separe = separerNomPrenom(nomBrut)
      nomFidele = separe.nom
      prenom = separe.prenom
    }

    const carnet = carnetBrut
    const telephone = texte(brut.telephone).replace(/\s+/g, ' ')
    const depBrut = texte(brut.departement)
    const dep = normaliserDepartement(depBrut)
    const departementFinal = dep.valeur ?? item.departementOnglet

    const email = texte(brut.email)
    const dateAdh = normaliserDate(brut.date_adhesion)
    const dateBapt = normaliserDate(brut.date_bapteme)
    const sexe = normaliserSexe(texte(brut.sexe))
    const adresse = texte(brut.adresse).slice(0, 255)
    const quartier = texte(brut.quartier).slice(0, 100)
    const statut = normaliserStatut(texte(brut.statut))
    const baptise = brut.baptise !== undefined ? normaliserBaptise(brut.baptise) : undefined
    const note = texte(brut.note_pastorale)

    const donnees: FideleImportPayload = {
      numero_carnet: carnet,
      nom: nomFidele,
      prenom,
      telephone: telephone || null,
      departement: departementFinal,
      statut,
      sexe: sexe || null,
      email: email || null,
      adresse: adresse || null,
      quartier: quartier || null,
      date_adhesion: dateAdh.valeur,
      date_bapteme: dateBapt.valeur,
      ...(baptise !== undefined ? { baptise } : {}),
      note_pastorale: note || null,
    }

    const probs: string[] = []
    if (!carnet) probs.push('N° de carnet manquant')
    else if (carnet.length > 50) probs.push('N° de carnet > 50 car.')
    if (!nomFidele) probs.push('Nom manquant')
    else if (nomFidele.length > 100) probs.push('Nom > 100 car.')
    if (prenom.length > 100) probs.push('Prénom > 100 car.')
    if (telephone && telephone.length > 20) probs.push('Téléphone > 20 car.')
    if (depBrut && !dep.ok) probs.push(`Département inconnu (« ${depBrut} »)`)
    if (email && !estEmail(email)) probs.push('Email invalide')
    if (!dateAdh.ok) probs.push('Date d’adhésion invalide')
    if (!dateBapt.ok) probs.push('Date de baptême invalide')

    if (probs.length) {
      const entree: LigneImportFidele = { ligne: item.ligne, feuille: item.feuille, donnees, etat: 'erreur', message: probs.join(' · ') }
      lignes.push(entree)
      erreurs.push(entree)
      continue
    }

    const cle = carnet.toLowerCase()
    if (carnetsExistants.has(cle)) {
      const entree: LigneImportFidele = { ligne: item.ligne, feuille: item.feuille, donnees, etat: 'doublon', message: 'Carnet déjà enregistré (sera ignoré)' }
      lignes.push(entree)
      doublons.push(entree)
      continue
    }
    if (carnetsFichier.has(cle)) {
      const entree: LigneImportFidele = { ligne: item.ligne, feuille: item.feuille, donnees, etat: 'doublon', message: 'Carnet en double dans le fichier (sera ignoré)' }
      lignes.push(entree)
      doublons.push(entree)
      continue
    }

    carnetsFichier.add(cle)
    const entree: LigneImportFidele = { ligne: item.ligne, feuille: item.feuille, donnees, etat: 'valide' }
    lignes.push(entree)
    valides.push(donnees)
  }

  if (!lignes.length) {
    throw new Error('Aucun fidèle avec un nom renseigné n’a été trouvé dans ce fichier.')
  }

  return {
    lignes,
    valides,
    doublons,
    erreurs,
    colonnesTrouvees: Array.from(toutesColonnes),
    lignesIgnorees: totalIgnorees,
    feuillesLues: feuilles.length,
  }
}

/** Génère et télécharge un modèle Excel (.xlsx) prêt à remplir pour l'import des fidèles. */
export async function telechargerModeleImportFideles(): Promise<void> {
  await telechargerClasseurExcel('modele-import-fideles.xlsx', [
    {
      nom: 'Fidèles',
      lignes: [
        ['N° de carnet', 'Nom', 'Prénom', 'Téléphone', 'Département', 'Statut', 'Sexe', 'Email', 'Adresse', 'Quartier', "Date d'adhésion", 'Baptisé', 'Note pastorale'],
        ['A0120', 'KOUAMÉ', 'Jean-Luc', '+229 01 97 11 22 33', 'Homme', 'Membre', 'M', 'jean.kouame@exemple.org', 'Rue 12', 'Akassato', '2026-01-15', 'Oui', ''],
        ['A0121', 'YAO', 'Marie-Claire', '+229 01 96 44 55 66', 'Femme', 'Membre', 'F', '', '', 'Calavi', '2026-02-01', 'Oui', 'Chorale'],
      ],
    },
    {
      nom: 'Instructions',
      lignes: [
        ['GUIDE D’IMPORTATION DES FIDÈLES'],
        ['Colonne', 'Obligatoire', 'Valeurs acceptées / Exemple'],
        ['N° de carnet', 'Oui', 'Texte unique (ex : A0120, JG001)'],
        ['Nom / Nom & Prénoms', 'Oui', 'Nom seul ou « NOM Prénoms » dans une même colonne'],
        ['Prénom', 'Facultatif', 'Prénom(s) si séparé du nom'],
        ['Téléphone', 'Non', 'Ex : +229 01 97 11 22 33 (20 car. max)'],
        ['Département', 'Non', DEPARTEMENTS.join(', ')],
        ['Statut', 'Non', 'Membre ou Sous discipline'],
        ['Sexe', 'Non', 'M ou F'],
        ['Email', 'Non', 'Adresse email valide'],
        ['Adresse', 'Non', 'Adresse postale ou rue'],
        ['Quartier', 'Non', 'Quartier de résidence'],
        ["Date d'adhésion", 'Non', 'Format AAAA-MM-JJ ou JJ/MM/AAAA (par défaut : aujourd’hui)'],
        ['Baptisé', 'Non', 'Oui ou Non'],
        ['Note pastorale', 'Non', 'Remarque facultative'],
      ],
    },
  ])
}
