import type { Worksheet } from 'exceljs'
import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'
import { DEPARTEMENTS, departementDe, libelleDepartement, NON_CLASSE } from './config'

// Excel exécute une cellule qui commence par = + - @ : on la neutralise (protection contre l'injection de formule).
// Les nombres (montants négatifs compris) ne sont pas concernés.
const sansFormule = (c: string | number): string => {
  const t = String(c)
  return typeof c === 'string' && /^[=+\-@\t\r]/.test(t) ? `'${t}` : t
}

function declencherTelechargement(blob: Blob, nom: string): void {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = nom
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}

function telechargerCsvBrut(nom: string, lignes: (string | number)[][]): void {
  const csv = '\uFEFF' + lignes.map((l) => l.map((c) => `"${sansFormule(c).replace(/"/g, '""')}"`).join(';')).join('\n')
  declencherTelechargement(new Blob([csv], { type: 'text/csv;charset=utf-8' }), nom)
}

const estVide = (r: (string | number)[]): boolean => r.length === 0 || r.every((c) => String(c).trim() === '')
const estTotal = (r: (string | number)[]): boolean =>
  !estVide(r) && r.some((c, idx) => idx < 5 && /^\s*(TOTAUX|TOTAL|Σ\s*TOTAL)/i.test(String(c)))

