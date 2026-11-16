export const num = (n: number): string => new Intl.NumberFormat('fr-FR').format(n)
export const isoLocal = (d: Date): string => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export const dernierDimanche = (): string => { const d = new Date(); d.setDate(d.getDate() - d.getDay()); return isoLocal(d) }
export const dateCourte = (iso: string): string =>
  new Date(iso + 'T12:00:00').toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' })
export const jourComplet = (iso: string): string => {
  const s = new Date(iso + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  return s.charAt(0).toUpperCase() + s.slice(1)
}
export const MOIS = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre']
export const initiales = (nom: string, prenom: string): string => ((nom[0] ?? '') + (prenom[0] ?? '')).toUpperCase()

const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

interface Recu { numero: string; titre: string; montant: number; date: string; lignes: string[] }
// Ouvre un reçu simple dans une fenêtre d'impression
// Après un « await », ouvrir la fenêtre AVANT l'attente (ouvrirFenetreRecu) sinon le navigateur la bloque.
export const ouvrirFenetreRecu = (): Window | null => window.open('', '_blank', 'width=420,height=560')
export function imprimerRecu(r: Recu, fenetre?: Window | null): void {
  const w = fenetre ?? ouvrirFenetreRecu()
  if (!w) return
  w.document.write(`<title>Reçu ${esc(r.numero)}</title><body style="font-family:sans-serif;padding:24px">
    <h2>EEAD La Bénédiction</h2><h3>${esc(r.titre)} - n° ${esc(r.numero)}</h3>
    <p>Date : ${esc(dateCourte(r.date))}</p>${r.lignes.map((l) => `<p>${esc(l)}</p>`).join('')}
    <h1>${esc(num(r.montant))} FCFA</h1></body>`)
  w.document.close()
  w.print()
}
