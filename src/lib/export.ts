import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'

// Excel exécute une cellule qui commence par = + - @ : on la neutralise (protection contre l'injection de formule).
// Les nombres (montants négatifs compris) ne sont pas concernés.
const sansFormule = (c: string | number): string => {
  const t = String(c)
  return typeof c === 'string' && /^[=+\-@\t\r]/.test(t) ? `'${t}` : t
}

// Télécharge un tableau en CSV (séparateur « ; », ouvert directement par Excel)
export function telechargerCsv(nom: string, lignes: (string | number)[][]): void {
  const csv = '\uFEFF' + lignes.map((l) => l.map((c) => `"${sansFormule(c).replace(/"/g, '""')}"`).join(';')).join('\n')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  a.download = nom
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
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
  const paysage = p.colonnes.length > 6
  const doc = new jsPDF({ orientation: paysage ? 'l' : 'p', unit: 'mm', format: 'a4' })
  const pageW = doc.internal.pageSize.getWidth()
  const pageH = doc.internal.pageSize.getHeight()
  const marge = 12
  const logo = await chargerLogoPng()

  // En-tête officiel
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
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(11)
  doc.setTextColor(16, 24, 40)
  doc.text('Gestion des Dîmes', pageW - marge, 14.5, { align: 'right' })

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8.5)
  doc.setTextColor(102, 112, 133)
  doc.text(`Édité le ${dateEdit}`, pageW - marge, 19.5, { align: 'right' })

  doc.setDrawColor(48, 48, 144)
  doc.setLineWidth(0.5)
  doc.line(marge, 25, pageW - marge, 25)

  // Résumé des filtres actifs
  doc.setFontSize(8.5)
  doc.setTextColor(52, 64, 84)
  const infos = [
    `Période : ${proprePdf(p.periode)}`,
    `Département : ${proprePdf(p.departement)}`,
    `Fidèles : ${p.lignes.length}`,
    `Total général : ${fmtPdf(p.totalGeneral)} FCFA`,
  ]
  if (p.recherche) infos.splice(2, 0, `Recherche : "${proprePdf(p.recherche)}"`)
  const resumeLignes = doc.splitTextToSize(infos.join('   |   '), pageW - marge * 2) as string[]
  doc.text(resumeLignes, marge, 30.5)
  const startY = 30.5 + resumeLignes.length * 4 + 2

  const head = [['N°', 'Nom', 'Prénom', ...p.colonnes.map(proprePdf), 'Total (FCFA)']]
  const body = p.lignes.length
    ? p.lignes.map((l) => [
        proprePdf(l.carnet),
        proprePdf(l.nom),
        proprePdf(l.prenom),
        ...l.valeurs.map(fmtPdf),
        fmtPdf(l.total),
      ])
    : [[{ content: 'Aucun fidèle ne correspond aux filtres sélectionnés.', colSpan: 4 + p.colonnes.length, styles: { halign: 'center' as const, textColor: [102, 112, 133] as [number, number, number] } }]]
  const foot = [['TOTAL GÉNÉRAL', '', '', ...p.totaux.map(fmtPdf), fmtPdf(p.totalGeneral)]]

  const columnStyles: Record<number, { halign?: 'left' | 'right' | 'center'; fontStyle?: 'normal' | 'bold' }> = {
    0: { halign: 'left' },
    1: { halign: 'left', fontStyle: 'bold' },
    2: { halign: 'left' },
  }
  for (let i = 3; i < 4 + p.colonnes.length; i++) {
    columnStyles[i] = { halign: 'right' }
  }
  columnStyles[3 + p.colonnes.length] = { halign: 'right', fontStyle: 'bold' }

  autoTable(doc, {
    startY,
    head,
    body,
    foot,
    showFoot: 'lastPage',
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

  // Zone réservée aux signatures en bas du document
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
  doc.text('Le Pasteur / Responsable', xDroite, sigY + 2)

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8)
  doc.setTextColor(102, 112, 133)
  doc.text('Nom, date et signature :', xGauche, sigY + 7)
  doc.text('Visa, signature et cachet :', xDroite, sigY + 7)

  doc.setDrawColor(152, 162, 179)
  doc.setLineWidth(0.3)
  doc.line(xGauche, sigY + 25, xGauche + largeurZone, sigY + 25)
  doc.line(xDroite, sigY + 25, xDroite + largeurZone, sigY + 25)

  // Numéros de page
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