function remplirFeuilleExcel(ws: Worksheet, lignes: (string | number)[][]): void {
  const maxCols = Math.max(1, ...lignes.map((l) => l.length))
  ws.pageSetup = {
    paperSize: 9,
    orientation: maxCols > 6 ? 'landscape' : 'portrait',
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
  }

  // Détecte le rôle de chaque ligne
  const types: ('vide' | 'titre' | 'meta' | 'entete' | 'total' | 'donnee')[] = lignes.map((r, i) => {
    if (estVide(r)) return 'vide'
    if (estTotal(r)) return 'total'
    if (r.length === 1) return i === 0 ? 'titre' : 'meta'
    if (r.length <= 3 && i <= 3 && maxCols >= 4) return i === 0 ? 'titre' : 'meta'
    const precVide = i === 0 || estVide(lignes[i - 1])
    const precMeta = i > 0 && (lignes[i - 1].length === 1 || (lignes[i - 1].length <= 3 && i - 1 <= 3 && maxCols >= 4))
    if ((precVide || precMeta) && r.length >= 2) return 'entete'
    return 'donnee'
  })

  // Repère les colonnes numériques pour aligner leur en-tête et leurs valeurs à droite
  const colNumerique = Array.from({ length: maxCols }, (_, c) =>
    lignes.some((r, i) => types[i] === 'donnee' && typeof r[c] === 'number'),
  )

  // Calcule la largeur optimale de chaque colonne sans être faussée par les titres ou labels TOTAL fusionnés
  const largeurs = Array.from({ length: maxCols }, () => 11)
  lignes.forEach((r, i) => {
    if (types[i] === 'vide' || types[i] === 'titre' || types[i] === 'meta') return
    const estTotalFusionne = types[i] === 'total' && r.length > 2 && String(r[1] ?? '') === ''
    r.forEach((val, c) => {
      if (estTotalFusionne && c === 0) return
      const txt = typeof val === 'number'
        ? new Intl.NumberFormat('fr-FR').format(val)
        : String(val ?? '')
      const len = txt.split('\n').reduce((m, line) => Math.max(m, line.length), 0)
      largeurs[c] = Math.max(largeurs[c], Math.ceil(len * 1.15) + (types[i] === 'entete' ? 5 : 4))
    })
  })
  largeurs.forEach((w, idx) => {
    ws.getColumn(idx + 1).width = Math.min(Math.max(w, 11), 56)
  })

  const bordureFine = { style: 'thin' as const, color: { argb: 'FFD0D5DD' } }
  const bordureTotal = { style: 'medium' as const, color: { argb: 'FF98A2B3' } }
  let compteurDonnees = 0

  lignes.forEach((r, i) => {
    const t = types[i]
    const row = ws.addRow(t === 'vide' ? [] : r)

    if (t === 'vide') {
      row.height = 12
      compteurDonnees = 0
      return
    }

    if (t === 'titre' || t === 'meta') {
      compteurDonnees = 0
      if (r.length === 1 && maxCols > 1) {
        ws.mergeCells(row.number, 1, row.number, maxCols)
      }
      row.height = t === 'titre' ? 28 : 23
      row.eachCell((cell) => {
        cell.font = t === 'titre'
          ? { name: 'Calibri', size: 15, bold: true, color: { argb: 'FF0B4A8F' } }
          : { name: 'Calibri', size: 11.5, bold: r.length === 1 && i > 0, color: { argb: r.length === 1 && i > 0 ? 'FF1B2430' : 'FF475467' } }
        cell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true }
        if (r.length === 1 && i > 2) {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEEF4FB' } }
        }
      })
      return
    }

    if (t === 'entete') {
      compteurDonnees = 0
      row.height = 30
      for (let c = 1; c <= r.length; c++) {
        const cell = row.getCell(c)
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0B4A8F' } }
        cell.font = { name: 'Calibri', size: 12, bold: true, color: { argb: 'FFFFFFFF' } }
        cell.alignment = { vertical: 'middle', horizontal: colNumerique[c - 1] ? 'right' : 'left', wrapText: true }
        cell.border = { top: bordureFine, left: bordureFine, bottom: bordureFine, right: bordureFine }
      }
      return
    }

    if (t === 'total') {
      compteurDonnees = 0
      row.height = 26
      const nbColsLigne = Math.max(r.length, maxCols)
      for (let c = 1; c <= nbColsLigne; c++) {
        if (c > r.length && r.length < maxCols) break
        const cell = row.getCell(c)
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE6E9EE' } }
        cell.font = { name: 'Calibri', size: 12, bold: true, color: { argb: 'FF101828' } }
        cell.border = { top: bordureTotal, bottom: bordureTotal, left: bordureFine, right: bordureFine }
        if (typeof r[c - 1] === 'number') {
          cell.numFmt = '#,##0'
          cell.alignment = { vertical: 'middle', horizontal: 'right' }
        } else {
          cell.alignment = { vertical: 'middle', horizontal: 'left' }
        }
      }
      if (r.length > 2 && String(r[0] ?? '').trim() !== '' && String(r[1] ?? '') === '') {
        let finFusion = 1
        while (finFusion < r.length && String(r[finFusion] ?? '') === '') finFusion++
        if (finFusion > 1) ws.mergeCells(row.number, 1, row.number, finFusion)
      }
      return
    }

    // Ligne de données
    compteurDonnees++
    const zebra = compteurDonnees % 2 === 0
    let maxLignesTexte = 1
    for (let c = 1; c <= r.length; c++) {
      const val = r[c - 1]
      const cell = row.getCell(c)
      cell.font = { name: 'Calibri', size: 11.5, color: { argb: 'FF1B2430' } }
      cell.border = { top: bordureFine, bottom: bordureFine, left: bordureFine, right: bordureFine }
      if (zebra) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } }
      }
      if (typeof val === 'number') {
        cell.numFmt = '#,##0'
        cell.alignment = { vertical: 'middle', horizontal: 'right' }
      } else {
        const s = String(val ?? '')
        const wCol = ws.getColumn(c).width ?? 20
        if (s.length > wCol - 2) {
          maxLignesTexte = Math.max(maxLignesTexte, Math.ceil(s.length / Math.max(12, wCol - 4)))
        }
        cell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: s.length > 35 }
      }
    }
    row.height = Math.max(24, Math.min(maxLignesTexte * 18 + 6, 84))
  })
}

const nomOngletPropre = (nom: string): string =>
  nom.replace(/[*?:\\/[\]]/g, '-').trim().slice(0, 31) || 'Données'

export interface FeuilleExcel {
  nom: string
  lignes: (string | number)[][]
}

/** Génère un classeur Excel (.xlsx) contenant une ou plusieurs feuilles mises en forme. */
export async function telechargerClasseurExcel(nomFichier: string, feuilles: FeuilleExcel[]): Promise<void> {
  const nomXlsx = /\.xlsx$/i.test(nomFichier) ? nomFichier : nomFichier.replace(/\.csv$/i, '') + '.xlsx'
  const mod = await import('exceljs')
  const WorkbookCtor = (mod as unknown as { Workbook?: typeof import('exceljs').Workbook; default?: { Workbook?: typeof import('exceljs').Workbook } }).Workbook
    ?? (mod as unknown as { default?: { Workbook?: typeof import('exceljs').Workbook } }).default?.Workbook
  if (!WorkbookCtor) {
    if (feuilles[0]) telechargerCsvBrut(nomFichier, feuilles[0].lignes)
    return
  }

  const wb = new WorkbookCtor()
  wb.creator = 'EEAD La Bénédiction'
  wb.created = new Date()

  const utilises = new Set<string>()
  for (const f of feuilles) {
    let base = nomOngletPropre(f.nom)
    let candidat = base
    let n = 2
    while (utilises.has(candidat)) {
      const suffixe = ` (${n++})`
      candidat = base.slice(0, 31 - suffixe.length) + suffixe
    }
    utilises.add(candidat)
    const ws = wb.addWorksheet(candidat, { views: [{ showGridLines: true }] })
    remplirFeuilleExcel(ws, f.lignes)
  }

  const buffer = await wb.xlsx.writeBuffer()
  declencherTelechargement(
    new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    nomXlsx,
  )
}

