import { useCallback, useEffect, useState } from 'react'
import { getDashboard, getExportGlobalDashboard } from '../lib/api'
import { aujourdhui, DEPARTEMENTS, departementDe, fcfa, libelleDepartement, NON_CLASSE, tendance } from '../lib/config'
import type { DashboardData } from '../lib/types'
import GraphiqueFinances from '../components/GraphiqueFinances'
import BoutonExporter from '../components/BoutonExporter'
import Chargement from '../components/Chargement'
import { prevoir, sens } from '../lib/prevision'
import { useActualisation } from '../lib/useActualisation'
import { notifier } from '../lib/dialogue'
import { telechargerClasseurExcel, telechargerPdfTableau } from '../lib/export'
import type { FeuilleExcel } from '../lib/export'

const pct = (n: number, t: number): string => (t ? ((n / t) * 100).toFixed(1) : '0') + '%'
const MOIS_COURTS = ['Janv', 'Févr', 'Mars', 'Avr', 'Mai', 'Juin', 'Juil', 'Août', 'Sept', 'Oct', 'Nov', 'Déc']
/** Libellé d'un mois futur (« Déc 26 ») : distinct des mois passés affichés. */
const moisFutur = (k: number): string => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + k); return `${MOIS_COURTS[d.getMonth()]} ${String(d.getFullYear()).slice(2)}` }
const signe = (n: number): string => `${n < 0 ? '−' : ''}${fcfa(Math.abs(n))}`
const FLECHE = { hausse: '↗ en hausse', baisse: '↘ en baisse', stable: '→ stable' }
const CLASSE: Record<string, string> = { 'Dîme': 'tag', 'Offrande': 'tag', 'Don Spécial': 'tag Jeune' }

