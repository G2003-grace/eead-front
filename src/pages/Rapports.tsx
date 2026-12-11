import { useCallback, useEffect, useMemo, useState } from 'react'
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { getRapport } from '../lib/api'
import { fcfa, aujourdhui } from '../lib/config'
import { telechargerCsv } from '../lib/export'
import Pager from '../components/Pager'
import type { RapportData } from '../lib/types'
import GraphiqueSemaines from '../components/GraphiqueSemaines'
import Chargement from '../components/Chargement'
import RapportsDimes from './RapportsDimes'
import { useActualisation } from '../lib/useActualisation'

const PAGE = 20
const moisAvant = (m: string): string => { const [a, n] = m.split('-').map(Number); const d = new Date(a, n - 2, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}` }
const pct = (n: number, t: number): string => (t ? ((n / t) * 100).toFixed(1) : '0') + '%'
const quand = (iso: string): string => new Date(iso).toLocaleString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })

/** Onglet « Vue financière » : totaux, entrées / dépenses, répartition et transactions du mois. */
function VueFinanciere() {
  const [mois, setMois] = useState(() => aujourdhui().slice(0, 7))
  const [d, setD] = useState<RapportData | null>(null)
  const [prec, setPrec] = useState<{ entrees: number; sorties: number } | undefined>()
  const [type, setType] = useState('')
  const [collab, setCollab] = useState('')
  const [q, setQ] = useState('')
  const [page, setPage] = useState(1)
  const charger = useCallback(() => {
    void getRapport(mois).then(setD).catch(() => undefined)
    // Mois précédent : pour la comparaison « entrées +12 %, dépenses −5 % »
    void getRapport(moisAvant(mois)).then((r) => setPrec({ entrees: r.totaux.dimes + r.totaux.offrandes + r.totaux.dons, sorties: r.totaux.depenses })).catch(() => setPrec(undefined))
  }, [mois])
  useEffect(() => { charger() }, [charger])
  useActualisation(charger) // solde recalculé après chaque saisie, toutes les 30 s et au retour sur l'onglet

  const liste = useMemo(() => (d?.transactions ?? []).filter((t) =>
    (!type || t.type === type) && (!collab || t.collaborateur === collab) &&
    `${t.donateur} ${t.collaborateur} ${t.methode} ${t.reference ?? ''}`.toLowerCase().includes(q.toLowerCase())), [d, type, collab, q])
  if (!d) return <Chargement label="Chargement des rapports…" />

  const t = d.totaux
  const total = t.dimes + t.offrandes + t.dons
  const collabs = [...new Set(d.transactions.map((x) => x.collaborateur))]
  const repart = [{ n: 'Dîmes', v: t.dimes, c: '' }, { n: 'Offrandes', v: t.offrandes, c: '' }, { n: 'Dons & Projets', v: t.dons, c: 'rouge' }]

  const pages = Math.max(1, Math.ceil(liste.length / PAGE))
  const vue = liste.slice((page - 1) * PAGE, page * PAGE)

  return (
    <div className="page">
      <div className="card between rapports-head">
        <div>
          <h1>Rapports financiers avancés</h1>
          <p className="sub">Analysez les flux financiers de l'EEAD La Bénédiction. Filtrez par période, type de contribution ou collaborateur pour générer des bilans détaillés.</p>
        </div>
        <div className="btns">
          <button className="ghost" onClick={() => window.print()}>Imprimer</button>
          <button className="btn" onClick={() => telechargerCsv(`rapport-${mois}.csv`, [['Date', 'Type', 'Donateur', 'Collaborateur', 'Méthode', 'Référence', 'Montant (FCFA)'], ...liste.map((x) => [quand(x.date), x.type, x.donateur, x.collaborateur, x.methode, x.reference ?? '', x.montant])])}>Exporter</button>
        </div>
      </div>

      <div className="card rapports-tools">
        <label className="champ">Période d'analyse<input type="month" value={mois} onChange={(e) => { if (e.target.value) { setMois(e.target.value); setPage(1) } }} /></label>
        <label className="champ">Type de contribution<select value={type} onChange={(e) => { setType(e.target.value); setPage(1) }}><option value="">Tous les types</option><option>Dîme</option><option>Offrande</option><option>Don Spécial</option></select></label>
        <label className="champ">Collaborateur<select value={collab} onChange={(e) => { setCollab(e.target.value); setPage(1) }}><option value="">Tous les collaborateurs</option>{collabs.map((c) => <option key={c}>{c}</option>)}</select></label>
      </div>

      <div className="stats six">
        <div className="card stat"><span>Total perçu</span><b>{fcfa(total)}</b></div>
        <div className="card stat"><span>Dîmes</span><b>{fcfa(t.dimes)}</b></div>
        <div className="card stat"><span>Offrandes</span><b>{fcfa(t.offrandes)}</b></div>
        <div className="card stat"><span>Dons &amp; projets</span><b>{fcfa(t.dons)}</b></div>
        <div className="card stat"><span>Dépenses</span><b>{fcfa(t.depenses)}</b></div>
        <div className="card stat"><span>Solde du mois</span><b className={total - t.depenses >= 0 ? 'vert' : 'rouge-txt'}>{total - t.depenses < 0 ? '−' : ''}{fcfa(Math.abs(total - t.depenses))}</b></div>
      </div>

      <div className="grid2">
        <div className="card">
          <h2>Entrées et dépenses par semaine</h2><p className="sub">Argent reçu (dîmes, offrandes) et argent dépensé, semaine par semaine</p>
          <GraphiqueSemaines mois={mois} entrees={d.semaines} sorties={d.semainesSorties} precedent={prec} />
        </div>
        <div className="card">
          <h2>Répartition</h2><p className="sub">Par type de contribution</p>
          {repart.map((r) => (
            <div key={r.n} className="rep"><div className="between"><span>{r.n}</span><span>{fcfa(r.v)} ({pct(r.v, total)})</span></div><div className={`prog ${r.c}`}><i style={{ width: pct(r.v, total) }} /></div></div>
          ))}
          <div className="between note"><span>Taux de validation</span><b className="vert">{d.tauxValidation}% validé</b></div>
        </div>
      </div>

      <div className="card nopad">
        <div className="between pad"><div><h2>Transactions récentes du rapport</h2><p className="sub">Entrées correspondant aux filtres sélectionnés</p></div>
          <input className="table-search" placeholder="Filtrer dans la table…" value={q} onChange={(e) => { setQ(e.target.value); setPage(1) }} /></div>
        <div className="scroll">
          <table>
            <thead><tr><th>Date</th><th>Type</th><th>Fidèle / donateur</th><th>Collaborateur</th><th>Méthode</th><th>Référence</th><th className="r">Montant</th><th>Statut</th></tr></thead>
            <tbody>
              {vue.map((x) => (
                <tr key={x.id}>
                  <td><small>{quand(x.date)}</small></td>
                  <td><span className={x.type === 'Don Spécial' ? 'tag Jeune' : 'tag'}>{x.type}</span></td>
                  <td><b>{x.donateur}</b>{x.detail && <small>{x.detail}</small>}</td>
                  <td>{x.collaborateur}</td><td>{x.methode}</td><td className="mono">{x.reference || '—'}</td>
                  <td className="r vert"><b>{fcfa(x.montant)}</b></td><td><span className="tag vertbg">Validé</span></td>
                </tr>
              ))}
              {!vue.length && <tr><td colSpan={8} className="vide">Aucune transaction ne correspond à ces filtres.</td></tr>}
            </tbody>
          </table>
        </div>
        <Pager page={page} pages={pages} onPage={setPage} texte={`Affichage de ${liste.length ? (page - 1) * PAGE + 1 : 0} à ${Math.min(page * PAGE, liste.length)} sur ${q || type || collab ? liste.length : d.total} entrées pour la période`} />
      </div>
    </div>
  )
}

type Onglet = 'finances' | 'dimes'
const ONGLETS: { id: Onglet; label: string }[] = [{ id: 'finances', label: 'Vue financière' }, { id: 'dimes', label: 'Dîmes par fidèle' }]

/** Page « Rapports » : vue financière et rapports des dîmes (dimanche, mois, trimestre, semestre, année) réunis en deux onglets. */
export default function Rapports() {
  const location = useLocation()
  const navigate = useNavigate()
  const onglet: Onglet = location.pathname.endsWith('/dimes') ? 'dimes' : 'finances'

  return (
    <>
      <div className="onglets-rapports no-print" role="tablist" aria-label="Type de rapport">
        {ONGLETS.map((o) => (
          <button
            key={o.id}
            type="button"
            role="tab"
            aria-selected={onglet === o.id}
            className={onglet === o.id ? 'on' : ''}
            onClick={() => navigate(`/admin/rapports/${o.id}`)}
          >
            {o.label}
          </button>
        ))}
      </div>
      <Routes>
        <Route index element={<Navigate to="finances" replace />} />
        <Route path="finances" element={<VueFinanciere />} />
        <Route path="dimes" element={<RapportsDimes />} />
        <Route path="*" element={<Navigate to="finances" replace />} />
      </Routes>
    </>
  )
}
