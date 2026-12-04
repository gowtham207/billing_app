import { useQueryClient } from '@tanstack/react-query'
import { createContext, Fragment, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { bindSession } from '@/services/api'
import { authService } from '@/services/auth.service'
import type { MeResponse, Membership, User } from '@/types/api'
import { allows } from '@/utils/permissions'

type Session = {
  accessToken: string
  refreshToken: string
  organizationId: string | null
  branchId: string | null
  branchChosen: boolean
  user: User | null
  permissions: string[]
  roles: string[]
  organizations: Membership[]
  modules: string[] | null
}

type SessionContextValue = Session & {
  ready: boolean
  theme: 'light' | 'dark'
  setTheme: (theme: 'light' | 'dark') => void
  setBranchId: (id: string) => void
  skipBranch: () => void
  can: (permission: string) => boolean
  login: (email: string, password: string, remember?: boolean) => Promise<MeResponse>
  logout: () => Promise<void>
  switchOrganization: (organizationId: string) => Promise<void>
  refreshProfile: () => Promise<void>
}

const STORAGE = 'billing.session'
const THEME = 'billing.theme'
const empty: Session = {
  accessToken: '',
  refreshToken: '',
  organizationId: null,
  branchId: null,
  branchChosen: false,
  user: null,
  permissions: [],
  roles: [],
  organizations: [],
  modules: null,
}

const SessionContext = createContext<SessionContextValue | null>(null)

function readStored(): Session {
  const raw = sessionStorage.getItem(STORAGE) ?? localStorage.getItem(STORAGE)
  if (!raw) return empty
  try {
    return { ...empty, ...JSON.parse(raw) }
  } catch {
    return empty
  }
}

function storeSession(next: Session, remember: boolean) {
  if (!next.accessToken) {
    sessionStorage.removeItem(STORAGE)
    localStorage.removeItem(STORAGE)
    return
  }

  const storage = remember ? localStorage : sessionStorage
  const other = remember ? sessionStorage : localStorage
  storage.setItem(STORAGE, JSON.stringify(next))
  other.removeItem(STORAGE)
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const rememberSession = useRef(!sessionStorage.getItem(STORAGE))
  const [session, setSession] = useState<Session>(readStored)
  const currentSession = useRef(session)
  const [ready, setReady] = useState(false)
  const [theme, setThemeState] = useState<'light' | 'dark'>(() => (localStorage.getItem(THEME) === 'dark' ? 'dark' : 'light'))

  const persist = (next: Session) => {
    const previous = currentSession.current
    if (previous.user?.id !== next.user?.id || previous.organizationId !== next.organizationId) {
      queryClient.clear()
    }
    currentSession.current = next
    setSession(next)
    storeSession(next, rememberSession.current)
  }

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark')
    localStorage.setItem(THEME, theme)
  }, [theme])

  useEffect(() => {
    bindSession(
      () => ({ accessToken: currentSession.current.accessToken || null, refreshToken: currentSession.current.refreshToken || null }),
      (tokens) => persist({ ...currentSession.current, ...tokens }),
      () => persist(empty),
    )
  }, [session.accessToken, session.refreshToken])

  const applyWorkspace = (me: MeResponse) => {
    if (me.theme === 'light' || me.theme === 'dark') setThemeState(me.theme)
    const brandColor = me.brand_color?.toUpperCase()
    const style = document.documentElement.style
    if (brandColor && brandColor !== '#2563EB') {
      style.setProperty('--brand', brandColor)
      const channels = [1, 3, 5].map((offset) => parseInt(brandColor.slice(offset, offset + 2), 16) / 255)
      const [red, green, blue] = channels.map((channel) => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4)
      const luminance = 0.2126 * red + 0.7152 * green + 0.0722 * blue
      style.setProperty('--on-brand', luminance > 0.179 ? '#000' : '#fff')
    } else {
      style.removeProperty('--brand')
      style.removeProperty('--on-brand')
    }
  }

  const refreshProfile = async () => {
    const previous = currentSession.current
    const me = await authService.me()
    const current = currentSession.current
    if (!current.accessToken || current.organizationId !== previous.organizationId || current.user?.id !== previous.user?.id) return
    applyWorkspace(me)
    persist({
      ...current,
      user: me.user,
      organizationId: me.organization_id,
      organizations: me.organizations,
      permissions: me.permissions,
      roles: me.roles,
      modules: me.modules ?? null,
    })
  }

  useEffect(() => {
    if (!session.accessToken) {
      setReady(true)
      return
    }
    refreshProfile().catch(() => persist(empty)).finally(() => setReady(true))
    // Restore the profile once when the stored token is first available.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (!ready || !session.accessToken) return
    const onFocus = () => { void refreshProfile().catch(() => undefined) }
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
    // The refresh reads the current credentials from the session ref.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, session.accessToken])

  const acceptTokens = async (tokens: { access_token: string; refresh_token: string; organization_id: string | null; user?: User }) => {
    const me = await authService.me(tokens.access_token)
    const previous = currentSession.current
    const sameOrganization = Boolean(me.organization_id) && me.organization_id === previous.organizationId
    applyWorkspace(me)
    persist({
      accessToken: tokens.access_token,
      refreshToken: tokens.refresh_token,
      organizationId: me.organization_id,
      branchId: sameOrganization ? previous.branchId : null,
      branchChosen: sameOrganization ? previous.branchChosen : false,
      user: me.user,
      permissions: me.permissions,
      roles: me.roles,
      organizations: me.organizations,
      modules: me.modules ?? null,
    })
    return me
  }

  const value = useMemo<SessionContextValue>(
    () => ({
      ...session,
      ready,
      theme,
      setTheme: (next) => {
        setThemeState(next)
        if (session.accessToken && allows({ permissions: session.permissions, roles: session.roles, platformAdmin: Boolean(session.user?.is_platform_admin), modules: session.modules }, 'settings.write')) {
          authService.appearance({ theme: next }).catch(() => undefined)
        }
      },
      setBranchId: (branchId) => persist({ ...session, branchId, branchChosen: true }),
      skipBranch: () => persist({ ...session, branchId: null, branchChosen: true }),
      can: (permission) => allows({ permissions: session.permissions, roles: session.roles, platformAdmin: Boolean(session.user?.is_platform_admin), modules: session.modules }, permission),
      login: async (email, password, remember = true) => {
        const tokens = await authService.login(email, password)
        rememberSession.current = remember
        return acceptTokens(tokens)
      },
      logout: async () => {
        if (session.refreshToken) await authService.logout(session.refreshToken).catch(() => undefined)
        persist(empty)
      },
      switchOrganization: async (organizationId) => { await acceptTokens(await authService.switchOrganization(organizationId)) },
      refreshProfile,
    }),
    [session, ready, theme],
  )

  return (
    <SessionContext.Provider value={value}>
      <Fragment key={`${session.user?.id ?? ''}:${session.organizationId ?? ''}`}>{children}</Fragment>
    </SessionContext.Provider>
  )
}

export function useSession() {
  const value = useContext(SessionContext)
  if (!value) throw new Error('Session is unavailable')
  return value
}
