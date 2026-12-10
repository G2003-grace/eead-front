import type { Perms } from '../lib/types'

// RM-13 : modes de paiement autorisés
export type Mode = 'Espèces' | 'Mobile Money' | 'Virement bancaire'
export type Statut = 'Membre' | 'Sous discipline' | null

export interface FideleC {
  id: string; carnet: string; nom: string; prenom: string; statut: Statut
  telephone: string; quartier: string; departement?: string
  membreDepuis: string; baptise: boolean; notePastorale?: string; visitePastorale?: string
}
// RM-09 : chaque opération porte son auteur (id du compte collaborateur)
export interface Dime { id: string; fideleId: string; date: string; heure: string; montant: number; mode: Mode; reference?: string; culte: string; recu: string; auteur?: string; auteurNom?: string }
export interface OffrandeC { id: string; date: string; heure: string; categorie?: string; seance: string; montant: number; recu: string; mode?: string; reference?: string; auteur?: string; auteurNom?: string }
export interface NouveauFideleC { nom: string; prenom: string; carnet: string; telephone: string; departement: string }

// Compte collaborateur (créé et configuré par le pasteur, §3.4)
export interface CompteCollab {
  id: string; nom: string; prenom: string; email: string; telephone: string
  role: string; depuis: string; actif: boolean; perms: Perms
}

// Journal des actions d'un collaborateur (§5.7)
export type TypeActionC = 'Connexion' | 'Ajout' | 'Modification' | 'Annulation' | 'Clôture' | 'Autre'
export type ModuleActionC = 'Session' | 'Dîmes' | 'Offrandes' | 'Fidèles' | 'Membres' | 'Comptes'
export interface ActionC {
  id: string; auteur: string; date: string; heure: string
  type: TypeActionC; module: ModuleActionC; description: string
  ancien?: number; nouveau?: number; montant?: number; ref?: string
}
