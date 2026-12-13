import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { AppState } from 'react-native'
import {
  ApiError,
  createSiDandiMobileSdk,
  type CompanyContextResponse,
  type CompanyId,
  type SiDandiMobileSdk,
  type UserRole,
} from '../index.ts'
import { DEFAULT_API_BASE_URL, validateServerUrl } from '../config/env.ts'
import { secureStorage, type StoredSession } from '../storage/secureStorage.ts'
import { getThemePalette, type ThemeMode, type ThemePalette } from '../theme/colors.ts'
import { clearDocumentCache } from '../utils/fileActions.ts'

export type MainTab = 'beranda' | 'arsip' | 'approval' | 'direktori' | 'profil'

interface AppContextValue {
  booting: boolean
  apiBaseUrl: string
  setApiBaseUrl: (url: string) => Promise<void>
  session: StoredSession | null
  isTwoFaSetupLocked: boolean
  sessionNotice: string | null
  clearSessionNotice: () => void
  companyCtx: CompanyContextResponse | null
  activeCompanyId: CompanyId | null
  effectiveRole: UserRole
  canManage: boolean
  isDev: boolean
  switchCompany: (companyId: CompanyId) => Promise<void>
  refreshCompanyContext: (preferredId?: CompanyId) => Promise<void>
  completeLogin: (session: StoredSession, deviceToken?: string) => Promise<void>
  completeTwoFaSetup: () => Promise<void>
  showPostLogin: boolean
  finishPostLogin: () => void
  updateSessionProfile: (
    patch: Partial<Pick<StoredSession, 'namaLengkap' | 'requires2faSetup' | 'scope'>>
  ) => Promise<void>
  clearLocalSessionWithNotice: (notice: string) => Promise<void>
  logout: () => Promise<void>
  isOffline: boolean
  serviceUnavailable: boolean
  retryConnection: () => Promise<void>
  sdk: SiDandiMobileSdk
  themeMode: ThemeMode
  theme: ThemePalette
  toggleTheme: () => Promise<void>
  activeTab: MainTab
  setActiveTab: (tab: MainTab) => void
  pendingApprovalCount: number
  setPendingApprovalCount: (count: number) => void
}

