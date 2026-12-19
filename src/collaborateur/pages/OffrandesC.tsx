import { useMemo, useRef, useState } from 'react'
import { addOffrande, can, modifierOffrande, supprimerOffrandeC } from '../collabApi'
import { telechargerCsv, telechargerPdfTableau } from '../../lib/export'
import { CATEGORIES_OFFRANDES, OFFRANDE_AUTRE, OFFRANDE_SUPPLEMENTAIRE, fcfa } from '../../lib/config'
import { dateCourte, dernierDimanche, imprimerRecu, MOIS, num } from '../util'
import Pager from '../../components/Pager'
import { AccesRefuse, BoutonAutorise } from '../Acces'

import { moisCourant, moisPrecedent, nomMois as libelleMois } from '../registresApi'
import type { OffrandeC } from '../types'
import { confirmer, saisir } from '../../lib/dialogue'
import { Pencil, Printer, Trash2 } from 'lucide-react'

interface Props { offrandes: OffrandeC[]; recharger: () => Promise<void> }
const PAGE = 20
const RACCOURCIS = [10000, 25000, 50000]

export default function OffrandesC({ offrandes, recharger }: Props) {
  const [mois, setMois] = useState(moisCourant)
  const [date, setDate] = useState(dernierDimanche())
  const [conservee, setConservee] = useState(false)
  const [categorie, setCategorie] = useState<string>(CATEGORIES_OFFRANDES[0])
  const [autreCategorie, setAutreCategorie] = useState('')
  const [precision, setPrecision] = useState('')
  const [montant, setMontant] = useState(0)
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const [page, setPage] = useState(1)
  const champ = useRef<HTMLInputElement>(null)
  const voit = can('offrandes')

  const estSupplementaire = categorie === OFFRANDE_SUPPLEMENTAIRE
  const estAutre = categorie === OFFRANDE_AUTRE

  const [annee, m] = mois.split('-')
  const liste = useMemo(() => offrandes.filter((o) => o.date.startsWith(mois)).sort((a, b) => (b.date + b.heure).localeCompare(a.date + a.heure)), [offrandes, mois])
  const total = liste.reduce((s, o) => s + o.montant, 0)
  const moisPrec = moisPrecedent(mois)
  const prec = offrandes.filter((o) => o.date.startsWith(moisPrec)).reduce((s, o) => s + o.montant, 0)
  const derniere = liste[0]
  const pages = Math.max(1, Math.ceil(liste.length / PAGE))
  const vue = liste.slice((page - 1) * PAGE, page * PAGE)
  const nomMois = MOIS[Number(m) - 1]

  const enregistrer = async () => {
    if (envoi) return
    if (!date) return setErr('Choisissez la date de collecte.')
    if (estAutre && !autreCategorie.trim()) return setErr('Veuillez préciser la catégorie d’offrande.')
    if (estSupplementaire && !precision.trim()) return setErr("Veuillez préciser la nature de l'offrande supplémentaire.")
    if (montant <= 0) return setErr('Saisissez un montant supérieur à 0.')
    const catFinale = estAutre ? autreCategorie.trim() : categorie
    const seanceFinale = precision.trim() || undefined
    const existant = offrandes.find((o) => o.date === date && (o.categorie || o.seance) === catFinale)
    if (existant) {
      const veutModifier = await confirmer(
        `Une offrande « ${catFinale} » de ${fcfa(existant.montant)} (saisie à ${existant.heure}) existe déjà pour le ${dateCourte(date)}.\n\nVoulez-vous modifier cet enregistrement ?`,
        { titre: 'Enregistrement déjà existant', confirmer: 'Modifier l’existant' },
      )
      if (veutModifier) {
        await modifier(existant)
        return
      }
    }
    setEnvoi(true)
    try { await addOffrande({ date, categorie: catFinale, seance: seanceFinale, montant }) } catch (e) { setEnvoi(false); return setErr(e instanceof Error ? e.message : "L'enregistrement a échoué.") }
    await recharger()
    setEnvoi(false)
    setMois(date.slice(0, 7)); setPage(1); setConservee(true); setErr('')
    setMsg(`Offrande de ${fcfa(montant)} enregistrée avec succès.`)
    setMontant(0)
    setPrecision('')
    setAutreCategorie('')
    champ.current?.focus()
  }
  const modifier = async (o: OffrandeC) => {
    const lib = o.categorie || o.seance
    const v = await saisir(`Offrande du ${o.date} (${lib}). Saisissez le nouveau montant.`, { titre: "Corriger l'offrande", libelle: 'Nouveau montant (FCFA)', valeur: String(o.montant), numerique: true, requis: true, confirmer: 'Modifier' })
    const n = Number((v ?? '').replace(/\D/g, ''))
    if (!n || n === o.montant) return
    try { await modifierOffrande(o.id, n) } catch (e) { return setErr(e instanceof Error ? e.message : 'La modification a échoué.') }
    await recharger()
    setErr(''); setMsg(`Montant modifié : ${fcfa(o.montant)} → ${fcfa(n)}.`)
  }
  const supprimer = async (o: OffrandeC) => {
    const lib = o.categorie || o.seance
    if (!(await confirmer(`Êtes-vous sûr de vouloir supprimer l'offrande « ${lib} » de ${fcfa(o.montant)} ?`, { titre: "Supprimer l'offrande", confirmer: 'Supprimer', danger: true }))) return
    try { await supprimerOffrandeC(o.id) } catch (e) { return setErr(e instanceof Error ? e.message : 'La suppression a échoué.') }
    await recharger()
    setErr(''); setMsg('Offrande supprimée.')
  }
  const recu = (o: OffrandeC) => {
    const cat = o.categorie || o.seance
    const lignes = [`Catégorie : ${cat}`]
    if (o.seance && o.seance !== cat) lignes.push(`Précision : ${o.seance}`)
    lignes.push(`Heure : ${o.heure}`)
    return imprimerRecu({ numero: o.recu, titre: "Reçu d'offrande", montant: o.montant, date: o.date, lignes })
  }

  return (
    <div className="cb-page">
      <div className="cb-head">
        <div><h1>Offrandes</h1><p className="cb-sub">Enregistrement des collectes d'offrandes ordinaires et cultes</p></div>
        <div className="cb-btns"><input type="month" value={mois} onChange={(e) => { if (e.target.value) { setMois(e.target.value); setPage(1) } }} aria-label="Mois affiché" />
          <BoutonAutorise autorise={can('offrandes', 'ajouter')} onClick={() => champ.current?.focus()}>+ Enregistrer une offrande</BoutonAutorise></div>
      </div>

      {voit && <div className="cb-stats three">
        <div className="cb-card"><small>TOTAL DES OFFRANDES DU MOIS</small><b>{fcfa(total)}</b>{prec ? <small className="bleu">{total >= prec ? '+' : ''}{(((total - prec) / prec) * 100).toFixed(1)}% vs {libelleMois(moisPrec)}</small> : <small>—</small>}</div>
        <div className="cb-card"><small>NOMBRE DE COLLECTES</small><b>{liste.length} séances</b><small>Moyenne : ~{num(liste.length ? Math.round(total / liste.length) : 0)} FCFA / séance</small></div>
        <div className="cb-card"><small>DERNIÈRE OFFRANDE SAISIE</small><b>{derniere ? fcfa(derniere.montant) : '—'}</b><small>{derniere ? dateCourte(derniere.date) : ''}</small></div>
      </div>}

      <div className="cb-cols offr">
        {can('offrandes', 'ajouter') ? (
          <div className="cb-card">
            {msg && <p className="cb-ok row" role="status">{msg}<button aria-label="Fermer" onClick={() => setMsg('')}>×</button></p>}
            {err && <p className="cb-err" role="alert">{err}</p>}
            <label className="cb-champ">Date de collecte {conservee && <small className="bleu">Date conservée</small>}<input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
            <label className="cb-champ">Catégorie d'offrande<select value={categorie} onChange={(e) => { setCategorie(e.target.value); setErr('') }}>{CATEGORIES_OFFRANDES.map((c) => <option key={c} value={c}>{c}</option>)}</select></label>
            {estAutre && (
              <label className="cb-champ">Préciser la catégorie *<input maxLength={60} placeholder="Ex : Journée des femmes, Convention…" value={autreCategorie} onChange={(e) => { setAutreCategorie(e.target.value); setErr('') }} /></label>
            )}
            {estSupplementaire && (
              <label className="cb-champ">Préciser l'offrande supplémentaire *<input maxLength={60} placeholder="Ex : Travaux du temple, soutien mission…" value={precision} onChange={(e) => { setPrecision(e.target.value); setErr('') }} /></label>
            )}
            <label className="cb-champ">Montant de l'offrande (FCFA)<span className="cb-montant"><input ref={champ} inputMode="numeric" placeholder="Ex : 50000" value={montant ? num(montant) : ''} onChange={(e) => setMontant(Number(e.target.value.replace(/\D/g, '')))} /><i>FCFA</i></span></label>
            <div className="cb-chips">Raccourcis :{RACCOURCIS.map((r) => <button key={r} onClick={() => setMontant(r)}>{num(r)}</button>)}</div>
            <p className="cb-info">La date de collecte est conservée automatiquement pour les saisies consécutives afin d'accélérer l'encaissement.</p>
            <div className="cb-row"><button className="cb-lien" disabled={envoi} onClick={() => { setMontant(0); setPrecision(''); setAutreCategorie(''); setErr(''); setMsg('') }}>Annuler</button><button className="cb-btn" disabled={envoi} onClick={() => void enregistrer()}>{envoi ? 'Enregistrement…' : "Enregistrer l'offrande"}</button></div>
          </div>
        ) : <AccesRefuse quoi="à l'enregistrement des offrandes" compact />}
        {voit ? <div>
          <div className="cb-card cb-row"><div><h2>Offrandes du mois ({nomMois} {annee})</h2><p className="cb-sub">Registres certifiés par la trésorerie paroissiale</p></div>
            <div className="cb-mini"><small>TOTAL DE LA PÉRIODE</small><b>{num(total)}</b><small>FCFA</small></div></div>
          <div className="cb-card nopad">
            <div className="cb-scroll"><table>
              <thead><tr><th>Date &amp; heure</th><th>Catégorie</th><th>Mode</th><th>Référence</th><th className="r">Montant en FCFA</th><th>Actions</th></tr></thead>
              <tbody>{vue.map((o) => {
                const cat = o.categorie || o.seance
                return (
                  <tr key={o.id}><td><b>{dateCourte(o.date)}</b><small>à {o.heure}</small></td><td><span className="cb-tag">{cat}</span>{o.seance && o.seance !== cat && <small>{o.seance}</small>}</td><td>{o.mode ?? 'Espèces'}</td><td><code>{o.reference || '—'}</code></td><td className="r"><b className="bleu">{num(o.montant)}</b> FCFA</td>
                    <td><button className="cb-ic" aria-label="Imprimer le reçu" title="Imprimer le reçu" onClick={() => recu(o)}><Printer size={16} aria-hidden="true" /></button><BoutonAutorise autorise={can('offrandes', 'modifier')} className="cb-ic" label="Modifier le montant" onClick={() => void modifier(o)}><Pencil size={16} aria-hidden="true" /></BoutonAutorise>{can('offrandes', 'supprimer') && <button className="cb-ic" aria-label="Supprimer" title="Supprimer" onClick={() => void supprimer(o)}><Trash2 size={16} aria-hidden="true" /></button>}</td></tr>
                )
              })}
                {!vue.length && <tr><td colSpan={6} className="cb-vide">Aucune offrande pour ce mois.</td></tr>}</tbody></table></div>
            <Pager page={page} pages={pages} onPage={setPage} texte={`Affichage de ${liste.length ? (page - 1) * PAGE + 1 : 0} à ${Math.min(page * PAGE, liste.length)} sur ${liste.length} enregistrements`} />
          </div>
          <div className="cb-card cb-row"><div><b>Validation du livre de caisse</b><p className="cb-sub">Les collectes sont consolidées et transmises en temps réel au Conseil des Diacres.</p></div>
            <button className="cb-btn clair" onClick={() => telechargerCsv(`offrandes-${mois}.csv`, [['Date', 'Heure', 'Catégorie', 'Précision / Séance', 'Mode', 'Référence', 'Montant (FCFA)', 'Reçu'], ...liste.map((o) => [o.date, o.heure, o.categorie || o.seance, o.seance !== (o.categorie || o.seance) ? o.seance : '', o.mode ?? '', o.reference ?? '', o.montant, o.recu])])}>Exporter CSV</button>
            <button className="cb-btn clair" onClick={() => telechargerPdfTableau({
              nomFichier: `offrandes-${mois}.pdf`,
              titreDocument: `Offrandes — ${mois}`,
              resume: [`Enregistrements : ${liste.length}`, `Total : ${fcfa(liste.reduce((s, o) => s + o.montant, 0))}`],
              entetes: ['Date', 'Catégorie', 'Séance', 'Mode', 'Montant (FCFA)'],
              lignes: liste.map((o) => [o.date, o.categorie || o.seance, o.seance, o.mode ?? '—', o.montant]),
              pied: ['TOTAL', '', '', '', liste.reduce((s, o) => s + o.montant, 0)],
              colonnesDroite: [4],
              colonnesGras: [1, 4],
            })}>Exporter PDF</button></div>
        </div> : <AccesRefuse quoi="à la consultation des offrandes" />}
      </div>
    </div>
  )
}