/** Génère un véritable fichier Excel (.xlsx) à une feuille mis en forme. */
export async function telechargerExcel(nom: string, lignes: (string | number)[][], feuille = 'Données'): Promise<void> {
  await telechargerClasseurExcel(nom, [{ nom: feuille, lignes }])
}

// Exporte un tableau au format Excel (.xlsx lisible et mis en forme), avec repli CSV si besoin
export function telechargerCsv(nom: string, lignes: (string | number)[][]): void {
  void telechargerExcel(nom, lignes).catch(() => telechargerCsvBrut(nom, lignes))
}

function departementsPourExport<T extends { departement?: string | null }>(
  lignes: T[],
  departementFiltre?: string,
  recherche?: string,
): { dep: string; items: T[] }[] {
  if (departementFiltre) {
    return [{
      dep: departementFiltre,
      items: lignes.filter((l) => departementDe(l.departement) === departementFiltre),
    }]
  }

  const groupes = new Map<string, T[]>()
  for (const d of DEPARTEMENTS) groupes.set(d, [])
  for (const l of lignes) {
    const dep = departementDe(l.departement)
    const arr = groupes.get(dep)
    if (arr) arr.push(l)
    else groupes.set(dep, [l])
  }

  const ordre = [...DEPARTEMENTS, ...(groupes.has(NON_CLASSE) ? [NON_CLASSE] : [])]
  const avecRecherche = Boolean(recherche?.trim())
  const selection = avecRecherche
    ? ordre.filter((d) => (groupes.get(d)?.length ?? 0) > 0)
    : ordre

  const cibles = selection.length > 0 ? selection : [DEPARTEMENTS[0]]
  return cibles.map((dep) => ({ dep, items: groupes.get(dep) ?? [] }))
}

export interface LigneDimeExcel {
  carnet: string
  nom: string
  prenom: string
  departement?: string | null
  valeurs: number[]
  total: number
}

export interface ExportDimesExcelParams {
  nomFichier: string
  periode: string
  departementFiltre?: string
  recherche?: string
  colonnes: string[]
  lignes: LigneDimeExcel[]
}

/** Exporte les dîmes en Excel (.xlsx) avec un onglet par département (ou un seul onglet si un département est filtré). */
export async function exporterDimesExcelParDepartement(p: ExportDimesExcelParams): Promise<void> {
  const groupes = departementsPourExport(p.lignes, p.departementFiltre, p.recherche)
  const recherche = p.recherche?.trim()

  const feuilles: FeuilleExcel[] = groupes.map(({ dep, items }) => {
    const libelle = libelleDepartement(dep)
    const titreFiche = dep === NON_CLASSE ? 'FICHE DE DÎME — À CLASSER' : `FICHE DE DÎME DES ${libelle.toUpperCase()}`
    const infos = [
      `Période : ${p.periode}`,
      `Département : ${libelle}`,
      ...(recherche ? [`Recherche : « ${recherche} »`] : []),
      `Fidèles : ${items.length}`,
    ].join('   |   ')
    const totaux = p.colonnes.map((_, i) => items.reduce((s, l) => s + (l.valeurs[i] ?? 0), 0))
    const totalGeneral = totaux.reduce((a, b) => a + b, 0)

    return {
      nom: libelle,
      lignes: [
        ['ÉGLISE ÉVANGÉLIQUE DES ASSEMBLÉES DE DIEU'],
        ["Temple « La Bénédiction » d'Akassato"],
        [titreFiche],
        [infos],
        [],
        ['N°', 'Nom', 'Prénom', ...p.colonnes, 'Total (FCFA)'],
        ...items.map((l) => [l.carnet, l.nom, l.prenom, ...l.valeurs, l.total]),
        ['TOTAUX', '', '', ...totaux, totalGeneral],
      ],
    }
  })

  await telechargerClasseurExcel(p.nomFichier, feuilles)
}

