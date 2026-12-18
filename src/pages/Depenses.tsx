import { useCallback, useEffect, useMemo, useState } from 'react'
import { Paperclip, Pencil, Plus, Trash2 } from 'lucide-react'
import { getDepenses, getDepensesParMois, supprimerDepense, voirJustificatif } from '../lib/api'
import { fcfa } from '../lib/config'
import { confirmer } from '../lib/dialogue'
import { telechargerCsv, telechargerPdfTableau } from '../lib/export'
import BoutonExporter from '../components/BoutonExporter'
import { useAuth } from '../lib/auth'
import DepenseForm from '../components/DepenseForm'
import Pager from '../components/Pager'
import Chargement from '../components/Chargement'
import Courbe, { AMBRE } from '../components/Courbe'
import { prevoir } from '../lib/prevision'
import { useActualisation } from '../lib/useActualisation'
import type { Depense } from '../lib/types'

const PAGE = 20
const moisCourant = (): string => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}` }
const moisAvant = (m: string): string => { const [a, n] = m.split('-').map(Number); const d = new Date(a, n - 2, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}` }
const MOIS_COURTS = ['Janv', 'Févr', 'Mars', 'Avr', 'Mai', 'Juin', 'Juil', 'Août', 'Sept', 'Oct', 'Nov', 'Déc']
const moisFutur = (k: number): string => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + k); return `${MOIS_COURTS[d.getMonth()]} ${String(d.getFullYear()).slice(2)}` }
const jour = (d: string): string => new Date(`${d}T12:00:00`).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' })

interface Props {
  /** Enregistrer une dépense (pasteur, ou collaborateur avec la permission « ajouter ») */
  peutAjouter: boolean
  /** Modifier (pasteur, ou collaborateur avec la permission « modifier », motif obligatoire) */
  peutModifier: boolean
  /** Supprimer (pasteur, ou collaborateur avec la permission « supprimer ») */
  peutSupprimer?: boolean
  /** Est pasteur */
  estPasteur: boolean
}

