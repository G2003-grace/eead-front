import { useState } from 'react'
import { CartesianGrid, LabelList, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Table2, ChartLine } from 'lucide-react'
import { fcfa } from '../lib/config'
import { AMBRE, BLEU } from './Courbe'
import { ROUGE, VERT, court, tickAvecSolde } from './axeSolde'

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

  // Nom + montant au bout de chaque courbe (dernier point)
  const fin = lignes[lignes.length - 1]
  const entreesEnHaut = !fin || fin.total >= fin.sorties
  const etiquetteFin = (nom: string, couleur: string) => (p: { x?: unknown; y?: unknown; index?: number; value?: unknown }) => {
    if (p.index !== lignes.length - 1) return null
    // Les deux noms ne se chevauchent pas : la courbe la plus haute a son nom au-dessus, l'autre en dessous
    const dessus = nom === 'Entrées' ? entreesEnHaut : !entreesEnHaut
    return <text x={Number(p.x) + 10} y={Number(p.y) + (dessus ? -6 : 14)} fill={couleur} fontSize={12} fontWeight={600}>{nom} {court(Number(p.value ?? 0))}</text>
  }
  // Montant au-dessus (entrées) ou en dessous (dépenses) de chaque point, sauf le dernier (déjà écrit au bout de la courbe)
  const etiquettePoint = (couleur: string, dessus: boolean) => (p: { x?: unknown; y?: unknown; index?: number; value?: unknown }) => {
    const v = Number(p.value ?? 0)
    if (p.index === lignes.length - 1 || !v) return null
    return <text x={Number(p.x)} y={Number(p.y) + (dessus ? -10 : 18)} textAnchor="middle" fill={couleur} fontSize={11} fontWeight={600}>{court(v)}</text>
  }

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
        <>
          <div className="gf-scroll-notice"><span>↔ Défiler pour voir tous les mois</span></div>
          <p className="gf-legende-solde">Sous chaque mois : le solde <span>(entrées − dépenses)</span></p>
          <div className="gf-courbes-wrap">
            <div className="gf-courbes-inner" style={{ minWidth: lignes.length > 6 ? 680 : 520 }} role="img" aria-label={`Entrées et dépenses par mois. ${phrase}`}>
              <ResponsiveContainer width="100%" height={280}>
                <LineChart data={lignes} margin={{ top: 26, right: 110, left: 12, bottom: 0 }}>
                  <CartesianGrid vertical={false} stroke="#f0f2f5" />
                  <XAxis dataKey="label" tickLine={false} axisLine={{ stroke: '#d0d5dd' }} interval={0} padding={{ left: 28, right: 12 }} height={58}
                    tick={tickAvecSolde(Object.fromEntries(lignes.map((l) => [l.label, l.solde])), enCours)} />
                  <YAxis hide domain={[0, 'auto']} />
                  <Tooltip content={bulle} cursor={{ stroke: '#d0d5dd' }} />
                  <Line type="monotone" dataKey="total" name="Entrées" stroke={BLEU} strokeWidth={2.5} dot={{ r: 4, fill: '#fff', stroke: BLEU, strokeWidth: 2 }} activeDot={{ r: 6 }} isAnimationActive={false}>
                    <LabelList dataKey="total" content={etiquettePoint(BLEU, true)} />
                    <LabelList dataKey="total" content={etiquetteFin('Entrées', BLEU)} />
                  </Line>
                  <Line type="monotone" dataKey="sorties" name="Dépenses" stroke={AMBRE} strokeWidth={2.5} dot={{ r: 4, fill: '#fff', stroke: AMBRE, strokeWidth: 2 }} activeDot={{ r: 6 }} isAnimationActive={false}>
                    <LabelList dataKey="sorties" content={etiquettePoint(AMBRE, false)} />
                    <LabelList dataKey="sorties" content={etiquetteFin('Dépenses', AMBRE)} />
                  </Line>
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