export interface LigneFideleExcel {
  carnet: string
  nom: string
  prenom: string
  departement?: string | null
  telephone?: string | null
  statut?: string | null
}

export interface ExportFidelesExcelParams {
  nomFichier: string
  departementFiltre?: string
  recherche?: string
  afficherTelephone?: boolean
  lignes: LigneFideleExcel[]
}

/** Exporte la liste vierge des fidèles (sans montants) en Excel (.xlsx), avec un onglet par département. */
export async function exporterFidelesExcelParDepartement(p: ExportFidelesExcelParams): Promise<void> {
  const groupes = departementsPourExport(p.lignes, p.departementFiltre, p.recherche)
  const recherche = p.recherche?.trim()
  const avecTel = Boolean(p.afficherTelephone)
  const entetes = ['N°', 'Nom', 'Prénom', ...(avecTel ? ['Téléphone'] : []), 'Statut']

  const feuilles: FeuilleExcel[] = groupes.map(({ dep, items }) => {
    const libelle = libelleDepartement(dep)
    const titreFiche = dep === NON_CLASSE ? 'LISTE DES FIDÈLES — À CLASSER' : `LISTE DES FIDÈLES — ${libelle.toUpperCase()}`
    const infos = [
      `Département : ${libelle}`,
      ...(recherche ? [`Recherche : « ${recherche} »`] : []),
      `Effectif : ${items.length} fidèle${items.length > 1 ? 's' : ''}`,
    ].join('   |   ')

    return {
      nom: libelle,
      lignes: [
        ['ÉGLISE ÉVANGÉLIQUE DES ASSEMBLÉES DE DIEU'],
        ["Temple « La Bénédiction » d'Akassato"],
        [titreFiche],
        [infos],
        [],
        entetes,
        ...items.map((f) => [
          f.carnet,
          f.nom,
          f.prenom,
          ...(avecTel ? [f.telephone ?? ''] : []),
          f.statut || '—',
        ]),
      ],
    }
  })

  await telechargerClasseurExcel(p.nomFichier, feuilles)
}

const proprePdf = (s: string | number): string =>
  String(s)
    .replace(/[\u00A0\u202F]/g, ' ')
    .replace(/[\u2013\u2014]/g, '-')

const fmtPdf = (n: number): string =>
  proprePdf(new Intl.NumberFormat('fr-FR').format(n))

function chargerLogoPng(): Promise<string | null> {
  return new Promise((resolve) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    const timer = setTimeout(() => resolve(null), 1500)
    img.onload = () => {
      clearTimeout(timer)
      try {
        const canvas = document.createElement('canvas')
        canvas.width = img.naturalWidth || 96
        canvas.height = img.naturalHeight || 96
        const ctx = canvas.getContext('2d')
        if (!ctx) return resolve(null)
        ctx.drawImage(img, 0, 0)
        resolve(canvas.toDataURL('image/png'))
      } catch {
        resolve(null)
      }
    }
    img.onerror = () => { clearTimeout(timer); resolve(null) }
    img.src = '/logo.png'
  })
}

export interface PdfTableauParams {
  nomFichier: string
  titreDocument: string
  resume: string[]
  entetes: string[]
  lignes: (string | number)[][]
  pied?: (string | number)[]
  colonnesDroite?: number[]
  colonnesGras?: number[]
  messageVide?: string
  paysage?: boolean
}

