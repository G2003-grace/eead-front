import { aujourdhui, DEPARTEMENTS, departementDe, fcfa, libelleDepartement, NON_CLASSE } from '../lib/config'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Calendar, Check, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react'
import { useAuth } from '../lib/auth'
import { addVersement, getDimes, supprimerDime, updateFidele, updateVersement } from '../lib/api'
import { confirmer, notifier } from '../lib/dialogue'
import type { DimesData, NouveauVersement } from '../lib/types'
import VersementForm from '../components/VersementForm'
import BoutonExporter from '../components/BoutonExporter'
import Chargement from '../components/Chargement'
import Pager from '../components/Pager'
import { exporterDimesExcelParDepartement, telechargerPdfDimes } from '../lib/export'

type CelluleEdit =
  | { kind: 'fidele'; fideleId: string; champ: 'carnet' | 'nom' | 'prenom'; valeur: string; orig: string }
  | { kind: 'montant'; fideleId: string; date: string; valeur: string; orig: number }

const PAGE = 20
const MOIS = ['Janv', 'Févr', 'Mars', 'Avr', 'Mai', 'Juin', 'Juil', 'Août', 'Sept', 'Oct', 'Nov', 'Déc']
const MOIS_LONGS = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre']
const num = (n: number): string => new Intl.NumberFormat('fr-FR').format(n)
const jjmmaaaa = (iso: string): string => iso.split('-').reverse().join('/')

function dimanches(annee: number, mois: number): string[] {
  const d = new Date(Date.UTC(annee, mois, 1))
  while (d.getUTCDay() !== 0) d.setUTCDate(d.getUTCDate() + 1)
  const out: string[] = []
  while (d.getUTCMonth() === mois) { out.push(d.toISOString().slice(0, 10)); d.setUTCDate(d.getUTCDate() + 7) }
  return out
}

