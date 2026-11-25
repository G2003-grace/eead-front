import { useCallback, useEffect, useState } from 'react'
import { getDashboard } from '../lib/api'
import { fcfa, tendance } from '../lib/config'
import type { DashboardData } from '../lib/types'
import GraphiqueFinances from '../components/GraphiqueFinances'
import { prevoir, sens } from '../lib/prevision'
import { useActualisation } from '../lib/useActualisation'

const pct = (n: number, t: number): string => (t ? ((n / t) * 100).toFixed(1) : '0') + '%'
const initiales = (nom: string): string => nom.split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase()
const MOIS_COURTS = ['Janv', 'Févr', 'Mars', 'Avr', 'Mai', 'Juin', 'Juil', 'Août', 'Sept', 'Oct', 'Nov', 'Déc']
/** Libellé d'un mois futur (« Déc 26 ») : distinct des mois passés affichés. */
const moisFutur = (k: number): string => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + k); return `${MOIS_COURTS[d.getMonth()]} ${String(d.getFullYear()).slice(2)}` }
const signe = (n: number): string => `${n < 0 ? '−' : ''}${fcfa(Math.abs(n))}`
const FLECHE = { hausse: '↗ en hausse', baisse: '↘ en baisse', stable: '→ stable' }
const CLASSE: Record<string, string> = { 'Dîme': 'tag', 'Offrande': 'tag', 'Don Spécial': 'tag Jeune' }

