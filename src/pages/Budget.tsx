import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Trash2 } from 'lucide-react'
import { deleteBudget, getBudgets, saveBudget } from '../lib/api'
import { aujourdhui, fcfa } from '../lib/config'
import { confirmer, notifier } from '../lib/dialogue'
import type { Budget as BudgetType } from '../lib/types'
import Chargement from '../components/Chargement'

const CATEGORIES_BUDGET = [
  'SOUTIEN PASTEUR',
  'CARBURANT',
  'LOYER',
  'FOSPA',
  'CNSS',
  'SOINS MEDICAUX',
  'TELEPHONES',
  'DEPLACEMENTS',
  'ELECTRICITE ET EAUX',
  'ENTRETIEN MOYEN ROULANT',
  'BUREAUTIQUE',
  'SOUTIEN AUX FIDELES EPLORES',
  'ASSISTANCE SOCIALES',
  'SEMINAIRES ET CONFERENCES',
  'ENTRETIEN DU TEMPLE',
  'SOUTIEN ELEVES PASTEURS',
  'RECEPTION DIVERSES',
  'SAINTE SCENE',
  'EMPHASE SPIRITUELLE',
  'Subvention aux Pasteurs',
  'ECOLE DE DIMANCHE',
  'DONS AUX PREDICATEURS',
  'CONSTRUCTION DU TEMPLE',
  'EPARGNE',
  '15% ECOLE DE DIMANCHE',
  '20% DIMES ET OFFRANDE',
  'EVANGELISATION',
  'DNAM',
  'MATERIELS ET MOBILIERS DU TEMPLE',
  'MARIAGES',
  'SOUTIEN AUX ANNEXES',
  'RECONNAISSANCE PASTORALE',
  'CHORALES',
  'ACHAT PARCELLE',
  'GROUPE ELECTROGENE',
  'FOND DE CAISSE',
  'GARDIENNAGE',
  'AUTRES DEPENSES',
]

export default function Budget({ peutAjouter = true, peutSupprimer = true }: { peutAjouter?: boolean; peutSupprimer?: boolean }) {
  const anneeCourante = Number(aujourdhui().slice(0, 4))
  const [annee, setAnnee] = useState(anneeCourante)
  const [liste, setListe] = useState<BudgetType[] | null>(null)
  const [categorie, setCategorie] = useState('')
  const [montant, setMontant] = useState('')
  const [note, setNote] = useState('')
  const [envoi, setEnvoi] = useState(false)

  const charger = useCallback(() => {
    void getBudgets(annee).then(setListe).catch(() => setListe([]))
  }, [annee])

  useEffect(() => { charger() }, [charger])

  const enregistrer = async (e: FormEvent) => {
    e.preventDefault()
    if (envoi) return
    const cat = categorie.trim()
    const m = Number(montant)
    if (!cat) { notifier(false, 'Choisissez ou saisissez une catégorie.'); return }
    if (!Number.isFinite(m) || m < 0) { notifier(false, 'Saisissez un montant valide.'); return }
    setEnvoi(true)
    const r = await saveBudget(annee, cat, m, note.trim())
    setEnvoi(false)
    if (!r.ok) { notifier(false, r.erreur ?? 'Erreur lors de l\'enregistrement.'); return }
    notifier(true, `Budget enregistré pour ${cat}.`)
    setCategorie(''); setMontant(''); setNote('')
    charger()
  }

  const supprimer = async (b: BudgetType) => {
    const ok = await confirmer(`Êtes-vous sûr de vouloir supprimer le budget « ${b.categorie} » (${fcfa(b.montantPrevu)}) ?`, {
      titre: 'Supprimer le budget',
      confirmer: 'Supprimer',
      danger: true,
    })
    if (!ok) return
    const r = await deleteBudget(b.id)
    if (!r.ok) { notifier(false, r.erreur ?? 'La suppression a échoué.'); return }
    notifier(true, 'Budget supprimé.')
    charger()
  }

  if (!liste) return <Chargement label="Chargement des budgets…" />
  const totalPrevu = liste.reduce((s, b) => s + b.montantPrevu, 0)

  return (
    <div className="page" style={{ minWidth: 0, maxWidth: '100%' }}>
      <div className="card between" style={{ flexWrap: 'wrap', gap: 12 }}>
        <div style={{ minWidth: 0 }}>
          <h1>Budget prévisionnel</h1>
          <p className="sub">Établissez les budgets annuels par catégorie pour suivre les écarts sur la page Rapports.</p>
        </div>
        <label className="champ" style={{ minWidth: 110 }}>
          Année
          <input type="number" min={2020} max={2050} value={annee} onChange={(e) => setAnnee(Number(e.target.value) || anneeCourante)} />
        </label>
      </div>

      <div className="stats two">
        <div className="card stat"><span>Postes budgétés ({annee})</span><b>{liste.length}</b></div>
        <div className="card stat"><span>Total budget prévu ({annee})</span><b>{fcfa(totalPrevu)}</b></div>
      </div>

      {peutAjouter && (
        <form className="card" onSubmit={enregistrer} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 12, alignItems: 'end', maxWidth: '100%' }}>
          <label className="champ" style={{ minWidth: 0 }}>Catégorie
            <input type="text" list="budget-cats" value={categorie} onChange={(e) => setCategorie(e.target.value)} placeholder="Choisir ou saisir" style={{ width: '100%', boxSizing: 'border-box' }} />
            <datalist id="budget-cats">{CATEGORIES_BUDGET.map((c) => <option key={c} value={c} />)}</datalist>
          </label>
          <label className="champ" style={{ minWidth: 0 }}>Montant prévu (FCFA)
            <input type="number" min={0} value={montant} onChange={(e) => setMontant(e.target.value)} placeholder="Ex : 500000" style={{ width: '100%', boxSizing: 'border-box' }} />
          </label>
          <label className="champ" style={{ minWidth: 0 }}>Note (optionnel)
            <input type="text" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Précision" style={{ width: '100%', boxSizing: 'border-box' }} />
          </label>
          <button type="submit" className="btn" disabled={envoi} style={{ width: '100%' }}>{envoi ? 'Enregistrement…' : 'Enregistrer le budget'}</button>
        </form>
      )}

      <div className="card nopad" style={{ minWidth: 0, maxWidth: '100%' }}>
        <div className="table-head" style={{ padding: '14px 18px' }}><b>Budgets établis pour {annee}</b></div>
        <div className="table-wrap" style={{ overflowX: 'auto' }}>
          <table>
            <thead>
              <tr>
                <th>Catégorie</th>
                <th className="r" style={{ textAlign: 'right' }}>Budget prévu</th>
                <th>Note</th>
                <th className="r" style={{ textAlign: 'right' }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {liste.map((b) => (
                <tr key={b.id}>
                  <td><b>{b.categorie}</b></td>
                  <td className="r">{fcfa(b.montantPrevu)}</td>
                  <td className="muted">{b.note || '—'}</td>
                  <td className="r">
                    {peutSupprimer && (
                      <button
                        type="button"
                        className="ghost"
                        title="Supprimer ce budget"
                        onClick={() => void supprimer(b)}
                        style={{ padding: '4px 8px' }}
                      >
                        <Trash2 size={15} />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {!liste.length && <tr><td colSpan={4} className="vide">Aucun budget défini pour {annee}.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