const AppContext = createContext<AppContextValue | null>(null)

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [booting, setBooting] = useState(true)
  const [apiBaseUrl, setApiBaseUrlState] = useState(DEFAULT_API_BASE_URL)
  const [session, setSession] = useState<StoredSession | null>(null)
  const [sessionNotice, setSessionNotice] = useState<string | null>(null)
  const [companyCtx, setCompanyCtx] = useState<CompanyContextResponse | null>(null)
  const [activeCompanyId, setActiveCompanyId] = useState<CompanyId | null>(null)
  const [themeMode, setThemeMode] = useState<ThemeMode>('dark')
  const [activeTab, setActiveTab] = useState<MainTab>('beranda')
  const [pendingApprovalCount, setPendingApprovalCount] = useState(0)
  const [isOffline, setIsOffline] = useState(false)
  const [serviceUnavailable, setServiceUnavailable] = useState(false)
  const [showPostLogin, setShowPostLogin] = useState(false)

  const tokenRef = useRef<string | null>(null)
  const companyRef = useRef<CompanyId | null>(null)
  tokenRef.current = session?.token ?? null
  companyRef.current = activeCompanyId

  const isTwoFaSetupLocked = Boolean(
    session && (session.scope === '2fa_setup_only' || session.requires2faSetup)
  )

  const clearLocalSessionWithNotice = useCallback(async (notice: string) => {
    tokenRef.current = null
    companyRef.current = null
    setSession(null)
    setShowPostLogin(false)
    setCompanyCtx(null)
    setActiveCompanyId(null)
    setPendingApprovalCount(0)
    await Promise.all([
      secureStorage.clearSession(),
      secureStorage.clearCompanyId(),
      clearDocumentCache(),
    ])
    setSessionNotice(notice)
  }, [])

  const handleSessionExpired = useCallback(async () => {
    if (!tokenRef.current) return
    await clearLocalSessionWithNotice(
      'Sesi SiDANDI Monitor Anda telah berakhir atau digantikan oleh sesi masuk dari perangkat lain. Silakan masuk kembali.'
    )
  }, [clearLocalSessionWithNotice])

  const handleTwoFaSetupRequired = useCallback(() => {
    setShowPostLogin(false)
    setSession((prev) => {
      if (!prev) return prev
      if (prev.scope === '2fa_setup_only' && prev.requires2faSetup) return prev
      const locked: StoredSession = { ...prev, requires2faSetup: true, scope: '2fa_setup_only' }
      void secureStorage.saveSession(locked)
      return locked
    })
  }, [])

  const sdk = useMemo(
    () =>
      createSiDandiMobileSdk({
        baseUrl: apiBaseUrl,
        getToken: () => tokenRef.current,
        getCompanyId: () => companyRef.current,
        onSessionExpired: handleSessionExpired,
        onTwoFaSetupRequired: handleTwoFaSetupRequired,
        onNetworkError: () => setIsOffline(true),
        onServiceUnavailable: () => setServiceUnavailable(true),
        onRequestSuccess: () => {
          setIsOffline(false)
          setServiceUnavailable(false)
        },
      }),
    [apiBaseUrl, handleSessionExpired, handleTwoFaSetupRequired]
  )

  const refreshCompanyContext = useCallback(
    async (preferredId?: CompanyId) => {
      if (!tokenRef.current) return
      const targetPreferred = preferredId ?? companyRef.current ?? undefined
      const applyCtx = async (ctx: CompanyContextResponse) => {
        setIsOffline(false)
        setServiceUnavailable(false)
        setCompanyCtx(ctx)
        setActiveCompanyId(ctx.activeCompanyId)
        companyRef.current = ctx.activeCompanyId
        await secureStorage.saveCompanyId(ctx.activeCompanyId)
      }

      try {
        const ctx = await sdk.company.getContext(targetPreferred)
        await applyCtx(ctx)
      } catch (err) {
        if (
          err instanceof ApiError &&
          err.status === 403 &&
          err.code === 'TENANT_ACCESS_DENIED' &&
          targetPreferred
        ) {
          companyRef.current = null
          setActiveCompanyId(null)
          await secureStorage.clearCompanyId()
          try {
            const fallbackCtx = await sdk.company.getContext(undefined, { omitCompanyHeader: true })
            await applyCtx(fallbackCtx)
          } catch (retryErr) {
            if (retryErr instanceof ApiError && retryErr.code === 'NETWORK_ERROR') {
              setIsOffline(true)
            } else if (retryErr instanceof ApiError && retryErr.status === 503) {
              setServiceUnavailable(true)
            }
          }
          return
        }
        if (err instanceof ApiError && err.code === 'NETWORK_ERROR') {
          setIsOffline(true)
        } else if (err instanceof ApiError && err.status === 503) {
          setServiceUnavailable(true)
        }
        // Error 401 ditangani oleh onSessionExpired; 403 TWO_FA_SETUP_REQUIRED oleh onTwoFaSetupRequired
      }
    },
    [sdk]
  )

  const retryConnection = useCallback(async () => {
    try {
      await sdk.auth.getHealth()
      setIsOffline(false)
      setServiceUnavailable(false)
      if (tokenRef.current && !isTwoFaSetupLocked) {
        await refreshCompanyContext()
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 503) {
        setIsOffline(false)
        setServiceUnavailable(true)
      } else {
        setIsOffline(true)
      }
    }
  }, [sdk, isTwoFaSetupLocked, refreshCompanyContext])

  useEffect(() => {
    let mounted = true
    async function hydrate() {
      const [savedUrl, savedSession, savedCompany, savedTheme] = await Promise.all([
        secureStorage.getApiBaseUrl(),
        secureStorage.getSession(),
        secureStorage.getCompanyId(),
        secureStorage.getTheme(),
      ])
      if (!mounted) return
      if (savedUrl) {
        const validated = validateServerUrl(savedUrl)
        if (validated.ok) {
          setApiBaseUrlState(validated.url)
        } else {
          setApiBaseUrlState(DEFAULT_API_BASE_URL)
          await secureStorage.saveApiBaseUrl(DEFAULT_API_BASE_URL)
        }
      }
      if (savedCompany) {
        setActiveCompanyId(savedCompany)
        companyRef.current = savedCompany
      }
      if (savedTheme === 'light' || savedTheme === 'dark') {
        setThemeMode(savedTheme)
      }
      if (savedSession) {
        tokenRef.current = savedSession.token
        setSession(savedSession)
      }
      setBooting(false)
    }
    void hydrate()
    return () => {
      mounted = false
    }
  }, [])

  useEffect(() => {
    if (!booting && session?.token && !isTwoFaSetupLocked) {
      void refreshCompanyContext()
    }
  }, [booting, session?.token, isTwoFaSetupLocked, refreshCompanyContext])

  // Kirim heartbeat berkala & saat pindah tab agar pengguna Mobile tercatat Online di Status Pengguna
  useEffect(() => {
    if (booting || !session?.token || isTwoFaSetupLocked) return

    let active = true
    const ping = () => {
      if (!active || !tokenRef.current) return
      void sdk.directory.sendHeartbeat(`mobile:${activeTab}`).catch(() => {})
    }

    ping()
    const interval = setInterval(ping, 30_000)

    const sub = AppState.addEventListener('change', (nextState) => {
      if (!tokenRef.current) return
      if (nextState === 'active') {
        ping()
      } else if (nextState === 'background' || nextState === 'inactive') {
        void sdk.directory.sendOffline().catch(() => {})
      }
    })

    return () => {
      active = false
      clearInterval(interval)
      sub.remove()
    }
  }, [booting, session?.token, isTwoFaSetupLocked, activeTab, sdk])

  const setApiBaseUrl = useCallback(
    async (url: string) => {
      const validated = validateServerUrl(url)
      if (!validated.ok) {
        throw new Error(validated.error)
      }
      if (validated.url !== apiBaseUrl) {
        companyRef.current = null
        setActiveCompanyId(null)
        setCompanyCtx(null)
        await Promise.all([
          secureStorage.clearDeviceToken(),
          secureStorage.clearCompanyId(),
          clearDocumentCache(),
        ])
      }
      setApiBaseUrlState(validated.url)
      await secureStorage.saveApiBaseUrl(validated.url)
    },
    [apiBaseUrl]
  )

  const completeLogin = useCallback(async (nextSession: StoredSession, deviceToken?: string) => {
    const normalizedScope =
      nextSession.scope === '2fa_setup_only' || nextSession.requires2faSetup
        ? '2fa_setup_only'
        : 'full'
    const stored: StoredSession = {
      ...nextSession,
      requires2faSetup: normalizedScope === '2fa_setup_only',
      scope: normalizedScope,
    }
    tokenRef.current = stored.token
    setSession(stored)
    setShowPostLogin(normalizedScope !== '2fa_setup_only')
    setSessionNotice(null)
    setIsOffline(false)
    setServiceUnavailable(false)
    setActiveTab('beranda')
    await secureStorage.saveSession(stored)
    if (deviceToken) {
      await secureStorage.saveDeviceToken(deviceToken, stored.username)
    }
  }, [])

  const completeTwoFaSetup = useCallback(async () => {
    setSession((prev) => {
      if (!prev) return prev
      const next: StoredSession = { ...prev, requires2faSetup: false, scope: 'full' }
      void secureStorage.saveSession(next)
      return next
    })
    setCompanyCtx(null)
    setShowPostLogin(true)
    await refreshCompanyContext()
  }, [refreshCompanyContext])

  const finishPostLogin = useCallback(() => {
    setShowPostLogin(false)
  }, [])

  const updateSessionProfile = useCallback(
    async (patch: Partial<Pick<StoredSession, 'namaLengkap' | 'requires2faSetup' | 'scope'>>) => {
      setSession((prev) => {
        if (!prev) return prev
        const next = { ...prev, ...patch }
        void secureStorage.saveSession(next)
        return next
      })
    },
    []
  )

  const logout = useCallback(async () => {
    try {
      if (!isTwoFaSetupLocked) {
        await sdk.directory.sendOffline().catch(() => {})
      }
      await sdk.auth.logout()
    } catch {
      // Tetap lanjut hapus sesi lokal meski server offline
    }
    tokenRef.current = null
    companyRef.current = null
    setSession(null)
    setShowPostLogin(false)
    setCompanyCtx(null)
    setActiveCompanyId(null)
    setPendingApprovalCount(0)
    await Promise.all([
      secureStorage.clearSession(),
      secureStorage.clearCompanyId(),
      clearDocumentCache(),
    ])
  }, [sdk, isTwoFaSetupLocked])

  const switchCompany = useCallback(
    async (nextCompanyId: CompanyId) => {
      await refreshCompanyContext(nextCompanyId)
    },
    [refreshCompanyContext]
  )

  const clearSessionNotice = useCallback(() => setSessionNotice(null), [])

  const toggleTheme = useCallback(async () => {
    const next: ThemeMode = themeMode === 'dark' ? 'light' : 'dark'
    setThemeMode(next)
    await secureStorage.saveTheme(next)
  }, [themeMode])

  const effectiveRole: UserRole = companyCtx?.effectiveRole ?? session?.role ?? 'user'
  const canManage = effectiveRole === 'dev' || effectiveRole === 'admin'
  const isDev = session?.role === 'dev'
  const theme = useMemo(() => getThemePalette(themeMode), [themeMode])

  const value = useMemo<AppContextValue>(
    () => ({
      booting,
      apiBaseUrl,
      setApiBaseUrl,
      session,
      isTwoFaSetupLocked,
      sessionNotice,
      clearSessionNotice,
      companyCtx,
      activeCompanyId,
      effectiveRole,
      canManage,
      isDev,
      switchCompany,
      refreshCompanyContext,
      completeLogin,
      completeTwoFaSetup,
      showPostLogin,
      finishPostLogin,
      updateSessionProfile,
      clearLocalSessionWithNotice,
      logout,
      isOffline,
      serviceUnavailable,
      retryConnection,
      sdk,
      themeMode,
      theme,
      toggleTheme,
      activeTab,
      setActiveTab,
      pendingApprovalCount,
      setPendingApprovalCount,
    }),
    [
      booting,
      apiBaseUrl,
      setApiBaseUrl,
      session,
      isTwoFaSetupLocked,
      sessionNotice,
      clearSessionNotice,
      companyCtx,
      activeCompanyId,
      effectiveRole,
      canManage,
      isDev,
      switchCompany,
      refreshCompanyContext,
      completeLogin,
      completeTwoFaSetup,
      showPostLogin,
      finishPostLogin,
      updateSessionProfile,
      clearLocalSessionWithNotice,
      logout,
      isOffline,
      serviceUnavailable,
      retryConnection,
      sdk,
      themeMode,
      theme,
      toggleTheme,
      activeTab,
      pendingApprovalCount,
    ]
  )

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext)
  if (!ctx) throw new Error('useApp harus dipanggil di dalam AppProvider.')
  return ctx
}
