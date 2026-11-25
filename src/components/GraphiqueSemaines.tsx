import { useState } from 'react'
import { CartesianGrid, LabelList, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { ChartLine, Table2 } from 'lucide-react'
import { fcfa } from '../lib/config'
import { AMBRE, BLEU } from './Courbe'
import { ROUGE, VERT, court, tickAvecSolde } from './axeSolde'

const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']
const MOIS_COURTS = ['janv', 'févr', 'mars', 'avr', 'mai', 'juin', 'juil', 'août', 'sept', 'oct', 'nov', 'déc']

const signe = (n: number): string => `${n > 0 ? '+' : n < 0 ? '−' : ''}${fcfa(Math.abs(n))}`
/** « entrées +12 % » ; si rien le mois précédent : « dépenses : aucune en octobre » */
const evol = (nom: string, n: number, avant: number, moisAvant: string): string => {
  if (!avant) return n ? `${nom} : aucune en ${moisAvant}` : `${nom} : aucune`
  const p = ((n - avant) / avant) * 100
  return `${nom} ${p >= 0 ? '+' : '−'}${Math.abs(p).toFixed(0)} %`
}

interface Semaine { label: string; long: string; entrees: number; sorties: number; solde: number; enCours: boolean }

interface Props {
  /** Mois analysé « 2026-11 » */
  mois: string
  /** Entrées et dépenses par semaine (jours 1-7, 8-14, 15-21, 22-28, 29-fin) */
  entrees: number[]
  sorties: number[]
  /** Totaux du mois précédent, pour la comparaison */
  precedent?: { entrees: number; sorties: number }
}

/** Rapports — vue financière : phrase de synthèse, barres entrées / dépenses par semaine (montants écrits), solde par semaine, vue tableau. */
export default function GraphiqueSemaines({ mois, entrees, sorties, precedent }: Props) {
  const [tableau, setTableau] = useState(false)
  const [auj] = useState(() => new Date()) // date du jour, lue une seule fois
  const [a, m] = mois.split('-').map(Number)
  const finMois = new Date(a, m, 0).getDate()
  const courant = auj.getFullYear() === a && auj.getMonth() + 1 === m
  const jourAuj = auj.getDate()

  // Semaines du mois, nommées par leurs dates ; dans le mois en cours, on s'arrête à la semaine actuelle
  const semaines: Semaine[] = []
  for (let k = 0; k < 5; k++) {
    const debut = k * 7 + 1
    const fin = k === 4 ? finMois : Math.min(finMois, debut + 6)
    if (debut > finMois) break
    if (courant && debut > jourAuj) break
    semaines.push({
      label: `${debut}–${fin} ${MOIS_COURTS[m - 1]}`, long: `du ${debut} au ${fin} ${MOIS[m - 1]}`,
      entrees: entrees[k] ?? 0, sorties: sorties[k] ?? 0, solde: (entrees[k] ?? 0) - (sorties[k] ?? 0),
      enCours: courant && jourAuj >= debut && jourAuj <= fin,
    })
  }
  const totE = entrees.reduce((s, v) => s + v, 0)
  const totS = sorties.reduce((s, v) => s + v, 0)
  const forte = semaines.reduce<Semaine | null>((b, s) => (s.entrees > (b?.entrees ?? 0) ? s : b), null)
  const nomMois = `${MOIS[m - 1]} ${a}`

  let phrase = `En ${nomMois}${courant ? ' (mois en cours)' : ''}, l'église a reçu ${fcfa(totE)} et dépensé ${fcfa(totS)}. Solde : ${signe(totE - totS)}.`
  if (forte) phrase += ` Semaine la plus forte : ${forte.long} (${fcfa(forte.entrees)} reçus).`
  const moisAvant = MOIS[(m + 10) % 12]
  const comparaison = precedent && (precedent.entrees || precedent.sorties)
    ? `Par rapport à ${moisAvant} : ${evol('entrées', totE, precedent.entrees, moisAvant)}, ${evol('dépenses', totS, precedent.sorties, moisAvant)}.` : ''

  const dernier = semaines.length - 1
  // Montant au-dessus (entrées) ou en dessous (dépenses) de chaque point ; le dernier est écrit au bout de la courbe
  const etiquettePoint = (couleur: string, dessus: boolean) => (p: { x?: unknown; y?: unknown; index?: number; value?: unknown }) => {
    const v = Number(p.value ?? 0)
    if (p.index === dernier || !v) return null
    return <text x={Number(p.x)} y={Number(p.y) + (dessus ? -10 : 18)} textAnchor="middle" fill={couleur} fontSize={11} fontWeight={600}>{court(v)}</text>
  }
  const fin = semaines[dernier]
  const entreesEnHaut = !fin || fin.entrees >= fin.sorties
  const etiquetteFin = (nom: string, couleur: string) => (p: { x?: unknown; y?: unknown; index?: number; value?: unknown }) => {
    if (p.index !== dernier) return null
    // Les deux noms ne se chevauchent pas : la courbe la plus haute a son nom au-dessus, l'autre en dessous
    const dessus = nom === 'Entrées' ? entreesEnHaut : !entreesEnHaut
    return <text x={Number(p.x) + 10} y={Number(p.y) + (dessus ? -6 : 14)} fill={couleur} fontSize={12} fontWeight={600}>{nom} {court(Number(p.value ?? 0))}</text>
  }
  const enCours = semaines.find((x) => x.enCours)?.label
  const bulle = (p: { active?: boolean; payload?: unknown }) => {
    const s = p.active ? (p.payload as { payload: Semaine }[] | undefined)?.[0]?.payload : undefined
    if (!s) return null
    return (
      <div className="bulle">
        <b>Semaine {s.long}{s.enCours ? ' (en cours)' : ''}</b>
        <div><i style={{ background: BLEU }} />Entrées : <strong>{fcfa(s.entrees)}</strong></div>
        <div><i style={{ background: AMBRE }} />Dépenses : <strong>{fcfa(s.sorties)}</strong></div>
        <div><i style={{ background: s.solde >= 0 ? VERT : ROUGE }} />Solde : <strong>{signe(s.solde)}</strong></div>
      </div>
    )
  }

  return (
    <div className="gf">
      <div className="gf-tete">
        <div className="gf-phrase">
          <p>{phrase}</p>
          {comparaison && <small>{comparaison}</small>}
        </div>
        <button className="ghost avec-icone petit" onClick={() => setTableau((t) => !t)}>
          {tableau ? <><ChartLine size={16} aria-hidden="true" />Voir le graphique</> : <><Table2 size={16} aria-hidden="true" />Voir en tableau</>}
        </button>
      </div>

      {tableau ? (
        <div className="scroll">
          <table className="gf-table">
            <thead><tr><th>Semaine</th><th className="r">Entrées</th><th className="r">Dépenses</th><th className="r">Solde</th></tr></thead>
            <tbody>
              {semaines.map((s) => (
                <tr key={s.label}><td>Du {s.long.slice(3)}{s.enCours ? ' (en cours)' : ''}</td>
                  <td className="r">{fcfa(s.entrees)}</td><td className="r">{fcfa(s.sorties)}</td>
                  <td className="r" style={{ color: s.solde >= 0 ? VERT : ROUGE, fontWeight: 600 }}>{signe(s.solde)}</td></tr>
              ))}
              <tr className="gf-total"><td>Total du mois</td><td className="r">{fcfa(totE)}</td><td className="r">{fcfa(totS)}</td>
                <td className="r" style={{ color: totE - totS >= 0 ? VERT : ROUGE }}>{signe(totE - totS)}</td></tr>
            </tbody>
          </table>
        </div>
      ) : (
        <>
          <div className="gf-scroll-notice"><span>↔ Défiler pour voir toutes les semaines</span></div>
          <p className="gf-legende-solde">Sous chaque semaine : le solde <span>(entrées − dépenses)</span></p>
          <div className="gf-courbes-wrap">
            <div className="gf-courbes-inner" style={{ minWidth: 540 }} role="img" aria-label={`Entrées et dépenses par semaine. ${phrase}`}>
              <ResponsiveContainer width="100%" height={280}>
                <LineChart data={semaines} margin={{ top: 26, right: 110, left: 12, bottom: 0 }}>
                  <CartesianGrid vertical={false} stroke="#f0f2f5" />
                  <XAxis dataKey="label" tickLine={false} axisLine={{ stroke: '#d0d5dd' }} interval={0} padding={{ left: 28, right: 12 }} height={58}
                    tick={tickAvecSolde(Object.fromEntries(semaines.map((x) => [x.label, x.solde])), enCours)} />
                  <YAxis hide domain={[0, 'auto']} />
                  <Tooltip content={bulle} cursor={{ stroke: '#d0d5dd' }} />
                  <Line type="monotone" dataKey="entrees" name="Entrées" stroke={BLEU} strokeWidth={2.5} dot={{ r: 4, fill: '#fff', stroke: BLEU, strokeWidth: 2 }} activeDot={{ r: 6 }} isAnimationActive={false}>
                    <LabelList dataKey="entrees" content={etiquettePoint(BLEU, true)} />
                    <LabelList dataKey="entrees" content={etiquetteFin('Entrées', BLEU)} />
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