/** Génère et télécharge directement un PDF officiel pour tout tableau de données, avec en-tête et signatures. */
export async function telechargerPdfTableau(p: PdfTableauParams): Promise<void> {
  const paysage = p.paysage ?? p.entetes.length > 6
  const doc = new jsPDF({ orientation: paysage ? 'l' : 'p', unit: 'mm', format: 'a4' })
  const pageW = doc.internal.pageSize.getWidth()
  const pageH = doc.internal.pageSize.getHeight()
  const marge = 12
  const logo = await chargerLogoPng()

  const xTexte = logo ? marge + 16 : marge
  if (logo) doc.addImage(logo, 'PNG', marge, 10, 13, 13)

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(11)
  doc.setTextColor(11, 74, 143)
  doc.text('EGLISE EVANGELIQUE DES ASSEMBLEES DE DIEU', xTexte, 14.5)

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9.5)
  doc.setTextColor(52, 64, 84)
  doc.text('Temple « La Bénédiction » d\'Akassato', xTexte, 19.5)

  const dateEdit = proprePdf(new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }))

  doc.setDrawColor(48, 48, 144)
  doc.setLineWidth(0.5)
  doc.line(marge, 25, pageW - marge, 25)

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(11)
  doc.setTextColor(16, 24, 40)
  doc.text(proprePdf(p.titreDocument), marge, 31)

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8.5)
  doc.setTextColor(102, 112, 133)
  doc.text(`Édité le ${dateEdit}`, pageW - marge, 31, { align: 'right' })

  doc.setFontSize(8.5)
  doc.setTextColor(52, 64, 84)
  const resumeLignes = doc.splitTextToSize(p.resume.map(proprePdf).join('   |   '), pageW - marge * 2) as string[]
  doc.text(resumeLignes, marge, 36.5)
  const startY = 36.5 + resumeLignes.length * 4 + 2

  const body = p.lignes.length
    ? p.lignes.map((r) => r.map((v) => (typeof v === 'number' ? fmtPdf(v) : proprePdf(v))))
    : [[{ content: proprePdf(p.messageVide ?? 'Aucune donnée à afficher.'), colSpan: p.entetes.length, styles: { halign: 'center' as const, textColor: [102, 112, 133] as [number, number, number] } }]]

  const foot = p.pied
    ? [p.pied.map((v) => (typeof v === 'number' ? fmtPdf(v) : proprePdf(v)))]
    : undefined

  const droite = new Set(p.colonnesDroite ?? [])
  const gras = new Set(p.colonnesGras ?? [])
  const columnStyles: Record<number, { halign?: 'left' | 'right' | 'center'; fontStyle?: 'normal' | 'bold' }> = {}
  for (let i = 0; i < p.entetes.length; i++) {
    columnStyles[i] = {
      halign: droite.has(i) ? 'right' : 'left',
      ...(gras.has(i) ? { fontStyle: 'bold' } : {}),
    }
  }

  autoTable(doc, {
    startY,
    head: [p.entetes.map(proprePdf)],
    body,
    ...(foot ? { foot, showFoot: 'lastPage' as const } : {}),
    margin: { left: marge, right: marge, bottom: 16 },
    styles: {
      font: 'helvetica',
      fontSize: paysage ? 7.5 : 8.5,
      cellPadding: paysage ? 2 : 2.5,
      textColor: [27, 36, 48],
      lineColor: [227, 231, 238],
      lineWidth: 0.15,
    },
    headStyles: {
      fillColor: [11, 74, 143],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    footStyles: {
      fillColor: [230, 233, 238],
      textColor: [27, 36, 48],
      fontStyle: 'bold',
    },
    alternateRowStyles: {
      fillColor: [249, 250, 252],
    },
    columnStyles,
  })

  const finalY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? startY + 20
  let sigY = finalY + 12
  if (sigY + 34 > pageH - 12) {
    doc.addPage()
    sigY = 24
  }

  const largeurZone = (pageW - marge * 2 - 20) / 2
  const xGauche = marge
  const xDroite = marge + largeurZone + 20

  doc.setDrawColor(208, 213, 221)
  doc.setLineWidth(0.3)
  doc.line(marge, sigY - 4, pageW - marge, sigY - 4)

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(9)
  doc.setTextColor(27, 36, 48)
  doc.text('Le Trésorier / Collaborateur', xGauche, sigY + 2)
  doc.text('Le Pasteur', xDroite, sigY + 2)

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8)
  doc.setTextColor(102, 112, 133)
  doc.text('Nom, date et signature :', xGauche, sigY + 7)
  doc.text('Visa, signature et cachet :', xDroite, sigY + 7)

  doc.setDrawColor(152, 162, 179)
  doc.setLineWidth(0.3)
  doc.line(xGauche, sigY + 25, xGauche + largeurZone, sigY + 25)
  doc.line(xDroite, sigY + 25, xDroite + largeurZone, sigY + 25)

  const nbPages = doc.getNumberOfPages()
  for (let i = 1; i <= nbPages; i++) {
    doc.setPage(i)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8)
    doc.setTextColor(152, 162, 179)
    doc.text(`Page ${i} / ${nbPages}`, pageW - marge, pageH - 8, { align: 'right' })
  }

  doc.save(p.nomFichier)
}

export interface PdfDimesParams {
  nomFichier: string
  periode: string
  departement: string
  recherche?: string
  colonnes: string[]
  lignes: { carnet: string; nom: string; prenom: string; valeurs: number[]; total: number }[]
  totaux: number[]
  totalGeneral: number
}

