// Export de la liste des fidèles : mêmes colonnes que le modèle d'import (fichier réimportable),
// mais seuls le N° de carnet, le nom, le prénom, le téléphone et le département sont remplis.
import { telechargerClasseurExcel, telechargerPdfTableau } from './export'

export interface FideleAExporter {
  carnet: string
  nom: string
  prenom: string
  telephone?: string
  departement?: string
}

/** En-têtes identiques à ceux de « modele-import-fideles.xlsx ». */
const ENTETES = ['N° de carnet', 'Nom', 'Prénom', 'Téléphone', 'Département', 'Statut', 'Sexe', 'Email', 'Adresse', 'Quartier', "Date d'adhésion", 'Baptisé', 'Note pastorale']
const VIDES = ENTETES.slice(5).map(() => '')

/** « Jeune garçon » → « -jeune-garcon » : suffixe du nom de fichier quand un département est choisi. */
export const suffixeFichier = (departement: string, filtre: boolean): string => {
  const d = departement.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  return d ? `-${d}` : filtre ? '-filtre' : ''
}

const tri = (l: FideleAExporter[]) =>
  [...l].sort((a, b) => a.nom.localeCompare(b.nom, 'fr') || a.prenom.localeCompare(b.prenom, 'fr'))

/** @param avecTelephone faux pour un collaborateur qui n'a pas le droit de voir les téléphones */
export async function exporterFidelesExcel(fideles: FideleAExporter[], avecTelephone = true, suffixe = ''): Promise<void> {
  await telechargerClasseurExcel(`fideles${suffixe}.xlsx`, [{
    nom: 'Fidèles',
    lignes: [ENTETES, ...tri(fideles).map((f) => [f.carnet, f.nom, f.prenom, avecTelephone ? f.telephone ?? '' : '', f.departement ?? '', ...VIDES])],
  }])
}

export async function exporterFidelesPdf(fideles: FideleAExporter[], resume: string[], avecTelephone = true, suffixe = ''): Promise<void> {
  await telechargerPdfTableau({
    nomFichier: `fideles${suffixe}.pdf`,
    titreDocument: 'Liste des fidèles',
    resume: [...resume, `Fidèles : ${fideles.length}`],
    entetes: avecTelephone ? ['N° de carnet', 'Nom', 'Prénom', 'Téléphone', 'Département'] : ['N° de carnet', 'Nom', 'Prénom', 'Département'],
    lignes: tri(fideles).map((f) => (avecTelephone
      ? [f.carnet, f.nom, f.prenom, f.telephone ?? '', f.departement || 'À classer']
      : [f.carnet, f.nom, f.prenom, f.departement || 'À classer'])),
    messageVide: 'Aucun fidèle.',
  })
}
