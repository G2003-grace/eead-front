import { useEffect, useMemo, useState } from 'react'
import { useAuth } from '../lib/auth'
import { annulerOffrande, getOffrandes } from '../lib/api'
import { CATEGORIES_OFFRANDES, OFFRANDE_AUTRE, fcfa, tendance, aujourdhui } from '../lib/config'
import Pager from '../components/Pager'
import OffradeForm from '../components/OffradeForm'
import type { Offrande, OffrandesData } from '../lib/types'
import { saisir } from '../lib/dialogue'
import { Ban, Pencil } from 'lucide-react'

const PAGE = 5
const CULTES_REGULIERS = new Set(['Offrandes Dimanche', 'Offrandes mardi', 'Offrandes du jeudi', 'Culte Principal'])
const jour = (iso: string): string => new Date(iso.slice(0, 10) + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })

export default function Offrandes() {
  const { can } = useAuth()
  const [d, setD] = useState<OffrandesData | null>(null)
  const [q, setQ] = useState('')
  const [cat, setCat] = useState('')
  const [mois, setMois] = useState(() => aujourdhui().slice(0, 7))
  const [page, setPage] = useState(1)
  const [ajout, setAjout] = useState(false)
  const [offradeEdit, setOffradeEdit] = useState<Offrande | null>(null)
  const [msg, setMsg] = useState('')

  useEffect(() => { void getOffrandes().then(setD) }, [])

  const categoriesFiltre = useMemo(() => {
    const base = CATEGORIES_OFFRANDES.filter((c) => c !== OFFRANDE_AUTRE)
    const existantes = (d?.entrees ?? []).map((o) => o.categorie).filter(Boolean)
    return [...new Set([...base, ...existantes])]
  }, [d])

  const liste = useMemo(() => (d?.entrees ?? []).filter((o) =>
    o.date.startsWith(mois) && (!cat || o.categorie === cat) &&
    `${o.note} ${o.detail} ${o.categorie}`.toLowerCase().includes(q.toLowerCase())), [d, q, cat, mois])
  if (!d) return <div className="page">Chargement…</div>

  // RM-14 : indicateurs calculés sur les offrandes du mois, hors offrandes annulées
  const valides = (m: string) => d.entrees.filter((o) => o.date.startsWith(m) && !o.annulee)
  const duMois = valides(mois)
  const somme = (l: Offrande[]) => l.reduce((t, o) => t + o.montant, 0)
  const [an, mo] = mois.split('-').map(Number)
  const moisPrec = mo === 1 ? `${an - 1}-12` : `${an}-${String(mo - 1).padStart(2, '0')}`
  const totalMois = somme(duMois)
  const totalPrec = somme(valides(moisPrec))
  const cultes = duMois.filter((o) => CULTES_REGULIERS.has(o.categorie))
  const journeesEtSupp = duMois.filter((o) => !CULTES_REGULIERS.has(o.categorie))
  const mobilePct = totalMois ? Math.round((somme(duMois.filter((o) => o.mode === 'Mobile Money')) / totalMois) * 100) : 0
  const pages = Math.max(1, Math.ceil(liste.length / PAGE))
  const vue = liste.slice((page - 1) * PAGE, page * PAGE)
  const filtre = (f: () => void) => { f(); setPage(1) }

  // Pas de suppression : une offrande est annulée avec un motif, conservé dans le journal (§3.3)
  const annuler = async (id: string) => {
    const motif = (await saisir("L'offrande sera annulée (elle reste visible, barrée). Indiquez le motif, il est gardé dans le journal.", { titre: "Annuler l'offrande", libelle: 'Motif (obligatoire)', requis: true, confirmer: "Annuler l'offrande", danger: true }))?.trim()
    if (!motif) return
    const r = await annulerOffrande(id, motif)
    if (!r.ok) { setMsg(r.erreur ?? "L'annulation a échoué."); return }
    setD(await getOffrandes()) // l'annulation est enregistrée dans les données, plus seulement à l'écran
    setMsg('Offrande annulée. Le motif est conservé.')
  }

  const handleSaved = () => {
    // Recharger les données après ajout/modification
    void getOffrandes().then(setD)
    setAjout(false)
    setOffradeEdit(null)
    setMsg(offradeEdit ? 'Offrande modifiée avec succès.' : 'Nouvelle offrande enregistrée.')
    setTimeout(() => setMsg(''), 4000)
  }

  return (
    <div className="page">
      <div className="stats">
        <div className="card stat"><span>TOTAL DU MOIS</span><b>{fcfa(totalMois)}</b><small className="ok">{totalPrec ? `${tendance(((totalMois - totalPrec) / totalPrec) * 100)} par rapport au mois précédent` : 'Pas de données le mois précédent'}</small></div>
        <div className="card stat"><span>CULTES (DIM., MAR., JEU.)</span><b>{fcfa(somme(cultes))}</b><small>{cultes.length} collectes enregistrées ce mois</small></div>
        <div className="card stat"><span>JOURNÉES &amp; SUPPLÉMENTAIRES</span><b>{fcfa(somme(journeesEtSupp))}</b><small>{journeesEtSupp.length} collectes spéciales ce mois</small></div>
        <div className="card stat"><span>MOBILE MONEY / ESPÈCES</span><b>{mobilePct}% / {totalMois ? 100 - mobilePct : 0}%</b><small>Mobile Money / autres modes</small></div>
      </div>

      {msg && <p className="ok" role="status">{msg}</p>}

      <div className="card tools wrap">
        <input placeholder="Rechercher une offrande…" value={q} onChange={(e) => filtre(() => setQ(e.target.value))} />
        <select value={cat} onChange={(e) => filtre(() => setCat(e.target.value))} aria-label="Catégorie"><option value="">Toutes les catégories</option>{categoriesFiltre.map((c) => <option key={c} value={c}>{c}</option>)}</select>
        <input type="month" value={mois} onChange={(e) => e.target.value && filtre(() => setMois(e.target.value))} aria-label="Mois" />
        {can('offrandes', 'ajouter') && <button className="btn" onClick={() => { setMsg(''); setAjout(true) }}>Nouvelle offrande</button>}
      </div>

      <div className="card nopad">
        <div className="scroll">
          <table>
            <thead><tr><th>Date</th><th>Catégorie / précision</th><th className="r">Montant</th><th>Mode de paiement</th><th>Notes / libellé</th><th>Actions</th></tr></thead>
            <tbody>
              {vue.map((o) => (
                <tr key={o.id} className={o.annulee ? 'annulee' : ''}>
                  <td>{jour(o.date)}</td>
                  <td><b>{o.categorie}</b><small>{o.detail}</small></td>
                  <td className="r tot">{fcfa(o.montant)}</td>
                  <td><span className={o.mode === 'Virement bancaire' ? 'tag role' : 'tag'}>{o.mode}</span></td>
                  <td>{o.note}{o.annulee && <small> — Annulée{o.motifAnnulation ? ` (motif : ${o.motifAnnulation})` : ''}</small>}</td>
                  <td className="acts">
                    {can('offrandes', 'modifier') && !o.annulee && (
                      <button className="icone" aria-label="Modifier" title="Modifier" onClick={() => { setMsg(''); setOffradeEdit(o) }}><Pencil size={16} aria-hidden="true" /></button>
                    )}
                    {can('offrandes', 'annuler') && !o.annulee && (
                      <button className="icone" aria-label="Annuler avec motif" title="Annuler avec motif" onClick={() => void annuler(o.id)}><Ban size={16} aria-hidden="true" /></button>
                    )}
                  </td>
                </tr>
              ))}
              {!vue.length && <tr><td colSpan={6} className="vide">Aucune offrande ne correspond à ces filtres.</td></tr>}
            </tbody>
          </table>
        </div>
        <Pager page={page} pages={pages} onPage={setPage} texte={`Affichage de ${liste.length ? (page - 1) * PAGE + 1 : 0} à ${Math.min(page * PAGE, liste.length)} sur ${liste.length} entrées`} />
      </div>

      {ajout && <OffradeForm onClose={() => setAjout(false)} onSaved={handleSaved} />}
      {offradeEdit && <OffradeForm offrande={offradeEdit} onClose={() => setOffradeEdit(null)} onSaved={handleSaved} />}
    </div>
  )
}
