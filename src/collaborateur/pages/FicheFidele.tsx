import { useMemo, useRef, useState } from 'react'
import { addDime, can, modifierDime, SEANCES } from '../collabApi'
import { fcfa } from '../../lib/config'
import { confirmer, saisir } from '../../lib/dialogue'
import { AccesRefuse, BoutonAutorise } from '../Acces'

import { dateCourte, dernierDimanche, imprimerRecu, initiales, MOIS, num, ouvrirFenetreRecu } from '../util'
import type { Dime, FideleC, Mode } from '../types'
import { Check, ReceiptText, Zap } from 'lucide-react'

interface Props { id: string; fideles: FideleC[]; dimes: Dime[]; clotures: string[]; recharger: () => Promise<void>; retour: () => void }
// RM-13 : espèces, Mobile Money, virement bancaire
const CANAUX: { label: string; mode: Mode }[] = [{ label: 'MoMo', mode: 'Mobile Money' }, { label: 'Espèces', mode: 'Espèces' }, { label: 'Virement', mode: 'Virement bancaire' }]
const SUGGESTIONS = [25000, 50000, 100000]

export default function FicheFidele({ id, fideles, dimes, clotures, recharger, retour }: Props) {
  const [courant] = useState(() => String(new Date().getFullYear()))
  const [date, setDate] = useState(dernierDimanche())
  const [annee, setAnnee] = useState(courant)
  const [mois, setMois] = useState('')
  const [qr, setQr] = useState('')
  const [montant, setMontant] = useState(50000)
  const [mode, setMode] = useState<Mode>('Mobile Money')
  const [reference, setReference] = useState('')
  const [culte, setCulte] = useState(SEANCES[0])
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const saisie = useRef<HTMLInputElement>(null)

  const f = fideles.find((x) => x.id === id)
  const siennes = useMemo(() => dimes.filter((d) => d.fideleId === id).sort((a, b) => (b.date + b.heure).localeCompare(a.date + a.heure)), [dimes, id])
  if (!f) return <div className="cb-page"><button className="cb-lien" onClick={retour}>← Retour à la liste des fidèles</button><p>Fidèle introuvable.</p></div>

  const annees = [...new Set([courant, ...siennes.map((d) => d.date.slice(0, 4))])].sort().reverse()
  const delAnnee = siennes.filter((d) => d.date.slice(0, 4) === annee)
  const nbCultes = new Set(delAnnee.map((d) => d.date)).size
  const lignes = delAnnee.filter((d) => (!mois || d.date.slice(5, 7) === mois) && `${d.recu} ${d.culte} ${d.date} ${d.reference ?? ''}`.toLowerCase().includes(qr.toLowerCase()))
  const cumul = delAnnee.reduce((s, d) => s + d.montant, 0)
  const dernier = siennes[0]
  const depuis = `${MOIS[Number(f.membreDepuis.slice(5, 7)) - 1] ?? ''} ${f.membreDepuis.slice(0, 4)}`

  const recu = (d: Dime, fenetre?: Window | null) => imprimerRecu({ numero: d.recu, titre: 'Reçu de dîme', montant: d.montant, date: d.date,
    lignes: [`Fidèle : ${f.nom} ${f.prenom}`, `Carnet : ${f.carnet}`, `Culte : ${d.culte}`, `Mode : ${d.mode}`, ...(d.reference ? [`Référence : ${d.reference}`] : [])] }, fenetre)
  const cloturee = clotures.includes(date)
  const valider = async () => {
    if (envoi) return
    setMsg('')
    if (montant <= 0) return setErr('Saisissez un montant supérieur à 0.')
    if (cloturee) return setErr('La caisse de cette séance est clôturée : choisissez une autre date de collecte.')
    const existant = siennes.find((d) => d.date === date)
    if (existant) {
      const veutModifier = await confirmer(
        `Une dîme de ${fcfa(existant.montant)} (${existant.mode}, saisie à ${existant.heure.slice(0, 5)}) existe déjà pour ${f.nom} ${f.prenom} le ${dateCourte(date)}.\n\nVoulez-vous modifier cet enregistrement ?`,
        { titre: 'Enregistrement déjà existant', confirmer: 'Modifier l’existant' },
      )
      if (veutModifier) {
        const v = await saisir('Saisissez le nouveau montant de la dîme.', { titre: 'Corriger la dîme', libelle: 'Nouveau montant (FCFA)', valeur: String(existant.montant), numerique: true, requis: true, confirmer: 'Modifier' })
        const n = Number((v ?? '').replace(/\D/g, ''))
        if (!n || n === existant.montant) return
        setEnvoi(true)
        try {
          await modifierDime(existant.id, n)
          await recharger()
          setErr(''); setMsg(`Montant modifié : ${fcfa(existant.montant)} → ${fcfa(n)}.`)
        } catch (e) {
          setErr(e instanceof Error ? e.message : 'La modification a échoué.')
        } finally {
          setEnvoi(false)
        }
        return
      }
    }
    setEnvoi(true)
    const fenetre = ouvrirFenetreRecu() // ouverte avant l'attente pour ne pas être bloquée
    try {
      const d = await addDime({ fideleId: id, date, montant, mode, reference, culte })
      await recharger()
      setErr(''); setMsg(`Dîme de ${fcfa(montant)} enregistrée (reçu ${d.recu}).`); setReference('')
      recu(d, fenetre)
    } catch (e) {
      fenetre?.close()
      setErr(e instanceof Error ? e.message : "L'enregistrement a échoué.")
    } finally {
      setEnvoi(false)
    }
  }

  return (
    <div className="cb-page">
      <div className="cb-head"><button className="cb-lien" onClick={retour}>← Retour à la liste des fidèles</button>
        <div className="cb-btns"><button className="cb-btn clair" disabled title="Modification à venir">Modifier les informations</button>
          <BoutonAutorise autorise={can('dimes', 'ajouter')} onClick={() => saisie.current?.focus()}>Enregistrer une dîme</BoutonAutorise></div></div>

      <div className="cb-card cb-fiche">
        <span className="cb-ini grand">{initiales(f.nom, f.prenom)}</span>
        <div><h1>{f.nom.toUpperCase()} {f.prenom}</h1>
          <p className="cb-sub">Membre {f.baptise ? 'baptisé ' : ''}depuis : <b>{depuis}</b> &nbsp;<span className="cb-tag">Carnet N° {f.carnet}</span></p>
          <p className="cb-sub">Téléphone : <b>{f.telephone}</b>{f.quartier && <> &nbsp; Quartier : <b>{f.quartier}</b></>}</p></div>
        {can('dimes') && <><div className="cb-mini"><small>Cumul {annee}</small><b>{num(cumul)}</b><small>FCFA</small></div>
        <div className="cb-mini"><small>Dernier versement</small><b className="moy">{dernier ? dateCourte(dernier.date) : '—'}</b><small>{dernier ? `${num(dernier.montant)} FCFA` : ''}</small></div></>}
      </div>

      <div className="cb-cols">
        {can('dimes') ? <div>
          <div className="cb-card">
            <h2>Carnet des versements de dîmes</h2>
            <div className="cb-tools">
              <label className="cb-champ">Exercice annuel<select value={annee} onChange={(e) => { setAnnee(e.target.value); setMois('') }}>{annees.map((a) => <option key={a} value={a}>{a === courant ? `Année ${a} (en cours)` : `Année ${a}`}</option>)}</select></label>
              <label className="cb-champ">Période / mois<select value={mois} onChange={(e) => setMois(e.target.value)}><option value="">Tous les mois ({nbCultes} cultes)</option>{MOIS.map((m, i) => <option key={m} value={String(i + 1).padStart(2, '0')}>{m}</option>)}</select></label>
              <label className="cb-champ">Recherche de reçu<input value={qr} placeholder="N° reçu, culte, référence…" onChange={(e) => setQr(e.target.value)} /></label>
            </div>
            <div className="cb-scroll haut"><table>
              <thead><tr><th>Date du culte</th><th>Culte / événement</th><th>Mode</th><th>Référence</th><th className="r">Montant</th><th>Action</th></tr></thead>
              <tbody>{lignes.map((d) => <tr key={d.id}><td>{dateCourte(d.date)}</td><td>{d.culte}</td><td>{d.mode}</td><td><code>{d.reference || '—'}</code></td><td className="r"><b>{num(d.montant)} FCFA</b></td>
                <td><button className="cb-ic" aria-label={`Imprimer le reçu ${d.recu}`} title={d.recu} onClick={() => recu(d)}><ReceiptText size={16} aria-hidden="true" /></button></td></tr>)}
                {!lignes.length && <tr><td colSpan={6} className="cb-vide">Aucun versement pour ces critères.</td></tr>}</tbody></table></div>
          </div>
          <div className="cb-card cb-row cb-total"><span>Total versé sur l'exercice sélectionné ({annee}) :</span><div><strong>{num(cumul)}</strong> FCFA</div></div>
        </div> : <AccesRefuse quoi="aux dîmes de ce fidèle" />}

        <div>
          {can('dimes', 'ajouter') ? (
            <div className="cb-card">
              <h2 className="avec-icone"><Zap size={20} aria-hidden="true" />Saisie rapide de dîme</h2>
              <p className="cb-sub">Enregistrement immédiat pour le carnet <b>{f.carnet}</b> - {f.prenom} {f.nom}.</p>
              <label className="cb-champ">Montant de la dîme
                <span className="cb-montant"><input ref={saisie} inputMode="numeric" value={montant ? num(montant) : ''} onChange={(e) => setMontant(Number(e.target.value.replace(/\D/g, '')))} /><i>FCFA</i></span></label>
              <div className="cb-chips">Suggestions habituelles{SUGGESTIONS.map((s) => <button key={s} className={montant === s ? 'on' : ''} onClick={() => setMontant(s)}>{num(s)}</button>)}</div>
              <div className="cb-chips" role="group" aria-label="Canal de réception">Canal de réception{CANAUX.map((c) => <button key={c.label} className={mode === c.mode ? 'on' : ''} onClick={() => setMode(c.mode)}>{c.label}</button>)}</div>
              {mode !== 'Espèces' && <label className="cb-champ">Référence de la transaction (facultatif)
                <input value={reference} maxLength={100} autoComplete="off" placeholder={mode === 'Mobile Money' ? 'Ex : ID de la transaction MoMo' : 'Ex : référence du virement'} onChange={(e) => setReference(e.target.value)} /></label>}
              <label className="cb-champ">Date de collecte<input type="date" value={date} onChange={(e) => { if (e.target.value) { setDate(e.target.value); setErr('') } }} /></label>
              {cloturee && <p className="cb-info" role="status">Caisse clôturée pour cette date : saisie impossible.</p>}
              <label className="cb-champ">Culte de rattachement<select value={culte} onChange={(e) => setCulte(e.target.value)}>{SEANCES.map((s) => <option key={s}>{s}</option>)}</select></label>
              {msg && <p className="cb-ok" role="status">{msg}</p>}{err && <p className="cb-err" role="alert">{err}</p>}
              <button className="cb-btn plein" disabled={cloturee || envoi} onClick={() => void valider()}><Check size={18} aria-hidden="true" /> {envoi ? 'Enregistrement…' : 'Valider et imprimer le reçu'}</button>
            </div>
          ) : <AccesRefuse quoi="à l'enregistrement des dîmes" compact />}
          {f.notePastorale && (
            <div className="cb-card"><h2>Suivi pastoral &amp; engagement</h2><p className="cb-sub">{f.notePastorale}</p>
              {f.visitePastorale && <div className="cb-row sep"><small>Dernière visite pastorale</small><b>{dateCourte(f.visitePastorale)}</b></div>}</div>
          )}
        </div>
      </div>
    </div>
  )
}
