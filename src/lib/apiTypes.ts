// Formes des objets renvoyés par l'API Laravel (dossier EEAD)
import type { Perms } from './types'

export interface BUser {
  id: string; nom: string; prenom: string; email: string; telephone: string | null
  role: 'pasteur' | 'collaborateur'; fonction: string | null; permissions: Perms | null
  is_active: boolean; created_at: string | null; derniere_connexion: string | null
  mot_de_passe_temporaire?: string | null
  email_envoye?: boolean
  email_erreur?: string | null
  doit_changer_mdp?: boolean
  acces_libre?: boolean
  horaires?: unknown
}
export interface BFidele {
  id: string; nom: string; prenom: string; numero_carnet: string; telephone?: string | null; adresse?: string | null
  sexe: string | null; departement: string | null; statut: string | null; email?: string | null; quartier: string | null
  date_adhesion: string | null; baptise: boolean; date_bapteme?: string | null; note_pastorale?: string | null; created_at: string
}
export interface BAuteur { id: string; nom: string; prenom: string }
export interface BDime {
  id: string; fidele_id: string; user_id: string | null; montant: string; date_collecte: string
  mode_paiement: string; reference_paiement?: string | null; culte: string; numero_recu: string | null; annulee: boolean; motif_annulation: string | null
  note_correction: string | null; created_at: string; fidele?: BFidele | null; enregistre_par?: BAuteur | null
}
export interface BOffrande {
  id: string; user_id: string | null; montant: string; date_collecte: string; description: string | null
  seance: string | null; categorie: string | null; mode_paiement: string; reference_paiement?: string | null; numero_recu: string | null
  annulee: boolean; motif_annulation: string | null; created_at: string; enregistre_par?: BAuteur | null
}
export interface BDepense {
  id: string; user_id: string | null; titre: string; montant: string; date_depense: string; categorie: string | null
  beneficiaire: string | null; description: string | null; justificatif_path: string | null; created_at: string
  enregistre_par?: BAuteur | null
}
export interface BHistorique {
  id: string; user_id: string | null; action: string; model_type: string | null; model_id: string | null
  details: { description?: string; montant?: string | number; ancien_montant?: string | number; nouveau_montant?: string | number; numero_recu?: string; [k: string]: unknown } | null
  created_at: string; user?: { id: string; nom: string; prenom: string; email: string } | null
}
export interface BCloture { id: string; date_collecte: string; user_id: string | null; nb_versements: number; total: string }

/** Nom affichable de l'auteur d'une opération. */
export const nomAuteur = (a?: BAuteur | null): string => (a ? `${a.prenom} ${a.nom}` : 'Registre papier')
