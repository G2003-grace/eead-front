import { aujourdhui } from '../lib/config'
import { useEffect, useMemo, useState } from 'react'
import { useAuth } from '../lib/auth'
import { getDimes } from '../lib/api'
import type { DimesData, NouveauVersement } from '../lib/types'
import VersementForm from '../components/VersementForm'
import { telechargerCsv } from '../lib/export'

const PAGE = 10
const MOIS = ['Janv', 'Févr', 'Mars', 'Avr', 'Mai', 'Juin', 'Juil', 'Août', 'Sept', 'Oct', 'Nov', 'Déc']
const num = (n: number): string => new Intl.NumberFormat('fr-FR').format(n)
const jjmmaaaa = (iso: string): string => iso.split('-').reverse().join('/')

function dimanches(annee: number, mois: number): string[] {
  const d = new Date(Date.UTC(annee, mois, 1))
  while (d.getUTCDay() !== 0) d.setUTCDate(d.getUTCDate() + 1)
  const out: string[] = []
  while (d.getUTCMonth() === mois) { out.push(d.toISOString().slice(0, 10)); d.setUTCDate(d.getUTCDate() + 7) }
  return out
}

export default function Dimes() {
  const { can } = useAuth()
  const [data, setData] = useState<DimesData | null>(null)
  const [mois, setMois] = useState(() => aujourdhui().slice(0, 7))
  const [vue, setVue] = useState<'mensuelle' | 'annuelle'>('mensuelle')
  const [q, setQ] = useState('')
  const [page, setPage] = useState(1)
  const [ajout, setAjout] = useState(false)
  const [msg, setMsg] = useState('')

  useEffect(() => { void getDimes().then(setData) }, [])

  const [annee, m] = mois.split('-').map(Number)
  // Vue mensuelle : une colonne par dimanche ; vue annuelle : une colonne par mois
  const cols = useMemo(
    () => vue === 'mensuelle'
      ? dimanches(annee, m - 1).map((d) => ({ key: d, label: jjmmaaaa(d) }))
      : MOIS.map((l, i) => ({ key: `${annee}-${String(i + 1).padStart(2, '0')}`, label: l })),
    [vue, annee, m],
  )
  const lignes = useMemo(() => {
    const montant = (id: string, key: string): number =>
      (data?.versements ?? []).filter((v) => v.fideleId === id && (vue === 'mensuelle' ? v.date === key : v.date.startsWith(key)))
        .reduce((s, v) => s + v.montant, 0)
    return (data?.membres ?? [])
    .filter((x) => `${x.nom} ${x.prenom} ${x.carnet}`.toLowerCase().includes(q.toLowerCase()))
    .map((x) => { const v = cols.map((c) => montant(x.id, c.key)); return { ...x, v, total: v.reduce((a, b) => a + b, 0) } })
  }, [data, q, cols, vue])

  const pages = Math.max(1, Math.ceil(lignes.length / PAGE))
  const affichees = lignes.slice((page - 1) * PAGE, page * PAGE)
  const totaux = cols.map((_, i) => lignes.reduce((s, l) => s + l.v[i], 0))

  const handleVersementSave = (v: NouveauVersement) => {
    setData((d) => d ? { ...d, versements: [...d.versements, v] } : d)
    setAjout(false)
    setMsg('Versement enregistré avec succès.')
    setTimeout(() => setMsg(''), 4000)
  }

  const exporter = () => {
    const rows = [['N°', 'Nom', 'Prénom', ...cols.map((c) => c.label), 'Total'],
      ...lignes.map((l) => [l.carnet, l.nom, l.prenom, ...l.v, l.total])]
    telechargerCsv(`dimes-${vue === 'mensuelle' ? mois : annee}.csv`, rows)
  }

  if (!data) return <div className="page">Chargement…</div>

  return (
    <div className="page">
      <div className="head">
        <div>
          <h1>Gestion des Dîmes</h1>
          <p className="sub">Tableau de suivi des contributions financières des fidèles (exprimé en FCFA).</p>
        </div>
        <div className="btns">
          {can('dimes', 'ajouter') && <button className="btn" onClick={() => { setMsg(''); setAjout(true) }}>Enregistrer un versement</button>}
          <button className="ghost" onClick={exporter}>Exporter Excel</button>
        </div>
      </div>

      {msg && <p className="ok" role="status">{msg}</p>}

      <div className="card tools">
        <input placeholder="Rechercher par nom, prénom, N°…" value={q} onChange={(e) => { setQ(e.target.value); setPage(1) }} />
        <input type="month" value={mois} onChange={(e) => e.target.value && setMois(e.target.value)} aria-label="Mois affiché" />
        <div className="seg" role="group" aria-label="Type de vue">
          <button className={vue === 'mensuelle' ? 'on' : ''} onClick={() => setVue('mensuelle')}>Vue Mensuelle</button>
          <button className={vue === 'annuelle' ? 'on' : ''} onClick={() => setVue('annuelle')}>Vue Annuelle</button>
        </div>
      </div>

      <div className="card nopad">
        <div className="scroll">
          <table className="dimes">
            <thead><tr><th>N°</th><th>Nom</th><th>Prénom</th>{cols.map((c) => <th key={c.key} className="r">{c.label}</th>)}<th className="r">Total</th></tr></thead>
            <tbody>
              {affichees.map((l) => (
                <tr key={l.id}>
                  <td className="mono">{l.carnet}</td><td><b>{l.nom}</b></td><td>{l.prenom}</td>
                  {l.v.map((x, i) => <td key={i} className="r">{num(x)}</td>)}
                  <td className="r tot">{num(l.total)}</td>
                </tr>
              ))}
              {!affichees.length && <tr><td colSpan={cols.length + 4} className="vide">Aucun fidèle ne correspond à cette recherche.</td></tr>}
            </tbody>
            <tfoot><tr><td colSpan={3}>TOTAL GÉNÉRAL</td>{totaux.map((t, i) => <td key={i} className="r">{num(t)}</td>)}<td className="r tot">{num(totaux.reduce((a, b) => a + b, 0))}</td></tr></tfoot>
          </table>
        </div>
        <div className="pager">
          <small>Affichage de {lignes.length ? (page - 1) * PAGE + 1 : 0} à {Math.min(page * PAGE, lignes.length)} sur {q ? lignes.length : data?.totalFideles ?? 0} fidèles</small>
          <div>
            <button disabled={page === 1} onClick={() => setPage(page - 1)}>Précédent</button>
            {Array.from({ length: pages }, (_, i) => <button key={i} className={page === i + 1 ? 'on' : ''} onClick={() => setPage(i + 1)}>{i + 1}</button>)}
            <button disabled={page === pages} onClick={() => setPage(page + 1)}>Suivant</button>
          </div>
        </div>
      </div>

      {ajout && data && (
        <VersementForm
          membres={data.membres}
          onClose={() => setAjout(false)}
          onSaved={handleVersementSave}
        />
      )}
    </div>
  )
}
