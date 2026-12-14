import { useEffect, useMemo, useState } from 'react'
import { can, collab } from '../collabApi'
import { AccesRefuse, BoutonAutorise } from '../Acces'
import { fcfa } from '../../lib/config'
import { getDepenses } from '../../lib/api'
import type { Depense } from '../../lib/types'
import { dateCourte, imprimerRecu, initiales, MOIS, num } from '../util'
import { avecHistorique, moisCourant, moisPrecedents, nomMois, OBJECTIF_TOTAL, totalMois, totalOffrandesMois } from '../registresApi'
import type { Dime, FideleC, OffrandeC } from '../types'
import '../collab-suite.css'
import Courbe, { AMBRE, BLEU } from '../../components/Courbe'
import { Printer, RotateCcw } from 'lucide-react'

interface Props { fideles: FideleC[]; dimes: Dime[]; offrandes: OffrandeC[]; aller: (p: 'dimes' | 'offrandes') => void }
interface Op { cle: string; date: string; heure: string; type: 'Dîme' | 'Offrande'; titre: string; sous: string; mode: string; montant: number; ini: string; imprimer: () => void }
const sens = (n: number): string => `${n >= 0 ? '+' : ''}${n.toFixed(1)}%`

export default function TableauDeBord({ fideles, dimes, offrandes, aller }: Props) {
  const moi = collab()
  const [defaut] = useState(moisCourant)
  const [mois, setMois] = useState(defaut)
  const [annee, m] = mois.split('-')
  const [depenses, setDepenses] = useState<Depense[]>([])
  const tous = useMemo(() => avecHistorique(fideles, dimes), [fideles, dimes])
  const voitDimes = can('dimes')
  const voitOffr = can('offrandes')
  const voitDepenses = can('depenses')
  const fidele = (id: string): FideleC | undefined => fideles.find((f) => f.id === id)

  useEffect(() => {
    if (!voitDepenses) return
    void getDepenses(mois).then(setDepenses).catch(() => setDepenses([]))
  }, [mois, voitDepenses])

  const six = moisPrecedents(mois, 6)
  const serieDimes = six.map((k) => totalMois(tous, k))
  const serieOffr = six.map((k) => totalOffrandesMois(offrandes, k))
  const dimesMois = tous.filter((d) => d.date.startsWith(mois))
  const totalDimes = serieDimes[5]
  const totalOffr = serieOffr[5]
  const precDimes = serieDimes[4]
  const precOffr = serieOffr[4]
  const totalDepenses = depenses.reduce((s, d) => s + d.montant, 0)
  const entreesMois = (voitDimes ? totalDimes : 0) + (voitOffr ? totalOffr : 0)
  const soldeMois = entreesMois - (voitDepenses ? totalDepenses : 0)
  const offrMois = offrandes.filter((o) => o.date.startsWith(mois))
  const pic = [...offrMois].sort((a, b) => b.montant - a.montant)[0]
  const recouvrement = Math.min(100, ((totalDimes + totalOffr) / OBJECTIF_TOTAL) * 100)
  const mesDimesMois = dimesMois.filter((d) => d.auteur === moi.id)
  const mesOffrMois = offrMois.filter((o) => o.auteur === moi.id)
  const nbOperations = mesDimesMois.length + mesOffrMois.length

  const ops: Op[] = [
    ...mesDimesMois.map((d): Op => { const f = fidele(d.fideleId); return { cle: `d${d.id}`, date: d.date, heure: d.heure, type: 'Dîme', titre: f ? `${f.nom} ${f.prenom}` : 'Fidèle', sous: f ? `Carnet N° ${f.carnet}` : '', mode: d.mode, montant: d.montant, ini: f ? initiales(f.nom, f.prenom) : '?',
      imprimer: () => imprimerRecu({ numero: d.recu, titre: 'Reçu de dîme', montant: d.montant, date: d.date, lignes: [`Fidèle : ${f?.nom ?? ''} ${f?.prenom ?? ''}`, `Mode : ${d.mode}`] }) } }),
    ...mesOffrMois.map((o): Op => ({ cle: `o${o.id}`, date: o.date, heure: o.heure, type: 'Offrande', titre: o.seance, sous: 'Collecte générale', mode: '—', montant: o.montant, ini: 'OF',
      imprimer: () => imprimerRecu({ numero: o.recu, titre: "Reçu d'offrande", montant: o.montant, date: o.date, lignes: [`Séance : ${o.seance}`] }) })),
  ].sort((a, b) => (b.date + b.heure).localeCompare(a.date + a.heure)).slice(0, 6)

  return (
    <div className="cb-page">
      <div className="cb-head">
        <div><h1>Bienvenue cher collaborateur</h1><p className="cb-sub">Suivi des collectes et enregistrements de l'église</p></div>
        <div className="cb-btns">
          <BoutonAutorise autorise={can('dimes', 'ajouter')} onClick={() => aller('dimes')}>+ Enregistrer une dîme</BoutonAutorise>
          <BoutonAutorise autorise={can('offrandes', 'ajouter')} className="cb-btn clair" onClick={() => aller('offrandes')}>+ Enregistrer une offrande</BoutonAutorise>
        </div>
      </div>

      <div className="cb-top-grid">
        <div className="cb-card cb-row" style={{ marginBottom: 0, alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <b>PÉRIODE DE CONSULTATION COMPTABLE</b>
          <div className="cb-btns">
            <select value={m} onChange={(e) => setMois(`${annee}-${e.target.value}`)} aria-label="Mois">{MOIS.map((n, i) => <option key={n} value={String(i + 1).padStart(2, '0')}>{n}</option>)}</select>
            <select value={annee} onChange={(e) => setMois(`${e.target.value}-${m}`)} aria-label="Année">{[-2, -1, 0, 1].map((k) => String(Number(defaut.slice(0, 4)) + k)).map((a) => <option key={a}>{a}</option>)}</select>
            <button className="cb-ic" aria-label="Réinitialiser la période" title="Réinitialiser la période" onClick={() => setMois(defaut)}><RotateCcw size={16} aria-hidden="true" /></button>
          </div>
        </div>

        {(voitDimes || voitOffr || voitDepenses) && (
          <div className="card total-card bilan" style={{ marginBottom: 0 }}>
            <small>BILAN DU MOIS — {nomMois(mois).toUpperCase()} {annee}</small>
            <div className="bilan-ligne"><span>Entrées</span><span>{fcfa(entreesMois)}</span></div>
            <div className="bilan-ligne"><span>Dépenses</span><span>{voitDepenses ? fcfa(totalDepenses) : '🔒'}</span></div>
            <div className="bilan-ligne solde"><span>Solde</span><b className={soldeMois < 0 ? 'negatif' : ''}>{soldeMois < 0 ? '−' : ''}{fcfa(Math.abs(soldeMois))}</b></div>
          </div>
        )}
      </div>

      {!voitDimes && !voitOffr && !voitDepenses ? <AccesRefuse quoi="aux montants des dîmes, offrandes et dépenses" /> : <>

      <div className="cb-stats">
        {voitDimes ? <><div className="cb-card"><small>TOTAL DES DÎMES DU MOIS</small><b>{num(totalDimes)} <small>FCFA</small></b><small className="bleu">{precDimes ? `${sens(((totalDimes - precDimes) / precDimes) * 100)} vs mois précédent` : '—'}</small></div>
        <div className="cb-card"><small>DÎMES SAISIES</small><b>{dimesMois.length} <small>dîmes</small></b><small>{new Set(dimesMois.map((d) => d.fideleId)).size} fidèles contributeurs</small></div></>
          : <div className="cb-card cb-stat-verrou"><small>DÎMES</small><b>🔒</b><small>Accès non accordé</small></div>}
        {voitOffr ? <div className="cb-card"><small>TOTAL DES OFFRANDES DU MOIS</small><b>{num(totalOffr)} <small>FCFA</small></b><small>{totalOffr >= precOffr ? 'Conforme aux prévisions' : 'En dessous du mois précédent'}</small></div>
          : <div className="cb-card cb-stat-verrou"><small>OFFRANDES</small><b>🔒</b><small>Accès non accordé</small></div>}
        {voitDepenses ? <div className="cb-card"><small>DÉPENSES DU MOIS</small><b>{num(totalDepenses)} <small>FCFA</small></b><small>{depenses.length} dépense{depenses.length > 1 ? 's' : ''} ce mois</small></div>
          : <div className="cb-card cb-stat-verrou"><small>DÉPENSES</small><b>🔒</b><small>Accès non accordé</small></div>}
      </div>

      <div className="cb-card">
        <div className="cb-row"><div><h2>Évolution mensuelle comparée</h2><p className="cb-sub">Montants cumulés Dîmes vs Offrandes ordinaires ({nomMois(six[0])} - {nomMois(mois)} {annee})</p></div>
</div>
        <Courbe donnees={six.map((k, i) => ({ mois: nomMois(k), dimes: serieDimes[i], offrandes: serieOffr[i] }))} axe="mois"
          series={[{ cle: 'dimes', nom: 'Dîmes', couleur: BLEU }, { cle: 'offrandes', nom: 'Offrandes', couleur: AMBRE }]}
          description="Courbes comparées des dîmes et des offrandes sur six mois" />
        <div className="cb-pic cb-row"><span>{pic ? <>Pic mensuel atteint le <b>{dateCourte(pic.date)}</b> lors de {pic.seance} ({fcfa(pic.montant)})</> : 'Aucune offrande enregistrée ce mois'}</span>
          <b className="bleu" title={`Objectif : ${fcfa(OBJECTIF_TOTAL)}`}>Taux de recouvrement : {recouvrement.toFixed(1)}%</b></div>
      </div>

      <div className="cb-card nopad">
        <div className="cb-row cb-pad"><div><h2>Derniers enregistrements</h2><p className="cb-sub">Opérations de {nomMois(mois).toLowerCase()} {annee}</p></div><span className="cb-tag">● Registre vérifié</span></div>
        <div className="cb-scroll"><table>
          <thead><tr><th>Date &amp; heure</th><th>Type d'opération</th><th>Fidèle / source</th><th>Mode / réf.</th><th className="r">Montant</th><th>Action</th></tr></thead>
          <tbody>{ops.map((o) => (
            <tr key={o.cle}><td><b>{dateCourte(o.date)}</b><small>{o.heure.slice(0, 5)}</small></td>
              <td><span className={o.type === 'Dîme' ? 'cb-tag' : 'cb-tag rouge'}>{o.type}</span></td>
              <td><div className="cb-cell-user"><span className="cb-ini">{o.ini}</span><div><b>{o.titre}</b><small className="cb-sous">{o.sous}</small></div></div></td>
              <td>{o.mode}</td><td className="r"><b>{num(o.montant)}</b> FCFA</td>
              <td><button className="cb-ic" aria-label="Imprimer le reçu" title="Imprimer le reçu" onClick={o.imprimer}><Printer size={16} aria-hidden="true" /></button></td></tr>
          ))}
          {!ops.length && <tr><td colSpan={6} className="cb-vide">Aucun enregistrement pour cette période.</td></tr>}</tbody>
        </table></div>
        <div className="cb-row cb-pad"><small>Affichage de {ops.length} opérations récentes sur {nbOperations} pour la période</small>
          {voitDimes && <button className="cb-lien" onClick={() => aller('dimes')}>Voir tout l'historique comptable →</button>}</div>
      </div>
      </>}
    </div>
  )
}