/** Liste et saisie des dépenses (sorties d'argent) d'un mois. Utilisée par le pasteur et par les collaborateurs autorisés. */
export function VueDepenses({ peutAjouter, peutModifier, peutSupprimer, estPasteur }: Props) {
  const [mois, setMois] = useState(moisCourant)
  const [liste, setListe] = useState<Depense[] | null>(null)
  const [prec, setPrec] = useState(0)
  const [erreur, setErreur] = useState('')
  const [q, setQ] = useState('')
  const [cat, setCat] = useState('')
  const [page, setPage] = useState(1)
  const [form, setForm] = useState<{ depense?: Depense } | null>(null)
  const [msg, setMsg] = useState('')
  const [historique, setHistorique] = useState<{ cle: string; label: string; total: number }[]>([])
  const [periode, setPeriode] = useState<6 | 12>(6)

  const charger = useCallback(async () => {
    try {
      const [l, p, h] = await Promise.all([getDepenses(mois), getDepenses(moisAvant(mois)), getDepensesParMois()])
      setListe(l); setPrec(p.reduce((s, x) => s + x.montant, 0)); setHistorique(h); setErreur('')
    } catch (e) { setErreur(e instanceof Error ? e.message : 'Chargement impossible.'); setListe([]) }
  }, [mois])
  // Chargement lancé juste après l'affichage (et annulé si le composant disparaît entre-temps)
  useEffect(() => { const t = setTimeout(() => { void charger() }, 0); return () => clearTimeout(t) }, [charger])
  useActualisation(() => { void charger() }) // mise à jour automatique (saisies des collaborateurs, retour sur l'onglet)

  const cats = useMemo(() => [...new Set((liste ?? []).map((d) => d.categorie).filter(Boolean))].sort(), [liste])
  const filtree = useMemo(() => (liste ?? []).filter((d) => (!cat || d.categorie === cat)
    && (!q || `${d.titre} ${d.beneficiaire} ${d.description} ${d.categorie}`.toLowerCase().includes(q.toLowerCase()))), [liste, q, cat])

  if (!liste) return <Chargement label="Chargement des dépenses…" />

  const total = liste.reduce((s, d) => s + d.montant, 0)
  const parCat = new Map<string, number>()
  liste.forEach((d) => parCat.set(d.categorie || 'Sans catégorie', (parCat.get(d.categorie || 'Sans catégorie') ?? 0) + d.montant))
  const principale = [...parCat.entries()].sort((a, b) => b[1] - a[1])[0]
  const pages = Math.max(1, Math.ceil(filtree.length / PAGE))
  const vue = filtree.slice((page - 1) * PAGE, page * PAGE)
  const filtre = (f: () => void) => { f(); setPage(1) }
  const evolution = prec ? ((total - prec) / prec) * 100 : null
  // Courbe : dépenses mois par mois + prévision des 3 prochains mois (tendance des 6 derniers mois complets)
  const affiches = historique.slice(-periode)
  const prev = prevoir(historique.slice(0, -1).map((x) => x.total))
  const lignes: Record<string, string | number | null>[] = [
    ...affiches.map((x, i) => ({ mois: x.label, depenses: x.total, depenses_p: prev && i === affiches.length - 2 ? x.total : null })),
    ...(prev ?? []).map((v, k) => ({ mois: moisFutur(k + 1), depenses: null, depenses_p: v })),
  ]
  const postes = [...parCat.entries()].sort((a, b) => b[1] - a[1])

  const supprimer = async (d: Depense) => {
    if (!(await confirmer(`Supprimer la dépense « ${d.titre} » de ${fcfa(d.montant)} ? La suppression est inscrite dans le journal.`, { titre: 'Supprimer la dépense', confirmer: 'Supprimer', danger: true }))) return
    const r = await supprimerDepense(d.id)
    if (r.ok) { setMsg('Dépense supprimée.'); await charger() }
  }
  const exporter = () => telechargerCsv(`depenses-${mois}.csv`, [
    ['Date', 'Libellé', 'Catégorie', 'Bénéficiaire', 'Description', 'Montant (FCFA)', 'Enregistré par', 'Justificatif'],
    ...filtree.map((d) => [d.date, d.titre, d.categorie, d.beneficiaire, d.description, d.montant, d.auteur, d.justificatif ? 'Oui' : 'Non']),
  ])
  const exporterPdf = () => telechargerPdfTableau({
    nomFichier: `depenses-${mois}.pdf`,
    titreDocument: `Dépenses — ${mois}`,
    resume: [`Nombre : ${filtree.length}`, `Total : ${fcfa(total)}`],
    entetes: ['Date', 'Libellé', 'Catégorie', 'Bénéficiaire', 'Montant (FCFA)'],
    lignes: filtree.map((d) => [d.date, d.titre, d.categorie, d.beneficiaire || '—', d.montant]),
    pied: ['TOTAL', '', '', '', total],
    colonnesDroite: [4],
    colonnesGras: [1, 4],
  })
  const enregistre = (avertissement?: string) => { setForm(null); setMsg(avertissement ?? ''); void charger() }

  return (
    <div className="page">
      <div className="head">
        <div><h1>Dépenses</h1><p className="sub">Sorties d'argent de l'église : factures, entretien, œuvres sociales…</p></div>
        {peutAjouter && <button className="btn avec-icone" onClick={() => { setMsg(''); setForm({}) }}><Plus size={18} aria-hidden="true" />Enregistrer une dépense</button>}
      </div>

      {erreur && <p className="err" role="alert">{erreur}</p>}

      <div className="stats stats-ligne">
        <div className="card stat"><span>TOTAL DU MOIS</span><b>{fcfa(total)}</b>
          <small>{evolution === null ? 'Pas de dépense le mois précédent' : `${evolution >= 0 ? '+' : ''}${evolution.toFixed(1)} % par rapport au mois précédent`}</small></div>
        <div className="card stat"><span>NOMBRE DE DÉPENSES</span><b>{liste.length}</b><small>{liste.filter((d) => d.justificatif).length} avec justificatif</small></div>
        <div className="card stat"><span>PRINCIPAL POSTE</span><b>{principale ? principale[0] : '—'}</b><small>{principale ? fcfa(principale[1]) : 'Aucune dépense ce mois'}</small></div>
      </div>

      {msg && <p className="ok" role="status">{msg}</p>}

      <div className="grid2">
        <div className="card">
          <div className="between">
            <div><h2>Évolution des dépenses</h2><p className="sub">Total mois par mois — {periode} derniers mois{prev ? ', puis prévision' : ''}</p></div>
            <div className="seg">
              <button className={periode === 6 ? 'on' : ''} onClick={() => setPeriode(6)}>6M</button>
              <button className={periode === 12 ? 'on' : ''} onClick={() => setPeriode(12)}>1A</button>
            </div>
          </div>
          {historique.length > 0 && (
            <Courbe donnees={lignes} axe="mois" hauteur={240} enCours={affiches[affiches.length - 1]?.label}
              zonePrevision={prev ? [moisFutur(1), moisFutur(3)] : undefined}
              series={[{ cle: 'depenses', nom: 'Dépenses', couleur: AMBRE, prevision: 'depenses_p' }]}
              description={`Courbe des dépenses sur les ${periode} derniers mois${prev ? ' avec la prévision des 3 prochains mois' : ''}`} />
          )}
          <p className="note">{prev ? "Pointillés : prévision d'après la tendance des 6 derniers mois complets (estimation)." : 'Prévision disponible à partir de 3 mois complets avec des dépenses.'}</p>
        </div>
        <div className="card">
          <h2>Dépenses par catégorie</h2><p className="sub">Mois sélectionné, du poste le plus important au plus petit</p>
          {postes.map(([nom, v]) => (
            <div key={nom} className="rep">
              <div className="between"><span>{nom}</span><span>{fcfa(v)} ({total ? Math.round((v / total) * 100) : 0} %)</span></div>
              <div className="prog ambre"><i style={{ width: `${total ? (v / total) * 100 : 0}%` }} /></div>
            </div>
          ))}
          {!postes.length && <p className="sub">Aucune dépense pour ce mois.</p>}
        </div>
      </div>

      <div className="card tools wrap">
        <input placeholder="Rechercher (libellé, bénéficiaire…)" value={q} onChange={(e) => filtre(() => setQ(e.target.value))} aria-label="Rechercher" />
        <select value={cat} onChange={(e) => filtre(() => setCat(e.target.value))} aria-label="Catégorie"><option value="">Toutes les catégories</option>{cats.map((c) => <option key={c}>{c}</option>)}</select>
        <input type="month" value={mois} onChange={(e) => e.target.value && filtre(() => setMois(e.target.value))} aria-label="Mois" />
        <BoutonExporter onExcel={exporter} onPdf={exporterPdf} onImprimer={() => window.print()} />
      </div>

      <div className="card nopad">
        <div className="scroll">
          <table>
            <thead><tr><th>Date</th><th>Libellé</th><th>Catégorie</th><th>Bénéficiaire</th><th className="r">Montant</th><th>Enregistré par</th><th>Actions</th></tr></thead>
            <tbody>
              {vue.map((d) => (
                <tr key={d.id}>
                  <td>{jour(d.date)}</td>
                  <td><b>{d.titre}</b>{d.description && <small>{d.description}</small>}</td>
                  <td>{d.categorie ? <span className="tag">{d.categorie}</span> : '—'}</td>
                  <td>{d.beneficiaire || '—'}</td>
                  <td className="r tot">{fcfa(d.montant)}</td>
                  <td>{d.auteur}</td>
                  <td className="acts">
                    {d.justificatif && <button className="icone" aria-label="Voir le justificatif" title="Voir le justificatif" onClick={() => void voirJustificatif(d.id)}><Paperclip size={16} aria-hidden="true" /></button>}
                    {peutModifier && <button className="icone" aria-label="Modifier" title="Modifier" onClick={() => { setMsg(''); setForm({ depense: d }) }}><Pencil size={16} aria-hidden="true" /></button>}
                    {(peutSupprimer ?? estPasteur) && <button className="icone" aria-label="Supprimer" title="Supprimer" onClick={() => void supprimer(d)}><Trash2 size={16} aria-hidden="true" /></button>}
                  </td>
                </tr>
              ))}
              {!vue.length && <tr><td colSpan={7} className="vide">{liste.length ? 'Aucune dépense ne correspond à ces filtres.' : 'Aucune dépense enregistrée pour ce mois.'}</td></tr>}
            </tbody>
          </table>
        </div>
        <Pager page={page} pages={pages} onPage={setPage} texte={`Affichage de ${filtree.length ? (page - 1) * PAGE + 1 : 0} à ${Math.min(page * PAGE, filtree.length)} sur ${filtree.length} dépenses`} />
      </div>

      {form && <DepenseForm depense={form.depense} motifRequis={!estPasteur} onClose={() => setForm(null)} onSaved={enregistre} />}
    </div>
  )
}

/** Page « Dépenses » de l'espace pasteur. */
export default function Depenses() {
  const { isPasteur, can } = useAuth()
  return <VueDepenses peutAjouter={isPasteur || can('depenses', 'ajouter')} peutModifier={isPasteur || can('depenses', 'modifier')} peutSupprimer={isPasteur || can('depenses', 'supprimer')} estPasteur={isPasteur} />
}
