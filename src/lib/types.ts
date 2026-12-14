export type Module = 'dimes' | 'offrandes' | 'dons' | 'fideles' | 'rapports' | 'depenses' | 'budgets' | 'membres'
export type Action = 'voir' | 'ajouter' | 'modifier' | 'supprimer'
export type Perms = Partial<Record<Module, Partial<Record<Action, boolean>>>>

export interface Contribution { libelle: string; date: string; montant: number }

export interface Fidele {
  id: string
  carnet: string
  nom: string
  prenom: string
  departement: string
  telephone: string
  email: string
  adresse: string
  membre: boolean
  adhesion: string
  dateBapteme?: string | null
  contributions: Contribution[]
}

export interface HoraireCollaborateur {
  jour_semaine: number
  heure_debut: string
  heure_fin: string
  is_active: boolean
}

export interface Collaborateur {
  id: string
  nom: string
  prenom: string
  email: string
  role: string
  actif: boolean
  admin: boolean
  telephone?: string
  permissions?: Perms
  accesLibre?: boolean
  horaires?: HoraireCollaborateur[] | null
  derniereConnexion?: string | null
  motDePasse?: string | null // mot de passe temporaire, renvoyé une seule fois à la création
  emailEnvoye?: boolean
  emailErreur?: string | null
}

export interface Profil { id?: string; nom: string; prenom: string; role: string; actif?: boolean }

export interface MembreDime { id: string; carnet: string; nom: string; prenom: string; departement?: string }
export interface Versement { id?: string; fideleId: string; date: string; montant: number; mode?: string; reference?: string }
export interface DimesData { membres: MembreDime[]; versements: Versement[]; totalFideles: number }

export interface Transaction { id: string; nom: string; categorie: 'Dîme' | 'Offrande' | 'Don Spécial'; quand: string; montant: number }
export interface Activite { id: string; initiales: string; nom: string; action: string; quand: string }
export interface DashboardData {
  dimes: { total: number; tendance: number }
  offrandes: { total: number; tendance: number }
  dons: { total: number; tendance: number }
  depenses: { total: number; tendance: number }
  /** Mois en cours : entrées, sorties et solde */
  solde: { entrees: number; sorties: number }
  mois: { label: string; total: number; sorties: number }[]
  transactions: Transaction[]
  activites: Activite[]
}

export interface Parametres {
  fuseau: string
  derniereSauvegarde: string
  eglise: { nom: string; enregistrement: string; adresse: string; email: string; telephone: string }
  pasteur: { nom: string; prenom: string; email: string; telephone: string; doubleFacteur: boolean }
  notifications: { alerteDon: boolean; rapportHebdo: boolean }
}

export type Categorie = string
export type ModePaiement = 'Mobile Money' | 'Espèces' | 'Virement bancaire'
export interface Offrande { id: string; date: string; categorie: Categorie; detail: string; montant: number; mode: ModePaiement; reference?: string; note: string; annulee?: boolean; motifAnnulation?: string }
export interface OffrandesData {
  total: number
  stats: { totalMois: number; tendance: number; culte: number; nbCultes: number; projets: number; projetsPct: number; mobilePct: number }
  entrees: Offrande[]
}

export type TypeAction = 'Connexion' | 'Validation' | 'Création' | 'Modification' | 'Annulation'
export interface EntreeJournal { id: string; date: string; utilisateur: string; email: string; action: TypeAction; module: string; description: string }
export interface JournalData { total: number; stats: { aujourdhui: number; critiques: number; actifs: number }; entrees: EntreeJournal[] }

export interface TransactionRapport { id: string; date: string; type: 'Dîme' | 'Offrande' | 'Don Spécial' | 'Dépense'; donateur: string; detail?: string; collaborateur: string; methode: string; reference?: string; montant: number }
export interface RapportData {
  total: number
  totaux: { dimes: number; offrandes: number; dons: number; depenses: number }
  semaines: number[]
  semainesSorties: number[]
  tauxValidation: number
  transactions: TransactionRapport[]
}

export type NouveauFidele = Pick<Fidele, 'nom' | 'prenom' | 'carnet' | 'telephone' | 'departement' | 'dateBapteme'>
export type MajFidele = Partial<Pick<Fidele, 'nom' | 'prenom' | 'carnet' | 'telephone' | 'departement' | 'email' | 'adresse' | 'membre' | 'dateBapteme'>>

export interface NouveauVersement { fideleId: string; date: string; montant: number; mode?: ModePaiement; reference?: string }
export interface NouvelleOffrande { date: string; categorie: Categorie; detail: string; montant: number; mode: ModePaiement; reference?: string; note: string }
export interface NouveauCollaborateur { nom: string; prenom: string; email: string; role: string; telephone?: string }

export interface Budget {
  id: string
  annee: number
  categorie: string
  montantPrevu: number
  note?: string | null
}

/** Dépense (sortie d'argent) — champs de l'API Laravel */
export interface Depense {
  id: string
  titre: string
  montant: number
  date: string
  categorie: string
  beneficiaire: string
  description: string
  justificatif: boolean
  auteurId: string | null
  auteur: string
}
export interface NouvelleDepense { titre: string; montant: number; date: string; categorie: string; beneficiaire: string; description: string }
