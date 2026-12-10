import { useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { addDime, can, cloturerSeance, modifierDime } from '../collabApi'
import { AccesRefuse, BoutonAutorise } from '../Acces'
import { telechargerCsv } from '../../lib/export'
import { fcfa } from '../../lib/config'
import { dernierDimanche, initiales, jourComplet, num } from '../util'
import type { Dime, FideleC, Mode } from '../types'
import { confirmer, saisir } from '../../lib/dialogue'
import { Pencil, Printer } from 'lucide-react'

interface Props { fideles: FideleC[]; dimes: Dime[]; clotures: string[]; recharger: () => Promise<void>; onglets: ReactNode }
const MODES: Mode[] = ['Espèces', 'Mobile Money', 'Virement bancaire'] // RM-13
const PALIERS = [500, 1000, 5000, 10000]

export default function SaisieDimes({ fideles, dimes, clotures, recharger, onglets }: Props) {
  const [date, setDate] = useState(dernierDimanche())
  const [editDate, setEditDate] = useState(false)
  const [q, setQ] = useState('')
  const [sel, setSel] = useState<FideleC | null>(null)
  const [montant, setMontant] = useState(0)
  const [mode, setMode] = useState<Mode>('Espèces')
  const [reference, setReference] = useState('')
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  const [tout, setTout] = useState(false)
  const rech = useRef<HTMLInputElement>(null)

  const cloturee = clotures.includes(date)
  const seance = useMemo(() => dimes.filter((d) => d.date === date).sort((a, b) => b.heure.localeCompare(a.heure)), [dimes, date])
  const total = seance.reduce((s, d) => s + d.montant, 0)
  const trouves = q && !sel ? fideles.filter((f) => `${f.nom} ${f.prenom} ${f.carnet}`.toLowerCase().includes(q.toLowerCase())).slice(0, 4) : []
  const affichees = tout ? seance : seance.slice(0, 4)
  const fidele = (id: string) => fideles.find((f) => f.id === id)

  const enregistrer = async () => {
    setMsg('')
    if (!sel) return setErr('Recherchez puis sélectionnez un fidèle.')
    if (montant <= 0) return setErr('Saisissez un montant supérieur à 0.')
    try {
      await addDime({ fideleId: sel.id, date, montant, mode, reference, culte: 'Dimanche culte' })
    } catch (e) { return setErr(e instanceof Error ? e.message : "L'enregistrement a échoué.") }
    await recharger()
    setMsg(`Dîme de ${fcfa(montant)} enregistrée pour ${sel.nom} ${sel.prenom} (carnet ${sel.carnet}).`)
    setErr(''); setSel(null); setQ(''); setMontant(0); setReference('')
    rech.current?.focus()
  }
  const modifier = async (d: Dime) => {
    const v = await saisir('Saisissez le nouveau montant de la dîme.', { titre: 'Corriger la dîme', libelle: 'Nouveau montant (FCFA)', valeur: String(d.montant), numerique: true, requis: true, confirmer: 'Continuer' })
    const n = Number((v ?? '').replace(/\D/g, ''))
    if (!n || n === d.montant) return
    const motif = (await saisir('Indiquez pourquoi le montant est corrigé. Ce motif est gardé dans le journal.', { titre: 'Motif de la correction', libelle: 'Motif (obligatoire)', valeur: 'Erreur de saisie', requis: true, confirmer: 'Enregistrer la correction' }))?.trim()
    if (!motif) return setErr('La correction a été abandonnée : le motif est obligatoire.')
    try { await modifierDime(d.id, n, motif) } catch (e) { return setErr(e instanceof Error ? e.message : 'La modification a échoué.') }
    await recharger()
    setErr(''); setMsg(`Montant modifié : ${fcfa(d.montant)} → ${fcfa(n)}.`)
  }
  const cloturer = async () => {
    if (!seance.length) return setErr('Aucune dîme enregistrée pour cette séance.')
    if (!(await confirmer(`Clôturer la caisse du ${jourComplet(date)} ? Total : ${fcfa(total)} (${seance.length} versements). Les saisies seront verrouillées.`, { titre: 'Clôturer la caisse', confirmer: 'Clôturer' }))) return
    await cloturerSeance(date)
    await recharger()
  }

  return (
    <div className="cb-page">
      <div className="cb-head">
        <h1>Enregistrement des dîmes</h1>
        {onglets}
      </div>

      <div className="cb-card cb-row">
        <div><h2>Date de collecte active : {jourComplet(date)}</h2><p className="cb-sub">Cette date est conservée automatiquement pour tous les fidèles saisis ci-dessous.</p>
          {editDate && <input type="date" value={date} onChange={(e) => { if (e.target.value) { setDate(e.target.value); setMsg(''); setErr(''); setTout(false) } }} aria-label="Date de collecte" />}</div>
        <button className="cb-btn clair" onClick={() => setEditDate(!editDate)}>Modifier la date de collecte</button>
      </div>

      {cloturee && <p className="cb-info" role="status">Caisse clôturée pour cette séance : les saisies sont verrouillées.</p>}
      {msg && <p className="cb-ok" role="status">{msg}</p>}
      {err && <p className="cb-err" role="alert">{err}</p>}

      {!cloturee && (can('dimes', 'ajouter') ? (
        <div className="cb-card cb-saisie">
          <div>
            <label className="cb-champ">Recherche du fidèle ou n° carnet
              <input ref={rech} value={q} placeholder="Nom, prénom ou carnet" onChange={(e) => { setQ(e.target.value); setSel(null); setErr('') }} /></label>
            {trouves.map((f) => <button key={f.id} className="cb-res" onClick={() => { setSel(f); setQ(`${f.nom} ${f.prenom}`) }}><b>{f.nom} {f.prenom}</b><small>Carnet N° {f.carnet}{f.statut ? ` • ${f.statut}` : ''}</small></button>)}
            {sel && <div className="cb-res fixe"><b>{sel.nom} {sel.prenom}</b><small>Carnet N° {sel.carnet}{sel.statut ? ` • ${sel.statut}` : ''}</small></div>}
          </div>
          <div>
            <label className="cb-champ">Montant de la dîme
              <span className="cb-montant"><input inputMode="numeric" value={montant ? num(montant) : ''} placeholder="0" onChange={(e) => setMontant(Number(e.target.value.replace(/\D/g, '')))} /><i>FCFA</i></span></label>
            <div className="cb-chips">Paliers : {PALIERS.map((p) => <button key={p} onClick={() => setMontant(montant + p)}>+ {num(p)}</button>)}</div>
            <div className="cb-chips" role="group" aria-label="Mode de paiement">{MODES.map((m) => <button key={m} className={mode === m ? 'on' : ''} onClick={() => setMode(m)}>{m}</button>)}</div>
            {mode !== 'Espèces' && <label className="cb-champ">Référence de la transaction (facultatif)
              <input value={reference} maxLength={100} autoComplete="off" placeholder={mode === 'Mobile Money' ? 'Ex : ID de la transaction MoMo' : 'Ex : référence du virement'} onChange={(e) => setReference(e.target.value)} /></label>}
          </div>
          <div className="cb-fin"><button className="cb-btn" onClick={() => void enregistrer()}>Enregistrer la dîme</button>
            <small>{sel ? `Attribution immédiate au carnet N° ${sel.carnet}` : 'Sélectionnez un fidèle'}</small></div>
        </div>
      ) : <AccesRefuse quoi="à l'enregistrement des dîmes" compact />)}

      {can('dimes') ? <div className="cb-card cb-fond">
        <div className="cb-row"><div><h2>Dîmes enregistrées pour la séance du {jourComplet(date)}</h2>
          <p className="cb-sub">Volume de la séance : {seance.length} fidèles enregistrés{seance[0] && <> • Dernier ajout à {seance[0].heure.slice(0, 5)}</>}</p></div>
          <div className="cb-icones"><button aria-label="Imprimer" title="Imprimer" onClick={() => window.print()}><Printer size={18} strokeWidth={2} aria-hidden="true" /></button>
            <button aria-label="Exporter en CSV" onClick={() => telechargerCsv(`dimes-${date}.csv`, [['Fidèle', 'Carnet', 'Mode', 'Référence', 'Heure', 'Montant (FCFA)'], ...seance.map((d) => [`${fidele(d.fideleId)?.nom ?? ''} ${fidele(d.fideleId)?.prenom ?? ''}`, fidele(d.fideleId)?.carnet ?? '', d.mode, d.reference ?? '', d.heure, d.montant])])}>⬇</button></div></div>
        <div className="cb-scroll">
          <table>
            <thead><tr><th>Fidèle</th><th>N° de carnet</th><th>Mode</th><th>Référence</th><th>Heure de saisie</th><th className="r">Montant</th><th>Action</th></tr></thead>
            <tbody>
              {affichees.map((d) => { const f = fidele(d.fideleId); return (
                <tr key={d.id}><td><span className="cb-ini">{f ? initiales(f.nom, f.prenom) : '?'}</span><b>{f?.nom} {f?.prenom}</b></td><td><code>N° {f?.carnet}</code></td>
                  <td>{d.mode}</td><td><code>{d.reference || '—'}</code></td><td>{d.heure}</td><td className="r"><b>{num(d.montant)}</b> FCFA</td>
                  <td>{!cloturee && <BoutonAutorise autorise={can('dimes', 'modifier')} className="cb-ic" label="Modifier le montant" onClick={() => void modifier(d)}><Pencil size={16} aria-hidden="true" /></BoutonAutorise>}</td></tr>) })}
              {!seance.length && <tr><td colSpan={7} className="cb-vide">Aucune dîme enregistrée pour cette séance.</td></tr>}
            </tbody>
          </table>
        </div>
        {seance.length > 4 && <button className="cb-lien centre" onClick={() => setTout(!tout)}>{tout ? 'Réduire la liste' : `+ ${seance.length - 4} autres dîmes validées plus tôt pour ce culte`}</button>}
        <div className="cb-row cb-total"><div><b>Total de la séance courante</b><p className="cb-sub">{seance.length} versements comptabilisés</p></div><div>TOTAL : <strong>{num(total)}</strong> FCFA</div></div>
      </div> : <AccesRefuse quoi="à la consultation des dîmes enregistrées" />}

      <div className="cb-card cb-row"><p className="cb-sub">La clôture définitive de la séance génère automatiquement le procès-verbal pour le Trésorier Général.</p>
        {!cloturee && <BoutonAutorise autorise={can('dimes', 'ajouter')} className="cb-btn clair" onClick={() => void cloturer()}>Vérifier et clôturer la caisse du culte</BoutonAutorise>}</div>
    </div>
  )
}
