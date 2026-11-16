// Valeurs par défaut de l'application (les données réelles viennent de l'API Laravel)
import type { Parametres, Perms } from './types'

const V = { voir: true }
const VA = { voir: true, ajouter: true }
// Modèles de permissions (§3.3, à valider par le pasteur)
export const MODELES: Record<string, Perms> = {
  'Trésorière': { dimes: VA, offrandes: VA, dons: VA, fideles: V, rapports: V, depenses: VA },
  'Comptable': { dimes: V, offrandes: V, dons: V, fideles: {}, rapports: V, depenses: V },
  'Secrétariat': { dimes: {}, offrandes: {}, dons: {}, fideles: { voir: true, ajouter: true, modifier: true }, rapports: {}, depenses: {} },
  'Saisie de culte': { dimes: { ajouter: true }, offrandes: { ajouter: true }, dons: {}, fideles: V, rapports: {}, depenses: {} },
  'Pasteur adjoint': { dimes: { voir: true, ajouter: true, modifier: true }, offrandes: { voir: true, ajouter: true, modifier: true }, dons: VA, fideles: VA, rapports: V, depenses: VA },
}

// Valeurs par défaut des paramètres (les valeurs réelles viennent de GET /parametres et GET /auth/me)
export const PARAMETRES: Parametres = {
  fuseau: 'UTC+1 (Bénin, Cotonou)',
  derniereSauvegarde: 'Gérée par le serveur (voir le technicien)',
  eglise: { nom: 'EEAD La Bénédiction', enregistrement: 'EEAD-REF-2018-994', adresse: 'Avenue Principale, Quartier Résidentiel, B.P. 4120', email: 'contact@eead-labenediction.org', telephone: '+229 01 97 00 11 22' },
  pasteur: { nom: '', prenom: '', email: '', telephone: '', doubleFacteur: false },
  notifications: { alerteDon: true, rapportHebdo: true },
}
