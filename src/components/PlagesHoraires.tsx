import { useEffect, useState } from 'react'
import { ajouterPlage, basculerPlage, definirControleHoraires, getHoraires, modifierPlage, supprimerPlage } from '../lib/api'
import type { EtatHoraires, Plage } from '../lib/api'
import { confirmer } from '../lib/dialogue'
import Chargement from './Chargement'

const JOURS = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi']
const ORDRE = [1, 2, 3, 4, 5, 6, 0] // affichage du lundi au dimanche
interface Saisie { jour_semaine: number; heure_debut: string; heure_fin: string }
const VIDE: Saisie = { jour_semaine: 0, heure_debut: '07:00', heure_fin: '13:00' }

/** Paramètres → plages horaires pendant lesquelles les collaborateurs peuvent utiliser l'application. */
export default function PlagesHoraires() {
  const [etat, setEtat] = useState<EtatHoraires | null>(null)
  const [erreurChargement, setErreurChargement] = useState('')
  const [edition, setEdition] = useState<string | 'nouvelle' | null>(null)
  const [saisie, setSaisie] = useState<Saisie>(VIDE)
  const [msg, setMsg] = useState<{ ok: boolean; texte: string } | null>(null)

  const charger = () => getHoraires().then((e) => { setEtat(e); setErreurChargement('') }).catch((e: Error) => setErreurChargement(e.message))
  useEffect(() => { void charger() }, [])

  if (erreurChargement) return <p className="err" role="alert">{erreurChargement} <button className="ghost petit" onClick={() => void charger()}>Réessayer</button></p>
  if (!etat) return <Chargement label="Chargement des plages horaires…" compact />

  const info = (ok: boolean, texte: string) => setMsg({ ok, texte })
  const trier = (l: Plage[]) => [...l].sort((a, b) => ORDRE.indexOf(a.jour_semaine) - ORDRE.indexOf(b.jour_semaine) || a.heure_debut.localeCompare(b.heure_debut))

  const basculerControle = async () => {
    if (!etat.actif && !etat.plages.some((p) => p.is_active)
      && !(await confirmer("Aucune plage n'est active : les collaborateurs ne pourront plus du tout se connecter. Continuer ?", { titre: 'Limiter les horaires', confirmer: 'Continuer', danger: true }))) return
    const r = await definirControleHoraires(!etat.actif)
    if (!r.ok || !r.valeur) return info(false, r.erreur ?? 'Échec.')
    setEtat(r.valeur)
    info(true, r.valeur.actif ? "Limitation activée : les collaborateurs n'ont accès qu'aux plages actives." : 'Limitation désactivée : les collaborateurs ont accès à toute heure.')
  }

  const ouvrir = (p?: Plage) => {
    setMsg(null)
    setEdition(p ? p.id : 'nouvelle')
    setSaisie(p ? { jour_semaine: p.jour_semaine, heure_debut: p.heure_debut, heure_fin: p.heure_fin } : VIDE)
  }

  const enregistrer = async () => {
    if (saisie.heure_fin <= saisie.heure_debut) return info(false, "L'heure de fin doit être après l'heure de début.")
    const r = edition === 'nouvelle' ? await ajouterPlage(saisie) : await modifierPlage(edition as string, saisie)
    if (!r.ok || !r.valeur) return info(false, r.erreur ?? 'Échec.')
    const p = r.valeur
    setEtat({ ...etat, plages: edition === 'nouvelle' ? [...etat.plages, p] : etat.plages.map((x) => (x.id === p.id ? p : x)) })
    setEdition(null)
    info(true, `Plage ${edition === 'nouvelle' ? 'ajoutée' : 'modifiée'} : ${JOURS[p.jour_semaine]} de ${p.heure_debut} à ${p.heure_fin}.`)
  }

  const basculer = async (p: Plage) => {
    const r = await basculerPlage(p.id)
    if (!r.ok || !r.valeur) return info(false, r.erreur ?? 'Échec.')
    const n = r.valeur
    setEtat({ ...etat, plages: etat.plages.map((x) => (x.id === n.id ? n : x)) })
    info(true, `Plage du ${JOURS[n.jour_semaine].toLowerCase()} ${n.is_active ? 'activée' : 'désactivée'}.`)
  }

  const supprimer = async (p: Plage) => {
    if (!(await confirmer(`Supprimer la plage du ${JOURS[p.jour_semaine].toLowerCase()} de ${p.heure_debut} à ${p.heure_fin} ?`, { titre: 'Supprimer la plage horaire', confirmer: 'Supprimer', danger: true }))) return
    const r = await supprimerPlage(p.id)
    if (!r.ok) return info(false, r.erreur ?? 'Échec.')
    setEtat({ ...etat, plages: etat.plages.filter((x) => x.id !== p.id) })
    info(true, 'Plage supprimée.')
  }

  const formulaire = (
    <div className="plage-form">
      <label className="champ">Jour
        <select value={saisie.jour_semaine} onChange={(e) => setSaisie({ ...saisie, jour_semaine: Number(e.target.value) })}>
          {ORDRE.map((j) => <option key={j} value={j}>{JOURS[j]}</option>)}
        </select>
      </label>
      <label className="champ">De<input type="time" value={saisie.heure_debut} onChange={(e) => setSaisie({ ...saisie, heure_debut: e.target.value })} /></label>
      <label className="champ">À<input type="time" value={saisie.heure_fin} onChange={(e) => setSaisie({ ...saisie, heure_fin: e.target.value })} /></label>
      <div className="btns">
        <button className="btn" onClick={() => void enregistrer()}>Enregistrer</button>
        <button className="ghost" onClick={() => setEdition(null)}>Annuler</button>
      </div>
    </div>
  )

  return (
    <>
      <div className="ligne">
        <div><b>Limiter l'accès des collaborateurs aux plages horaires</b>
          <p>{etat.actif
            ? 'Activé : en dehors des plages actives, les collaborateurs ne peuvent ni se connecter ni enregistrer. Le pasteur garde toujours l\'accès.'
            : 'Désactivé : les collaborateurs peuvent utiliser l\'application à toute heure.'}</p></div>
        <button type="button" role="switch" aria-checked={etat.actif} aria-label="Limiter l'accès aux plages horaires" className="sw" onClick={() => void basculerControle()} />
      </div>

      <div className="scroll">
        <table className="plages">
          <thead><tr><th>Jour</th><th>Horaire</th><th>Active</th><th className="r">Actions</th></tr></thead>
          <tbody>
            {trier(etat.plages).map((p) => edition === p.id
              ? <tr key={p.id}><td colSpan={4}>{formulaire}</td></tr>
              : (
                <tr key={p.id} className={p.is_active ? '' : 'inactive'}>
                  <td><b>{JOURS[p.jour_semaine]}</b></td>
                  <td>{p.heure_debut} – {p.heure_fin}</td>
                  <td><button type="button" role="switch" aria-checked={p.is_active} aria-label={`Activer la plage du ${JOURS[p.jour_semaine]}`} className="sw" onClick={() => void basculer(p)} /></td>
                  <td className="r"><button className="ghost petit" onClick={() => ouvrir(p)}>Modifier</button> <button className="ghost petit danger" onClick={() => void supprimer(p)}>Supprimer</button></td>
                </tr>
              ))}
            {!etat.plages.length && <tr><td colSpan={4} className="vide">Aucune plage définie.</td></tr>}
            {edition === 'nouvelle' && <tr><td colSpan={4}>{formulaire}</td></tr>}
          </tbody>
        </table>
      </div>
      {edition === null && <button className="ghost" onClick={() => ouvrir()}>+ Ajouter une plage</button>}
      {msg && <p className={msg.ok ? 'ok' : 'err'} role="status">{msg.texte}</p>}
    </>
  )
}
