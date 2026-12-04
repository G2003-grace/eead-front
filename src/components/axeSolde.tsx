// Étiquettes de l'axe horizontal des graphiques financiers :
// la période (mois ou semaine), puis le solde écrit en couleur (vert / rouge), puis « en cours » si la période n'est pas terminée.

export const VERT = '#067647'
export const ROUGE = '#b42318'

/** 1 550 000 → « 1,55 M » ; 540 000 → « 540 k » */
export const court = (n: number): string => {
  const a = Math.abs(n), s = n < 0 ? '−' : ''
  if (a >= 1e6) return `${s}${(a / 1e6).toLocaleString('fr-FR', { maximumFractionDigits: 2 })} M`
  if (a >= 1e3) return `${s}${Math.round(a / 1e3).toLocaleString('fr-FR')} k`
  return `${s}${a}`
}

/** Formate un montant sur l'axe des ordonnées (ex. « 1,5 M », « 500 k », « 2,5 k », « 0 »). */
export const montantAxe = (n: number): string => {
  const a = Math.abs(n), s = n < 0 ? '−' : ''
  if (a >= 1e6) return `${s}${(a / 1e6).toLocaleString('fr-FR', { maximumFractionDigits: 2 })} M`
  if (a >= 1e3) return `${s}${(a / 1e3).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} k`
  return `${s}${Math.round(a).toLocaleString('fr-FR')}`
}

/** Propriétés partagées de l'axe des ordonnées (montants en FCFA). */
export const propsAxeMontants = (negatif = false) => ({
  domain: (negatif ? ['auto', 'auto'] : [0, 'auto']) as [number | 'auto', 'auto'],
  width: 56,
  allowDecimals: false,
  axisLine: { stroke: '#d0d5dd' },
  tickLine: false,
  tick: { fill: '#667085', fontSize: 11 },
  tickFormatter: (v: number) => montantAxe(Number(v)),
  label: { value: 'FCFA', position: 'top' as const, offset: 8, fill: '#98a2b3', fontSize: 10 },
})

export const tickAvecSolde = (soldes: Record<string, number>, enCours?: string) =>
  (p: { x?: unknown; y?: unknown; payload?: { value?: string } }) => {
    const v = p.payload?.value ?? ''
    const s = soldes[v] ?? 0
    const x = Number(p.x)
    return (
      <text x={x} y={Number(p.y) + 10} textAnchor="middle" fill="#667085" fontSize={10}>
        {v}
        <tspan x={x} dy={14} fontSize={10} fontWeight={700} fill={s >= 0 ? VERT : ROUGE}>{s > 0 ? '+' : ''}{court(s)}</tspan>
        {v === enCours && <tspan x={x} dy={12} fontSize={8} fill="#98a2b3">en cours</tspan>}
      </text>
    )
  }
