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
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
