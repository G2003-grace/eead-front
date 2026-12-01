import { aujourdhui, DEPARTEMENTS, departementDe, fcfa, libelleDepartement, NON_CLASSE } from '../lib/config'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Calendar, Check, ChevronDown, ChevronLeft, ChevronRight, Download, FileSpreadsheet, FileText, Printer } from 'lucide-react'
import { useAuth } from '../lib/auth'
import { addVersement, getDimes, updateFidele, updateVersement } from '../lib/api'
import { notifier } from '../lib/dialogue'
import type { DimesData, NouveauVersement } from '../lib/types'
import VersementForm from '../components/VersementForm'
import { telechargerCsv, telechargerPdfDimes } from '../lib/export'

type CelluleEdit =
  | { kind: 'fidele'; fideleId: string; champ: 'carnet' | 'nom' | 'prenom'; valeur: string; orig: string }
  | { kind: 'montant'; fideleId: string; date: string; valeur: string; orig: number }

const PAGE = 10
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
  const [exportOuvert, setExportOuvert] = useState(false)
  const [exportPdfEnCours, setExportPdfEnCours] = useState(false)
  const [impression, setImpression] = useState(false)
  const [edit, setEdit] = useState<CelluleEdit | null>(null)
  const [q, setQ] = useState('')
  const [page, setPage] = useState(1)
  const [ajout, setAjout] = useState(false)
  const [msg, setMsg] = useState('')

  const periodeRef = useRef<HTMLDivElement>(null)
  const exportRef = useRef<HTMLDivElement>(null)
  const ignoreBlurRef = useRef(false)
  const savingRef = useRef(false)

  useEffect(() => { void getDimes().then(setData) }, [])

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (periodeRef.current && !periodeRef.current.contains(e.target as Node)) setPeriodeOuverte(false)
      if (exportRef.current && !exportRef.current.contains(e.target as Node)) setExportOuvert(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPeriodeOuverte(false)
        setExportOuvert(false)
      }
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

  const exporterExcel = () => {
    setExportOuvert(false)
    const depSlug = dep ? `-${dep.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-')}` : ''
    const rows: (string | number)[][] = [
      ['EEAD La Bénédiction — Rapport des Dîmes', vue === 'mensuelle' ? `Mois : ${libellePeriode}` : libellePeriode, `Département : ${libelleFiltreDep}`],
      [],
      ['N°', 'Nom', 'Prénom', 'Département', ...cols.map((c) => c.label), 'Total (FCFA)'],
      ...lignes.map((l) => [l.carnet, l.nom, l.prenom, libelleDepartement(departementDe(l.departement)), ...l.v, l.total]),
      ['TOTAL GÉNÉRAL', '', '', '', ...totaux, totalGeneral],
    ]
    telechargerCsv(`dimes-${vue === 'mensuelle' ? mois : anneeVue}${depSlug}.csv`, rows)
  }

  const exporterPdf = async () => {
    setExportOuvert(false)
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
    setExportOuvert(false)
    setImpression(true)
  }

  if (!data) return <div className="page">Chargement…</div>

  return (
    <div className="page page-dimes">
      <div className="head">
        <div>
          <h1>Rapport des Dîmes</h1>
          <p className="sub">Tableau de suivi des contributions financières des fidèles (exprimé en FCFA).</p>
        </div>
        <div className="btns">
          {can('dimes', 'ajouter') && <button className="btn" onClick={() => { setMsg(''); setAjout(true) }}>Enregistrer un versement</button>}
          <div className="export-wrap" ref={exportRef}>
            <button
              type="button"
              className="ghost avec-icone"
              disabled={exportPdfEnCours}
              onClick={() => setExportOuvert((o) => !o)}
              aria-expanded={exportOuvert}
              aria-haspopup="menu"
            >
              <Download size={16} aria-hidden="true" />
              <span>{exportPdfEnCours ? 'EXPORT...' : 'EXPORTER'}</span>
              <ChevronDown size={15} className={exportOuvert ? 'rot' : ''} aria-hidden="true" />
            </button>
            {exportOuvert && (
              <div className="export-menu" role="menu" aria-label="Format d'exportation">
                <button type="button" role="menuitem" onClick={() => void exporterPdf()}>
                  <FileText size={16} aria-hidden="true" />
                  <span>Exporter en PDF</span>
                </button>
                <button type="button" role="menuitem" onClick={exporterExcel}>
                  <FileSpreadsheet size={16} aria-hidden="true" />
                  <span>Exporter en Excel</span>
                </button>
                <button type="button" role="menuitem" onClick={imprimer}>
                  <Printer size={16} aria-hidden="true" />
                  <span>Imprimer</span>
                </button>
              </div>
            )}
          </div>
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
              {affichees.map((l) => (
                <tr key={l.id}>
                  <td
                    className="mono dimes-sticky dimes-edit-cell"
                    onDoubleClick={() => demarrerEditFidele(l.id, 'carnet', l.carnet)}
                    title="Double-cliquez pour modifier le matricule"
                  >
                    {edit?.kind === 'fidele' && edit.fideleId === l.id && edit.champ === 'carnet' ? (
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
                    ) : l.carnet}
                  </td>
                  <td
                    className="dimes-edit-cell"
                    onDoubleClick={() => demarrerEditFidele(l.id, 'nom', l.nom)}
                    title="Double-cliquez pour modifier le nom"
                  >
                    {edit?.kind === 'fidele' && edit.fideleId === l.id && edit.champ === 'nom' ? (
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
                    ) : <b>{l.nom}</b>}
                  </td>
                  <td
                    className="dimes-edit-cell"
                    onDoubleClick={() => demarrerEditFidele(l.id, 'prenom', l.prenom)}
                    title="Double-cliquez pour modifier le prénom"
                  >
                    {edit?.kind === 'fidele' && edit.fideleId === l.id && edit.champ === 'prenom' ? (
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
                    ) : l.prenom}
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
                        {enEdition ? (
                          <input
                            type="number"
                            min={1}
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
                        ) : num(x)}
                      </td>
                    )
                  })}
                  <td className="r tot">{num(l.total)}</td>
                </tr>
              ))}
              {!affichees.length && <tr><td colSpan={cols.length + 4} className="vide">Aucun fidèle ne correspond à ces filtres.</td></tr>}
            </tbody>
            <tfoot><tr><td className="dimes-sticky">TOTAL</td><td colSpan={2}>GÉNÉRAL</td>{totaux.map((t, i) => <td key={i} className="r">{num(t)}</td>)}<td className="r tot">{num(totalGeneral)}</td></tr></tfoot>
          </table>
        </div>
        <div className="pager">
          <small>Affichage de {lignes.length ? (pageCourante - 1) * PAGE + 1 : 0} à {Math.min(pageCourante * PAGE, lignes.length)} sur {(q || dep) ? lignes.length : data?.totalFideles ?? 0} fidèles • Double-cliquez sur une cellule pour éditer</small>
          <div>
            <button disabled={pageCourante === 1} onClick={() => setPage(pageCourante - 1)}>Précédent</button>
            {Array.from({ length: pages }, (_, i) => <button key={i} className={pageCourante === i + 1 ? 'on' : ''} onClick={() => setPage(i + 1)}>{i + 1}</button>)}
            <button disabled={pageCourante === pages} onClick={() => setPage(pageCourante + 1)}>Suivant</button>
          </div>
        </div>
      </div>

      <div className="dimes-print-signatures" aria-hidden={!impression}>
        <div>
          <b>Le Trésorier / Collaborateur</b>
          <span>Nom, date et signature :</span>
          <i />
        </div>
        <div>
          <b>Le Pasteur / Responsable</b>
          <span>Visa, signature et cachet :</span>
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
