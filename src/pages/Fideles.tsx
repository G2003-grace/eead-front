import { useEffect, useMemo, useState } from 'react'
import { useAuth } from '../lib/auth'
import { classeDepartement, DEPARTEMENTS, departementDe, fcfa, NON_CLASSE } from '../lib/config'
import { getFideles } from '../lib/api'
import FideleForm from '../components/FideleForm'
import type { Fidele } from '../lib/types'

const initiales = (f: Fidele): string => (f.nom[0] + (f.prenom[0] ?? '')).toUpperCase()
const dateFr = (d: string): string =>
  // midi local : « AAAA-MM-JJ » seul serait lu en UTC et afficherait la veille selon le fuseau
  new Date(d.slice(0, 10) + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })

export default function Fideles() {
  const { can, isPasteur } = useAuth()
  const [fideles, setFideles] = useState<Fidele[]>([])
  const [q, setQ] = useState('')
  const [dep, setDep] = useState('')
  const [sel, setSel] = useState<Fidele | null>(null)
  const [ajout, setAjout] = useState(false)
  const [fideleEdit, setFideleEdit] = useState<Fidele | null>(null)
  const [msg, setMsg] = useState('')

  useEffect(() => {
    void getFideles().then(setFideles)
  }, [])

  // §5.2 : téléphone, adresse, email visibles seulement avec la permission correspondante
  const sensible = isPasteur || can('fideles', 'modifier')
  const deps = [...DEPARTEMENTS, ...(fideles.some((f) => departementDe(f.departement) === NON_CLASSE) ? [NON_CLASSE] : [])]
  const liste = useMemo(
    () => fideles.filter((f) =>
      (!dep || departementDe(f.departement) === dep) &&
      `${f.nom} ${f.prenom} ${f.carnet}`.toLowerCase().includes(q.toLowerCase())),
    [fideles, q, dep],
  )
  const membres = fideles.filter((f) => f.membre).length

  const handleSaved = (f: Fidele) => {
    if (fideleEdit) {
      // Mode modification : remplacer dans la liste
      setFideles((l) => l.map((x) => x.id === f.id ? f : x))
      setSel(f) // Mettre à jour la fiche ouverte
      setFideleEdit(null)
      setMsg(`${f.nom} ${f.prenom} a été modifié(e).`)
    } else {
      // Mode ajout
      setFideles((l) => [...l, f])
      setAjout(false)
      setMsg(`${f.nom} ${f.prenom} a été ajouté(e) à l'annuaire.`)
    }
    setTimeout(() => setMsg(''), 4000)
  }

  return (
    <div className="page">
      <div className="head">
        <div>
          <h1>Annuaire des fidèles</h1>
          <p className="sub">Membres, départements et historique des contributions.</p>
        </div>
        {can('fideles', 'ajouter') && <button className="btn" onClick={() => { setMsg(''); setAjout(true) }}>Ajouter un fidèle</button>}
      </div>

      {msg && <p className="ok" role="status">{msg}</p>}

      <div className="stats">
        <div className="card stat"><span>Fidèles enregistrés</span><b>{fideles.length}</b></div>
        <div className="card stat"><span>Membres (adhésion validée)</span><b>{membres}</b></div>
        <div className="card stat"><span>Départements</span><b>{DEPARTEMENTS.length}</b></div>
      </div>

      <div className="card">
        <div className="tools">
          <input placeholder="Rechercher par nom ou n° de carnet" value={q} onChange={(e) => setQ(e.target.value)} />
          <select value={dep} onChange={(e) => setDep(e.target.value)}>
            <option value="">Tous les départements</option>
            {deps.map((d) => <option key={d}>{d}</option>)}
          </select>
        </div>
        <div className="scroll">
          <table>
            <thead><tr><th>Nom et prénom</th><th>Carnet</th>{sensible && <th>Téléphone</th>}<th>Département</th><th></th></tr></thead>
            <tbody>
              {liste.map((f) => (
                <tr key={f.id} onClick={() => setSel(f)} className="click">
                  <td><span className="av">{initiales(f)}</span>{f.nom} {f.prenom}</td>
                  <td>{f.carnet}</td>
                  {sensible && <td>{f.telephone}</td>}
                  <td><span className={`tag ${classeDepartement(f.departement)}`}>{f.departement || NON_CLASSE}</span></td>
                  <td>›</td>
                </tr>
              ))}
              {!liste.length && <tr><td colSpan={5} className="vide">Aucun fidèle ne correspond à cette recherche.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      {sel && (
        <div className="overlay" onClick={() => setSel(null)}>
          <div className="modal" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <div className="mhead">
              <span className="av big">{initiales(sel)}</span>
              <div><b>{sel.nom} {sel.prenom}</b><br /><span className={`tag ${classeDepartement(sel.departement)}`}>{sel.departement || NON_CLASSE}</span></div>
              <button className="x" aria-label="Fermer" onClick={() => setSel(null)}>×</button>
            </div>
            {sensible && (
              <section><h3>Coordonnées</h3>
                <dl><dt>Téléphone</dt><dd>{sel.telephone}</dd><dt>Email</dt><dd>{sel.email || '—'}</dd><dt>Adresse</dt><dd>{sel.adresse || '—'}</dd></dl>
              </section>
            )}
            <section><h3>Informations ecclésiastiques</h3>
              <dl><dt>N° de carnet</dt><dd>{sel.carnet}</dd><dt>Statut membre</dt><dd className="ok">{sel.membre ? 'Oui' : 'Non'}</dd><dt>Date d'adhésion</dt><dd>{dateFr(sel.adhesion)}</dd></dl>
            </section>
            <section><h3>Contributions récentes</h3>
              {sel.contributions.length ? sel.contributions.map((c, i) => (
                <div className="contrib" key={i}><span>{c.libelle}<small>{dateFr(c.date)}</small></span><b>{fcfa(c.montant)}</b></div>
              )) : <p className="vide">Aucune contribution enregistrée.</p>}
            </section>
            <div className="actions">
              <button className="ghost" onClick={() => setSel(null)}>Fermer</button>
              {can('fideles', 'modifier') && (
                <button className="btn" onClick={() => { setFideleEdit(sel); setSel(null) }}>Modifier</button>
              )}
            </div>
          </div>
        </div>
      )}

      {ajout && (
        <FideleForm
          fideles={fideles}
          onClose={() => setAjout(false)}
          onSaved={handleSaved}
        />
      )}

      {fideleEdit && (
        <FideleForm
          fideles={fideles}
          fideleAModifier={fideleEdit}
          onClose={() => setFideleEdit(null)}
          onSaved={handleSaved}
        />
      )}
    </div>
  )
}
