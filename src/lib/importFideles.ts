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
  note_pastorale?: string | null
}

export interface LigneImportFidele {
  ligne: number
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
}

const normaliser = (s: string): string =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

const ALIAS_COLONNES: Record<keyof FideleImportPayload, string[]> = {
  numero_carnet: ['carnet', 'n carnet', 'n de carnet', 'no carnet', 'no de carnet', 'numero carnet', 'numero de carnet', 'num carnet', 'numero_carnet'],
  nom: ['nom', 'noms', 'nom de famille'],
  prenom: ['prenom', 'prenoms', 'prenom s'],
  telephone: ['telephone', 'tel', 'contact', 'portable', 'mobile', 'numero telephone', 'numero de telephone', 'num telephone'],
  departement: ['departement', 'groupe', 'categorie'],
  statut: ['statut', 'membre', 'statut membre', 'etat'],
  sexe: ['sexe', 'genre'],
  email: ['email', 'e mail', 'mail', 'courriel', 'adresse email'],
  adresse: ['adresse', 'domicile'],
  quartier: ['quartier', 'zone', 'secteur'],
  date_adhesion: ['date adhesion', 'date d adhesion', 'adhesion', 'date_adhesion'],
  baptise: ['baptise', 'baptise e', 'bapteme'],
  note_pastorale: ['note pastorale', 'note', 'notes', 'observation', 'observations'],
}

const ALIAS_DEPARTEMENTS: Record<string, string> = {
  homme: 'Homme',
  hommes: 'Homme',
  femme: 'Femme',
  femmes: 'Femme',
  'jeune garcon': 'Jeune garçon',
  'jeunes garcons': 'Jeune garçon',
  'jeune fille': 'Jeune fille',
  'jeunes filles': 'Jeune fille',
  ado: 'Ado',
  ados: 'Ado',
  adolescent: 'Ado',
  adolescents: 'Ado',
  enfant: 'Enfant',
  enfants: 'Enfant',
}

const formatDateLocale = (d: Date): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