/** Génère et télécharge directement un PDF de la liste des dîmes filtrée, avec en-tête officiel et zone de signatures. */
export async function telechargerPdfDimes(p: PdfDimesParams): Promise<void> {
  const resume = [
    `Période : ${p.periode}`,
    `Département : ${p.departement}`,
    ...(p.recherche ? [`Recherche : "${p.recherche}"`] : []),
    `Fidèles : ${p.lignes.length}`,
    `Total général : ${fmtPdf(p.totalGeneral)} FCFA`,
  ]
  const entetes = ['N°', 'Nom', 'Prénom', ...p.colonnes, 'Total (FCFA)']
  const colonnesDroite = Array.from({ length: p.colonnes.length + 1 }, (_, i) => i + 3)
  await telechargerPdfTableau({
    nomFichier: p.nomFichier,
    titreDocument: 'Rapport des Dîmes',
    resume,
    entetes,
    lignes: p.lignes.map((l) => [l.carnet, l.nom, l.prenom, ...l.valeurs, l.total]),
    pied: ['TOTAL GÉNÉRAL', '', '', ...p.totaux, p.totalGeneral],
    colonnesDroite,
    colonnesGras: [1, 3 + p.colonnes.length],
    messageVide: 'Aucun fidèle ne correspond aux filtres sélectionnés.',
    paysage: p.colonnes.length > 6,
  })
}

export interface RapportExcelParams {
  nomFichier: string
  titre: string
  mode: 'annee' | 'semestre' | 'trimestre' | 'mois'
  annee: number
  totaux: { entrees: number; depenses: number; soldePeriode: number; soldeTresorerie: number }
  series: { label: string; entrees: number; sorties: number }[]
  repartition: { label: string; montant: number; couleur: string }[]
  ecarts: { categorie: string; prevu: number; realise: number; ecart: number; taux: number }[]
  transactions: { date: string; type: string; donateur: string; collaborateur: string; methode: string; reference?: string; montant: number }[]
}

function dessinerGraphiqueBarres(series: { label: string; entrees: number; sorties: number }[]): string {
  const c = document.createElement('canvas')
  c.width = 640
  c.height = 260
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, c.width, c.height)
  const max = Math.max(1, ...series.flatMap((s) => [s.entrees, s.sorties]))
  const padL = 55, padB = 36, padT = 24, padR = 20
  const w = c.width - padL - padR
  const h = c.height - padT - padB
  const step = w / Math.max(1, series.length)
  ctx.font = '11px sans-serif'
  series.forEach((s, i) => {
    const x = padL + i * step + step * 0.15
    const bw = Math.max(6, step * 0.3)
    const hE = (s.entrees / max) * h
    const hS = (s.sorties / max) * h
    ctx.fillStyle = '#2563eb'
    ctx.fillRect(x, padT + h - hE, bw, hE)
    ctx.fillStyle = '#d97706'
    ctx.fillRect(x + bw + 2, padT + h - hS, bw, hS)
    ctx.fillStyle = '#334155'
    ctx.fillText(s.label, x, c.height - 14)
  })
  ctx.fillStyle = '#2563eb'; ctx.fillRect(padL, 6, 10, 10)
  ctx.fillStyle = '#0f172a'; ctx.fillText('Entrées', padL + 14, 15)
  ctx.fillStyle = '#d97706'; ctx.fillRect(padL + 80, 6, 10, 10)
  ctx.fillStyle = '#0f172a'; ctx.fillText('Dépenses', padL + 94, 15)
  return c.toDataURL('image/png')
}

function dessinerCamembert(items: { label: string; montant: number; couleur: string }[]): string {
  const c = document.createElement('canvas')
  c.width = 460
  c.height = 240
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, c.width, c.height)
  const total = items.reduce((s, x) => s + Math.max(0, x.montant), 0) || 1
  let angle = -Math.PI / 2
  const cx = 110, cy = 120, r = 85
  items.forEach((it, idx) => {
    const slice = (Math.max(0, it.montant) / total) * Math.PI * 2
    ctx.beginPath()
    ctx.moveTo(cx, cy)
    ctx.arc(cx, cy, r, angle, angle + slice)
    ctx.closePath()
    ctx.fillStyle = it.couleur
    ctx.fill()
    angle += slice
    ctx.fillStyle = it.couleur
    ctx.fillRect(225, 45 + idx * 36, 12, 12)
    ctx.fillStyle = '#0f172a'
    ctx.font = '12px sans-serif'
    ctx.fillText(`${it.label} (${Math.round((it.montant / total) * 100)}%)`, 244, 55 + idx * 36)
  })
  return c.toDataURL('image/png')
}

