import { useEffect, useState } from 'react'
import { Download, Upload } from 'lucide-react'
import { dateFr, importerMembres, lireFichierMembres, telechargerModeleMembres } from '../lib/membres'
import type { AnalyseImportMembres, Membre } from '../lib/membres'

interface Props {
  existants: Membre[]
  onClose: () => void
  onImported: (importes: number, ignores: number, fidelesMisAJour: number) => void
}

const APERCU_MAX = 100
const LOT = 500

/** Import de la base des membres : aperçu ligne par ligne, puis envoi des seules lignes prêtes. */
export default function ImportMembresModal({ existants, onClose, onImported }: Props) {
  const [analyse, setAnalyse] = useState<AnalyseImportMembres | null>(null)
  const [nomFichier, setNomFichier] = useState('')
  const [erreur, setErreur] = useState('')
  const [lecture, setLecture] = useState(false)
  const [envoi, setEnvoi] = useState(false)

  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && !envoi) onClose() }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [onClose, envoi])

  const choisir = async (f: File | null) => {
    setErreur('')
    setAnalyse(null)
    setNomFichier(f?.name ?? '')
    if (!f) return
    setLecture(true)
    try { setAnalyse(await lireFichierMembres(f, existants)) } catch (e) { setErreur(e instanceof Error ? e.message : 'Impossible de lire ce fichier.') } finally { setLecture(false) }
  }

  const importer = async () => {
    if (!analyse?.valides.length) return
    setEnvoi(true)
    setErreur('')
    let importes = 0
    let ignores = analyse.doublons + analyse.erreurs
    let fidelesMisAJour = 0
    for (let i = 0; i < analyse.valides.length; i += LOT) {
      const r = await importerMembres(analyse.valides.slice(i, i + LOT))
      if (!r.ok) {
        setEnvoi(false)
        setErreur(importes ? `${r.erreur} (${importes} membre(s) déjà importé(s) avant l'erreur.)` : r.erreur ?? "L'importation a échoué.")
        return
      }
      importes += r.importes ?? 0
      ignores += r.ignores ?? 0
      fidelesMisAJour += r.fidelesMisAJour ?? 0
    }
    setEnvoi(false)
    onImported(importes, ignores, fidelesMisAJour)
  }

  const n = analyse?.valides.length ?? 0
  const s = (k: number) => (k > 1 ? 's' : '')

  return (
    <div className="overlay" onClick={() => { if (!envoi) onClose() }}>
      <div className="modal modal-large import-fideles" role="dialog" aria-modal="true" aria-label="Importer la base des membres" onClick={(e) => e.stopPropagation()}>
        <div className="mhead">
          <b>Importer la base des membres</b>
          <button type="button" className="x" aria-label="Fermer" onClick={onClose} disabled={envoi}>×</button>
        </div>

        <p className="sub import-aide">
          Choisissez votre fichier Excel (<b>.xlsx</b>) ou <b>.csv</b>. Les colonnes sont reconnues par leur intitulé (N°, Nom et Prénoms, Date de naissance…).
          Les membres déjà enregistrés sont <b>ignorés</b> : rien n'est écrasé.
        </p>

        <div className="import-barre">
          <label className="import-fichier">
            <Upload size={16} aria-hidden="true" />
            <span>{nomFichier || 'Choisir le fichier (.xlsx ou .csv)…'}</span>
            <input type="file" accept=".xlsx,.csv" onChange={(e) => void choisir(e.target.files?.[0] ?? null)} disabled={envoi} />
          </label>
          <button type="button" className="ghost avec-icone" onClick={() => void telechargerModeleMembres()} disabled={envoi}>
            <Download size={16} aria-hidden="true" />Modèle vide
          </button>
        </div>

        {lecture && <p className="note">Lecture et vérification du fichier…</p>}
        {erreur && <p className="err" role="alert">{erreur}</p>}

        {analyse && (
          <>
            <div className="import-resume">
              <span className="tag vertbg">{n} nouveau{n > 1 ? 'x' : ''} membre{s(n)}</span>
              {analyse.doublons > 0 && <span className="tag role">{analyse.doublons} déjà présent{s(analyse.doublons)} (ignoré{s(analyse.doublons)})</span>}
              {analyse.erreurs > 0 && <span className="tag import-tag-err">{analyse.erreurs} ligne{s(analyse.erreurs)} sans nom (ignorée{s(analyse.erreurs)})</span>}
              {analyse.avertissements > 0 && <span className="tag">{analyse.avertissements} ligne{s(analyse.avertissements)} avec remarque</span>}
            </div>
            {analyse.photosIgnorees && <p className="note">La colonne « Photo Profil » n'est pas importée : ajoutez la photo ensuite sur la fiche du membre.</p>}

            <div className="scroll import-apercu">
              <table>
                <thead><tr><th>Ligne</th><th>N°</th><th>Carnet</th><th>Nom et prénoms</th><th>Naissance</th><th>Téléphone</th><th>État</th></tr></thead>
                <tbody>
                  {analyse.lignes.slice(0, APERCU_MAX).map((l, i) => (
                    <tr key={`${l.feuille}-${l.ligne}-${i}`}>
                      <td className="mono">{l.ligne}</td>
                      <td>{l.donnees.numero || '—'}</td>
                      <td><code>{l.donnees.numero_carnet || '—'}</code></td>
                      <td>{l.donnees.nom_prenoms || '—'}</td>
                      <td>{l.donnees.date_naissance ? dateFr(l.donnees.date_naissance) : '—'}</td>
                      <td>{l.donnees.telephone || '—'}</td>
                      <td>
                        {l.etat === 'valide' && <span className="tag vertbg">Prêt</span>}
                        {l.etat === 'doublon' && <span className="tag role">{l.message}</span>}
                        {l.etat === 'erreur' && <span className="tag import-tag-err">{l.message}</span>}
                        {l.avertissements.map((a) => <small key={a} className="membre-remarque">{a}</small>)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {analyse.lignes.length > APERCU_MAX && <p className="note">Aperçu limité aux {APERCU_MAX} premières lignes sur {analyse.lignes.length}.</p>}
          </>
        )}

        <div className="actions">
          <button type="button" className="ghost" onClick={onClose} disabled={envoi}>Annuler</button>
          <button type="button" className="btn" disabled={envoi || lecture || !n} onClick={() => void importer()}>
            {envoi ? 'Importation en cours…' : n ? `Importer ${n} membre${s(n)}` : 'Importer'}
          </button>
        </div>
      </div>
    </div>
  )
}
