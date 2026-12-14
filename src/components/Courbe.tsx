import { useId } from 'react'
import { Area, CartesianGrid, ComposedChart, Legend, Line, ReferenceArea, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { fcfa } from '../lib/config'
import { propsAxeMontants } from './axeSolde'

export interface Serie {
  cle: string
  nom: string
  couleur: string
  /** « aire » : courbe + zone en dégradé (par défaut) ; « ligne » : courbe seule (ex. solde, qui peut être négatif) */
  forme?: 'aire' | 'ligne'
  /** Clé des valeurs prévues (prolongement en pointillés) */
  prevision?: string
}

// Couleurs validées (contraste, daltonisme) : bleu du logo éclairci, ambre, sarcelle
export const BLEU = '#4a4ac0'
export const AMBRE = '#c77a0a'
export const SARCELLE = '#2a9d8f'

type Ligne = Record<string, string | number | null>

interface Props {
  donnees: Ligne[]
  /** Clé du libellé de l'axe horizontal (mois, semaine…) */
  axe: string
  series: Serie[]
  description: string
  hauteur?: number
  /** Libellés (axe) de début et de fin de la zone « Prévision » */
  zonePrevision?: [string, string]
  /** Libellé de la période en cours (incomplète), signalée dans la bulle */
  enCours?: string
}

const evolution = (v: number, avant: number | undefined): string => {
  if (avant === undefined || !Number.isFinite(avant) || avant === 0) return ''
  const p = ((v - avant) / Math.abs(avant)) * 100
  return ` (${p >= 0 ? '+' : '−'}${Math.abs(p).toFixed(0)} %)`
}

/** Bulle au survol : montant de chaque courbe et évolution par rapport à la période précédente. */
function Bulle({ active, label, donnees, axe, series, enCours }: { active?: boolean; label?: string | number; donnees: Ligne[]; axe: string; series: Serie[]; enCours?: string }) {
  if (!active) return null
  const i = donnees.findIndex((l) => l[axe] === label)
  if (i < 0) return null
  const ligne = donnees[i]
  const avant = donnees[i - 1]
  const lignes = series.flatMap((s) => {
    const reel = ligne[s.cle]
    if (reel !== null && reel !== undefined) {
      const precedent = avant ? (avant[s.cle] ?? avant[s.prevision ?? ''] ?? undefined) : undefined
      return [{ nom: s.nom, couleur: s.couleur, texte: fcfa(Number(reel)) + evolution(Number(reel), precedent === null || precedent === undefined ? undefined : Number(precedent)), prevu: false }]
    }
    const p = s.prevision ? ligne[s.prevision] : null
    if (p === null || p === undefined) return []
    const precedent = avant ? (avant[s.cle] ?? avant[s.prevision ?? ''] ?? undefined) : undefined
    return [{ nom: s.nom, couleur: s.couleur, texte: fcfa(Number(p)) + evolution(Number(p), precedent === null || precedent === undefined ? undefined : Number(precedent)), prevu: true }]
  })
  if (!lignes.length) return null
  return (
    <div className="bulle">
      <b>{label}{lignes.every((l) => l.prevu) ? ' — prévision' : label === enCours ? ' — en cours' : ''}</b>
      {lignes.map((l) => (
        <div key={l.nom}><i style={{ background: l.couleur }} />{l.nom}{l.prevu ? ' (prévu)' : ''} : <strong>{l.texte}</strong></div>
      ))}
      {i > 0 && <small>Entre parenthèses : évolution par rapport à la période précédente</small>}
    </div>
  )
}

/** Graphique en courbes lisses : bulle au survol avec montant et évolution, prolongement des prévisions en pointillés. */
export default function Courbe({ donnees, axe, series, description, hauteur = 260, zonePrevision, enCours }: Props) {
  const id = useId().replace(/:/g, '')
  const negatif = donnees.some((l) => series.some((s) => Number(l[s.cle] ?? 0) < 0 || Number(s.prevision ? l[s.prevision] ?? 0 : 0) < 0))

  return (
    <div className="courbe" role="img" aria-label={description} style={{ height: hauteur, minHeight: hauteur, width: '100%', maxWidth: '100%', position: 'relative' }}>
      <ResponsiveContainer width="100%" height="100%" minWidth={100} minHeight={hauteur}>
        <ComposedChart data={donnees} margin={{ top: 24, right: 8, left: -12, bottom: 0 }}>
          <defs>
            {series.map((s) => (
              <linearGradient key={s.cle} id={`${id}-${s.cle}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={s.couleur} stopOpacity={0.22} />
                <stop offset="100%" stopColor={s.couleur} stopOpacity={0.02} />
              </linearGradient>
            ))}
          </defs>
          <CartesianGrid vertical={false} stroke="#eaecf0" />
          {zonePrevision && (
            <ReferenceArea x1={zonePrevision[0]} x2={zonePrevision[1]} fill="#f2f4f7" fillOpacity={0.9} ifOverflow="extendDomain"
              label={{ value: 'Prévision', position: 'insideTop', fill: '#667085', fontSize: 12 }} />
          )}
          {negatif && <ReferenceLine y={0} stroke="#98a2b3" />}
          <XAxis dataKey={axe} tickLine={false} axisLine={{ stroke: '#d0d5dd' }} tick={{ fill: '#667085', fontSize: 12 }} interval="preserveStartEnd" minTickGap={8} padding={{ left: 10, right: 10 }} />
          <YAxis {...propsAxeMontants(negatif)} />
          <Tooltip content={(p) => <Bulle active={p.active} label={p.label as string | number | undefined} donnees={donnees} axe={axe} series={series} enCours={enCours} />} cursor={{ stroke: '#98a2b3', strokeDasharray: '4 4' }} />
          {series.length > 1 && <Legend iconType="circle" iconSize={10} itemSorter={(x) => series.findIndex((s) => s.cle === x.dataKey)} wrapperStyle={{ fontSize: 13, paddingTop: 6 }} formatter={(nom) => <span style={{ color: '#344054' }}>{nom}</span>} />}
          {series.map((s) => (s.forme === 'ligne'
            ? <Line key={s.cle} type="monotone" dataKey={s.cle} name={s.nom} stroke={s.couleur} strokeWidth={2} connectNulls={false}
                dot={{ r: 4, fill: '#fff', stroke: s.couleur, strokeWidth: 2 }} activeDot={{ r: 6, fill: s.couleur, stroke: '#fff', strokeWidth: 2 }} />
            : <Area key={s.cle} type="monotone" dataKey={s.cle} name={s.nom} stroke={s.couleur} strokeWidth={2} connectNulls={false}
                fill={`url(#${id}-${s.cle})`} dot={{ r: 4, fill: '#fff', stroke: s.couleur, strokeWidth: 2 }}
                activeDot={{ r: 6, fill: s.couleur, stroke: '#fff', strokeWidth: 2 }} />))}
          {series.filter((s) => s.prevision).map((s) => (
            <Line key={`${s.cle}-p`} type="monotone" dataKey={s.prevision} name={`${s.nom} (prévision)`} legendType="none" stroke={s.couleur}
              strokeWidth={2} strokeDasharray="6 5" connectNulls dot={{ r: 3, fill: '#fff', stroke: s.couleur, strokeWidth: 2 }} activeDot={false} />
          ))}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  )
}
