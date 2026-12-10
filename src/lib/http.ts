// Client HTTP vers l'API Laravel (dossier EEAD).
// En développement, Vite redirige /api vers http://127.0.0.1:8000 (voir vite.config.ts).
// En production, définir VITE_API_URL (ex. https://api.eead-labenediction.org/api).

import { notifier } from './dialogue'

const BASE = (import.meta.env.VITE_API_URL as string | undefined) || '/api'
const CLE_JETON = 'eead.jeton'
const CACHE_TTL_MS = 25_000
const cacheGet = new Map<string, { exp: number; data: unknown }>()
const requetesEnVol = new Map<string, Promise<unknown>>()

export function viderCacheApi(): void {
  cacheGet.clear()
  requetesEnVol.clear()
}

/** Erreur renvoyée par l'API, avec un message en français prêt à afficher. */
export class ApiError extends Error {
  status: number
  erreurs: Record<string, string[]>
  constructor(status: number, message: string, erreurs: Record<string, string[]> = {}) {
    super(message)
    this.status = status
    this.erreurs = erreurs
  }
}

const lireJeton = (): string | null => { try { return localStorage.getItem(CLE_JETON) } catch { return null } }
let jeton: string | null = lireJeton()

export const getJeton = (): string | null => jeton
export function setJeton(t: string | null): void {
  jeton = t
  viderCacheApi()
  try { if (t) localStorage.setItem(CLE_JETON, t); else localStorage.removeItem(CLE_JETON) } catch { /* stockage indisponible */ }
}

/** Événement émis quand la session a expiré (401) : l'application revient à l'écran de connexion. */
export const EVT_SESSION_EXPIREE = 'eead:session-expiree'
/** Événement émis après chaque enregistrement réussi : les tableaux de bord se recalculent. */
export const EVT_DONNEES_MODIFIEES = 'eead:donnees-modifiees'

/** Message affiché quand la requête n'a pas pu partir (pas d'Internet ou serveur injoignable). */
export function messageHorsLigne(): string {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return 'Pas de connexion Internet. Vérifiez votre connexion puis réessayez.'
  }
  return import.meta.env.PROD
    ? 'Impossible de joindre le serveur. Vérifiez votre connexion Internet puis réessayez.'
    : 'Impossible de joindre le serveur. Vérifiez que le back-end est lancé (php artisan serve) et votre connexion.'
}

type Query = Record<string, string | number | boolean | undefined | null>
interface Options {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'; body?: unknown; query?: Query
  /** Le formulaire affiche lui-même l'erreur : pas de bannière rouge en double en bas de l'écran. */
  sansBanniereErreur?: boolean
}

// Les connexions / déconnexions n'affichent pas le message « ✓ Enregistré »
const SANS_MESSAGE = ['/auth/login', '/auth/logout']

/** Appel à l'API ; les écritures réussies jouent un son et affichent « ✓ Enregistré », les échecs un son grave. */
export async function api<T>(chemin: string, options: Options = {}): Promise<T> {
  const ecriture = (options.method ?? 'GET') !== 'GET'
  try {
    const r = await appel<T>(chemin, options)
    if (ecriture) {
      viderCacheApi()
      if (!SANS_MESSAGE.includes(chemin)) {
        notifier(true, options.method === 'DELETE' ? 'Supprimé' : 'Enregistré')
        if (!chemin.startsWith('/auth/')) setTimeout(() => window.dispatchEvent(new Event(EVT_DONNEES_MODIFIEES)), 0)
      }
    }
    return r
  } catch (e) {
    // Connexion / déconnexion : l'erreur est déjà affichée sous le formulaire, pas de bannière en double
    if (ecriture && e instanceof ApiError && !options.sansBanniereErreur && !SANS_MESSAGE.includes(chemin)) notifier(false, e.message)
    throw e
  }
}

