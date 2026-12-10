import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { AppState } from 'react-native'
import { createSiDandiMobileSdk, type CompanyContextResponse, type CompanyId, type SiDandiMobileSdk, type UserRole } from '../index.ts'
import { DEFAULT_API_BASE_URL } from '../config/env.ts'
import { secureStorage, type StoredSession } from '../storage/secureStorage.ts'
import { getThemePalette, type ThemeMode, type ThemePalette } from '../theme/colors.ts'

export type MainTab = 'beranda' | 'arsip' | 'approval' | 'direktori' | 'profil'

interface AppContextValue {
  booting: boolean
  apiBaseUrl: string
  setApiBaseUrl: (url: string) => Promise<void>
  session: StoredSession | null
  sessionNotice: string | null
  clearSessionNotice: () => void
  companyCtx: CompanyContextResponse | null
  activeCompanyId: CompanyId
  effectiveRole: UserRole
  canManage: boolean
  isDev: boolean
  switchCompany: (companyId: CompanyId) => Promise<void>
  refreshCompanyContext: (preferredId?: CompanyId) => Promise<void>
  completeLogin: (session: StoredSession, deviceToken?: string) => Promise<void>
  showPostLogin: boolean
  finishPostLogin: () => void
  updateSessionProfile: (patch: Partial<Pick<StoredSession, 'namaLengkap' | 'requires2faSetup'>>) => Promise<void>
  logout: () => Promise<void>
  isOffline: boolean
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
  const [activeCompanyId, setActiveCompanyId] = useState<CompanyId>('nkp')
  const [themeMode, setThemeMode] = useState<ThemeMode>('dark')
  const [activeTab, setActiveTab] = useState<MainTab>('beranda')
  const [pendingApprovalCount, setPendingApprovalCount] = useState(0)
  const [isOffline, setIsOffline] = useState(false)
  const [showPostLogin, setShowPostLogin] = useState(false)

  const tokenRef = useRef<string | null>(null)
  const companyRef = useRef<CompanyId>('nkp')
  tokenRef.current = session?.token ?? null
  companyRef.current = activeCompanyId

  const handleSessionExpired = useCallback(async () => {
    if (!tokenRef.current) return
    tokenRef.current = null
    setSession(null)
    setShowPostLogin(false)
    setCompanyCtx(null)
    setPendingApprovalCount(0)
    await secureStorage.clearSession()
    setSessionNotice(
      'Sesi SiDANDI Monitor Anda telah berakhir atau digantikan oleh sesi masuk dari perangkat lain. Silakan masuk kembali.'
    )
  }, [])

  const sdk = useMemo(
    () =>
      createSiDandiMobileSdk({
        baseUrl: apiBaseUrl,
        getToken: () => tokenRef.current,
        getCompanyId: () => companyRef.current,
        onSessionExpired: handleSessionExpired,
      }),
    [apiBaseUrl, handleSessionExpired]
  )

  const refreshCompanyContext = useCallback(
    async (preferredId?: CompanyId) => {
      if (!tokenRef.current) return
      try {
        const ctx = await sdk.company.getContext(preferredId ?? companyRef.current)
        setIsOffline(false)
        setCompanyCtx(ctx)
        setActiveCompanyId(ctx.activeCompanyId)
        companyRef.current = ctx.activeCompanyId
        await secureStorage.saveCompanyId(ctx.activeCompanyId)
      } catch (err) {
        if (err && typeof err === 'object' && 'code' in err && err.code === 'NETWORK_ERROR') {
          setIsOffline(true)
        }
        // Error 401 ditangani otomatis oleh onSessionExpired
      }
    },
    [sdk]
  )

  const retryConnection = useCallback(async () => {
    try {
      await sdk.auth.getHealth()
      setIsOffline(false)
      if (tokenRef.current) {
        await refreshCompanyContext()
      }
    } catch {
      setIsOffline(true)
    }
  }, [sdk, refreshCompanyContext])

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
      if (savedUrl) setApiBaseUrlState(savedUrl)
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
    if (!booting && session?.token) {
      void refreshCompanyContext()
    }
  }, [booting, session?.token, refreshCompanyContext])

  // Kirim heartbeat berkala & saat pindah tab agar pengguna Mobile tercatat Online di Status Pengguna
  useEffect(() => {
    if (booting || !session?.token) return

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
  }, [booting, session?.token, activeTab, sdk])

  const setApiBaseUrl = useCallback(
    async (url: string) => {
      const clean = url.trim().replace(/\/+$/, '')
      if (!clean) return
      if (clean !== apiBaseUrl) {
        await secureStorage.clearDeviceToken()
      }
      setApiBaseUrlState(clean)
      await secureStorage.saveApiBaseUrl(clean)
    },
    [apiBaseUrl]
  )

  const completeLogin = useCallback(async (nextSession: StoredSession, deviceToken?: string) => {
    tokenRef.current = nextSession.token
    setSession(nextSession)
    setShowPostLogin(true)
    setSessionNotice(null)
    setIsOffline(false)
    setActiveTab('beranda')
    await secureStorage.saveSession(nextSession)
    if (deviceToken) {
      await secureStorage.saveDeviceToken(deviceToken)
    }
  }, [])

  const finishPostLogin = useCallback(() => {
    setShowPostLogin(false)
  }, [])

  const updateSessionProfile = useCallback(
    async (patch: Partial<Pick<StoredSession, 'namaLengkap' | 'requires2faSetup'>>) => {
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
      await sdk.directory.sendOffline().catch(() => {})
      await sdk.auth.logout()
    } catch {
      // Tetap lanjut hapus sesi lokal meski server offline
    }
    tokenRef.current = null
    setSession(null)
    setShowPostLogin(false)
    setCompanyCtx(null)
    setPendingApprovalCount(0)
    await secureStorage.clearSession()
  }, [sdk])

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
      showPostLogin,
      finishPostLogin,
      updateSessionProfile,
      logout,
      isOffline,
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
      showPostLogin,
      finishPostLogin,
      updateSessionProfile,
      logout,
      isOffline,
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
  if (!ctx) throw new Error('useApp harus dipakai di dalam AppProvider')
  return ctx
}
