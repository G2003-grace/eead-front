import { useEffect, useState } from 'react'
import type { ChangeEvent } from 'react'
import { MODULES, ACTIONS, RESERVE_PASTEUR } from '../lib/config'
import { MODELES } from '../lib/demo'
import { basculerCollaborateur, getCollaborateurs, getPermissions, reinitialiserMotDePasse, savePermissions, updateHorairesCollaborateur } from '../lib/api'
import CollaborateurForm from '../components/CollaborateurForm'
import IdentifiantsModal from '../components/IdentifiantsModal'
import type { Action, Collaborateur, HoraireCollaborateur, Module, Perms } from '../lib/types'
import { confirmer } from '../lib/dialogue'

const LABEL: Record<Module, string> = { dimes: 'Dîmes', offrandes: 'Offrandes', dons: 'Dons', fideles: 'Fidèles', rapports: 'Rapports', depenses: 'Dépenses', budgets: 'Budgets', membres: 'Membres' }
// « Suppr. » des maquettes est remplacé par « Annuler avec motif » (§3.3)
const ACTION_LABEL: Record<Action, string> = { voir: 'Voir', ajouter: 'Ajouter', modifier: 'Modifier', supprimer: 'Supprimer' }
const JOURS_SEMAINE = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi']
const initiales = (c: Collaborateur): string => (c.prenom[0] + c.nom[0]).toUpperCase()