export default function Dimes() {
  const { can } = useAuth()
  const [data, setData] = useState<DimesData | null>(null)
  const [mois, setMois] = useState(() => aujourdhui().slice(0, 7))
  const [anneeVue, setAnneeVue] = useState(() => Number(aujourdhui().slice(0, 4)))
  const [anneePicker, setAnneePicker] = useState(() => Number(aujourdhui().slice(0, 4)))
  const [vue, setVue] = useState<'mensuelle' | 'annuelle'>('mensuelle')
  const [periodeOuverte, setPeriodeOuverte] = useState(false)
  const [dep, setDep] = useState('')
  const [exportPdfEnCours, setExportPdfEnCours] = useState(false)
  const [exportExcelEnCours, setExportExcelEnCours] = useState(false)
  const [impression, setImpression] = useState(false)
  const [edit, setEdit] = useState<CelluleEdit | null>(null)
  const [q, setQ] = useState('')
  const [page, setPage] = useState(1)
  const [ajout, setAjout] = useState(false)
  const [msg, setMsg] = useState('')

  const periodeRef = useRef<HTMLDivElement>(null)
  const ignoreBlurRef = useRef(false)
  const savingRef = useRef(false)

  useEffect(() => { void getDimes().then(setData) }, [])

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (periodeRef.current && !periodeRef.current.contains(e.target as Node)) setPeriodeOuverte(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPeriodeOuverte(false)
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [])

  const anneeMois = Number(mois.slice(0, 4))
  const m = Number(mois.slice(5, 7))
  const annee = vue === 'mensuelle' ? anneeMois : anneeVue

  useEffect(() => {
    if (!impression) return
    const titreOrig = document.title
    const depSlug = dep ? `-${dep.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-')}` : ''
    document.title = `dimes-${vue === 'mensuelle' ? mois : anneeVue}${depSlug}`
    const t = setTimeout(() => {
      window.print()
      document.title = titreOrig
      setImpression(false)
    }, 150)
    return () => {
      clearTimeout(t)
      document.title = titreOrig
    }
  }, [impression, vue, mois, anneeVue, dep])

  const anneesDisponibles = useMemo(() => {
    const anneeActuelle = Number(aujourdhui().slice(0, 4))
    const set = new Set<number>([anneeVue, anneeActuelle])
    for (let y = anneeActuelle - 4; y <= anneeActuelle + 1; y++) set.add(y)
    for (const v of data?.versements ?? []) {
      const y = Number(v.date.slice(0, 4))
      if (Number.isFinite(y) && y > 2000) set.add(y)
    }
    return [...set].sort((a, b) => b - a)
  }, [data, anneeVue])

  const hasNonClasse = useMemo(
    () => (data?.membres ?? []).some((x) => departementDe(x.departement) === NON_CLASSE),
    [data],
  )

  // Vue mensuelle : une colonne par dimanche ; vue annuelle : une colonne par mois
  const cols = useMemo(
    () => vue === 'mensuelle'
      ? dimanches(annee, m - 1).map((d) => ({ key: d, label: jjmmaaaa(d) }))
      : MOIS.map((l, i) => ({ key: `${annee}-${String(i + 1).padStart(2, '0')}`, label: l })),
    [vue, annee, m],
  )

  const lignes = useMemo(() => {
    const montant = (id: string, key: string): number =>
      (data?.versements ?? []).filter((v) => v.fideleId === id && (vue === 'mensuelle' ? v.date === key : v.date.startsWith(key)))
        .reduce((s, v) => s + v.montant, 0)
    const recherche = q.trim().toLowerCase()
    return (data?.membres ?? [])
      .filter((x) =>
        (!dep || departementDe(x.departement) === dep) &&
        (!recherche || `${x.nom} ${x.prenom} ${x.carnet}`.toLowerCase().includes(recherche)),
      )
      .map((x) => { const v = cols.map((c) => montant(x.id, c.key)); return { ...x, v, total: v.reduce((a, b) => a + b, 0) } })
  }, [data, q, dep, cols, vue])

  const pages = Math.max(1, Math.ceil(lignes.length / PAGE))
  const pageCourante = Math.min(page, pages)
  const affichees = impression ? lignes : lignes.slice((pageCourante - 1) * PAGE, pageCourante * PAGE)
  const totaux = cols.map((_, i) => lignes.reduce((s, l) => s + l.v[i], 0))
  const totalGeneral = totaux.reduce((a, b) => a + b, 0)

  const handleVersementSave = (v: NouveauVersement) => {
    setData((d) => d ? { ...d, versements: [...d.versements, v] } : d)
    setAjout(false)
    setMsg('Versement enregistré avec succès.')
    setTimeout(() => setMsg(''), 4000)
    void getDimes().then(setData)
  }

  const demarrerEditFidele = (id: string, champ: 'carnet' | 'nom' | 'prenom', valeur: string) => {
    if (!can('fideles', 'modifier')) {
      notifier(false, "Vous n'avez pas la permission de modifier les fidèles.")
      return
    }
    ignoreBlurRef.current = false
    setEdit({ kind: 'fidele', fideleId: id, champ, valeur, orig: valeur })
  }

  const demarrerEditMontant = (id: string, colKey: string, montantActuel: number) => {
    if (vue === 'annuelle') {
      const mIndex = Number(colKey.slice(5, 7)) - 1
      setMois(colKey)
      setAnneeVue(Number(colKey.slice(0, 4)))
      setVue('mensuelle')
      setPage(1)
      notifier(true, `Vue mensuelle ouverte pour ${MOIS_LONGS[mIndex]} ${colKey.slice(0, 4)}. Double-cliquez sur un dimanche pour éditer.`)
      return
    }
    if (montantActuel === 0 && !can('dimes', 'ajouter')) {
      notifier(false, "Vous n'avez pas la permission d'ajouter un versement.")
      return
    }
    if (montantActuel > 0 && !can('dimes', 'modifier')) {
      notifier(false, "Vous n'avez pas la permission de modifier une dîme.")
      return
    }
    ignoreBlurRef.current = false
    setEdit({ kind: 'montant', fideleId: id, date: colKey, valeur: montantActuel ? String(montantActuel) : '', orig: montantActuel })
  }

  const validerEdit = async () => {
    if (ignoreBlurRef.current) {
      ignoreBlurRef.current = false
      return
    }
    if (savingRef.current || !edit) return
    const courant = edit
    setEdit(null)

    if (courant.kind === 'fidele') {
      const val = courant.valeur.trim()
      if (!val || val === courant.orig) return
      savingRef.current = true
      try {
        const r = await updateFidele(courant.fideleId, { [courant.champ]: val })
        if (!r.ok) { notifier(false, r.erreur ?? 'La modification a échoué.'); return }
        setData((d) => d ? { ...d, membres: d.membres.map((x) => x.id === courant.fideleId ? { ...x, [courant.champ]: val } : x) } : d)
        notifier(true, 'Fidèle mis à jour.')
      } finally {
        savingRef.current = false
      }
      return
    }

    const brut = courant.valeur.trim()
    if (!brut && courant.orig === 0) return
    const n = Number(brut.replace(/\s+/g, ''))
    if (n === courant.orig) return
    if (courant.orig > 0 && n === 0) {
      let existants = (data?.versements ?? []).filter((v) => v.fideleId === courant.fideleId && v.date === courant.date)
      let cible = existants[existants.length - 1]
      if (!cible?.id) {
        const fresh = await getDimes()
        setData(fresh)
        existants = fresh.versements.filter((v) => v.fideleId === courant.fideleId && v.date === courant.date)
        cible = existants[existants.length - 1]
      }
      if (!cible?.id) {
        notifier(false, 'Versement introuvable pour cette date.')
        return
      }
      const ok = await confirmer(
        `Êtes-vous sûr de vouloir supprimer ce versement de ${fcfa(cible.montant)} ?`,
        { titre: 'Supprimer le versement', confirmer: 'Supprimer', danger: true },
      )
      if (!ok) return
      savingRef.current = true
      try {
        const r = await supprimerDime(cible.id)
        if (!r.ok) { notifier(false, r.erreur ?? 'La suppression a échoué.'); return }
        setData((d) => d ? { ...d, versements: d.versements.filter((v) => v.id !== cible!.id) } : d)
        notifier(true, 'Versement supprimé.')
      } finally {
        savingRef.current = false
      }
      return
    }
    if (!Number.isFinite(n) || n <= 0) {
      notifier(false, courant.orig > 0 ? 'Le montant doit être supérieur à 0.' : 'Saisissez un montant supérieur à 0.')
      return
    }

    if (courant.orig === 0) {
      savingRef.current = true
      try {
        const r = await addVersement({ fideleId: courant.fideleId, date: courant.date, montant: n, mode: 'Espèces' })
        if (!r.ok || !r.versement) { notifier(false, r.erreur ?? "L'enregistrement a échoué."); return }
        setData((d) => d ? { ...d, versements: [...d.versements, r.versement!] } : d)
        notifier(true, `Versement de ${fcfa(n)} enregistré.`)
      } finally {
        savingRef.current = false
      }
      return
    }

    let existants = (data?.versements ?? []).filter((v) => v.fideleId === courant.fideleId && v.date === courant.date)
    let cible = existants[existants.length - 1]
    if (!cible?.id) {
      const fresh = await getDimes()
      setData(fresh)
      existants = fresh.versements.filter((v) => v.fideleId === courant.fideleId && v.date === courant.date)
      cible = existants[existants.length - 1]
    }
    if (!cible?.id) {
      notifier(false, 'Versement introuvable pour cette date.')
      return
    }

    const autres = existants.slice(0, -1).reduce((s, v) => s + v.montant, 0)
    const nouveauMontantCible = n - autres
    if (nouveauMontantCible <= 0) {
      notifier(false, 'Plusieurs versements existent pour ce jour : le total ne peut pas être inférieur aux autres saisies.')
      return
    }

    savingRef.current = true
    try {
      const r = await updateVersement(cible.id, nouveauMontantCible)
      if (!r.ok) { notifier(false, r.erreur ?? 'La correction a échoué.'); return }
      setData((d) => d ? {
        ...d,
        versements: d.versements.map((v) => v.id === cible!.id ? { ...v, montant: nouveauMontantCible } : v),
      } : d)
      notifier(true, `Montant mis à jour : ${fcfa(n)}.`)
    } finally {
      savingRef.current = false
    }
  }

  const libellePeriode = vue === 'mensuelle' ? `${MOIS_LONGS[m - 1]} ${anneeMois}` : `Année ${anneeVue}`
  const libelleFiltreDep = dep ? libelleDepartement(dep) : 'Tous les départements'

  const exporterExcel = async () => {
    const depSlug = dep ? `-${dep.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-')}` : ''
    setExportExcelEnCours(true)
    try {
      await exporterDimesExcelParDepartement({
        nomFichier: `dimes-${vue === 'mensuelle' ? mois : anneeVue}${depSlug}.xlsx`,
        periode: vue === 'mensuelle' ? `${libellePeriode} (Vue mensuelle)` : `${libellePeriode} (Vue annuelle)`,
        departementFiltre: dep || undefined,
        recherche: q.trim() || undefined,
        colonnes: cols.map((c) => c.label),
        lignes: lignes.map((l) => ({
          carnet: l.carnet,
          nom: l.nom,
          prenom: l.prenom,
          departement: l.departement,
          valeurs: l.v,
          total: l.total,
        })),
      })
      notifier(true, 'Excel téléchargé avec succès.')
    } catch {
      notifier(false, 'Impossible de générer le fichier Excel.')
    } finally {
      setExportExcelEnCours(false)
    }
  }

  const exporterPdf = async () => {
    setExportPdfEnCours(true)
    try {
      const depSlug = dep ? `-${dep.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-')}` : ''
      await telechargerPdfDimes({
        nomFichier: `dimes-${vue === 'mensuelle' ? mois : anneeVue}${depSlug}.pdf`,
        periode: vue === 'mensuelle' ? `${libellePeriode} (Vue mensuelle)` : `${libellePeriode} (Vue annuelle)`,
        departement: libelleFiltreDep,
        recherche: q.trim() || undefined,
        colonnes: cols.map((c) => c.label),
        lignes: lignes.map((l) => ({ carnet: l.carnet, nom: l.nom, prenom: l.prenom, valeurs: l.v, total: l.total })),
        totaux,
        totalGeneral,
      })
      notifier(true, 'PDF téléchargé avec succès.')
    } catch {
      notifier(false, 'Impossible de générer le PDF.')
    } finally {
      setExportPdfEnCours(false)
    }
  }

  const imprimer = () => {
    setImpression(true)
  }

  if (!data) return <Chargement label="Chargement des dîmes…" />

  return (
    <div className="page page-dimes">
      <div className="head">
        <div>
          <h1>Gestion des Dîmes</h1>
          <p className="sub">Tableau de suivi des contributions financières des fidèles (exprimé en FCFA).</p>
        </div>
        <div className="btns">
          {can('dimes', 'ajouter') && <button className="btn" onClick={() => { setMsg(''); setAjout(true) }}>Enregistrer un versement</button>}
          <BoutonExporter chargement={exportPdfEnCours || exportExcelEnCours} onPdf={exporterPdf} onExcel={exporterExcel} onImprimer={imprimer} />
        </div>
      </div>

      {msg && <p className="ok no-print" role="status">{msg}</p>}

      <div className="card tools dimes-tools no-print">
        <input
          className="dimes-search"
          placeholder="Rechercher par nom, prénom, N°…"
          value={q}
          onChange={(e) => { setQ(e.target.value); setPage(1) }}
        />

        <div className="dimes-periode" ref={periodeRef}>
          <button
            type="button"
            className="dimes-periode-btn"
            onClick={() => {
              if (!periodeOuverte) setAnneePicker(vue === 'mensuelle' ? anneeMois : anneeVue)
              setPeriodeOuverte((o) => !o)
            }}
            aria-expanded={periodeOuverte}
            aria-haspopup="dialog"
            aria-label="Filtrer par mois ou par année"
          >
            <span className="dimes-periode-val">
              <Calendar size={16} aria-hidden="true" />
              <span>{vue === 'mensuelle' ? `Mois : ${libellePeriode}` : libellePeriode}</span>
            </span>
            <ChevronDown size={16} className={periodeOuverte ? 'rot' : ''} aria-hidden="true" />
          </button>

          {periodeOuverte && (
            <div className="dimes-periode-menu" role="dialog" aria-label="Sélection de la période">
              <div className="dimes-periode-types" role="tablist" aria-label="Type de filtre">
                <button
                  type="button"
                  role="tab"
                  aria-selected={vue === 'mensuelle'}
                  className={vue === 'mensuelle' ? 'on' : ''}
                  onClick={() => { setVue('mensuelle'); setPage(1) }}
                >
                  <span>Mois</span>
                  {vue === 'mensuelle' && <Check size={14} aria-hidden="true" />}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={vue === 'annuelle'}
                  className={vue === 'annuelle' ? 'on' : ''}
                  onClick={() => { setVue('annuelle'); setPage(1) }}
                >
                  <span>Année</span>
                  {vue === 'annuelle' && <Check size={14} aria-hidden="true" />}
                </button>
              </div>

              {vue === 'mensuelle' ? (
                <div className="dimes-periode-contenu">
                  <div className="dimes-annee-nav">
                    <button type="button" onClick={() => setAnneePicker((a) => a - 1)} aria-label="Année précédente">
                      <ChevronLeft size={16} aria-hidden="true" />
                    </button>
                    <b>{anneePicker}</b>
                    <button type="button" onClick={() => setAnneePicker((a) => a + 1)} aria-label="Année suivante">
                      <ChevronRight size={16} aria-hidden="true" />
                    </button>
                  </div>
                  <div className="dimes-mois-grille">
                    {MOIS_LONGS.map((nomMois, idx) => {
                      const val = `${anneePicker}-${String(idx + 1).padStart(2, '0')}`
                      const actif = val === mois
                      return (
                        <button
                          type="button"
                          key={nomMois}
                          className={actif ? 'on' : ''}
                          onClick={() => {
                            setMois(val)
                            setAnneeVue(anneePicker)
                            setVue('mensuelle')
                            setPage(1)
                            setPeriodeOuverte(false)
                          }}
                        >
                          {nomMois}
                        </button>
                      )
                    })}
                  </div>
                </div>
              ) : (
                <div className="dimes-periode-contenu">
                  <div className="dimes-annees-liste">
                    {anneesDisponibles.map((y) => (
                      <button
                        type="button"
                        key={y}
                        className={y === anneeVue ? 'on' : ''}
                        onClick={() => {
                          setAnneeVue(y)
                          setVue('annuelle')
                          setPage(1)
                          setPeriodeOuverte(false)
                        }}
                      >
                        <span>{y}</span>
                        {y === anneeVue && <Check size={14} aria-hidden="true" />}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <select
          className="dimes-dep"
          value={dep}
          onChange={(e) => { setDep(e.target.value); setPage(1) }}
          aria-label="Filtrer par département"
        >
          <option value="">Tous les départements</option>
          {DEPARTEMENTS.map((d) => (
            <option key={d} value={d}>{libelleDepartement(d)}</option>
          ))}
          {hasNonClasse && <option value={NON_CLASSE}>{NON_CLASSE}</option>}
        </select>
      </div>

      <div className="dimes-print-resume" aria-hidden={!impression}>
        <span><b>Période :</b> {vue === 'mensuelle' ? `${libellePeriode} (Vue mensuelle)` : `${libellePeriode} (Vue annuelle)`}</span>
        <span><b>Département :</b> {libelleFiltreDep}</span>
        {q.trim() && <span><b>Recherche :</b> « {q.trim()} »</span>}
        <span><b>Fidèles :</b> {lignes.length} — <b>Total :</b> {fcfa(totalGeneral)}</span>
      </div>

      <div className="card nopad">
        <div className="scroll">
          <table className="dimes">
            <thead><tr><th className="dimes-sticky">N°</th><th>Nom</th><th>Prénom</th>{cols.map((c) => <th key={c.key} className="r">{c.label}</th>)}<th className="r">Total</th></tr></thead>
            <tbody>
              {affichees.map((l) => {
                const editCarnet = edit?.kind === 'fidele' && edit.fideleId === l.id && edit.champ === 'carnet'
                const editNom = edit?.kind === 'fidele' && edit.fideleId === l.id && edit.champ === 'nom'
                const editPrenom = edit?.kind === 'fidele' && edit.fideleId === l.id && edit.champ === 'prenom'
                return (
                <tr key={l.id}>
                  <td
                    className="mono dimes-sticky dimes-edit-cell"
                    onDoubleClick={() => demarrerEditFidele(l.id, 'carnet', l.carnet)}
                    title="Double-cliquez pour modifier le matricule"
                  >
                    <span className={editCarnet ? 'dimes-cell-val cache' : 'dimes-cell-val'}>{l.carnet}</span>
                    {editCarnet && (
                      <input
                        className="dimes-inline-input"
                        autoFocus
                        value={edit.valeur}
                        onChange={(e) => setEdit({ ...edit, valeur: e.target.value })}
                        onBlur={() => void validerEdit()}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur() }
                          else if (e.key === 'Escape') { ignoreBlurRef.current = true; setEdit(null) }
                        }}
                      />
                    )}
                  </td>
                  <td
                    className="dimes-edit-cell"
                    onDoubleClick={() => demarrerEditFidele(l.id, 'nom', l.nom)}
                    title="Double-cliquez pour modifier le nom"
                  >
                    <span className={editNom ? 'dimes-cell-val cache' : 'dimes-cell-val'}><b>{l.nom}</b></span>
                    {editNom && (
                      <input
                        className="dimes-inline-input"
                        autoFocus
                        value={edit.valeur}
                        onChange={(e) => setEdit({ ...edit, valeur: e.target.value })}
                        onBlur={() => void validerEdit()}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur() }
                          else if (e.key === 'Escape') { ignoreBlurRef.current = true; setEdit(null) }
                        }}
                      />
                    )}
                  </td>
                  <td
                    className="dimes-edit-cell"
                    onDoubleClick={() => demarrerEditFidele(l.id, 'prenom', l.prenom)}
                    title="Double-cliquez pour modifier le prénom"
                  >
                    <span className={editPrenom ? 'dimes-cell-val cache' : 'dimes-cell-val'}>{l.prenom}</span>
                    {editPrenom && (
                      <input
                        className="dimes-inline-input"
                        autoFocus
                        value={edit.valeur}
                        onChange={(e) => setEdit({ ...edit, valeur: e.target.value })}
                        onBlur={() => void validerEdit()}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur() }
                          else if (e.key === 'Escape') { ignoreBlurRef.current = true; setEdit(null) }
                        }}
                      />
                    )}
                  </td>
                  {l.v.map((x, i) => {
                    const colKey = cols[i].key
                    const enEdition = edit?.kind === 'montant' && edit.fideleId === l.id && edit.date === colKey
                    return (
                      <td
                        key={colKey}
                        className="r dimes-edit-cell"
                        onDoubleClick={() => demarrerEditMontant(l.id, colKey, x)}
                        title={vue === 'mensuelle' ? 'Double-cliquez pour modifier le montant' : 'Double-cliquez pour ouvrir ce mois et éditer'}
                      >
                        <span className={enEdition ? 'dimes-cell-val cache' : 'dimes-cell-val'}>{num(x)}</span>
                        {enEdition && (
                          <input
                            type="number"
                            min={0}
                            className="dimes-inline-input num"
                            autoFocus
                            value={edit.valeur}
                            onChange={(e) => setEdit({ ...edit, valeur: e.target.value })}
                            onBlur={() => void validerEdit()}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur() }
                              else if (e.key === 'Escape') { ignoreBlurRef.current = true; setEdit(null) }
                            }}
                          />
                        )}
                      </td>
                    )
                  })}
                  <td className="r tot">{num(l.total)}</td>
                </tr>
                )
              })}
              {!affichees.length && <tr><td colSpan={cols.length + 4} className="vide">Aucun fidèle ne correspond à ces filtres.</td></tr>}
            </tbody>
            <tfoot><tr><td className="dimes-sticky">TOTAL</td><td colSpan={2}>GÉNÉRAL</td>{totaux.map((t, i) => <td key={i} className="r">{num(t)}</td>)}<td className="r tot">{num(totalGeneral)}</td></tr></tfoot>
          </table>
        </div>
        <Pager
          page={pageCourante}
          pages={pages}
          onPage={setPage}
          texte={`Affichage de ${lignes.length ? (pageCourante - 1) * PAGE + 1 : 0} à ${Math.min(pageCourante * PAGE, lignes.length)} sur ${(q || dep) ? lignes.length : data?.totalFideles ?? 0} fidèles • Double-cliquez sur une cellule pour éditer`}
        />
      </div>

      <div className="dimes-print-signatures" aria-hidden={!impression}>
        <div>
          <b>Le Trésorier / Collaborateur</b>
          <span>Nom, date et signature :</span>
          <i />
        </div>
        <div>
          <b>Le Pasteur</b>
          <span>Signature et cachet :</span>
          <i />
        </div>
      </div>

      {ajout && data && (
        <VersementForm
          membres={data.membres}
          onClose={() => setAjout(false)}
          onSaved={handleVersementSave}
        />
      )}
    </div>
  )
}
