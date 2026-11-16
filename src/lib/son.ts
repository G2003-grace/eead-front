// Petits sons de l'application (générés par le navigateur, aucun fichier à télécharger).
const CLE = 'eead.sons'

export function sonsActives(): boolean {
  try { return localStorage.getItem(CLE) !== 'non' } catch { return true }
}
export function setSonsActives(v: boolean): void {
  try { localStorage.setItem(CLE, v ? 'oui' : 'non') } catch { /* stockage indisponible */ }
}

let ctx: AudioContext | null = null

function jouer(notes: [frequence: number, duree: number][], forme: OscillatorType, volume: number) {
  if (!sonsActives()) return
  try {
    ctx ??= new AudioContext()
    if (ctx.state === 'suspended') void ctx.resume()
    let t = ctx.currentTime + 0.01
    for (const [f, d] of notes) {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = forme
      osc.frequency.value = f
      // Enveloppe douce : évite les « clics »
      gain.gain.setValueAtTime(0.0001, t)
      gain.gain.exponentialRampToValueAtTime(volume, t + 0.015)
      gain.gain.exponentialRampToValueAtTime(0.0001, t + d)
      osc.connect(gain).connect(ctx.destination)
      osc.start(t)
      osc.stop(t + d + 0.02)
      t += d * 0.85
    }
  } catch { /* son indisponible sur cet appareil */ }
}

/** Action réussie : deux notes claires montantes. */
export const sonSucces = () => jouer([[784, 0.12], [1175, 0.22]], 'sine', 0.18)
/** Erreur : deux notes graves descendantes. */
export const sonErreur = () => jouer([[247, 0.18], [185, 0.3]], 'triangle', 0.22)
