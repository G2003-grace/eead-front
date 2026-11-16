import { useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { telechargerCsv } from '../../lib/export'
import Pager from '../../components/Pager'
import { avecHistorique, DEPOT, dimanchesDuMois, MOIS_COURTS, moisClos, moisCourant, nomMois, VISA } from '../registresApi'
import { num } from '../util'
import type { Dime, FideleC } from '../types'
import { BadgeCheck } from 'lucide-react'

interface Props { fideles: FideleC[]; dimes: Dime[]; clotures: string[]; onglets: ReactNode }
const PAGE = 12
const court = (iso: string): string => `${iso.slice(8, 10)} ${MOIS_COURTS[Number(iso.slice(5, 7)) - 1]}`
const cellule = (n: number): string => (n ? num(n) : '—')

export default function RegistreMensuel({ fideles, dimes, clotures, onglets }: Props) {
  const [mois, setMois] = useState(moisCourant)
  const [q, setQ] = useState('')
  const [page, setPage] = useState(1)
  const tous = useMemo(() => avecHistorique(fideles, dimes), [fideles, dimes])
  const dim = useMemo(() => dimanchesDuMois(mois), [mois])

  const { lignes, duMois } = useMemo(() => {
    const duMois = tous.filter((d) => d.date.startsWith(mois))
    const lignes = [...fideles].sort((a, b) => a.carnet.localeCompare(b.carnet)).map((f) => {
      const v = dim.map((date) => duMois.filter((d) => d.fideleId === f.id && d.date === date).reduce((s, d) => s + d.montant, 0))
      return { f, v, total: v.reduce((a, b) => a + b, 0) }
    })
    return { lignes, duMois }
  }, [tous, fideles, mois, dim])

  const filtrees = lignes.filter((l) => `${l.f.carnet} ${l.f.nom} ${l.f.prenom}`.toLowerCase().includes(q.toLowerCase()))
  const totauxDates = dim.map((_, i) => filtrees.reduce((s, l) => s + l.v[i], 0))
  const totalGeneral = totauxDates.reduce((a, b) => a + b, 0)
  const total = duMois.reduce((s, d) => s + d.montant, 0)
  const dates = [...new Set(duMois.map((d) => d.date))]
  const actifs = lignes.filter((l) => l.total > 0).length
  const regularite = lignes.length && dim.length ? (lignes.reduce((s, l) => s + l.v.filter(Boolean).length / dim.length, 0) / lignes.length) * 100 : 0
  const rapproche = moisClos(mois, clotures, dates)
  const pages = Math.max(1, Math.ceil(filtrees.length / PAGE))
  const vue = filtrees.slice((page - 1) * PAGE, page * PAGE)
  const annee = mois.slice(0, 4)

  return (
    <div className="cb-page">
      {onglets}
      <div className="cb-card cb-row cb-reg-tete">
        <div><h1>Registre mensuel des dîmes</h1>
          <input type="month" value={mois} onChange={(e) => { if (e.target.value) { setMois(e.target.value); setPage(1) } }} aria-label="Mois du registre" /></div>
        <div className="cb-droite">
          <div className="cb-cumul"><small>CUMUL CONSOLIDÉ DU MOIS</small><b>{num(total)} <i>FCFA</i></b></div>
          <div className="cb-btns">
            <button className="cb-btn clair" onClick={() => telechargerCsv(`registre-dimes-${mois}.csv`, [['N° carnet', 'Nom', 'Prénom', ...dim.map(court), 'Total mois (FCFA)'], ...filtrees.map((l) => [l.f.carnet, l.f.nom, l.f.prenom, ...l.v, l.total]), ['TOTAL CONSOLIDÉ', '', '', ...totauxDates, totalGeneral]])}>Excel / CSV</button>
            <button className="cb-btn clair" onClick={() => window.print()}>Imprimer</button>
          </div>
        </div>
      </div>

      <div className="cb-stats">
        <div className="cb-card"><small>Fidèles audités</small><b>{lignes.length}</b><small className="bleu">{lignes.length ? Math.round((actifs / lignes.length) * 100) : 0}% actifs</small></div>
        <div className="cb-card"><small>Séances enregistrées ({nomMois(mois)})</small><b>{dates.length} cultes</b></div>
        <div className="cb-card"><small>Moyenne par versement</small><b>{num(duMois.length ? Math.round(total / duMois.length) : 0)} <small>FCFA</small></b></div>
        <div className="cb-card"><small>Contrôle de caisse</small><b className={rapproche ? 'cb-vert' : 'cb-rouge-t'}>{dates.length === 0 ? 'Aucune donnée' : rapproche ? 'Rapproché' : 'À rapprocher'}</b></div>
      </div>

      <div className="cb-card cb-tools">
        <input placeholder="Rechercher par N° Carnet, Nom ou Prénom…" value={q} onChange={(e) => { setQ(e.target.value); setPage(1) }} aria-label="Recherche" />
        <small><b>{lignes.length}</b> fidèles inscrits au registre ce mois</small>
      </div>

      <div className="cb-card nopad">
        <div className="cb-scroll"><table className="cb-registre">
          <thead><tr><th>N° carnet</th><th>Nom</th><th>Prénom</th>{dim.map((d) => <th key={d} className="r">Dim. {court(d)}</th>)}<th className="r cb-th-total">Total mois (FCFA)</th></tr></thead>
          <tbody>
            {vue.map((l) => (
              <tr key={l.f.id}><td className="mono bleu">{l.f.carnet}</td><td><b>{l.f.nom.toUpperCase()}</b></td><td>{l.f.prenom}</td>
                {l.v.map((x, i) => <td key={i} className="r mono">{cellule(x)}</td>)}<td className="r mono bleu cb-col-total"><b>{num(l.total)}</b></td></tr>
            ))}
            {!vue.length && <tr><td colSpan={dim.length + 4} className="cb-vide">Aucun fidèle ne correspond à cette recherche.</td></tr>}
          </tbody>
          <tfoot><tr><td colSpan={3}>Σ TOTAL CONSOLIDÉ PAR DATE</td>{totauxDates.map((t, i) => <td key={i} className="r mono">{num(t)}</td>)}<td className="r mono cb-grand">{num(totalGeneral)}</td></tr></tfoot>
        </table></div>
        <Pager page={page} pages={pages} onPage={setPage} texte={`Affichage de ${filtrees.length ? (page - 1) * PAGE + 1 : 0} à ${Math.min(page * PAGE, filtrees.length)} sur ${filtrees.length} fidèles inscrits`} />
      </div>

      <div className="cb-trois">
        <div className="cb-card"><small>DÉPÔT BANCAIRE ASSOCIÉ</small><h2>{DEPOT.libelle}</h2><small>{DEPOT.detail} • Validé le {DEPOT.valide}</small></div>
        <div className="cb-card"><small>RÉGULARITÉ DES FIDÈLES</small><h2>{regularite.toFixed(1)}%</h2>
          <div className="cb-prog"><i style={{ width: `${regularite}%` }} /></div><small>sur {dim.length} dimanches en {nomMois(mois).toLowerCase()} {annee}</small></div>
        <div className="cb-card cb-row"><div><small>SIGNATURE &amp; VISAS</small><h2>{VISA.titre}</h2><small>Approuvé le {VISA.approuve}</small></div><span className="cb-vert" aria-hidden><BadgeCheck size={28} /></span></div>
      </div>
    </div>
  )
}
