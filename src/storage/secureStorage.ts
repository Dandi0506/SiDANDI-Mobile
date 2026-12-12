// Penyimpanan aman terenkripsi untuk token sesi, deviceToken 2FA, perusahaan aktif, & URL server.
import * as SecureStore from 'expo-secure-store'

const KEYS = {
  session: 'sidandi_mobile_session_v1',
  deviceToken: 'sidandi_mobile_device_token_v1',
  companyId: 'sidandi_mobile_company_id_v1',
  apiBaseUrl: 'sidandi_mobile_api_base_url_v1',
  theme: 'sidandi_mobile_theme_v1',
} as const

async function safeGet(key: string): Promise<string | null> {
  try {
    return await SecureStore.getItemAsync(key)
  } catch {
    return null
  }
}

async function safeSet(key: string, value: string): Promise<void> {
  try {
    const options =
      SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY !== undefined
        ? { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY }
        : undefined
    await SecureStore.setItemAsync(key, value, options)
  } catch {
    // Abaikan bila platform tidak mendukung SecureStore
  }
}

async function safeDelete(key: string): Promise<void> {
  try {
    await SecureStore.deleteItemAsync(key)
  } catch {
    // Abaikan
  }
}

import type { SessionScope } from '../api/types.ts'

export interface StoredSession {
  token: string
  username: string
  role: 'dev' | 'admin' | 'user'
  namaLengkap: string
  requires2faSetup: boolean
  scope?: SessionScope
}

export const secureStorage = {
  async getSession(): Promise<StoredSession | null> {
    const raw = await safeGet(KEYS.session)
    if (!raw) return null
    try {
      const parsed = JSON.parse(raw) as Partial<StoredSession>
      if (parsed.token && parsed.username && parsed.role) {
        return {
          token: parsed.token,
          username: parsed.username,
          role: parsed.role,
          namaLengkap: parsed.namaLengkap || '',
          requires2faSetup: Boolean(parsed.requires2faSetup),
          scope: parsed.scope === '2fa_setup_only' || parsed.requires2faSetup ? '2fa_setup_only' : 'full',
        }
      }
      return null
    } catch {
      return null
    }
  },
  saveSession: (s: StoredSession) => safeSet(KEYS.session, JSON.stringify(s)),
  clearSession: () => safeDelete(KEYS.session),

  getDeviceToken: () => safeGet(KEYS.deviceToken),
  saveDeviceToken: (token: string) => safeSet(KEYS.deviceToken, token),
  clearDeviceToken: () => safeDelete(KEYS.deviceToken),

  getCompanyId: () => safeGet(KEYS.companyId),
  saveCompanyId: (companyId: string) => safeSet(KEYS.companyId, companyId),
  clearCompanyId: () => safeDelete(KEYS.companyId),

  getApiBaseUrl: () => safeGet(KEYS.apiBaseUrl),
  saveApiBaseUrl: (url: string) => safeSet(KEYS.apiBaseUrl, url.trim().replace(/\/+$/, '')),

  getTheme: () => safeGet(KEYS.theme),
  saveTheme: (mode: 'dark' | 'light') => safeSet(KEYS.theme, mode),
}
