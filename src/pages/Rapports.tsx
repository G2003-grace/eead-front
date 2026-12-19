import { useCallback, useEffect, useMemo, useState } from 'react'
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { getBudgets, getRapport, getRapportPeriode, getRepartitionCaisse, saveRepartitionCaisse } from '../lib/api'
import type { RapportPeriodeData, RepartitionCaisse } from '../lib/api'
import { notifier } from '../lib/dialogue'
import type { Budget } from '../lib/types'
import { fcfa, aujourdhui } from '../lib/config'
import { exporterRapportCompletExcel, telechargerPdfTableau } from '../lib/export'
import BoutonExporter from '../components/BoutonExporter'
import Pager from '../components/Pager'
import GraphiqueSemaines from '../components/GraphiqueSemaines'
import { AMBRE, BLEU } from '../components/Courbe'
import { court } from '../components/axeSolde'
import Chargement from '../components/Chargement'
import RapportsDimes from './RapportsDimes'
import { useActualisation } from '../lib/useActualisation'

const PAGE = 20
const moisAvant = (m: string): string => { const [a, n] = m.split('-').map(Number); const d = new Date(a, n - 2, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}` }
const pct = (n: number, t: number): string => (t ? ((n / t) * 100).toFixed(1) : '0') + '%'
const quand = (iso: string): string => new Date(iso).toLocaleString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })

/** Onglet « Vue financière » : totaux, entrées / dépenses, répartition et transactions du mois. */
function VueFinanciere() {
  const anneeCourante = Number(aujourdhui().slice(0, 4))
  const moisCourant = Number(aujourdhui().slice(5, 7))
  const [mode, setMode] = useState<'annee' | 'semestre' | 'trimestre' | 'mois'>('annee')
  const [annee, setAnnee] = useState(anneeCourante)
  const [semestre, setSemestre] = useState(() => (moisCourant <= 6 ? 1 : 2))
  const [trimestre, setTrimestre] = useState(() => Math.ceil(moisCourant / 3))
  const [mois, setMois] = useState(() => aujourdhui().slice(0, 7))
  const [d, setD] = useState<RapportPeriodeData | null>(null)
  const [budgets, setBudgets] = useState<Budget[]>([])
  const [repCaisse, setRepCaisse] = useState<RepartitionCaisse>({ microfinance_vert: 0, microfinance_jaune: 0, banque: 0, caisse_physique: 0 })
  const [repOuvert, setRepOuvert] = useState(false)
  const [repForm, setRepForm] = useState<RepartitionCaisse>({ microfinance_vert: 0, microfinance_jaune: 0, banque: 0, caisse_physique: 0 })
  const [savingRep, setSavingRep] = useState(false)
  const [prec, setPrec] = useState<{ entrees: number; sorties: number } | undefined>()
  const [filtreOuvert, setFiltreOuvert] = useState(false)
  const [q, setQ] = useState('')
  const [page, setPage] = useState(1)
  const charger = useCallback(() => {
    const val = mode === 'semestre' ? semestre : mode === 'trimestre' ? trimestre : mode === 'mois' ? Number(mois.slice(5, 7)) : 1
    const an = mode === 'mois' ? Number(mois.slice(0, 4)) : annee
    void getRapportPeriode(mode, an, val).then(setD).catch(() => undefined)
    void getBudgets(an).then(setBudgets).catch(() => setBudgets([]))
    void getRepartitionCaisse().then(setRepCaisse).catch(() => undefined)
    if (mode === 'mois') {
      void getRapport(moisAvant(mois)).then((r) => setPrec({ entrees: r.totaux.dimes + r.totaux.offrandes + r.totaux.dons, sorties: r.totaux.depenses })).catch(() => setPrec(undefined))
    } else {
      setPrec(undefined)
    }
  }, [mode, annee, semestre, trimestre, mois])
  useEffect(() => { charger() }, [charger])
  useActualisation(charger) // solde recalculé après chaque saisie, toutes les 30 s et au retour sur l'onglet

  const liste = useMemo(() => (d?.transactions ?? []).filter((t) =>
    `${t.donateur} ${t.collaborateur} ${t.methode} ${t.reference ?? ''}`.toLowerCase().includes(q.toLowerCase())), [d, q])
  if (!d) return <Chargement label="Chargement des rapports…" />

  const t = d.totaux
  const total = t.dimes + t.offrandes + t.dons

  const pages = Math.max(1, Math.ceil(liste.length / PAGE))
  const vue = liste.slice((page - 1) * PAGE, page * PAGE)

  return (
    <div className="page">
      <div className="card between rapports-head">
        <div>
          <h1>Rapports financiers avancés</h1>
          <p className="sub">Analysez les flux financiers de l'EEAD La Bénédiction. Filtrez par période, type de contribution ou collaborateur pour générer des bilans détaillés.</p>
        </div>
        <div className="btns" style={{ position: 'relative', display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          <button type="button" className="ghost" onClick={() => setFiltreOuvert((v) => !v)}>Filtrer ▾</button>
          {filtreOuvert && (
            <div className="card" style={{ position: 'absolute', top: '100%', right: 0, marginTop: 6, zIndex: 50, width: 'min(280px, 90vw)', maxWidth: '90vw', boxSizing: 'border-box', padding: 12, boxShadow: '0 10px 25px rgba(15,23,42,0.12)', display: 'flex', flexDirection: 'column', gap: 10 }}>
              <label className="champ">Vue
                <select value={mode} onChange={(e) => { setMode(e.target.value as 'annee' | 'semestre' | 'trimestre' | 'mois'); setPage(1) }}>
                  <option value="annee">Annuelle (depuis janvier)</option>
                  <option value="semestre">Semestrielle</option>
                  <option value="trimestre">Trimestrielle</option>
                  <option value="mois">Mensuelle</option>
                </select>
              </label>
              {mode !== 'mois' ? (
                <label className="champ">Année
                  <input type="number" min={2020} max={2035} value={annee} onChange={(e) => { setAnnee(Number(e.target.value) || anneeCourante); setPage(1) }} />
                </label>
              ) : (
                <label className="champ">Mois
                  <input type="month" value={mois} onChange={(e) => { if (e.target.value) { setMois(e.target.value); setPage(1) } }} />
                </label>
              )}
              {mode === 'semestre' && (
                <label className="champ">Semestre
                  <select value={semestre} onChange={(e) => { setSemestre(Number(e.target.value)); setPage(1) }}>
                    <option value={1}>S1 (Janv – Juin)</option>
                    <option value={2}>S2 (Juil – Déc)</option>
                  </select>
                </label>
              )}
              {mode === 'trimestre' && (
                <label className="champ">Trimestre
                  <select value={trimestre} onChange={(e) => { setTrimestre(Number(e.target.value)); setPage(1) }}>
                    <option value={1}>T1 (Janv – Mars)</option>
                    <option value={2}>T2 (Avr – Juin)</option>
                    <option value={3}>T3 (Juil – Sept)</option>
                    <option value={4}>T4 (Oct – Déc)</option>
                  </select>
                </label>
              )}
              <button type="button" className="btn" style={{ padding: '6px 10px', fontSize: 13 }} onClick={() => setFiltreOuvert(false)}>Appliquer</button>
            </div>
          )}
          <BoutonExporter
            onImprimer={() => window.print()}
            onExcel={() => {
              const physique = Math.max(0, d.soldeActuel - (repCaisse.microfinance_vert + repCaisse.microfinance_jaune + repCaisse.banque))
              const mapPrevu = new Map(budgets.map((b) => [b.categorie, b.montantPrevu]))
              const cats = [...new Set([...budgets.map((b) => b.categorie), ...Object.keys(d.depensesParCategorie ?? {})])].sort()
              void exporterRapportCompletExcel({
                nomFichier: `rapport-complet-${mode}-${annee}.xlsx`,
                titre: `Rapport financier — ${mode === 'annee' ? `Année ${annee}` : mode === 'semestre' ? `S${semestre} ${annee}` : mode === 'trimestre' ? `T${trimestre} ${annee}` : mois}`,
                mode,
                annee,
                totaux: { entrees: total, depenses: t.depenses, soldePeriode: total - t.depenses, soldeTresorerie: d.soldeTresorerie },
                series: d.series,
                repartition: [
                  { label: 'Microfinance (Vert)', montant: repCaisse.microfinance_vert, couleur: '#16a34a' },
                  { label: 'Compte Épargne', montant: repCaisse.microfinance_jaune, couleur: '#eab308' },
                  { label: 'Banque (Bleu)', montant: repCaisse.banque, couleur: '#2563eb' },
                  { label: 'Caisse (Caisse physique)', montant: physique, couleur: '#475569' },
                ],
                ecarts: cats.map((cat) => {
                  const prevu = mapPrevu.get(cat) ?? 0
                  const realise = d.depensesParCategorie?.[cat] ?? 0
                  return { categorie: cat, prevu, realise, ecart: prevu - realise, taux: prevu > 0 ? Math.round((realise / prevu) * 100) : (realise > 0 ? 100 : 0) }
                }),
                transactions: liste,
              })
            }}
            onPdf={() => telechargerPdfTableau({
              nomFichier: `rapport-${mode}-${annee}.pdf`,
              titreDocument: `Rapport financier — ${mode === 'annee' ? `Année ${annee}` : mode === 'semestre' ? `S${semestre} ${annee}` : mode === 'trimestre' ? `T${trimestre} ${annee}` : mois}`,
              resume: [`Entrées : ${fcfa(total)}`, `Dépenses : ${fcfa(t.depenses)}`, `Solde période : ${fcfa(total - t.depenses)}`, `Solde trésorerie : ${fcfa(d.soldeTresorerie)}`],
              entetes: ['Date', 'Type', 'Donateur / Libellé', 'Méthode', 'Montant (FCFA)'],
              lignes: liste.map((x) => [quand(x.date), x.type, x.donateur, x.methode, x.montant]),
              colonnesDroite: [4],
              colonnesGras: [1, 4],
            })}
          />
        </div>
      </div>

      <div className="stats four">
        <div className="card stat"><span>Entrées</span><b>{fcfa(total)}</b></div>
        <div className="card stat"><span>Dépenses</span><b>{fcfa(t.depenses)}</b></div>
        <div className="card stat"><span>Solde de la période</span><b className={total - t.depenses >= 0 ? 'vert' : 'rouge-txt'}>{total - t.depenses < 0 ? '−' : ''}{fcfa(Math.abs(total - t.depenses))}</b></div>
        <div className="card stat"><span>Solde trésorerie</span><b className={d.soldeTresorerie >= 0 ? 'vert' : 'rouge-txt'}>{d.soldeTresorerie < 0 ? '−' : ''}{fcfa(Math.abs(d.soldeTresorerie))}</b></div>
      </div>

      <div className="grid2">
        <div className="card">
          <h2>{mode === 'annee' ? `Entrées et dépenses ${annee}` : mode === 'semestre' ? `Entrées et dépenses S${semestre} ${annee}` : mode === 'trimestre' ? `Entrées et dépenses T${trimestre} ${annee}` : 'Entrées et dépenses par semaine'}</h2>
    
          {mode === 'mois' ? (
            <GraphiqueSemaines mois={mois} entrees={d.semaines} sorties={d.semainesSorties} precedent={prec} />
          ) : (
            <div style={{ width: '100%', height: 260 }}>
              <ResponsiveContainer>
                <LineChart data={d.series} margin={{ top: 10, right: 8, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="label" />
                  <YAxis tickFormatter={court} width={58} />
                  <Tooltip formatter={(v) => fcfa(Number(v ?? 0))} />
                  <Line type="monotone" dataKey="entrees" name="Entrées" stroke={BLEU} strokeWidth={2.5} dot={{ r: 3 }} />
                  <Line type="monotone" dataKey="sorties" name="Dépenses" stroke={AMBRE} strokeWidth={2.5} dot={{ r: 3 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
        <div className="card">
          <h2>Répartition de la caisse</h2><p className="sub">Ventilation du solde actuel (à ce jour, hors période filtrée)</p>
          {(() => {
            const soldeDispo = Math.max(0, d.soldeActuel)
            const autres = repCaisse.microfinance_vert + repCaisse.microfinance_jaune + repCaisse.banque
            const physique = Math.max(0, soldeDispo - autres)
            const comptes = [
              { n: 'Microfinance (Vert)', v: repCaisse.microfinance_vert, color: '#16a34a' },
              { n: 'Compte Épargne', v: repCaisse.microfinance_jaune, color: '#eab308' },
              { n: 'Banque (Bleu)', v: repCaisse.banque, color: '#2563eb' },
              { n: 'Caisse (Caisse physique)', v: physique, color: '#475569' },
            ]
            const base = Math.max(soldeDispo, autres)
            return comptes.map((r) => (
              <div key={r.n} className="rep">
                <div className="between"><span>{r.n}</span><span>{fcfa(r.v)} ({pct(r.v, base)})</span></div>
                <div className="prog"><i style={{ width: pct(r.v, base), background: r.color }} /></div>
              </div>
            ))
          })()}
          <div className="between note" style={{ alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <span>Solde Trésorerie</span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <b className={total - t.depenses >= 0 ? 'vert' : 'rouge-txt'} style={{ fontSize: 18 }}>{total - t.depenses < 0 ? '−' : ''}{fcfa(Math.abs(total - t.depenses))}</b>
              <button
                type="button"
                className="ghost"
                style={{ padding: '4px 10px', fontSize: 12 }}
                onClick={() => { setRepForm({ ...repCaisse }); setRepOuvert(true) }}
              >
                Répartir
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="card nopad" style={{ marginBottom: 20, minWidth: 0, maxWidth: '100%' }}>
        <div className="table-head" style={{ padding: '14px 18px' }}><b>Tableau des écarts (Budget vs Réalisé)</b></div>
        <div className="table-wrap" style={{ overflowX: 'auto' }}>
          <table>
            <thead>
              <tr>
                <th style={{ position: 'sticky', left: 0, background: '#f8fafc', zIndex: 3 }}>Catégorie</th>
                <th className="r" style={{ textAlign: 'right' }}>Budget prévu</th>
                <th className="r" style={{ textAlign: 'right' }}>Dépensé (Réalisé)</th>
                <th className="r" style={{ textAlign: 'right' }}>Écart</th>
                <th className="r" style={{ textAlign: 'right' }}>Taux</th>
              </tr>
            </thead>
            <tbody>
              {(() => {
                const mapPrevu = new Map(budgets.map((b) => [b.categorie, b.montantPrevu]))
                const cats = [...new Set([...budgets.map((b) => b.categorie), ...Object.keys(d.depensesParCategorie ?? {})])].sort()
                if (!cats.length) return <tr><td colSpan={5} className="vide">Aucun budget ni dépense enregistrée pour cette période.</td></tr>
                return cats.map((cat) => {
                  const prevu = mapPrevu.get(cat) ?? 0
                  const realise = d.depensesParCategorie?.[cat] ?? 0
                  const ecart = prevu - realise
                  const taux = prevu > 0 ? Math.round((realise / prevu) * 100) : (realise > 0 ? 100 : 0)
                  return (
                    <tr key={cat}>
                      <td style={{ position: 'sticky', left: 0, background: '#fff', zIndex: 2 }}><b>{cat}</b></td>
                      <td className="r">{fcfa(prevu)}</td>
                      <td className="r">{fcfa(realise)}</td>
                      <td className={`r ${ecart >= 0 ? 'vert' : 'rouge-txt'}`}>{ecart < 0 ? '−' : '+'}{fcfa(Math.abs(ecart))}</td>
                      <td className="r">{taux} %</td>
                    </tr>
                  )
                })
              })()}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card nopad" style={{ marginBottom: 20 }}>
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
        <Pager page={page} pages={pages} onPage={setPage} texte={`Affichage de ${liste.length ? (page - 1) * PAGE + 1 : 0} à ${Math.min(page * PAGE, liste.length)} sur ${q ? liste.length : d.total} entrées pour la période`} />
      </div>

      {repOuvert && (
        <div className="cb-overlay" style={{ position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 16 }} onClick={() => !savingRep && setRepOuvert(false)}>
          <div className="card" role="dialog" aria-modal="true" aria-label="Répartition de la caisse" style={{ width: 'min(460px, 100%)', maxHeight: '90vh', overflowY: 'auto' }} onClick={(e) => e.stopPropagation()}>
            <h2 style={{ marginTop: 0 }}>Répartition de la caisse</h2>
            <p className="sub">Solde actuel disponible (à ce jour) : <b>{fcfa(d.soldeActuel)}</b></p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, margin: '14px 0' }}>
              <label className="champ">Microfinance (Vert)
                <input type="number" min={0} value={repForm.microfinance_vert} onChange={(e) => setRepForm({ ...repForm, microfinance_vert: Number(e.target.value) || 0 })} />
              </label>
              <label className="champ">Compte Épargne
                <input type="number" min={0} value={repForm.microfinance_jaune} onChange={(e) => setRepForm({ ...repForm, microfinance_jaune: Number(e.target.value) || 0 })} />
              </label>
              <label className="champ">Banque (Bleu)
                <input type="number" min={0} value={repForm.banque} onChange={(e) => setRepForm({ ...repForm, banque: Number(e.target.value) || 0 })} />
              </label>
              <div className="between note" style={{ padding: '8px 10px', background: '#f8fafc', borderRadius: 6, border: '1px solid #e2e8f0' }}>
                <span>Caisse (Caisse physique — automatique)</span>
                <b>{fcfa(Math.max(0, d.soldeActuel - (repForm.microfinance_vert + repForm.microfinance_jaune + repForm.banque)))}</b>
              </div>
            </div>
            {(() => {
              const horsCaisse = repForm.microfinance_vert + repForm.microfinance_jaune + repForm.banque
              const physique = Math.max(0, d.soldeActuel - horsCaisse)
              const totalReparti = horsCaisse + physique
              const depasse = horsCaisse > Math.max(0, d.soldeActuel) || totalReparti > Math.max(0, d.soldeActuel)
              return (
                <>
                  <p className="note" style={{ marginBottom: depasse ? 6 : 14 }}>
                    Total réparti (avec caisse physique) : <b>{fcfa(totalReparti)}</b>
                  </p>
                  {depasse && (
                    <p className="rouge-txt" style={{ fontSize: 13, marginBottom: 12 }}>
                      La somme (Microfinance Vert + Compte Épargne + Banque + Caisse physique = {fcfa(totalReparti)}) ne peut pas dépasser le solde actuel ({fcfa(Math.max(0, d.soldeActuel))}).
                    </p>
                  )}
                  <div className="btns" style={{ justifyContent: 'flex-end' }}>
                    <button type="button" className="ghost" disabled={savingRep} onClick={() => setRepOuvert(false)}>Annuler</button>
                    <button
                      type="button"
                      className="btn"
                      disabled={savingRep || depasse}
                      onClick={async () => {
                        if (depasse) return
                        setSavingRep(true)
                        const r = await saveRepartitionCaisse({ ...repForm, caisse_physique: physique })
                        setSavingRep(false)
                        if (!r.ok) { notifier(false, r.erreur ?? 'Erreur lors de la sauvegarde.'); return }
                        if (r.data) setRepCaisse(r.data)
                        setRepOuvert(false)
                        notifier(true, 'Répartition de la caisse enregistrée.')
                      }}
                    >
                      {savingRep ? 'Enregistrement…' : 'Enregistrer'}
                    </button>
                  </div>
                </>
              )
            })()}
          </div>
        </div>
      )}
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
