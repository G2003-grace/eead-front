import { useEffect, useState } from 'react'
import type { ChangeEvent } from 'react'
import { MODULES, ACTIONS, RESERVE_PASTEUR } from '../lib/config'
import { MODELES } from '../lib/demo'
import { basculerCollaborateur, getCollaborateurs, getPermissions, reinitialiserMotDePasse, savePermissions } from '../lib/api'
import CollaborateurForm from '../components/CollaborateurForm'
import IdentifiantsModal from '../components/IdentifiantsModal'
import type { Action, Collaborateur, Module, Perms } from '../lib/types'
import { confirmer } from '../lib/dialogue'

const LABEL: Record<Module, string> = { dimes: 'Dîmes', offrandes: 'Offrandes', dons: 'Dons', fideles: 'Fidèles', rapports: 'Rapports', depenses: 'Dépenses', membres: 'Membres' }
// « Suppr. » des maquettes est remplacé par « Annuler avec motif » (§3.3)
const ACTION_LABEL: Record<Action, string> = { voir: 'Voir', ajouter: 'Ajouter', modifier: 'Modifier', annuler: 'Annuler avec motif' }
const initiales = (c: Collaborateur): string => (c.prenom[0] + c.nom[0]).toUpperCase()

export default function Collaborateurs() {
  const [liste, setListe] = useState<Collaborateur[]>([])
  const [sel, setSel] = useState<Collaborateur | null>(null)
  const [perms, setPerms] = useState<Perms>({})
  const [msg, setMsg] = useState('')
  const [ajout, setAjout] = useState(false)
  const [modele, setModele] = useState('')
  const [identifiants, setIdentifiants] = useState<{ c: Collaborateur; mdp: string; nouveau: boolean; emailEnvoye?: boolean; emailErreur?: string | null } | null>(null)

  const choisir = async (c: Collaborateur) => {
    setSel(c)
    setMsg('')
    setModele('')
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

  const handleCollabSaved = (c: Collaborateur) => {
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
          <p className="note">Collaborateurs, Journal d'activité et Paramètres restent réservés au pasteur, ainsi que la suppression des dépenses et la consultation de la base des membres (—). « Membres : Ajouter » permet seulement d'ajouter un membre, sans voir la liste.</p>
          <div className="btns">
            <button className="btn" onClick={() => void enregistrer()} disabled={!sel}>Enregistrer les modifications</button>
            <button className="ghost" onClick={() => void reinitialiser()} disabled={!sel}>Réinitialiser le mot de passe</button>
            <button className="ghost" onClick={() => void activer()} disabled={!sel}>{sel?.actif === false ? 'Réactiver le compte' : 'Désactiver le compte'}</button>
          </div>
        </div>
      </div>

      {ajout && <CollaborateurForm onClose={() => setAjout(false)} onSaved={handleCollabSaved} />}
      {identifiants && (
        <IdentifiantsModal prenom={identifiants.c.prenom} nom={identifiants.c.nom} email={identifiants.c.email} telephone={identifiants.c.telephone}
          motDePasse={identifiants.mdp} nouveau={identifiants.nouveau} emailEnvoye={identifiants.emailEnvoye} emailErreur={identifiants.emailErreur} onClose={() => setIdentifiants(null)} />
      )}
    </div>
  )
}
