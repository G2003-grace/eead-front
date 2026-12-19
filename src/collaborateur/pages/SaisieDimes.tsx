import { useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { addDime, can, cloturerSeance, collab, modifierDime, supprimerDimeC } from '../collabApi'
import { AccesRefuse, BoutonAutorise } from '../Acces'
import { telechargerCsv, telechargerPdfTableau } from '../../lib/export'
import { fcfa } from '../../lib/config'
import { dernierDimanche, initiales, jourComplet, num } from '../util'
import type { Dime, FideleC, Mode } from '../types'
import { confirmer, saisir } from '../../lib/dialogue'
import { Pencil, Printer, Trash2 } from 'lucide-react'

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
  const moi = collab()
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const [recapOuvert, setRecapOuvert] = useState(false)
  const [tout, setTout] = useState(false)
  const rech = useRef<HTMLInputElement>(null)
  const envoiRef = useRef(false)

  const cloturee = clotures.includes(date)
  const seance = useMemo(
    () => dimes.filter((d) => d.date === date && d.auteur === moi.id).sort((a, b) => b.heure.localeCompare(a.heure)),
    [dimes, date, moi.id],
  )
  const total = seance.reduce((s, d) => s + d.montant, 0)
  const trouves = q && !sel ? fideles.filter((f) => `${f.nom} ${f.prenom} ${f.carnet}`.toLowerCase().includes(q.toLowerCase())).slice(0, 4) : []
  const affichees = tout ? seance : seance.slice(0, 4)
  const fidele = (id: string) => fideles.find((f) => f.id === id)

  const enregistrer = async () => {
    if (envoiRef.current || envoi) return
    setMsg('')
    if (!sel) return setErr('Recherchez puis sélectionnez un fidèle.')
    if (montant <= 0) return setErr('Saisissez un montant supérieur à 0.')
    const existant = dimes.find((d) => d.date.slice(0, 10) === date && d.fideleId === sel.id)
    if (existant) {
      const modifierExistant = await confirmer(
        `Une dîme de ${fcfa(existant.montant)} (${existant.mode}) est déjà enregistrée pour ${sel.nom} ${sel.prenom} à la date du ${date}. Voulez-vous modifier cet enregistrement existant ? (Annuler pour refaire un nouvel enregistrement)`,
        { titre: 'Enregistrement déjà existant', confirmer: 'Modifier l\'existant' },
      )
      if (modifierExistant) {
        await modifier(existant)
        return
      }
    }
    envoiRef.current = true
    setEnvoi(true)
    try {
      await addDime({ fideleId: sel.id, date, montant, mode, reference, culte: 'Dimanche culte' })
    } catch (e) {
      envoiRef.current = false
      setEnvoi(false)
      return setErr(e instanceof Error ? e.message : "L'enregistrement a échoué.")
    }
    envoiRef.current = false
    setEnvoi(false)
    void recharger()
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
  const supprimer = async (d: Dime) => {
    const f = fidele(d.fideleId)
    if (!(await confirmer(`Êtes-vous sûr de vouloir supprimer la dîme de ${fcfa(d.montant)} pour ${f?.nom ?? ''} ${f?.prenom ?? ''} ?`, { titre: 'Supprimer la dîme', confirmer: 'Supprimer', danger: true }))) return
    try { await supprimerDimeC(d.id) } catch (e) { return setErr(e instanceof Error ? e.message : 'La suppression a échoué.') }
    await recharger()
    setErr(''); setMsg('Dîme supprimée.')
  }
  const cloturer = async () => {
    if (!seance.length) return setErr('Aucune dîme enregistrée pour cette séance.')
    setRecapOuvert(true)
  }
  const confirmerCloture = async () => {
    if (envoi) return
    setEnvoi(true)
    try {
      await cloturerSeance(date)
      await recharger()
      setRecapOuvert(false)
      setMsg('Séance vérifiée et clôturée avec succès.')
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'La clôture a échoué.')
    } finally {
      setEnvoi(false)
    }
  }
  const exporterRecapPdf = () => {
    void telechargerPdfTableau({
      nomFichier: `recap-dimes-${date}.pdf`,
      titreDocument: `Récapitulatif des dîmes — ${jourComplet(date)}`,
      resume: [`Saisi par : ${moi.prenom} ${moi.nom}`],
      entetes: ['Fidèle', 'N° carnet', 'Mode', 'Montant (FCFA)'],
      lignes: seance.map((d) => {
        const f = fidele(d.fideleId)
        return [`${f?.nom ?? ''} ${f?.prenom ?? ''}`.trim(), f?.carnet ?? '', d.mode, d.montant]
      }),
      pied: ['TOTAL', '', '', total],
      colonnesDroite: [3],
      colonnesGras: [0, 3],
    })
  }

  return (
    <div className="cb-page">
      <div className="cb-head">
        <h1>Enregistrement des dîmes</h1>
        {onglets}
      </div>

      <div className="cb-card cb-row no-print">
        <div><h2>Date de collecte active : {jourComplet(date)}</h2><p className="cb-sub">Cette date est conservée automatiquement pour tous les fidèles saisis ci-dessous.</p>
          {editDate && <input type="date" value={date} onChange={(e) => { if (e.target.value) { setDate(e.target.value); setMsg(''); setErr(''); setTout(false) } }} aria-label="Date de collecte" />}</div>
        <button className="cb-btn clair" onClick={() => setEditDate(!editDate)}>Modifier la date de collecte</button>
      </div>

      {cloturee && <p className="cb-info no-print" role="status">Caisse clôturée pour cette séance : les saisies sont verrouillées.</p>}
      {msg && <p className="cb-ok" role="status">{msg}</p>}
      {err && <p className="cb-err" role="alert">{err}</p>}

      {!cloturee && (can('dimes', 'ajouter') ? (
        <div className="cb-card cb-saisie no-print">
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
          <div className="cb-fin"><button className="cb-btn" disabled={envoi} onClick={() => void enregistrer()}>{envoi ? 'Enregistrement…' : 'Enregistrer la dîme'}</button>
            <small>{sel ? `Attribution immédiate au carnet N° ${sel.carnet}` : 'Sélectionnez un fidèle'}</small></div>
        </div>
      ) : <AccesRefuse quoi="à l'enregistrement des dîmes" compact />)}

      {can('dimes') ? <div className="cb-card cb-fond">
        <div className="cb-row"><div><h2>Enregistrement du {jourComplet(date)}</h2>
          <p className="cb-sub no-print">Volume de la séance : {seance.length} fidèles enregistrés{seance[0] && <> • Dernier ajout à {seance[0].heure.slice(0, 5)}</>}</p></div>
          <div className="cb-icones"><button aria-label="Imprimer" title="Imprimer" onClick={() => window.print()}><Printer size={18} strokeWidth={2} aria-hidden="true" /></button>
            <button aria-label="Exporter en CSV" onClick={() => telechargerCsv(`dimes-${date}.csv`, [['Fidèle', 'Carnet', 'Mode', 'Référence', 'Heure', 'Montant (FCFA)'], ...seance.map((d) => [`${fidele(d.fideleId)?.nom ?? ''} ${fidele(d.fideleId)?.prenom ?? ''}`, fidele(d.fideleId)?.carnet ?? '', d.mode, d.reference ?? '', d.heure, d.montant])])}>⬇</button></div></div>
        <div className="cb-scroll">
          <table>
            <thead><tr><th>Fidèle</th><th>N° de carnet</th><th>Mode</th><th>Référence</th><th className="no-print">Heure de saisie</th><th className="r">Montant</th><th className="no-print">Action</th></tr></thead>
            <tbody>
              {affichees.map((d) => { const f = fidele(d.fideleId); return (
                <tr key={d.id}><td><span className="cb-ini">{f ? initiales(f.nom, f.prenom) : '?'}</span><b>{f?.nom} {f?.prenom}</b></td><td><code>N° {f?.carnet}</code></td>
                  <td>{d.mode}</td><td><code>{d.reference || '—'}</code></td><td className="no-print">{d.heure}</td><td className="r"><b>{num(d.montant)}</b> FCFA</td>
                  <td className="no-print"><BoutonAutorise autorise={can('dimes', 'modifier')} className="cb-ic" label="Modifier le montant" onClick={() => void modifier(d)}><Pencil size={16} aria-hidden="true" /></BoutonAutorise>{can('dimes', 'supprimer') && <button className="cb-ic" aria-label="Supprimer" title="Supprimer" onClick={() => void supprimer(d)}><Trash2 size={16} aria-hidden="true" /></button>}</td></tr>) })}
              {!seance.length && <tr><td colSpan={7} className="cb-vide">Aucune dîme enregistrée pour cette séance.</td></tr>}
            </tbody>
          </table>
        </div>
        {seance.length > 4 && <button className="cb-lien centre" onClick={() => setTout(!tout)}>{tout ? 'Réduire la liste' : `+ ${seance.length - 4} autres dîmes validées plus tôt pour ce culte`}</button>}
        <div className="cb-row cb-total"><div><b>Total de la séance courante</b><p className="cb-sub">{seance.length} versements comptabilisés</p></div><div>TOTAL : <strong>{num(total)}</strong> FCFA</div></div>
        <div className="print-signatures">
          <div><b>Le Pasteur</b><br /><small>Signature et cachet</small></div>
          <div style={{ textAlign: 'right' }}><b>Le Collaborateur</b><br /><small>{moi.prenom} {moi.nom} — Signature</small></div>
        </div>
      </div> : <AccesRefuse quoi="à la consultation des dîmes enregistrées" />}

      <div className="cb-card cb-row no-print"><p className="cb-sub">La clôture définitive de la séance génère automatiquement le procès-verbal pour le Trésorier Général.</p>
        {!cloturee && <BoutonAutorise autorise={can('dimes', 'ajouter')} className="cb-btn clair" onClick={() => void cloturer()}>Vérifier et valider</BoutonAutorise>}</div>

      {recapOuvert && (
        <div className="cb-overlay" onClick={() => !envoi && setRecapOuvert(false)}>
          <div className="cb-modal" role="dialog" aria-modal="true" aria-label="Récapitulatif de saisie" style={{ width: 'min(680px, 94vw)', maxWidth: '100%', boxSizing: 'border-box', maxHeight: '88vh', overflowY: 'auto' }} onClick={(e) => e.stopPropagation()}>
            <h2>Récapitulatif de vos saisies — {jourComplet(date)}</h2>
            <p className="cb-sub">{seance.length} enregistrement(s) • Total : <b>{fcfa(total)}</b></p>
            <div className="cb-scroll" style={{ maxHeight: '50vh', margin: '12px 0' }}>
              <table>
                <thead><tr><th>Fidèle</th><th>Carnet</th><th>Mode</th><th>Heure</th><th className="r">Montant</th></tr></thead>
                <tbody>
                  {seance.map((d) => {
                    const f = fidele(d.fideleId)
                    return (
                      <tr key={d.id}>
                        <td><b>{f?.nom} {f?.prenom}</b></td>
                        <td><code>N° {f?.carnet}</code></td>
                        <td>{d.mode}</td>
                        <td>{d.heure.slice(0, 5)}</td>
                        <td className="r"><b>{num(d.montant)}</b> FCFA</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            <div className="cb-row" style={{ flexWrap: 'wrap', gap: 8 }}>
              <div className="cb-btns" style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                <button type="button" className="cb-btn clair" onClick={() => telechargerCsv(`recap-dimes-${date}.csv`, [['Fidèle', 'Carnet', 'Mode', 'Heure', 'Montant (FCFA)'], ...seance.map((d) => [`${fidele(d.fideleId)?.nom ?? ''} ${fidele(d.fideleId)?.prenom ?? ''}`, fidele(d.fideleId)?.carnet ?? '', d.mode, d.heure.slice(0, 5), d.montant]), ['TOTAL', '', '', '', total]])}>Exporter Excel</button>
                <button type="button" className="cb-btn clair" onClick={exporterRecapPdf}>Exporter PDF</button>
                <button type="button" className="cb-btn clair" onClick={() => window.print()}>Imprimer</button>
              </div>
              <div className="cb-btns" style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                <button type="button" className="cb-btn clair" disabled={envoi} onClick={() => setRecapOuvert(false)}>Fermer</button>
                <button type="button" className="cb-btn" disabled={envoi} onClick={() => void confirmerCloture()}>{envoi ? 'Validation…' : 'Valider'}</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
