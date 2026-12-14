import { useState } from 'react'
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Table2, ChartLine } from 'lucide-react'
import { fcfa } from '../lib/config'
import { AMBRE, BLEU } from './Courbe'
import { ROUGE, VERT, court, propsAxeMontants, tickAvecSolde } from './axeSolde'

export interface MoisFinances { label: string; total: number; sorties: number }

const NOMS: Record<string, string> = { Janv: 'janvier', Févr: 'février', Mars: 'mars', Avr: 'avril', Mai: 'mai', Juin: 'juin', Juil: 'juillet', Août: 'août', Sept: 'septembre', Oct: 'octobre', Nov: 'novembre', Déc: 'décembre' }
const nomLong = (l: string): string => NOMS[l] ?? l
const majuscule = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1)

const signe = (n: number): string => `${n > 0 ? '+' : n < 0 ? '−' : ''}${fcfa(Math.abs(n))}`

type Ligne = MoisFinances & { solde: number }

/** Bulle au survol : entrées, dépenses et solde du mois. */
function Bulle({ active, payload, enCours }: { active?: boolean; payload?: { payload: Ligne }[]; enCours?: string }) {
  const l = active ? payload?.[0]?.payload : undefined
  if (!l) return null
  return (
    <div className="bulle">
      <b>{majuscule(nomLong(l.label))}{l.label === enCours ? ' (en cours)' : ''}</b>
      <div><i style={{ background: BLEU }} />Entrées : <strong>{fcfa(l.total)}</strong></div>
      <div><i style={{ background: AMBRE }} />Dépenses : <strong>{fcfa(l.sorties)}</strong></div>
      <div><i style={{ background: l.solde >= 0 ? VERT : ROUGE }} />Solde : <strong>{signe(l.solde)}</strong></div>
    </div>
  )
}

interface Props {
  /** Mois affichés, du plus ancien au plus récent ; le dernier est le mois en cours */
  mois: MoisFinances[]
}

/** Tableau de bord : phrase de synthèse, courbes Entrées / Dépenses avec montants écrits, barres de solde, vue tableau. */
export default function GraphiqueFinances({ mois }: Props) {
  const [tableau, setTableau] = useState(false)
  const enCours = mois[mois.length - 1]?.label
  const lignes = mois.map((m) => ({ ...m, solde: m.total - m.sorties }))

  // Phrase de synthèse : dernier mois complet, comparé au précédent
  const dernier = lignes[lignes.length - 2]
  const avant = lignes[lignes.length - 3]
  const actuel = lignes[lignes.length - 1]
  let phrase = ''
  if (dernier) {
    phrase = `En ${nomLong(dernier.label)}, l'église a reçu ${fcfa(dernier.total)} et dépensé ${fcfa(dernier.sorties)}. Solde : ${signe(dernier.solde)}`
    if (avant && avant.solde !== 0) {
      const p = ((dernier.solde - avant.solde) / Math.abs(avant.solde)) * 100
      phrase += Math.abs(p) < 1 ? `, stable par rapport à ${nomLong(avant.label)}.` : ` (${p > 0 ? 'en hausse' : 'en baisse'} de ${Math.abs(p).toFixed(0)} % par rapport à ${nomLong(avant.label)}).`
    } else phrase += '.'
  }
  const phraseEnCours = actuel ? `${majuscule(nomLong(actuel.label))} (en cours) : ${fcfa(actuel.total)} reçus et ${fcfa(actuel.sorties)} dépensés pour l'instant.` : ''

  const bulle = (p: { active?: boolean; payload?: unknown }) => <Bulle active={p.active} payload={p.payload as { payload: Ligne }[]} enCours={enCours} />

  const fin = lignes[lignes.length - 1]

  return (
    <div className="gf">
      <div className="gf-tete">
        <div className="gf-phrase">
          {phrase && <p>{phrase}</p>}
          {phraseEnCours && <small>{phraseEnCours}</small>}
        </div>
        <button className="ghost avec-icone petit" onClick={() => setTableau((t) => !t)}>
          {tableau ? <><ChartLine size={16} aria-hidden="true" />Voir le graphique</> : <><Table2 size={16} aria-hidden="true" />Voir en tableau</>}
        </button>
      </div>

      {tableau ? (
        <div className="scroll">
          <table className="gf-table">
            <thead><tr><th>Mois</th><th className="r">Entrées</th><th className="r">Dépenses</th><th className="r">Solde</th></tr></thead>
            <tbody>
              {[...lignes].reverse().map((l) => (
                <tr key={l.label}><td>{majuscule(nomLong(l.label))}{l.label === enCours ? ' (en cours)' : ''}</td>
                  <td className="r">{fcfa(l.total)}</td><td className="r">{fcfa(l.sorties)}</td>
                  <td className="r" style={{ color: l.solde >= 0 ? VERT : ROUGE, fontWeight: 600 }}>{signe(l.solde)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="gf-chart-conteneur">
          <div className="gf-legende">
            <span><i style={{ background: BLEU }} /> Entrées : <strong>{court(fin?.total ?? 0)}</strong></span>
            <span><i style={{ background: AMBRE }} /> Dépenses : <strong>{court(fin?.sorties ?? 0)}</strong></span>
            <span className="gf-legende-solde">Sous chaque mois : <span>le solde</span></span>
          </div>
          <div className="gf-chart-cadre" role="img" aria-label={`Entrées et dépenses par mois. ${phrase}`} style={{ width: '100%', height: 260 }}>
            <ResponsiveContainer width="100%" height={260} minWidth={100} minHeight={260}>
              <LineChart data={lignes} margin={{ top: 24, right: 8, left: -12, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke="#f0f2f5" />
                <XAxis dataKey="label" tickLine={false} axisLine={{ stroke: '#d0d5dd' }} interval="preserveStartEnd" minTickGap={10} padding={{ left: 16, right: 16 }} height={52}
                  tick={tickAvecSolde(Object.fromEntries(lignes.map((l) => [l.label, l.solde])), enCours)} />
                <YAxis {...propsAxeMontants()} />
                <Tooltip content={bulle} cursor={{ stroke: '#d0d5dd' }} />
                <Line type="monotone" dataKey="total" name="Entrées" stroke={BLEU} strokeWidth={2.5} dot={{ r: 4, fill: '#fff', stroke: BLEU, strokeWidth: 2 }} activeDot={{ r: 6 }} isAnimationActive={false} />
                <Line type="monotone" dataKey="sorties" name="Dépenses" stroke={AMBRE} strokeWidth={2.5} dot={{ r: 4, fill: '#fff', stroke: AMBRE, strokeWidth: 2 }} activeDot={{ r: 6 }} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </div>
  )
}
