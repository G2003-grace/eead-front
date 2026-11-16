import { useEffect, useMemo, useState } from 'react'
import { getDimes, getFideles } from '../collaborateur/collabApi'
import { dimanchesDuMois, MOIS_COURTS } from '../collaborateur/registresApi'
import { dateCourte, dernierDimanche, isoLocal, jourComplet, MOIS, num } from '../collaborateur/util'
import type { Dime, FideleC, Mode } from '../collaborateur/types'
import { fcfa, tendance } from '../lib/config'
import { telechargerCsv } from '../lib/export'
import Pager from '../components/Pager'

// Rapports des dîmes pour le pasteur : dimanche, mois, trimestre, semestre, année.
// Les données sont celles saisies par les collaborateurs (même source que l'espace collaborateur).
// TODO back-end : GET /rapports/dimes?du=&au= (dîmes validées et non annulées, RM-14)

type Periode = 'dimanche' | 'mois' | 'trimestre' | 'semestre' | 'annee'
const PERIODES: { id: Periode; label: string }[] = [
  { id: 'dimanche', label: 'Dimanche' }, { id: 'mois', label: 'Mensuel' }, { id: 'trimestre', label: 'Trimestriel' },
  { id: 'semestre', label: 'Semestriel' }, { id: 'annee', label: 'Annuel' },
]
const MODES: Mode[] = ['Espèces', 'Mobile Money', 'Virement bancaire']
const PAGE = 15
const deux = (n: number): string => String(n).padStart(2, '0')
const jjmm = (iso: string): string => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`
const auteur = (d: Dime): string => d.auteurNom ?? 'Registre papier'

/** Tous les dimanches d'une année, jusqu'à aujourd'hui, du plus récent au plus ancien. */
function dimanchesAnnee(annee: number): string[] {
  const auj = isoLocal(new Date())
  return Array.from({ length: 12 }, (_, i) => dimanchesDuMois(`${annee}-${deux(i + 1)}`)).flat().filter((d) => d <= auj).reverse()
}

interface Colonne { cle: string; label: string; contient: (date: string) => boolean }
interface Cadre { titre: string; sousTitre: string; debut: string; fin: string; colonnes: Colonne[]; precedent: [string, string]; fichier: string }

/** Bornes, colonnes et période précédente selon le type de rapport choisi. */
function cadre(p: Periode, annee: number, dimanche: string, mois: number, trim: number, sem: number): Cadre {
  const moisCol = (m: number): Colonne => ({ cle: `${annee}-${deux(m)}`, label: MOIS_COURTS[m - 1], contient: (d) => d.startsWith(`${annee}-${deux(m)}`) })
  const bornes = (m1: number, m2: number): [string, string] => [`${annee}-${deux(m1)}-01`, `${annee}-${deux(m2)}-31`]
  if (p === 'dimanche') {
    const prec = new Date(dimanche + 'T12:00:00'); prec.setDate(prec.getDate() - 7)
    const pd = isoLocal(prec)
    return { titre: `Rapport du ${jourComplet(dimanche).toLowerCase()}`, sousTitre: 'Liste de tous les fidèles qui ont payé leur dîme ce dimanche',
      debut: dimanche, fin: dimanche, colonnes: [], precedent: [pd, pd], fichier: `rapport-dimes-${dimanche}` }
  }
  if (p === 'mois') {
    const cle = `${annee}-${deux(mois)}`
    const pm = mois === 1 ? `${annee - 1}-12` : `${annee}-${deux(mois - 1)}`
    return { titre: `Rapport mensuel — ${MOIS[mois - 1]} ${annee}`, sousTitre: 'Dîmes de chaque fidèle, dimanche par dimanche',
      debut: `${cle}-01`, fin: `${cle}-31`, colonnes: dimanchesDuMois(cle).map((d) => ({ cle: d, label: `Dim. ${jjmm(d)}`, contient: (x) => x === d })),
      precedent: [`${pm}-01`, `${pm}-31`], fichier: `rapport-dimes-${cle}` }
  }
  if (p === 'trimestre') {
    const m1 = (trim - 1) * 3 + 1
    const prec: [string, string] = trim === 1 ? [`${annee - 1}-10-01`, `${annee - 1}-12-31`] : [`${annee}-${deux(m1 - 3)}-01`, `${annee}-${deux(m1 - 1)}-31`]
    return { titre: `Rapport trimestriel — T${trim} ${annee}`, sousTitre: `${MOIS[m1 - 1]} à ${MOIS[m1 + 1].toLowerCase()} ${annee}, mois par mois`,
      debut: bornes(m1, m1 + 2)[0], fin: bornes(m1, m1 + 2)[1], colonnes: [m1, m1 + 1, m1 + 2].map(moisCol), precedent: prec, fichier: `rapport-dimes-${annee}-T${trim}` }
  }
  if (p === 'semestre') {
    const m1 = sem === 1 ? 1 : 7
    const prec: [string, string] = sem === 1 ? [`${annee - 1}-07-01`, `${annee - 1}-12-31`] : [`${annee}-01-01`, `${annee}-06-31`]
    return { titre: `Rapport semestriel — S${sem} ${annee}`, sousTitre: `${MOIS[m1 - 1]} à ${MOIS[m1 + 4].toLowerCase()} ${annee}, mois par mois`,
      debut: bornes(m1, m1 + 5)[0], fin: bornes(m1, m1 + 5)[1], colonnes: Array.from({ length: 6 }, (_, i) => moisCol(m1 + i)), precedent: prec, fichier: `rapport-dimes-${annee}-S${sem}` }
  }
  return { titre: `Rapport annuel ${annee}`, sousTitre: 'Janvier à décembre, mois par mois',
    debut: `${annee}-01-01`, fin: `${annee}-12-31`, colonnes: Array.from({ length: 12 }, (_, i) => moisCol(i + 1)),
    precedent: [`${annee - 1}-01-01`, `${annee - 1}-12-31`], fichier: `rapport-dimes-${annee}` }
}

export default function RapportsDimes() {
  const [fideles, setFideles] = useState<FideleC[]>([])
  const [dimes, setDimes] = useState<Dime[]>([])
  const [charge, setCharge] = useState(false)
  const [initial] = useState(() => { const d = dernierDimanche(); return { d, a: Number(d.slice(0, 4)), m: Number(d.slice(5, 7)), edite: dateCourte(isoLocal(new Date())), auj: isoLocal(new Date()) } })
  const [periode, setPeriode] = useState<Periode>('dimanche')
  const [annee, setAnnee] = useState(initial.a)
  const [dimanche, setDimanche] = useState(initial.d)
  const [mois, setMois] = useState(initial.m)
  const [trim, setTrim] = useState(Math.ceil(initial.m / 3))
  const [sem, setSem] = useState(initial.m <= 6 ? 1 : 2)
  const [vue, setVue] = useState<'payes' | 'absents' | 'tous'>('payes')
  const [tri, setTri] = useState<'nom' | 'total' | 'carnet'>('nom')
  const [q, setQ] = useState('')
  const [page, setPage] = useState(1)
  const [toutImprimer, setToutImprimer] = useState(false)

  useEffect(() => {
    void Promise.all([getFideles(), getDimes()]).then(([f, d]) => { setFideles(f); setDimes(d); setCharge(true) })
  }, [])

  const c = useMemo(() => cadre(periode, annee, dimanche, mois, trim, sem), [periode, annee, dimanche, mois, trim, sem])
  const dansPeriode = useMemo(() => dimes.filter((d) => d.date >= c.debut && d.date <= c.fin), [dimes, c])
  const precedent = useMemo(() => dimes.filter((d) => d.date >= c.precedent[0] && d.date <= c.precedent[1]), [dimes, c])
  const fidele = useMemo(() => new Map(fideles.map((f) => [f.id, f])), [fideles])

  const annees = useMemo(() => [...new Set([initial.a, ...dimes.map((d) => Number(d.date.slice(0, 4)))])].sort((a, b) => b - a), [dimes, initial.a])
  const dimanchesListe = useMemo(() => dimanchesAnnee(annee), [annee])
  const parDimanche = useMemo(() => {
    const m = new Map<string, number>()
    for (const d of dimes) m.set(d.date, (m.get(d.date) ?? 0) + 1)
    return m
  }, [dimes])

  // Indicateurs
  const total = dansPeriode.reduce((s, d) => s + d.montant, 0)
  const totalPrec = precedent.reduce((s, d) => s + d.montant, 0)
  const payeurs = new Set(dansPeriode.map((d) => d.fideleId))
  const taux = fideles.length ? (payeurs.size / fideles.length) * 100 : 0
  const parMode = MODES.map((m) => ({ m, v: dansPeriode.filter((d) => d.mode === m).reduce((s, d) => s + d.montant, 0) }))

  // Lignes du tableau : une par fidèle
  const lignes = useMemo(() => {
    const l = fideles.map((f) => {
      const siennes = dansPeriode.filter((d) => d.fideleId === f.id)
      return { f, siennes, v: c.colonnes.map((col) => siennes.filter((d) => col.contient(d.date)).reduce((s, d) => s + d.montant, 0)), total: siennes.reduce((s, d) => s + d.montant, 0) }
    })
    return l
      .filter((x) => (vue === 'tous' || (vue === 'payes' ? x.total > 0 : x.total === 0)) &&
        `${x.f.carnet} ${x.f.nom} ${x.f.prenom}`.toLowerCase().includes(q.toLowerCase()))
      .sort((a, b) => tri === 'total' ? b.total - a.total : tri === 'carnet' ? a.f.carnet.localeCompare(b.f.carnet) : `${a.f.nom} ${a.f.prenom}`.localeCompare(`${b.f.nom} ${b.f.prenom}`))
  }, [fideles, dansPeriode, c, vue, q, tri])

  // Vue « dimanche » : une ligne par versement
  const versements = useMemo(() => dansPeriode
    .filter((d) => { const f = fidele.get(d.fideleId); return !!f && `${f.carnet} ${f.nom} ${f.prenom}`.toLowerCase().includes(q.toLowerCase()) })
    .sort((a, b) => tri === 'total' ? b.montant - a.montant : tri === 'carnet' ? (fidele.get(a.fideleId)?.carnet ?? '').localeCompare(fidele.get(b.fideleId)?.carnet ?? '')
      : `${fidele.get(a.fideleId)?.nom} ${fidele.get(a.fideleId)?.prenom}`.localeCompare(`${fidele.get(b.fideleId)?.nom} ${fidele.get(b.fideleId)?.prenom}`)), [dansPeriode, fidele, q, tri])

  const listeDimanche = periode === 'dimanche' && vue === 'payes'
  const nbLignes = listeDimanche ? versements.length : lignes.length
  const pages = Math.max(1, Math.ceil(nbLignes / PAGE))
  // À l'impression, toutes les lignes sont affichées (pas seulement la page courante)
  const debut = toutImprimer ? 0 : (page - 1) * PAGE
  const taille = toutImprimer ? nbLignes : PAGE
  const imprimer = () => { setToutImprimer(true); setTimeout(() => { window.print(); setToutImprimer(false) }, 100) }
  const totauxCol = c.colonnes.map((_, i) => lignes.reduce((s, l) => s + l.v[i], 0))
  const totalLignes = listeDimanche ? versements.reduce((s, d) => s + d.montant, 0) : lignes.reduce((s, l) => s + l.total, 0)
  const reinit = <T,>(f: (v: T) => void) => (v: T) => { f(v); setPage(1) }

  const exporter = () => {
    const tete: (string | number)[][] = [['EEAD La Bénédiction — ' + c.titre], [c.sousTitre], [`Total : ${total} FCFA`, `Fidèles ayant payé : ${payeurs.size} / ${fideles.length}`, `Versements : ${dansPeriode.length}`], []]
    if (listeDimanche) {
      telechargerCsv(`${c.fichier}.csv`, [...tete, ['N°', 'Carnet', 'Nom', 'Prénom', 'Mode', 'Heure', 'Saisi par', 'Reçu', 'Montant (FCFA)'],
        ...versements.map((d, i) => { const f = fidele.get(d.fideleId); return [i + 1, f?.carnet ?? '', f?.nom ?? '', f?.prenom ?? '', d.mode, d.heure.slice(0, 5), auteur(d), d.recu, d.montant] }),
        ['', '', '', '', '', '', '', 'TOTAL', totalLignes]])
    } else {
      telechargerCsv(`${c.fichier}.csv`, [...tete, ['Carnet', 'Nom', 'Prénom', ...c.colonnes.map((x) => x.label), 'Versements', 'Total (FCFA)'],
        ...lignes.map((l) => [l.f.carnet, l.f.nom, l.f.prenom, ...l.v, l.siennes.length, l.total]),
        ['TOTAL', '', '', ...totauxCol, lignes.reduce((s, l) => s + l.siennes.length, 0), totalLignes]])
    }
  }

  if (!charge) return <div className="page">Chargement…</div>

  return (
    <div className="page rapport-dimes">
      <div className="head">
        <div><h1>Dîmes par fidèle</h1><p className="sub">Qui a payé sa dîme, par dimanche, mois, trimestre, semestre ou année.</p></div>
        <div className="btns">
          <button className="ghost" onClick={imprimer}>Imprimer / PDF</button>
          <button className="btn" onClick={exporter}>Exporter Excel (CSV)</button>
        </div>
      </div>

      <div className="card tools wrap no-print">
        <div className="seg" role="group" aria-label="Type de rapport">
          {PERIODES.map((p) => <button key={p.id} className={periode === p.id ? 'on' : ''} onClick={() => { setPeriode(p.id); setPage(1) }}>{p.label}</button>)}
        </div>
        <select value={annee} onChange={(e) => { const a = Number(e.target.value); setAnnee(a); setPage(1); const l = dimanchesAnnee(a); if (l.length) setDimanche(l[0]) }} aria-label="Année">
          {annees.map((a) => <option key={a} value={a}>{a}</option>)}
        </select>
        {periode === 'dimanche' && (
          <select value={dimanche} onChange={(e) => reinit(setDimanche)(e.target.value)} aria-label="Dimanche">
            {dimanchesListe.map((d) => <option key={d} value={d}>{dateCourte(d)} — {parDimanche.get(d) ?? 0} versement{(parDimanche.get(d) ?? 0) > 1 ? 's' : ''}</option>)}
            {!dimanchesListe.includes(dimanche) && <option value={dimanche}>{dateCourte(dimanche)}</option>}
          </select>
        )}
        {periode === 'mois' && <select value={mois} onChange={(e) => reinit(setMois)(Number(e.target.value))} aria-label="Mois">{MOIS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}</select>}
        {periode === 'trimestre' && <select value={trim} onChange={(e) => reinit(setTrim)(Number(e.target.value))} aria-label="Trimestre">{[1, 2, 3, 4].map((t) => <option key={t} value={t}>T{t} ({MOIS_COURTS[(t - 1) * 3]} – {MOIS_COURTS[(t - 1) * 3 + 2]})</option>)}</select>}
        {periode === 'semestre' && <select value={sem} onChange={(e) => reinit(setSem)(Number(e.target.value))} aria-label="Semestre"><option value={1}>S1 (janv. – juin)</option><option value={2}>S2 (juil. – déc.)</option></select>}
      </div>

      <div className="card rapport-titre">
        <h2>{c.titre}</h2>
        <p className="sub">{c.sousTitre}.{periode !== 'dimanche' && c.debut <= initial.auj && c.fin >= initial.auj && <b> Période en cours : les chiffres ne sont pas encore définitifs.</b>} Édité le {initial.edite}.</p>
      </div>

      <div className="stats quatre">
        <div className="card stat"><span>Total des dîmes</span><b>{fcfa(total)}</b>
          <small className={total >= totalPrec ? 'vert' : 'rouge-t'}>{totalPrec ? `${tendance(((total - totalPrec) / totalPrec) * 100)} vs ${periode === 'dimanche' ? 'dimanche précédent' : 'période précédente'}` : 'Pas de données sur la période précédente'}</small></div>
        <div className="card stat"><span>Fidèles ayant payé</span><b>{payeurs.size} / {fideles.length}</b><small>{taux.toFixed(1).replace('.', ',')} % de participation • {fideles.length - payeurs.size} sans dîme</small></div>
        <div className="card stat"><span>Versements</span><b>{dansPeriode.length}</b><small>Moyenne : {fcfa(dansPeriode.length ? Math.round(total / dansPeriode.length) : 0)}</small></div>
        <div className="card stat"><span>Par mode de paiement</span>
          {parMode.map((x) => <small key={x.m} className="ligne-mode"><span>{x.m}</span><b>{fcfa(x.v)}</b></small>)}</div>
      </div>

      <div className="card tools wrap no-print">
        <input placeholder="Rechercher un fidèle (nom, prénom, carnet)" value={q} onChange={(e) => reinit(setQ)(e.target.value)} aria-label="Recherche" />
        <div className="seg" role="group" aria-label="Fidèles affichés">
          <button className={vue === 'payes' ? 'on' : ''} onClick={() => reinit(setVue)('payes')}>Ont payé ({payeurs.size})</button>
          <button className={vue === 'absents' ? 'on' : ''} onClick={() => reinit(setVue)('absents')}>N'ont pas payé ({fideles.length - payeurs.size})</button>
          <button className={vue === 'tous' ? 'on' : ''} onClick={() => reinit(setVue)('tous')}>Tous</button>
        </div>
        <select value={tri} onChange={(e) => reinit(setTri)(e.target.value as typeof tri)} aria-label="Tri">
          <option value="nom">Trier par nom</option><option value="carnet">Trier par carnet</option><option value="total">Trier par montant</option>
        </select>
      </div>

      <div className="card nopad">
        <div className="scroll">
          {listeDimanche ? (
            <table>
              <thead><tr><th>N°</th><th>Carnet</th><th>Nom</th><th>Prénom</th><th>Mode</th><th>Heure</th><th>Saisi par</th><th>Reçu</th><th className="r">Montant</th></tr></thead>
              <tbody>
                {versements.slice(debut, debut + taille).map((d, i) => { const f = fidele.get(d.fideleId); return (
                  <tr key={d.id}><td>{debut + i + 1}</td><td className="mono">{f?.carnet}</td><td><b>{f?.nom}</b></td><td>{f?.prenom}</td>
                    <td><span className="tag">{d.mode}</span></td><td>{d.heure.slice(0, 5)}</td><td>{auteur(d)}</td><td className="mono">{d.recu}</td><td className="r tot">{fcfa(d.montant)}</td></tr>) })}
                {!versements.length && <tr><td colSpan={9} className="vide">Aucune dîme enregistrée pour ce dimanche.</td></tr>}
              </tbody>
              <tfoot><tr><td colSpan={8}>TOTAL DU DIMANCHE ({versements.length} versements)</td><td className="r tot">{fcfa(totalLignes)}</td></tr></tfoot>
            </table>
          ) : (
            <table className="dimes">
              <thead><tr><th>Carnet</th><th>Nom</th><th>Prénom</th>{c.colonnes.map((x) => <th key={x.cle} className="r">{x.label}</th>)}<th className="r">Versements</th><th className="r">Total</th></tr></thead>
              <tbody>
                {lignes.slice(debut, debut + taille).map((l) => (
                  <tr key={l.f.id}><td className="mono">{l.f.carnet}</td><td><b>{l.f.nom}</b></td><td>{l.f.prenom}</td>
                    {l.v.map((x, i) => <td key={c.colonnes[i].cle} className="r">{x ? num(x) : '—'}</td>)}
                    <td className="r">{l.siennes.length}</td><td className="r tot">{num(l.total)}</td></tr>
                ))}
                {!lignes.length && <tr><td colSpan={c.colonnes.length + 5} className="vide">Aucun fidèle ne correspond à ces critères.</td></tr>}
              </tbody>
              <tfoot><tr><td colSpan={3}>TOTAL</td>{totauxCol.map((t, i) => <td key={c.colonnes[i].cle} className="r">{num(t)}</td>)}
                <td className="r">{lignes.reduce((s, l) => s + l.siennes.length, 0)}</td><td className="r tot">{num(totalLignes)}</td></tr></tfoot>
            </table>
          )}
        </div>
        <Pager page={page} pages={pages} onPage={setPage} texte={`Affichage de ${nbLignes ? debut + 1 : 0} à ${Math.min(debut + PAGE, nbLignes)} sur ${nbLignes} ${listeDimanche ? 'versements' : 'fidèles'}`} />
      </div>
      <p className="note">Seules les dîmes enregistrées (et non annulées) sont comptées. « Registre papier » : historique repris avant la mise en service de l'application.</p>
    </div>
  )
}