export default function Collaborateurs() {
  const [liste, setListe] = useState<Collaborateur[]>([])
  const [sel, setSel] = useState<Collaborateur | null>(null)
  const [perms, setPerms] = useState<Perms>({})
  const [msg, setMsg] = useState('')
  const [ajout, setAjout] = useState(false)
  const [collabEdit, setCollabEdit] = useState<Collaborateur | null>(null)
  const [modele, setModele] = useState('')
  const [identifiants, setIdentifiants] = useState<{ c: Collaborateur; mdp: string; nouveau: boolean; emailEnvoye?: boolean; emailErreur?: string | null } | null>(null)
  const [accesLibre, setAccesLibre] = useState(false)
  const [horaires, setHoraires] = useState<HoraireCollaborateur[]>([])
  const [nouveauJour, setNouveauJour] = useState(0)
  const [nouvelleDebut, setNouvelleDebut] = useState('08:00')
  const [nouvelleFin, setNouvelleFin] = useState('18:00')
  const [savingHoraires, setSavingHoraires] = useState(false)

  const choisir = async (c: Collaborateur) => {
    setSel(c)
    setMsg('')
    setModele('')
    setAccesLibre(Boolean(c.accesLibre))
    setHoraires(c.horaires ? structuredClone(c.horaires) : [])
    setPerms(await getPermissions(c))
  }

  useEffect(() => {
    void getCollaborateurs().then((l) => {
      setListe(l)
      if (l[0]) void choisir(l[0])
    }).catch((e: Error) => setMsg(e.message))
  }, [])

  const basculer = (m: Module, a: Action) =>
    setPerms((p) => ({ ...p, [m]: { ...p[m], [a]: !p[m]?.[a] } }))

  const appliquerModele = (e: ChangeEvent<HTMLSelectElement>) => {
    setModele(e.target.value)
    setPerms(structuredClone(MODELES[e.target.value] ?? {}))
  }

  const enregistrer = async () => {
    if (!sel) return
    const { ok } = await savePermissions(sel, perms)
    setMsg(ok ? `Permissions de ${sel.prenom} ${sel.nom} enregistrées.` : "Les permissions n'ont pas pu être enregistrées. Réessayez.")
    setTimeout(() => setMsg(''), 4000)
  }

  const ajouterPlage = () => {
    if (!nouvelleDebut || !nouvelleFin || nouvelleFin <= nouvelleDebut) {
      setMsg("L'heure de fin doit être après l'heure de début.")
      return
    }
    setHoraires((h) => [...h, { jour_semaine: nouveauJour, heure_debut: nouvelleDebut, heure_fin: nouvelleFin, is_active: true }])
  }

  const supprimerPlage = (idx: number) => {
    setHoraires((h) => h.filter((_, i) => i !== idx))
  }

  const enregistrerHoraires = async () => {
    if (!sel || savingHoraires) return
    setSavingHoraires(true)
    const { ok, collaborateur, erreur } = await updateHorairesCollaborateur(sel.id, accesLibre, horaires)
    setSavingHoraires(false)
    if (ok && collaborateur) {
      setListe((l) => l.map((x) => (x.id === collaborateur.id ? collaborateur : x)))
      setSel(collaborateur)
      setMsg(`Plages horaires de ${collaborateur.prenom} ${collaborateur.nom} enregistrées.`)
    } else {
      setMsg(erreur ?? "Les plages horaires n'ont pas pu être enregistrées.")
    }
    setTimeout(() => setMsg(''), 4000)
  }

  const handleCollabSaved = (c: Collaborateur) => {
    if (collabEdit) {
      setListe((l) => l.map((x) => (x.id === c.id ? c : x)))
      setCollabEdit(null)
      setSel(c)
      setMsg(`Informations de ${c.prenom} ${c.nom} modifiées.`)
      return
    }
    setListe((l) => [...l, c])
    setAjout(false)
    void choisir(c)
    setMsg(`${c.prenom} ${c.nom} a été ajouté(e) comme collaborateur.`)
    // Le mot de passe temporaire n'est affiché qu'une fois : fenêtre avec le message à envoyer
    if (c.motDePasse) setIdentifiants({ c, mdp: c.motDePasse, nouveau: true, emailEnvoye: c.emailEnvoye, emailErreur: c.emailErreur })
  }

  const activer = async () => {
    if (!sel) return
    if (sel.actif && !(await confirmer(`Désactiver le compte de ${sel.prenom} ${sel.nom} ? La personne ne pourra plus se connecter ; son historique reste conservé.`, { titre: 'Désactiver le compte', confirmer: 'Désactiver', danger: true }))) return
    const r = await basculerCollaborateur(sel)
    if (!r.ok) return setMsg(r.erreur ?? 'Échec.')
    const maj = { ...sel, actif: !!r.actif }
    setSel(maj); setListe((l) => l.map((x) => (x.id === maj.id ? maj : x)))
    setMsg(`Compte de ${sel.prenom} ${sel.nom} ${r.actif ? 'réactivé' : 'désactivé'}.`)
  }

  const reinitialiser = async () => {
    if (!sel || !(await confirmer(`Générer un nouveau mot de passe pour ${sel.prenom} ${sel.nom} ? L'ancien ne fonctionnera plus.`, { titre: 'Nouveau mot de passe', confirmer: 'Générer' }))) return
    const r = await reinitialiserMotDePasse(sel)
    if (r.ok && r.motDePasse) { setMsg(`Mot de passe de ${sel.prenom} ${sel.nom} réinitialisé.`); setIdentifiants({ c: sel, mdp: r.motDePasse, nouveau: false, emailEnvoye: r.emailEnvoye, emailErreur: r.emailErreur }) }
    else setMsg(r.erreur ?? 'Échec.')
  }

  return (
    <div className="page">
      <div className="head">
        <div>
          <h1>Gestion des collaborateurs</h1>
          <p className="sub">Rôles, statuts d'accès et permissions par module.</p>
        </div>
        <button className="btn" onClick={() => setAjout(true)}>Ajouter un collaborateur</button>
      </div>

      {msg && <p className="ok" role="status">{msg}</p>}

      <div className="stats stats-ligne">
        <div className="card stat"><span>Comptes</span><b>{liste.length}</b></div>
        <div className="card stat"><span>Comptes actifs</span><b>{liste.filter((c) => c.actif).length}</b></div>
        <div className="card stat"><span>Administrateurs</span><b>{liste.filter((c) => c.admin).length}</b></div>
      </div>

      <div className="two">
        <div className="card">
          <h2>Collaborateurs</h2>
          <div className="scroll">
            <table>
              <tbody>
                {liste.map((c) => (
                  <tr key={c.id} className={`click ${sel?.id === c.id ? 'sel' : ''}`} onClick={() => void choisir(c)}>
                    <td><span className="av">{initiales(c)}</span><b>{c.prenom} {c.nom}</b><small>{c.email}</small></td>
                    <td><span className="tag role">{c.role}</span></td>
                    <td>{c.actif ? 'Actif' : 'Désactivé'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card">
          <h2>Permissions{sel && ` de ${sel.prenom}`}</h2>
          <label className="inline">Modèle de rôle
            <select onChange={appliquerModele} value={modele}>
              <option value="" disabled>Appliquer un modèle…</option>
              {Object.keys(MODELES).map((r) => <option key={r}>{r}</option>)}
            </select>
          </label>
          <div className="scroll">
            <table className="matrix">
              <thead><tr><th>Module</th>{ACTIONS.map((a) => <th key={a}>{ACTION_LABEL[a]}</th>)}</tr></thead>
              <tbody>
                {MODULES.map((m) => (
                  <tr key={m}>
                    <td>{LABEL[m]}</td>
                    {ACTIONS.map((a) => (
                      <td key={a}>
                        {RESERVE_PASTEUR[m]?.includes(a)
                          ? <span className="reserve" title="Réservé au pasteur">—</span>
                          : <input type="checkbox" checked={!!perms[m]?.[a]} onChange={() => basculer(m, a)} aria-label={`${LABEL[m]} : ${ACTION_LABEL[a]}`} />}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="note">Collaborateurs, Journal d'activité et Paramètres restent réservés au pasteur, ainsi que la consultation de la base des membres (—). « Membres : Ajouter » permet seulement d'ajouter un membre, sans voir la liste.</p>
          <div className="btns">
            <button className="btn" onClick={() => void enregistrer()} disabled={!sel}>Enregistrer les modifications</button>
            <button className="ghost" onClick={() => sel && setCollabEdit(sel)} disabled={!sel}>Modifier les informations</button>
            <button className="ghost" onClick={() => void reinitialiser()} disabled={!sel}>Réinitialiser le mot de passe</button>
            <button className="ghost" onClick={() => void activer()} disabled={!sel}>{sel?.actif === false ? 'Réactiver le compte' : 'Désactiver le compte'}</button>
          </div>

          <div style={{ marginTop: 24, paddingTop: 18, borderTop: '1px solid var(--border, #e5e7eb)' }}>
            <h4 style={{ margin: '0 0 8px' }}>Plages horaires d'accès</h4>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={accesLibre}
                onChange={(e) => setAccesLibre(e.target.checked)}
                disabled={!sel}
              />
              <span>Libre accès à toutes les heures (sans restriction)</span>
            </label>

            {!accesLibre && (
              <div>
                {horaires.length === 0 ? (
                  <p className="note" style={{ marginBottom: 10 }}>
                    Aucune plage spécifique définie : les horaires généraux des paramètres s'appliquent par défaut.
                  </p>
                ) : (
                  <ul style={{ listStyle: 'none', padding: 0, margin: '0 0 12px', display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {horaires.map((h, idx) => (
                      <li key={idx} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '6px 10px', background: '#f8fafc', borderRadius: 6, border: '1px solid #e2e8f0' }}>
                        <span>{JOURS_SEMAINE[h.jour_semaine] ?? 'Jour'} : {h.heure_debut} – {h.heure_fin}</span>
                        <button type="button" className="ghost" onClick={() => supprimerPlage(idx)} style={{ padding: '2px 8px', fontSize: 12 }}>Supprimer</button>
                      </li>
                    ))}
                  </ul>
                )}

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', marginBottom: 12 }}>
                  <select value={nouveauJour} onChange={(e) => setNouveauJour(Number(e.target.value))} disabled={!sel}>
                    {JOURS_SEMAINE.map((j, i) => <option key={j} value={i}>{j}</option>)}
                  </select>
                  <input type="time" value={nouvelleDebut} onChange={(e) => setNouvelleDebut(e.target.value)} disabled={!sel} />
                  <span>à</span>
                  <input type="time" value={nouvelleFin} onChange={(e) => setNouvelleFin(e.target.value)} disabled={!sel} />
                  <button type="button" className="ghost" onClick={ajouterPlage} disabled={!sel}>+ Ajouter une plage</button>
                </div>
              </div>
            )}

            <button className="btn" onClick={() => void enregistrerHoraires()} disabled={!sel || savingHoraires}>
              {savingHoraires ? 'Enregistrement…' : 'Enregistrer les horaires'}
            </button>
          </div>
        </div>
      </div>

      {ajout && <CollaborateurForm onClose={() => setAjout(false)} onSaved={handleCollabSaved} />}
      {collabEdit && <CollaborateurForm collaborateurAModifier={collabEdit} onClose={() => setCollabEdit(null)} onSaved={handleCollabSaved} />}
      {identifiants && (
        <IdentifiantsModal prenom={identifiants.c.prenom} nom={identifiants.c.nom} email={identifiants.c.email} telephone={identifiants.c.telephone}
          motDePasse={identifiants.mdp} nouveau={identifiants.nouveau} emailEnvoye={identifiants.emailEnvoye} emailErreur={identifiants.emailErreur} onClose={() => setIdentifiants(null)} />
      )}
    </div>
  )
}