export default function Dashboard({ onVoirJournal }: { onVoirJournal?: () => void } = {}) {
  const [d, setD] = useState<DashboardData | null>(null)
  const [periode, setPeriode] = useState<6 | 12>(6)
  const [exportEnCours, setExportEnCours] = useState(false)
  const charger = useCallback(() => { void getDashboard().then(setD).catch(() => undefined) }, [])
  useEffect(() => { charger() }, [charger])
  useActualisation(charger) // recalcul automatique après chaque saisie, toutes les 30 s et au retour sur l'onglet
  if (!d) return <Chargement label="Chargement du tableau de bord…" />

  const total = d.dimes.total + d.offrandes.total + d.dons.total
  const mois = d.mois.slice(-periode)
  const solde = d.solde.entrees - d.solde.sorties
  // Bilan de la période affichée (6 mois ou 1 an), recalculé à chaque actualisation
  const entreesP = mois.reduce((s, x) => s + x.total, 0)
  const sortiesP = mois.reduce((s, x) => s + x.sorties, 0)
  const soldeP = entreesP - sortiesP
  // Prévisions : tendance des 6 derniers mois complets (le mois en cours n'est pas terminé)
  const complets = d.mois.slice(0, -1)
  const pE = prevoir(complets.map((x) => x.total))
  const pS = prevoir(complets.map((x) => x.sorties))
  const prev = pE && pS ? pE.map((e, k) => ({ e, s: pS[k] })) : null
  const cartes = [
    { nom: 'Total des dîmes', ...d.dimes, c: '' },
    { nom: 'Total des offrandes', ...d.offrandes, c: '' },
    { nom: 'Total des dépenses', ...d.depenses, c: 'rouge' },
  ]

  const exporterExcelGlobal = async () => {
    setExportEnCours(true)
    try {
      const g = await getExportGlobalDashboard()
      const dateExport = aujourdhui()
      const dimesValides = g.dimes.filter((x) => !x.annulee)
      const offrandesValides = g.offrandes.filter((x) => !x.annulee)
      const totalDimesGlobal = dimesValides.reduce((s, x) => s + x.montant, 0)
      const totalOffrandesGlobal = offrandesValides.reduce((s, x) => s + x.montant, 0)
      const totalDepensesGlobal = g.depenses.reduce((s, x) => s + x.montant, 0)

      const depsOrdre = [...DEPARTEMENTS, ...(g.fideles.some((f) => departementDe(f.departement) === NON_CLASSE) ? [NON_CLASSE] : [])]
      const repDeps = depsOrdre.map((dep) => {
        const eff = g.fideles.filter((f) => departementDe(f.departement) === dep).length
        const sumDimes = dimesValides.filter((x) => departementDe(x.departement) === dep).reduce((s, x) => s + x.montant, 0)
        return [libelleDepartement(dep), eff, sumDimes, totalDimesGlobal ? `${((sumDimes / totalDimesGlobal) * 100).toFixed(1)} %` : '0 %']
      })

      const feuilles: FeuilleExcel[] = [
        {
          nom: 'Synthèse globale',
          lignes: [
            ['EEAD La Bénédiction — Synthèse globale de la plateforme'],
            [`Exporté le : ${dateExport}   |   Période du bilan : ${periode} derniers mois`],
            [],
            ['Indicateur', 'Valeur / Montant (FCFA)', 'Détail / Évolution'],
            ['Dîmes (année en cours)', d.dimes.total, tendance(d.dimes.tendance)],
            ['Offrandes (année en cours)', d.offrandes.total, tendance(d.offrandes.tendance)],
            ['Dons (année en cours)', d.dons.total, tendance(d.dons.tendance)],
            ['Dépenses (année en cours)', d.depenses.total, tendance(d.depenses.tendance)],
            ['Mois en cours — Entrées', d.solde.entrees, 'Dîmes + offrandes du mois'],
            ['Mois en cours — Sorties', d.solde.sorties, 'Dépenses du mois'],
            ['Mois en cours — Solde', solde, solde >= 0 ? 'Excédent' : 'Déficit'],
            [`Bilan ${periode}M — Entrées`, entreesP, `Sur ${periode} derniers mois`],
            [`Bilan ${periode}M — Dépenses`, sortiesP, `Sur ${periode} derniers mois`],
            [`Bilan ${periode}M — Solde`, soldeP, soldeP >= 0 ? 'Excédent' : 'Déficit'],
            ['Cumul historique — Dîmes valides', totalDimesGlobal, `${dimesValides.length} versements valides (${g.dimes.length - dimesValides.length} annulés)`],
            ['Cumul historique — Offrandes valides', totalOffrandesGlobal, `${offrandesValides.length} collectes valides (${g.offrandes.length - offrandesValides.length} annulées)`],
            ['Cumul historique — Dépenses', totalDepensesGlobal, `${g.depenses.length} dépenses enregistrées`],
            ['Effectif total des fidèles', g.fideles.length, `${g.fideles.filter((f) => f.membre).length} membres validés`],
            ['Collaborateurs', g.collaborateurs.length, `${g.collaborateurs.filter((c) => c.actif).length} actifs`],
            [],
            ['Répartition par département (fidèles et dîmes cumulées)'],
            ['Département', 'Fidèles', 'Total dîmes (FCFA)', 'Part des dîmes'],
            ...repDeps,
            ['TOTAL', g.fideles.length, totalDimesGlobal, totalDimesGlobal ? '100 %' : '0 %'],
          ],
        },
        {
          nom: 'Évolution mensuelle',
          lignes: [
            ['EEAD La Bénédiction — Évolution mensuelle (12 derniers mois)'],
            [`Exporté le : ${dateExport}`],
            [],
            ['Mois', 'Entrées (FCFA)', 'Dépenses (FCFA)', 'Solde (FCFA)'],
            ...d.mois.map((m) => [m.label, m.total, m.sorties, m.total - m.sorties]),
            [
              'TOTAL',
              d.mois.reduce((s, m) => s + m.total, 0),
              d.mois.reduce((s, m) => s + m.sorties, 0),
              d.mois.reduce((s, m) => s + (m.total - m.sorties), 0),
            ],
          ],
        },
        {
          nom: 'Dîmes',
          lignes: [
            ['EEAD La Bénédiction — Toutes les dîmes'],
            [`Total versements : ${g.dimes.length} (${dimesValides.length} valides)`],
            [],
            ['Date', 'N° Carnet', 'Fidèle', 'Département', 'Mode', 'Culte', 'N° Reçu', 'Enregistré par', 'Statut', 'Montant (FCFA)'],
            ...g.dimes.map((x) => [
              x.date,
              x.carnet,
              x.fidele,
              libelleDepartement(departementDe(x.departement)),
              x.mode,
              x.culte,
              x.recu,
              x.auteur,
              x.annulee ? `Annulée${x.motifAnnulation ? ` (${x.motifAnnulation})` : ''}` : 'Valide',
              x.montant,
            ]),
            ['TOTAL (hors annulées)', '', '', '', '', '', '', '', '', totalDimesGlobal],
          ],
        },
        {
          nom: 'Offrandes et dons',
          lignes: [
            ['EEAD La Bénédiction — Toutes les offrandes et dons'],
            [`Total collectes : ${g.offrandes.length} (${offrandesValides.length} valides)`],
            [],
            ['Date', 'Catégorie', 'Précision / Séance', 'Mode', 'Notes / Libellé', 'Statut', 'Montant (FCFA)'],
            ...g.offrandes.map((o) => [
              o.date,
              o.categorie,
              o.detail,
              o.mode,
              o.note,
              o.annulee ? `Annulée${o.motifAnnulation ? ` (${o.motifAnnulation})` : ''}` : 'Valide',
              o.montant,
            ]),
            ['TOTAL (hors annulées)', '', '', '', '', '', totalOffrandesGlobal],
          ],
        },
        {
          nom: 'Dépenses',
          lignes: [
            ['EEAD La Bénédiction — Toutes les dépenses'],
            [`Total dépenses : ${g.depenses.length}`],
            [],
            ['Date', 'Libellé', 'Catégorie', 'Bénéficiaire', 'Description', 'Enregistré par', 'Justificatif', 'Montant (FCFA)'],
            ...g.depenses.map((x) => [
              x.date,
              x.titre,
              x.categorie,
              x.beneficiaire,
              x.description,
              x.auteur ?? '',
              x.justificatif ? 'Oui' : 'Non',
              x.montant,
            ]),
            ['TOTAL GÉNÉRAL', '', '', '', '', '', '', totalDepensesGlobal],
          ],
        },
        {
          nom: 'Fidèles',
          lignes: [
            ['EEAD La Bénédiction — Annuaire des fidèles'],
            [`Effectif total : ${g.fideles.length}`],
            [],
            ['N° Carnet', 'Nom', 'Prénom', 'Département', 'Statut', 'Téléphone', 'Email', 'Adresse', 'Date de baptême'],
            ...g.fideles.map((f) => [
              f.carnet,
              f.nom,
              f.prenom,
              libelleDepartement(departementDe(f.departement)),
              f.membre ? 'Membre' : 'Non membre',
              f.telephone,
              f.email,
              f.adresse,
              f.dateBapteme ?? '',
            ]),
          ],
        },
        {
          nom: 'Collaborateurs',
          lignes: [
            ['EEAD La Bénédiction — Équipe des collaborateurs'],
            [`Total comptes : ${g.collaborateurs.length}`],
            [],
            ['Nom', 'Prénom', 'Rôle / Fonction', 'Email', 'Téléphone', 'Statut', 'Dernière connexion'],
            ...g.collaborateurs.map((c) => [
              c.nom,
              c.prenom,
              c.role,
              c.email,
              c.telephone ?? '',
              c.actif ? 'Actif' : 'Désactivé',
              c.derniereConnexion ? c.derniereConnexion.slice(0, 16).replace('T', ' ') : 'Jamais',
            ]),
          ],
        },
        {
          nom: "Journal d'activité",
          lignes: [
            ["EEAD La Bénédiction — Journal d'activité global"],
            [`Nombre d'entrées : ${g.journal.length}`],
            [],
            ['Date & heure', 'Utilisateur', 'Email', 'Action', 'Module', 'Description'],
            ...g.journal.map((e) => [e.date, e.utilisateur, e.email, e.action, e.module, e.description]),
          ],
        },
      ]

      await telechargerClasseurExcel(`eead-donnees-globales-${dateExport}.xlsx`, feuilles)
      notifier(true, 'Export Excel global téléchargé (8 feuilles).')
    } catch {
      notifier(false, "Impossible de générer l'export global.")
    } finally {
      setExportEnCours(false)
    }
  }

  const exporterPdf = async () => {
    setExportEnCours(true)
    try {
      await telechargerPdfTableau({
        nomFichier: `eead-tableau-de-bord-${aujourdhui()}.pdf`,
        titreDocument: 'Synthèse du Tableau de bord',
        resume: [
          `Période affichée : ${periode} derniers mois`,
          `Dîmes (année) : ${fcfa(d.dimes.total)}`,
          `Offrandes (année) : ${fcfa(d.offrandes.total)}`,
          `Solde mois en cours : ${signe(solde)}`,
          `Solde ${periode}M : ${signe(soldeP)}`,
        ],
        entetes: ['Mois', 'Entrées (FCFA)', 'Dépenses (FCFA)', 'Solde (FCFA)'],
        lignes: mois.map((m) => [m.label, m.total, m.sorties, m.total - m.sorties]),
        pied: [`TOTAL (${periode}M)`, entreesP, sortiesP, soldeP],
        colonnesDroite: [1, 2, 3],
        colonnesGras: [0, 3],
      })
      notifier(true, 'PDF téléchargé avec succès.')
    } catch {
      notifier(false, 'Impossible de générer le PDF.')
    } finally {
      setExportEnCours(false)
    }
  }

  return (
    <div className="page">
      <div className="head">
        <div>
          <h1>Tableau de bord</h1>
          <p className="sub">Voici la synthèse de la gestion financière de l'église EEAD La Bénédiction.</p>
        </div>
        <div className="btns">
          <BoutonExporter chargement={exportEnCours} onPdf={exporterPdf} onExcel={exporterExcelGlobal} onImprimer={() => window.print()} />
        </div>
      </div>

      <div className="dash-top">
        <div className="card">
          <h2>Bienvenue cher Révérend</h2>
          <p className="sub">Suivez en temps réel les dîmes, offrandes, dépenses et l'activité des collaborateurs.</p>
        </div>
        <div className="card total-card bilan">
          <small>BILAN — {periode === 6 ? '6 DERNIERS MOIS' : '12 DERNIERS MOIS'}</small>
          <div className="bilan-ligne"><span>Entrées</span><span>{fcfa(entreesP)}</span></div>
          <div className="bilan-ligne"><span>Dépenses</span><span>{fcfa(sortiesP)}</span></div>
          <div className="bilan-ligne solde"><span>Solde</span><b className={soldeP < 0 ? 'negatif' : ''}>{signe(soldeP)}</b></div>
        </div>
      </div>

      <div className="three">
        {cartes.map((c) => (
          <div className="card" key={c.nom}>
            <span className={`tend ${c.c}`}>{tendance(c.tendance)}</span>
            <p className="sub">{c.nom}</p>
            <div className="big">{fcfa(c.total)}</div>
            <div className={`prog ${c.c}`}><i style={{ width: pct(c.total, total) }} /></div>
          </div>
        ))}
        <div className="card">
          <span className={`tend ${solde >= 0 ? '' : 'rouge'}`}>{solde >= 0 ? 'Excédent' : 'Déficit'}</span>
          <p className="sub">Solde du mois </p>
          <div className={`big ${solde >= 0 ? 'vert' : 'rouge-txt'}`}>{solde < 0 ? '−' : ''}{fcfa(Math.abs(solde))}</div>
          <small className="sub">Entrées {fcfa(d.solde.entrees)} <br /> Sorties {fcfa(d.solde.sorties)}</small>
        </div>
      </div>

      <div className="grid2">
        <div className="card">
          <div className="between">
            <div><h2>Entrées et dépenses</h2><p className="sub">Argent reçu (dîmes, offrandes) et argent dépensé — {periode} derniers mois</p></div>
            <div className="seg">
              <button className={periode === 6 ? 'on' : ''} onClick={() => setPeriode(6)}>6M</button>
              <button className={periode === 12 ? 'on' : ''} onClick={() => setPeriode(12)}>1A</button>
            </div>
          </div>
          <GraphiqueFinances mois={mois} />
        </div>
        <div className="colonne">
        <div className="card">
          <h2>Répartition</h2><p className="sub">Par type de contribution</p>
          {cartes.slice(0, 2).map((c) => (
            <div key={c.nom} className="rep">
              <div className="between"><span>{c.nom.replace('Total des ', '').replace(/^./, (x) => x.toUpperCase())}</span><span>{pct(c.total, total)}</span></div>
              <div className={`prog ${c.c}`}><i style={{ width: pct(c.total, total) }} /></div>
            </div>
          ))}
          <div style={{ borderTop: '1px solid #e5e7eb', marginTop: 12, paddingTop: 12 }}>
            <div className="rep">
              <div className="between"><span>Dépenses</span><span>{pct(d.depenses.total, total)}</span></div>
              <div className="prog rouge"><i style={{ width: pct(d.depenses.total, total) }} /></div>
            </div>
          </div>
          <p className="note">Total cumulé vérifié et audité</p>
        </div>
        <div className="card prevision">
          <h2>Prévision du mois prochain</h2><p className="sub">{moisFutur(1)} — d'après la tendance récente</p>
          {prev ? <>
            <div className="between"><span>Entrées attendues</span><b>{fcfa(prev[0].e)}</b></div>
            <small className="sub">{FLECHE[sens(complets.map((x) => x.total), prev[0].e)]}</small>
            <div className="between"><span>Dépenses attendues</span><b>{fcfa(prev[0].s)}</b></div>
            <small className="sub">{FLECHE[sens(complets.map((x) => x.sorties), prev[0].s)]}</small>
            <div className="between solde-prevu"><span>Solde attendu</span><b className={prev[0].e - prev[0].s < 0 ? 'rouge-txt' : 'vert'}>{signe(prev[0].e - prev[0].s)}</b></div>
            <p className="note">Estimation à titre indicatif.</p>
          </> : <p className="sub">Pas assez de données pour prévoir : il faut au moins 3 mois complets avec des entrées et des dépenses.</p>}
        </div>
        </div>
      </div>

      <div className="grid2">
        <div className="card">
          <h2>Transactions récentes</h2><p className="sub">10 derniers mouvements enregistrés sur les comptes</p>
          <div className="scroll">
            <table>
              <thead><tr><th>Fidèle / donateur</th><th>Catégorie</th><th>Date</th><th className="r">Montant</th></tr></thead>
              <tbody>
                {d.transactions.map((t) => (
                  <tr key={t.id}>
                    <td><b>{t.nom}</b></td>
                    <td><span className={CLASSE[t.categorie]}>{t.categorie}</span></td>
                    <td><small>{t.quand}</small></td><td className="r"><b>{fcfa(t.montant)}</b></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <div className="card activites-card">
          <div className="between activites-head">
            <div>
              <h2>Activité des collaborateurs</h2>
              <p className="sub">Actions administratives récentes</p>
            </div>
            {onVoirJournal && (
              <button type="button" className="voir-tout-lien" onClick={onVoirJournal}>
                Voir tout
              </button>
            )}
          </div>
          <div className="activites-liste">
            {d.activites.map((a) => (
              <div className="act" key={a.id}>
                <span className="av gris">{a.initiales}</span>
                <div className="act-corps">
                  <b title={a.nom}>{a.nom}</b>
                  <p className="act-texte" title={a.action}>{a.action}</p>
                  <small className="act-date">{a.quand}</small>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