export default function Dashboard() {
  const [d, setD] = useState<DashboardData | null>(null)
  const [periode, setPeriode] = useState<6 | 12>(6)
  const charger = useCallback(() => { void getDashboard().then(setD).catch(() => undefined) }, [])
  useEffect(() => { charger() }, [charger])
  useActualisation(charger) // recalcul automatique après chaque saisie, toutes les 30 s et au retour sur l'onglet
  if (!d) return <div className="page">Chargement…</div>

  const total = d.dimes.total + d.offrandes.total + d.dons.total
  const mois = d.mois.slice(-periode)
  const solde = d.solde.entrees - d.solde.sorties
  // Bilan de la période affichée (6 mois ou 1 an), recalculé à chaque actualisation
  const entreesP = mois.reduce((s, x) => s + x.total, 0)
  const sortiesP = mois.reduce((s, x) => s + x.sorties, 0)
  const soldeP = entreesP - sortiesP
  // Prévisions : tendance des 6 derniers mois complets (le mois en cours n'est pas terminé)
  const complets = d.mois.slice(0, -1)
  const pE = prevoir(complets.map((x) => x.total))
  const pS = prevoir(complets.map((x) => x.sorties))
  const prev = pE && pS ? pE.map((e, k) => ({ e, s: pS[k] })) : null
  const cartes = [
    { nom: 'Total des dîmes', ...d.dimes, c: '' },
    { nom: 'Total des offrandes', ...d.offrandes, c: '' },
    { nom: 'Total des dons', ...d.dons, c: 'rouge' },
  ]

  return (
    <div className="page">
      <div className="dash-top">
        <div className="card">
          <h2>Bienvenue cher Révérend</h2>
          <p className="sub">Voici la synthèse de la gestion financière de l'église EEAD La Bénédiction.</p>
        </div>
        <div className="card total-card bilan">
          <small>BILAN — {periode === 6 ? '6 DERNIERS MOIS' : '12 DERNIERS MOIS'}</small>
          <div className="bilan-ligne"><span>Entrées</span><span>{fcfa(entreesP)}</span></div>
          <div className="bilan-ligne"><span>− Dépenses</span><span>{fcfa(sortiesP)}</span></div>
          <div className="bilan-ligne solde"><span>= Solde</span><b className={soldeP < 0 ? 'negatif' : ''}>{signe(soldeP)}</b></div>
        </div>
      </div>

      <div className="three">
        {cartes.map((c) => (
          <div className="card" key={c.nom}>
            <span className={`tend ${c.c}`}>{tendance(c.tendance)}</span>
            <p className="sub">{c.nom}</p>
            <div className="big">{fcfa(c.total)}</div>
            <div className={`prog ${c.c}`}><i style={{ width: pct(c.total, total) }} /></div>
          </div>
        ))}
        <div className="card">
          <span className={`tend ${solde >= 0 ? '' : 'rouge'}`}>{solde >= 0 ? 'Excédent' : 'Déficit'}</span>
          <p className="sub">Solde du mois (entrées − sorties)</p>
          <div className={`big ${solde >= 0 ? 'vert' : 'rouge-txt'}`}>{solde < 0 ? '−' : ''}{fcfa(Math.abs(solde))}</div>
          <small className="sub">Entrées {fcfa(d.solde.entrees)} · Sorties {fcfa(d.solde.sorties)}</small>
        </div>
      </div>

      <div className="grid2">
        <div className="card">
          <div className="between">
            <div><h2>Entrées et dépenses</h2><p className="sub">Argent reçu (dîmes, offrandes) et argent dépensé — {periode} derniers mois</p></div>
            <div className="seg">
              <button className={periode === 6 ? 'on' : ''} onClick={() => setPeriode(6)}>6M</button>
              <button className={periode === 12 ? 'on' : ''} onClick={() => setPeriode(12)}>1A</button>
            </div>
          </div>
          <GraphiqueFinances mois={mois} />
        </div>
        <div className="colonne">
        <div className="card">
          <h2>Répartition</h2><p className="sub">Par type de contribution</p>
          {cartes.map((c) => (
            <div key={c.nom} className="rep">
              <div className="between"><span>{c.nom.replace('Total des ', '').replace(/^./, (x) => x.toUpperCase())}</span><span>{pct(c.total, total)}</span></div>
              <div className={`prog ${c.c}`}><i style={{ width: pct(c.total, total) }} /></div>
            </div>
          ))}
          <p className="note">Total cumulé vérifié et audité</p>
        </div>
        <div className="card prevision">
          <h2>Prévision du mois prochain</h2><p className="sub">{moisFutur(1)} — d'après la tendance récente</p>
          {prev ? <>
            <div className="between"><span>Entrées attendues</span><b>{fcfa(prev[0].e)}</b></div>
            <small className="sub">{FLECHE[sens(complets.map((x) => x.total), prev[0].e)]}</small>
            <div className="between"><span>Dépenses attendues</span><b>{fcfa(prev[0].s)}</b></div>
            <small className="sub">{FLECHE[sens(complets.map((x) => x.sorties), prev[0].s)]}</small>
            <div className="between solde-prevu"><span>Solde attendu</span><b className={prev[0].e - prev[0].s < 0 ? 'rouge-txt' : 'vert'}>{signe(prev[0].e - prev[0].s)}</b></div>
            <p className="note">Estimation à titre indicatif.</p>
          </> : <p className="sub">Pas assez de données pour prévoir : il faut au moins 3 mois complets avec des entrées et des dépenses.</p>}
        </div>
        </div>
      </div>

      <div className="grid2">
        <div className="card">
          <h2>Transactions récentes</h2><p className="sub">Derniers mouvements enregistrés sur les comptes</p>
          <div className="scroll">
            <table>
              <thead><tr><th>Fidèle / donateur</th><th>Catégorie</th><th>Date</th><th className="r">Montant</th></tr></thead>
              <tbody>
                {d.transactions.map((t) => (
                  <tr key={t.id}>
                    <td><span className="av">{initiales(t.nom)}</span><b>{t.nom}</b></td>
                    <td><span className={CLASSE[t.categorie]}>{t.categorie}</span></td>
                    <td><small>{t.quand}</small></td><td className="r"><b>{fcfa(t.montant)}</b></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <div className="card">
          <h2>Activité des collaborateurs</h2><p className="sub">Actions administratives récentes</p>
          {d.activites.map((a) => (
            <div className="act" key={a.id}><span className="av gris">{a.initiales}</span><div><b>{a.nom}</b><p>{a.action}</p><small>{a.quand}</small></div></div>
          ))}
        </div>
      </div>
    </div>
  )
}