async function appel<T>(chemin: string, { method = 'GET', body, query }: Options = {}): Promise<T> {
  const qs = query ? Object.entries(query).filter(([, v]) => v !== undefined && v !== null && v !== '').map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`).join('&') : ''
  const url = `${BASE}${chemin}${qs ? `?${qs}` : ''}`
  const cacheCle = method === 'GET' ? `${jeton ?? 'anon'}:${url}` : null

  if (cacheCle) {
    const entree = cacheGet.get(cacheCle)
    if (entree && entree.exp > Date.now()) return entree.data as T
    const enVol = requetesEnVol.get(cacheCle)
    if (enVol) return enVol as Promise<T>
  }

  const executer = async (): Promise<T> => {
    let rep: Response
    try {
      rep = await fetch(url, {
        method,
        headers: {
          Accept: 'application/json',
          ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
          ...(jeton ? { Authorization: `Bearer ${jeton}` } : {}),
        },
        body: body !== undefined ? JSON.stringify(body) : undefined,
      })
    } catch {
      throw new ApiError(0, messageHorsLigne())
    }

    const texte = await rep.text()
    let json: unknown = null
    try { json = texte ? JSON.parse(texte) : null } catch { /* réponse non JSON */ }

    if (!rep.ok) {
      // Réponse vide en 500/502/504 : serveur injoignable ou proxy de Vite en développement
      if (json === null && rep.status >= 500) {
        throw new ApiError(
          rep.status,
          import.meta.env.PROD
            ? 'Le serveur est momentanément indisponible. Réessayez dans un instant.'
            : "Le back-end ne répond pas. Lancez lancer.bat (ou « php artisan serve ») et laissez la fenêtre ouverte.",
        )
      }
      const j = (json ?? {}) as { message?: string; errors?: Record<string, string[]> }
      if (rep.status === 401 && jeton) {
        setJeton(null)
        window.dispatchEvent(new Event(EVT_SESSION_EXPIREE))
      }
      const premiere = j.errors ? Object.values(j.errors)[0]?.[0] : undefined
      const message = premiere ?? j.message ?? (rep.status === 403 ? "Vous n'avez pas accès à cette fonction." : `Erreur du serveur (${rep.status}).`)
      throw new ApiError(rep.status, message === 'Unauthenticated.' ? 'Votre session a expiré. Reconnectez-vous.' : message, j.errors ?? {})
    }
    if (cacheCle) cacheGet.set(cacheCle, { exp: Date.now() + CACHE_TTL_MS, data: json })
    return json as T
  }

  if (!cacheCle) return executer()
  const promesse = executer().finally(() => { requetesEnVol.delete(cacheCle) })
  requetesEnVol.set(cacheCle, promesse)
  return promesse
}

/** Télécharge un fichier renvoyé par l'API (ex. sauvegarde .zip) et l'enregistre sur l'appareil. */
export async function telecharger(chemin: string, method: 'GET' | 'POST' = 'GET', nomParDefaut = 'fichier'): Promise<string> {
  let rep: Response
  try {
    rep = await fetch(`${BASE}${chemin}`, { method, headers: { Accept: 'application/json', ...(jeton ? { Authorization: `Bearer ${jeton}` } : {}) } })
  } catch {
    throw new ApiError(0, messageHorsLigne())
  }
  if (!rep.ok) {
    let message = `Erreur du serveur (${rep.status}).`
    try { const j = await rep.json() as { message?: string }; if (j.message) message = j.message } catch { /* réponse non JSON */ }
    if (rep.status === 401) { setJeton(null); window.dispatchEvent(new Event(EVT_SESSION_EXPIREE)) }
    throw new ApiError(rep.status, message)
  }
  const nom = /filename="?([^";]+)"?/.exec(rep.headers.get('Content-Disposition') ?? '')?.[1] ?? nomParDefaut
  const url = URL.createObjectURL(await rep.blob())
  const a = document.createElement('a')
  a.href = url
  a.download = nom
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
  return nom
}

/** Envoie un fichier (formulaire multipart) ; mêmes messages / sons que api(). */
export async function envoyerFichier<T>(chemin: string, champ: string, fichier: File, options: { sansBanniereErreur?: boolean } = {}): Promise<T> {
  const donnees = new FormData()
  donnees.append(champ, fichier)
  let rep: Response
  try {
    rep = await fetch(`${BASE}${chemin}`, { method: 'POST', headers: { Accept: 'application/json', ...(jeton ? { Authorization: `Bearer ${jeton}` } : {}) }, body: donnees })
  } catch {
    const e = new ApiError(0, navigator.onLine === false
      ? messageHorsLigne()
      : "Impossible d'envoyer le fichier : vérifiez votre connexion Internet puis réessayez.")
    if (!options.sansBanniereErreur) notifier(false, e.message)
    throw e
  }
  const j = await rep.json().catch(() => ({})) as { message?: string; errors?: Record<string, string[]> }
  if (!rep.ok) {
    const e = new ApiError(rep.status, (j.errors ? Object.values(j.errors)[0]?.[0] : undefined) ?? j.message ?? `Erreur du serveur (${rep.status}).`)
    if (!options.sansBanniereErreur) notifier(false, e.message)
    throw e
  }
  notifier(true, 'Fichier joint')
  window.dispatchEvent(new Event(EVT_DONNEES_MODIFIEES))
  return j as T
}

/** Ouvre dans un nouvel onglet un fichier protégé (ex. justificatif de dépense). */
export async function ouvrirFichier(chemin: string): Promise<void> {
  const onglet = window.open('', '_blank') // ouvert tout de suite (sinon bloqué par le navigateur)
  let rep: Response
  try {
    rep = await fetch(`${BASE}${chemin}`, { headers: { ...(jeton ? { Authorization: `Bearer ${jeton}` } : {}) } })
  } catch { onglet?.close(); notifier(false, messageHorsLigne()); return }
  if (!rep.ok) {
    onglet?.close()
    const j = await rep.json().catch(() => ({})) as { message?: string }
    notifier(false, j.message ?? `Erreur du serveur (${rep.status}).`); return
  }
  const url = URL.createObjectURL(await rep.blob())
  if (onglet) onglet.location.href = url; else window.open(url, '_blank')
  setTimeout(() => URL.revokeObjectURL(url), 60000)
}

interface Page<T> { data: T[]; current_page: number; last_page: number; total: number }

/** Charge toutes les pages d'une liste paginée par Laravel. */
export async function tout<T>(chemin: string, query: Query = {}): Promise<T[]> {
  const out: T[] = []
  for (let page = 1; ; page++) {
    const p = await api<Page<T>>(chemin, { query: { ...query, per_page: 1000, page } })
    out.push(...p.data)
    if (page >= p.last_page) return out
  }
}

/** Heure locale « HH:MM:SS » d'un horodatage ISO renvoyé par l'API. */
export const heureLocale = (iso?: string | null): string => {
  if (!iso) return '00:00:00'
  const d = new Date(iso.includes('T') || iso.includes('Z') ? iso : iso.replace(' ', 'T'))
  return Number.isNaN(d.getTime()) ? '00:00:00' : d.toTimeString().slice(0, 8)
}
/** Date locale « AAAA-MM-JJ » d'un horodatage ISO. */
export const dateLocale = (iso?: string | null): string => {
  if (!iso) return ''
  const d = new Date(iso.includes('T') || iso.includes('Z') ? iso : iso.replace(' ', 'T'))
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
