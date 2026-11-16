// Prévisions simples : tendance linéaire (moindres carrés) sur les derniers mois connus.
// Volontairement simple et explicable : « on prolonge l'évolution moyenne des 6 derniers mois ».

/** Droite y = a·x + b qui suit au mieux les valeurs (x = 0, 1, 2…). */
function droite(valeurs: number[]): { a: number; b: number } {
  const n = valeurs.length
  const mx = (n - 1) / 2
  const my = valeurs.reduce((s, v) => s + v, 0) / n
  let num = 0, den = 0
  valeurs.forEach((v, x) => { num += (x - mx) * (v - my); den += (x - mx) ** 2 })
  const a = den ? num / den : 0
  return { a, b: my - a * mx }
}

/**
 * Prévoit les `horizon` prochaines valeurs à partir de l'historique (le plus ancien d'abord).
 * Utilise au plus les 6 dernières valeurs ; renvoie null s'il y a moins de 3 mois avec des données.
 */
export function prevoir(historique: number[], horizon = 3): number[] | null {
  const base = historique.slice(-6)
  if (base.filter((v) => v > 0).length < 3) return null
  const { a, b } = droite(base)
  return Array.from({ length: horizon }, (_, k) => Math.max(0, Math.round(a * (base.length + k) + b)))
}

/** Sens de la tendance : variation prévue rapportée à la moyenne récente. */
export function sens(historique: number[], prevu: number): 'hausse' | 'baisse' | 'stable' {
  const base = historique.slice(-6)
  const moyenne = base.reduce((s, v) => s + v, 0) / (base.length || 1)
  if (!moyenne) return 'stable'
  const ecart = (prevu - moyenne) / moyenne
  return ecart > 0.05 ? 'hausse' : ecart < -0.05 ? 'baisse' : 'stable'
}