export async function exporterRapportCompletExcel(p: RapportExcelParams): Promise<void> {
  const ExcelJS = (await import('exceljs')).default
  const wb = new ExcelJS.Workbook()
  const ws = wb.addWorksheet('Rapport', { views: [{ showGridLines: true }] })

  const bordure = {
    top: { style: 'thin' as const, color: { argb: 'FFE2E8F0' } },
    left: { style: 'thin' as const, color: { argb: 'FFE2E8F0' } },
    bottom: { style: 'thin' as const, color: { argb: 'FFE2E8F0' } },
    right: { style: 'thin' as const, color: { argb: 'FFE2E8F0' } },
  }
  const stylerEntete = (row: import('exceljs').Row) => {
    row.height = 22
    row.eachCell((cell) => {
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A8A' } }
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10 }
      cell.alignment = { vertical: 'middle', horizontal: 'left' }
      cell.border = bordure
    })
  }
  const stylerLigne = (row: import('exceljs').Row, idx: number, colsNum: number[] = []) => {
    row.height = 20
    row.eachCell((cell, colNumber) => {
      if (idx % 2 === 1) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } }
      cell.border = bordure
      cell.font = { size: 10, color: { argb: 'FF0F172A' } }
      if (colsNum.includes(colNumber)) {
        cell.numFmt = '#,##0'
        cell.alignment = { vertical: 'middle', horizontal: 'right' }
      } else {
        cell.alignment = { vertical: 'middle', horizontal: 'left' }
      }
    })
  }

  ws.mergeCells('A1:D1')
  ws.getCell('A1').value = p.titre
  ws.getCell('A1').font = { bold: true, size: 15, color: { argb: 'FF1E3A8A' } }
  ws.getRow(1).height = 26
  ws.getCell('A2').value = `Édité le ${new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}`
  ws.getCell('A2').font = { italic: true, size: 9, color: { argb: 'FF64748B' } }
  ws.addRow([])

  const titreSection = (texte: string) => {
    ws.addRow([])
    const r = ws.addRow([texte])
    r.height = 22
    r.getCell(1).font = { bold: true, size: 11, color: { argb: 'FF1E3A8A' } }
  }

  titreSection('INDICATEURS CLÉS')
  // Cartes KPI
  const kpis = [
    { label: 'ENTRÉES', val: p.totaux.entrees, color: 'FF1E3A8A' },
    { label: 'DÉPENSES', val: p.totaux.depenses, color: 'FFB45309' },
    { label: 'SOLDE PÉRIODE', val: p.totaux.soldePeriode, color: p.totaux.soldePeriode >= 0 ? 'FF15803D' : 'FFB91C1C' },
    { label: 'SOLDE TRÉSORERIE', val: p.totaux.soldeTresorerie, color: p.totaux.soldeTresorerie >= 0 ? 'FF15803D' : 'FFB91C1C' },
  ]
  const rKpiLbl = ws.addRow(kpis.map((k) => k.label))
  rKpiLbl.height = 20
  rKpiLbl.eachCell((cell) => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } }
    cell.font = { bold: true, size: 10, color: { argb: 'FF475569' } }
    cell.alignment = { vertical: 'middle', horizontal: 'center' }
    cell.border = bordure
  })
  const rKpiVal = ws.addRow(kpis.map((k) => k.val))
  rKpiVal.height = 32
  rKpiVal.eachCell((cell, i) => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFFFFF' } }
    cell.font = { bold: true, size: 14, color: { argb: kpis[i - 1].color } }
    cell.numFmt = '#,##0 "FCFA"'
    cell.alignment = { vertical: 'middle', horizontal: 'center' }
    cell.border = bordure
  })

  titreSection('ANALYSE GRAPHIQUE')
  const rowDebutGraph = ws.rowCount
  for (let i = 0; i < 12; i++) ws.addRow([])
  const rowTitreGraph = ws.addRow(['Graphique 1 : Évolution des Entrées et Dépenses', '', '', 'Graphique 2 : Répartition de la caisse'])
  rowTitreGraph.getCell(1).font = { bold: true, italic: true, size: 10, color: { argb: 'FF475569' } }
  rowTitreGraph.getCell(4).font = { bold: true, italic: true, size: 10, color: { argb: 'FF475569' } }
  const imgBar = wb.addImage({ base64: dessinerGraphiqueBarres(p.series), extension: 'png' })
  ws.addImage(imgBar, { tl: { col: 0, row: rowDebutGraph }, ext: { width: 460, height: 215 } })
  const imgPie = wb.addImage({ base64: dessinerCamembert(p.repartition), extension: 'png' })
  ws.addImage(imgPie, { tl: { col: 3, row: rowDebutGraph }, ext: { width: 400, height: 215 } })

  titreSection('ÉVOLUTION PAR PÉRIODE')
  stylerEntete(ws.addRow(['Période', 'Entrées (FCFA)', 'Dépenses (FCFA)', 'Solde (FCFA)']))
  p.series.forEach((s, idx) => stylerLigne(ws.addRow([s.label, s.entrees, s.sorties, s.entrees - s.sorties]), idx, [2, 3, 4]))

  if (p.mode === 'annee' && p.series.length === 12) {
    titreSection('RÉSUMÉ TRIMESTRIEL')
    stylerEntete(ws.addRow(['Trimestre', 'Entrées (FCFA)', 'Dépenses (FCFA)', 'Solde (FCFA)']))
    for (let t = 0; t < 4; t++) {
      const slice = p.series.slice(t * 3, t * 3 + 3)
      const e = slice.reduce((s, x) => s + x.entrees, 0)
      const d = slice.reduce((s, x) => s + x.sorties, 0)
      stylerLigne(ws.addRow([`T${t + 1} ${p.annee}`, e, d, e - d]), t, [2, 3, 4])
    }
    titreSection('RÉSUMÉ SEMESTRIEL')
    stylerEntete(ws.addRow(['Semestre', 'Entrées (FCFA)', 'Dépenses (FCFA)', 'Solde (FCFA)']))
    for (let sIdx = 0; sIdx < 2; sIdx++) {
      const slice = p.series.slice(sIdx * 6, sIdx * 6 + 6)
      const e = slice.reduce((s, x) => s + x.entrees, 0)
      const d = slice.reduce((s, x) => s + x.sorties, 0)
      stylerLigne(ws.addRow([`S${sIdx + 1} ${p.annee}`, e, d, e - d]), sIdx, [2, 3, 4])
    }
    titreSection('ÉCARTS BUDGET')
    stylerEntete(ws.addRow(['Catégorie', 'Budget prévu (FCFA)', 'Dépensé (FCFA)', 'Écart (FCFA)', 'Taux (%)']))
    p.ecarts.forEach((e, idx) => {
      const row = ws.addRow([sansFormule(e.categorie), e.prevu, e.realise, e.ecart, e.taux])
      stylerLigne(row, idx, [2, 3, 4, 5])
      const cellEcart = row.getCell(4)
      cellEcart.font = { bold: true, size: 10, color: { argb: e.ecart >= 0 ? 'FF15803D' : 'FFB91C1C' } }
    })
  }

  ws.columns = [
    { width: 34 },
    { width: 24 },
    { width: 24 },
    { width: 24 },
    { width: 24 },
    { width: 24 },
  ]

  const ajouterOngletTx = (nom: string, typeFiltre: string) => {
    const sh = wb.addWorksheet(nom)
    sh.mergeCells('A1:F1')
    sh.getCell('A1').value = `${nom} — ${p.titre}`
    sh.getCell('A1').font = { bold: true, size: 14, color: { argb: 'FF1E3A8A' } }
    sh.getRow(1).height = 24
    sh.getCell('A2').value = `Édité le ${new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}`
    sh.getCell('A2').font = { italic: true, size: 9, color: { argb: 'FF64748B' } }
    sh.addRow([])
    stylerEntete(sh.addRow(['Date', 'Libellé / Donateur', 'Collaborateur / Bénéficiaire', 'Méthode', 'Référence', 'Montant (FCFA)']))
    p.transactions.filter((t) => t.type === typeFiltre).forEach((t, idx) => {
      stylerLigne(sh.addRow([t.date, sansFormule(t.donateur), sansFormule(t.collaborateur), t.methode, sansFormule(t.reference ?? ''), t.montant]), idx, [6])
    })
    sh.autoFilter = { from: { row: 4, column: 1 }, to: { row: Math.max(4, sh.rowCount), column: 6 } }
    sh.columns.forEach((col) => { col.width = 24 })
  }
  ajouterOngletTx('Dîmes', 'Dîme')
  ajouterOngletTx('Offrandes', 'Offrande')
  ajouterOngletTx('Dépenses', 'Dépense')

  const buf = await wb.xlsx.writeBuffer()
  declencherTelechargement(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), p.nomFichier)
}
