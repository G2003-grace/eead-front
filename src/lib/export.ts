// Télécharge un tableau en CSV (séparateur « ; », ouvert directement par Excel)
export function telechargerCsv(nom: string, lignes: (string | number)[][]): void {
  const csv = '\uFEFF' + lignes.map((l) => l.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(';')).join('\n')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  a.download = nom
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
