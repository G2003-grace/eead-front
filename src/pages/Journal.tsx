import { useEffect, useMemo, useState } from 'react'
import { getJournal } from '../lib/api'
import { telechargerCsv } from '../lib/export'
import Pager from '../components/Pager'
import Chargement from '../components/Chargement'
import type { JournalData, TypeAction } from '../lib/types'

const PAGE = 20
const dt = (iso: string): string => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)} à ${iso.slice(11, 16)}`
const init = (n: string): string => n.split(/[\s-]+/).map((p) => p[0]).slice(0, 2).join('').toUpperCase()
const CRITIQUE: TypeAction[] = ['Modification', 'Annulation']

export default function Journal() {
  const [d, setD] = useState<JournalData | null>(null)
  const [q, setQ] = useState('')
  const [user, setUser] = useState('')
  const [module, setModule] = useState('')
  const [du, setDu] = useState('')
  const [au, setAu] = useState('')
  const [page, setPage] = useState(1)
  useEffect(() => { void getJournal().then(setD) }, [])

  const liste = useMemo(() => (d?.entrees ?? []).filter((e) =>
    e.description.toLowerCase().includes(q.toLowerCase()) && (!user || e.utilisateur === user) &&
    (!module || e.module === module) && (!du || e.date.slice(0, 10) >= du) && (!au || e.date.slice(0, 10) <= au),
  ), [d, q, user, module, du, au])
  if (!d) return <Chargement label="Chargement du journal d'activité…" />

  const users = [...new Set(d.entrees.map((e) => e.utilisateur))]
  const modules = [...new Set(d.entrees.map((e) => e.module))]
  const pages = Math.max(1, Math.ceil(liste.length / PAGE))
  const vue = liste.slice((page - 1) * PAGE, page * PAGE)
  const filtre = (f: () => void) => { f(); setPage(1) }

  const exporterCsv = () => telechargerCsv('journal-activite.csv', [
    ['Date', 'Utilisateur', 'Email', 'Action', 'Module', 'Description'],
    ...liste.map((e) => [dt(e.date), e.utilisateur, e.email, e.action, e.module, e.description])
  ])

  const rapportAudit = () => {
    const critiques = liste.filter((e) => CRITIQUE.includes(e.action))
    const rows = [
      ['=== RAPPORT D\'AUDIT — Journal d\'activité ==='],
      [`Généré le : ${new Date().toLocaleDateString('fr-FR', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' })}`],
      [`Entrées analysées : ${liste.length}`],
      [`Actions critiques : ${critiques.length}`],
      [''],
      ['--- ACTIONS CRITIQUES ---'],
      ['Date', 'Utilisateur', 'Action', 'Module', 'Description'],
      ...critiques.map((e) => [dt(e.date), e.utilisateur, e.action, e.module, e.description]),
      [''],
      ['--- HISTORIQUE COMPLET ---'],
      ['Date', 'Utilisateur', 'Action', 'Module', 'Description'],
      ...liste.map((e) => [dt(e.date), e.utilisateur, e.action, e.module, e.description]),
    ]
    telechargerCsv(`rapport-audit-${new Date().toISOString().slice(0, 10)}.csv`, rows)
  }

  return (
    <div className="page">
      <div className="head">
        <div>
          <small className="sur">SÉCURITÉ &amp; TRAÇABILITÉ</small>
          <h1>Journal d'activité</h1>
          <p className="sub">Historique complet des actions et modifications effectuées par les collaborateurs dans l'application financière.</p>
        </div>
        <div className="btns">
          <button className="ghost" onClick={exporterCsv}>Exporter l'historique (CSV)</button>
          <button className="btn" onClick={rapportAudit}>Rapport d'audit</button>
        </div>
      </div>

      <div className="stats stats-ligne">
        <div className="card stat"><span>Actions aujourd'hui</span><b>{d.stats.aujourdhui}</b></div>
        <div className="card stat"><span>Modifications critiques</span><b>{d.stats.critiques}</b></div>
        <div className="card stat"><span>Collaborateurs actifs</span><b>{d.stats.actifs}</b></div>
      </div>

      <div className="card tools wrap journal-tools">
        <input className="journal-search" placeholder="Rechercher dans les descriptions…" value={q} onChange={(e) => filtre(() => setQ(e.target.value))} />
        <select className="journal-select" value={user} onChange={(e) => filtre(() => setUser(e.target.value))} aria-label="Utilisateur"><option value="">Tous les utilisateurs</option>{users.map((u) => <option key={u}>{u}</option>)}</select>
        <select className="journal-select" value={module} onChange={(e) => filtre(() => setModule(e.target.value))} aria-label="Module"><option value="">Tous les modules</option>{modules.map((m) => <option key={m}>{m}</option>)}</select>
        <label className="champ journal-champ">Du<input className="journal-date-input" type="date" value={du} onChange={(e) => filtre(() => setDu(e.target.value))} aria-label="Du" title="Date de début" /></label>
        <label className="champ journal-champ">Au<input className="journal-date-input" type="date" value={au} onChange={(e) => filtre(() => setAu(e.target.value))} aria-label="Au" title="Date de fin" /></label>
      </div>

      <div className="card nopad">
        <div className="scroll">
          <table className="journal-table">
            <thead><tr><th>Date &amp; heure</th><th>Utilisateur</th><th>Action</th><th>Module</th><th>Description détaillée</th></tr></thead>
            <tbody>
              {vue.map((e) => (
                <tr key={e.id}>
                  <td className="journal-date"><small>{dt(e.date)}</small></td>
                  <td>
                    <div className="cell-user">
                      <span className="av">{init(e.utilisateur)}</span>
                      <div>
                        <b>{e.utilisateur}</b>
                        <small>{e.email}</small>
                      </div>
                    </div>
                  </td>
                  <td className="journal-nowrap"><span className={CRITIQUE.includes(e.action) ? 'tag Jeune' : 'tag'}>{e.action}</span></td>
                  <td className="lien journal-nowrap">{e.module}</td>
                  <td className="journal-desc">{e.description}</td>
                </tr>
              ))}
              {!vue.length && <tr><td colSpan={5} className="vide">Aucune action ne correspond à ces filtres.</td></tr>}
            </tbody>
          </table>
        </div>
        <Pager page={page} pages={pages} onPage={setPage} texte={`Affichage de ${liste.length ? (page - 1) * PAGE + 1 : 0} à ${Math.min(page * PAGE, liste.length)} sur ${q || user || module || du || au ? liste.length : d.total} entrées`} />
      </div>
    </div>
  )
}