const normaliserDate = (val: unknown): { ok: boolean; valeur: string | null } => {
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
  if (!Number.isNaN(d.getTime())) return { ok: true, valeur: formatDateLocale(d) }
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

const texte = (v: unknown): string => String(extraireCellule(v) ?? '').trim()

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

const normaliserBaptise = (val: unknown): boolean => {
  if (typeof val === 'boolean') return val
  const n = normaliser(String(val ?? ''))
  return n === 'oui' || n === 'yes' || n === 'true' || n === '1' || n === 'vrai' || n === 'x'
}

const lireCsv = (contenu: string): unknown[][] => {
  const propre = contenu.replace(/^\uFEFF/, '')
  const premiereLigne = propre.split(/\r?\n/, 1)[0] ?? ''
  const sep = (premiereLigne.match(/;/g)?.length ?? 0) >= (premiereLigne.match(/,/g)?.length ?? 0) ? ';' : ','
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

const lireXlsx = async (fichier: File): Promise<unknown[][]> => {
  const bytes = new Uint8Array(await fichier.arrayBuffer())
  const index = lireIndexZip(bytes)

  const lireXml = async (chemin: string): Promise<Document | null> => {
    const entree = index.get(chemin.toLowerCase().replace(/^\/+/, ''))
    if (!entree) return null
    return parseXml(await extraireTexteZip(bytes, entree))
  }

  // 1. Workbook & première feuille
  const docWb = await lireXml('xl/workbook.xml')
  let date1904 = false
  let cheminFeuille = ''

  if (docWb) {
    const wbPr = elsParNom(docWb, 'workbookPr')[0]
    const attr1904 = wbPr?.getAttribute('date1904')
    date1904 = attr1904 === '1' || attr1904 === 'true'

    const sheets = elsParNom(docWb, 'sheet')
    const premiere = sheets.find((s) => s.getAttribute('state') !== 'hidden' && s.getAttribute('state') !== 'veryHidden') ?? sheets[0]
    const rId = premiere?.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id')
      || premiere?.getAttribute('r:id')
      || premiere?.getAttribute('id')

    if (rId) {
      const docRels = await lireXml('xl/_rels/workbook.xml.rels')
      if (docRels) {
        const rel = elsParNom(docRels, 'Relationship').find((r) => r.getAttribute('Id') === rId)
        const target = rel?.getAttribute('Target')
        if (target) {
          const t = target.replace(/\\/g, '/').replace(/^\/+/, '')
          cheminFeuille = t.startsWith('xl/') ? t : `xl/${t}`
        }
      }
    }
  }

  if (!cheminFeuille || !index.has(cheminFeuille.toLowerCase())) {
    const trouve = Array.from(index.keys()).find((k) => /^xl\/worksheets\/sheet\d+\.xml$/.test(k))
    if (!trouve) throw new Error('Le classeur Excel ne contient aucune feuille.')
    cheminFeuille = trouve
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

  // 4. Lecture des lignes de la feuille
  const docFeuille = await lireXml(cheminFeuille)
  if (!docFeuille) throw new Error('Impossible de lire la feuille Excel.')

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

  return rows
}

const trouverChamp = (entete: string): keyof FideleImportPayload | null => {
  const n = normaliser(entete)
  if (!n) return null
  for (const [champ, aliases] of Object.entries(ALIAS_COLONNES) as [keyof FideleImportPayload, string[]][]) {
    if (aliases.includes(n)) return champ
  }
  return null
}

/** Analyse un fichier Excel (.xlsx) ou CSV de fidèles et valide chaque ligne avant envoi. */
export async function lireFichierFideles(fichier: File, carnetsExistants: Set<string>): Promise<ResultatAnalyseImport> {
  const nom = fichier.name.toLowerCase()
  if (nom.endsWith('.xls')) {
    throw new Error("L'ancien format .xls n'est pas pris en charge. Dans Excel, utilisez « Enregistrer sous » → Classeur Excel (.xlsx) ou CSV.")
  }
  if (!nom.endsWith('.xlsx') && !nom.endsWith('.csv')) {
    throw new Error('Format non supporté. Choisissez un fichier Excel (.xlsx) ou CSV (.csv).')
  }

  const brut = nom.endsWith('.csv') ? lireCsv(await fichier.text()) : await lireXlsx(fichier)
  if (!brut.length) throw new Error('Le fichier est vide.')

  // Recherche de la ligne d'en-têtes parmi les 5 premières lignes non vides
  let idxEntete = -1
  let mapCols: Map<number, keyof FideleImportPayload> = new Map()
  let colonnesTrouvees: string[] = []
  let vuesNonVides = 0

  for (let i = 0; i < brut.length && vuesNonVides < 5; i++) {
    const r = brut[i]
    if (!r || r.every((c) => texte(c) === '')) continue
    vuesNonVides++
    const candidate = new Map<number, keyof FideleImportPayload>()
    const nomsCols: string[] = []
    r.forEach((cell, idx) => {
      const t = texte(cell)
      const champ = trouverChamp(t)
      if (champ && !Array.from(candidate.values()).includes(champ)) {
        candidate.set(idx, champ)
        nomsCols.push(t)
      }
    })
    const champs = new Set(candidate.values())
    if (champs.has('nom') && (champs.has('numero_carnet') || champs.has('prenom'))) {
      idxEntete = i
      mapCols = candidate
      colonnesTrouvees = nomsCols
      break
    }
  }

  if (idxEntete < 0) {
    throw new Error("En-têtes non reconnus. Vérifiez que la première ligne contient au moins : N° de carnet, Nom et Prénom.")
  }

  const champsPresents = new Set(mapCols.values())
  if (!champsPresents.has('numero_carnet') || !champsPresents.has('nom') || !champsPresents.has('prenom')) {
    throw new Error('Colonnes obligatoires manquantes : N° de carnet, Nom et Prénom sont requis.')
  }

  const carnetsFichier = new Set<string>()
  const lignes: LigneImportFidele[] = []
  const valides: FideleImportPayload[] = []
  const doublons: LigneImportFidele[] = []
  const erreurs: LigneImportFidele[] = []

  for (let i = idxEntete + 1; i < brut.length; i++) {
    const r = brut[i]
    if (!r || r.every((c) => texte(c) === '')) continue

    const brutChamp: Partial<Record<keyof FideleImportPayload, unknown>> = {}
    mapCols.forEach((champ, colIdx) => {
      brutChamp[champ] = r[colIdx]
    })

    const carnet = texte(brutChamp.numero_carnet)
    const nomFidele = texte(brutChamp.nom).toUpperCase()
    const prenom = texte(brutChamp.prenom)
    const telephone = texte(brutChamp.telephone).replace(/\s+/g, ' ')
    const depBrut = texte(brutChamp.departement)
    const dep = normaliserDepartement(depBrut)
    const email = texte(brutChamp.email)
    const dateAdh = normaliserDate(brutChamp.date_adhesion)
    const sexe = texte(brutChamp.sexe).slice(0, 10)
    const adresse = texte(brutChamp.adresse).slice(0, 255)
    const quartier = texte(brutChamp.quartier).slice(0, 100)
    const statut = normaliserStatut(texte(brutChamp.statut))
    const baptise = normaliserBaptise(brutChamp.baptise)
    const note = texte(brutChamp.note_pastorale)

    const donnees: FideleImportPayload = {
      numero_carnet: carnet,
      nom: nomFidele,
      prenom,
      telephone: telephone || null,
      departement: dep.valeur,
      statut,
      sexe: sexe || null,
      email: email || null,
      adresse: adresse || null,
      quartier: quartier || null,
      date_adhesion: dateAdh.valeur,
      baptise,
      note_pastorale: note || null,
    }

    const probs: string[] = []
    if (!carnet) probs.push('N° de carnet manquant')
    else if (carnet.length > 50) probs.push('N° de carnet > 50 car.')
    if (!nomFidele) probs.push('Nom manquant')
    else if (nomFidele.length > 100) probs.push('Nom > 100 car.')
    if (!prenom) probs.push('Prénom manquant')
    else if (prenom.length > 100) probs.push('Prénom > 100 car.')
    if (telephone && telephone.length > 20) probs.push('Téléphone > 20 car.')
    if (!dep.ok) probs.push(`Département inconnu (« ${depBrut} »)`)
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) probs.push('Email invalide')
    if (!dateAdh.ok) probs.push('Date d’adhésion invalide')

    if (probs.length) {
      const item: LigneImportFidele = { ligne: i + 1, donnees, etat: 'erreur', message: probs.join(' · ') }
      lignes.push(item)
      erreurs.push(item)
      continue
    }

    const cle = carnet.toLowerCase()
    if (carnetsExistants.has(cle)) {
      const item: LigneImportFidele = { ligne: i + 1, donnees, etat: 'doublon', message: 'Carnet déjà enregistré (sera ignoré)' }
      lignes.push(item)
      doublons.push(item)
      continue
    }
    if (carnetsFichier.has(cle)) {
      const item: LigneImportFidele = { ligne: i + 1, donnees, etat: 'doublon', message: 'Carnet en double dans le fichier (sera ignoré)' }
      lignes.push(item)
      doublons.push(item)
      continue
    }

    carnetsFichier.add(cle)
    const item: LigneImportFidele = { ligne: i + 1, donnees, etat: 'valide' }
    lignes.push(item)
    valides.push(donnees)
  }

  if (!lignes.length) {
    throw new Error('Aucune ligne de fidèle trouvée sous les en-têtes.')
  }

  return { lignes, valides, doublons, erreurs, colonnesTrouvees }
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
        ['N° de carnet', 'Oui', 'Texte unique (ex : A0120)'],
        ['Nom', 'Oui', 'Nom de famille (ex : KOUAMÉ)'],
        ['Prénom', 'Oui', 'Prénom(s) (ex : Jean-Luc)'],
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
