import { useEffect, useMemo, useState } from 'react'
import { Download, Upload } from 'lucide-react'
import { lireFichierFideles, telechargerModeleImportFideles } from '../lib/importFideles'
import type { FideleImportPayload, ResultatAnalyseImport } from '../lib/importFideles'

interface Props {
  carnetsExistants: string[]
  onImport: (fideles: FideleImportPayload[]) => Promise<{ ok: boolean; importes?: number; ignores?: number; erreur?: string }>
  onClose: () => void
  onImported: (importes: number, ignores: number) => void
}

const APERCU_MAX = 50

export default function ImportFidelesModal({ carnetsExistants, onImport, onClose, onImported }: Props) {
  const [analyse, setAnalyse] = useState<ResultatAnalyseImport | null>(null)
  const [nomFichier, setNomFichier] = useState('')
  const [erreur, setErreur] = useState('')
  const [lecture, setLecture] = useState(false)
  const [envoi, setEnvoi] = useState(false)

  const setCarnets = useMemo(
    () => new Set(carnetsExistants.map((c) => c.trim().toLowerCase()).filter(Boolean)),
    [carnetsExistants],
  )

  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && !envoi) onClose() }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [onClose, envoi])

  const choisirFichier = async (f: File | null) => {
    setErreur('')
    setAnalyse(null)
    setNomFichier(f?.name ?? '')
    if (!f) return
    setLecture(true)
    try {
      const res = await lireFichierFideles(f, setCarnets)
      setAnalyse(res)
    } catch (e) {
      setErreur(e instanceof Error ? e.message : 'Impossible de lire ce fichier.')
    } finally {
      setLecture(false)
    }
  }

  const lancerImport = async () => {
    if (!analyse || !analyse.valides.length) return
    setEnvoi(true)
    setErreur('')
    const TAILLE_LOT = 1000
    let totalImportes = 0
    let totalIgnores = analyse.doublons.length

    for (let i = 0; i < analyse.valides.length; i += TAILLE_LOT) {
      const lot = analyse.valides.slice(i, i + TAILLE_LOT)
      const r = await onImport(lot)
      if (!r.ok) {
        setEnvoi(false)
        setErreur(r.erreur ?? "L'importation a échoué.")
        return
      }
      totalImportes += r.importes ?? lot.length
      totalIgnores += r.ignores ?? 0
    }

    setEnvoi(false)
    onImported(totalImportes, totalIgnores)
  }

  return (
    <div className="overlay" onClick={() => { if (!envoi) onClose() }}>
      <div className="modal modal-large import-fideles" role="dialog" aria-modal="true"
        aria-label="Importer des fidèles depuis Excel" onClick={(e) => e.stopPropagation()}>
        <div className="mhead">
          <b>Importer des fidèles (Excel / CSV)</b>
          <button type="button" className="x" aria-label="Fermer" onClick={onClose} disabled={envoi}>×</button>
        </div>

        <p className="sub import-aide">
          Importez tout fichier <b>.xlsx</b> ou <b>.csv</b> : les colonnes et les noms d’onglets Excel correspondant aux départements sont détectés automatiquement.
        </p>

        <div className="import-barre">
          
          <label className="import-fichier">
            <Upload size={16} aria-hidden="true" />
            <span>{nomFichier || 'Choisir un fichier (.xlsx ou .csv)…'}</span>
            <input type="file" accept=".xlsx,.csv" onChange={(e) => void choisirFichier(e.target.files?.[0] ?? null)} disabled={envoi} />
          </label>
          <button type="button" className="ghost avec-icone" onClick={() => void telechargerModeleImportFideles()} disabled={envoi}>
            <Download size={16} aria-hidden="true" />Modèle vide
          </button>
        </div>

        {lecture && <p className="note">Lecture et vérification du fichier en cours…</p>}
        {erreur && <p className="err" role="alert">{erreur}</p>}

        {analyse && (
          <>
            <div className="import-resume">
              <span className="tag">{analyse.valides.length} prêt{analyse.valides.length > 1 ? 's' : ''} à importer</span>
              {analyse.doublons.length > 0 && (
                <span className="tag role">{analyse.doublons.length} déjà existant{analyse.doublons.length > 1 ? 's' : ''} (ignoré{analyse.doublons.length > 1 ? 's' : ''})</span>
              )}
              {analyse.erreurs.length > 0 && (
                <span className="tag import-tag-err">{analyse.erreurs.length} ligne{analyse.erreurs.length > 1 ? 's' : ''} invalide{analyse.erreurs.length > 1 ? 's' : ''}</span>
              )}
              {(analyse.lignesIgnorees ?? 0) > 0 && (
                <span className="tag">{analyse.lignesIgnorees} ligne{(analyse.lignesIgnorees ?? 0) > 1 ? 's' : ''} vide{(analyse.lignesIgnorees ?? 0) > 1 ? 's' : ''} / totaux ignorée{(analyse.lignesIgnorees ?? 0) > 1 ? 's' : ''}</span>
              )}
            </div>

            <div className="scroll import-apercu">
              <table>
                <thead>
                  <tr>
                    <th>Ligne</th>
                    <th>Carnet</th>
                    <th>Nom et prénom</th>
                    <th>Téléphone</th>
                    <th>Département</th>
                    <th>Statut de la ligne</th>
                  </tr>
                </thead>
                <tbody>
                  {analyse.lignes.slice(0, APERCU_MAX).map((l, idx) => (
                    <tr key={`${l.feuille ?? ''}-${l.ligne}-${idx}`}>
                      <td className="mono">{l.feuille && (analyse.feuillesLues ?? 1) > 1 ? `${l.feuille} · ${l.ligne}` : l.ligne}</td>
                      <td><code>{l.donnees.numero_carnet || '—'}</code></td>
                      <td>{l.donnees.nom} {l.donnees.prenom}</td>
                      <td>{l.donnees.telephone || '—'}</td>
                      <td>{l.donnees.departement || '—'}</td>
                      <td>
                        {l.etat === 'valide' && <span className="tag vertbg">Prêt</span>}
                        {l.etat === 'doublon' && <span className="tag role">{l.message}</span>}
                        {l.etat === 'erreur' && <span className="tag import-tag-err">{l.message}</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {analyse.lignes.length > APERCU_MAX && (
              <p className="note">Aperçu limité aux {APERCU_MAX} premières lignes sur {analyse.lignes.length}.</p>
            )}
          </>
        )}

        <div className="actions">
          <button type="button" className="ghost" onClick={onClose} disabled={envoi}>Annuler</button>
          <button type="button" className="btn" disabled={envoi || lecture || !analyse || analyse.valides.length === 0} onClick={() => void lancerImport()}>
            {envoi ? 'Importation en cours…' : analyse?.valides.length ? `Importer ${analyse.valides.length} fidèle${analyse.valides.length > 1 ? 's' : ''}` : 'Importer'}
          </button>
        </div>
      </div>
    </div>
  )
}
