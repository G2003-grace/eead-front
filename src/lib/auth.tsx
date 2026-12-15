import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import type { Action, Module, Perms, Profil } from './types'

interface AuthValue {
  profil: Profil | null
  isPasteur: boolean
  can: (module: Module, action?: Action) => boolean
  signIn: (p: Profil, permsCollab?: Perms) => void
  signOut: () => void
}

const Ctx = createContext<AuthValue | null>(null)

// oxlint-disable-next-line react/only-export-components -- le hook est volontairement à côté de son fournisseur
export function useAuth(): AuthValue {
  const v = useContext(Ctx)
  if (!v) throw new Error('useAuth doit être utilisé dans <AuthProvider>')
  return v
}

interface ProviderProps { children: ReactNode; profilInitial?: Profil | null; onSignOut?: () => void }

export function AuthProvider({ children, profilInitial = null, onSignOut }: ProviderProps) {
  // Le profil vient de l'écran de connexion unique (Racine)
  const [profil, setProfil] = useState<Profil | null>(profilInitial)
  const [perms, setPerms] = useState<Perms>({})

  const isPasteur = profil?.role === 'pasteur'

  const can = useCallback(
    (module: Module, action: Action = 'voir') => isPasteur || !!perms[module]?.[action]
      || (action === 'supprimer' && !!(perms[module] as Record<string, boolean> | undefined)?.annuler),
    [isPasteur, perms],
  )

  const signIn = (p: Profil, permsCollab: Perms = {}) => {
    setProfil(p)
    setPerms(p.role === 'pasteur' ? {} : permsCollab)
  }

  const signOut = useCallback(() => {
    setProfil(null)
    setPerms({})
    onSignOut?.()
  }, [onSignOut])

  // Déconnexion automatique après 15 minutes d'inactivité
  useEffect(() => {
    if (!profil) return
    const DELAI_MS = 15 * 60 * 1000
    let timer = window.setTimeout(signOut, DELAI_MS)
    const reset = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(signOut, DELAI_MS)
    }
    const evts = ['mousemove', 'mousedown', 'keydown', 'scroll', 'touchstart'] as const
    evts.forEach((e) => window.addEventListener(e, reset, { passive: true }))
    return () => {
      window.clearTimeout(timer)
      evts.forEach((e) => window.removeEventListener(e, reset))
    }
  }, [profil, signOut])

  return <Ctx.Provider value={{ profil, isPasteur, can, signIn, signOut }}>{children}</Ctx.Provider>
}
