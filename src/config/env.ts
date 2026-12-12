// Konfigurasi URL backend SiDANDI Web.
// Dapat di-override lewat .env (EXPO_PUBLIC_API_BASE_URL) atau pengaturan di layar Login saat __DEV__.

export const DEFAULT_PRODUCTION_API_BASE_URL = 'https://sidandi.onrender.com'

export const DEFAULT_API_BASE_URL = (
  process.env.EXPO_PUBLIC_API_BASE_URL || DEFAULT_PRODUCTION_API_BASE_URL
).replace(/\/+$/, '')

declare const __DEV__: boolean | undefined

export function isDevRuntime(): boolean {
  return typeof __DEV__ !== 'undefined' && Boolean(__DEV__)
}

export type ServerUrlValidationResult =
  | { readonly ok: true; readonly url: string }
  | { readonly ok: false; readonly error: string }

/**
 * Validates server endpoint URL under OOD-MON-ENDPOINT-SECURITY = Option A:
 * - Requires http:// or https:// scheme.
 * - Strictly blocks cleartext http:// outside __DEV__.
 */
export function validateServerUrl(
  raw: string,
  allowInsecureHttp = isDevRuntime()
): ServerUrlValidationResult {
  const clean = String(raw || '').trim().replace(/\/+$/, '')
  if (!/^https?:\/\/[^/\s]+/i.test(clean)) {
    return { ok: false, error: 'Alamat server harus diawali https:// atau http://' }
  }
  if (!allowInsecureHttp && /^http:\/\//i.test(clean)) {
    return {
      ok: false,
      error: 'Koneksi HTTP tidak terenkripsi ditolak pada mode produksi. Gunakan alamat HTTPS.',
    }
  }
  return { ok: true, url: clean }
}

export const JIT_PRESET_MINUTES = [
  { minutes: 60, label: '1 jam' },
  { minutes: 120, label: '2 jam' },
  { minutes: 360, label: '6 jam' },
  { minutes: 720, label: '12 jam' },
  { minutes: 1440, label: '24 jam' },
] as const

export function formatMinutesId(rawMinutes: number): string {
  const m = Math.max(1, Math.round(rawMinutes))
  if (m < 60) return `${m} menit`
  const hours = Math.floor(m / 60)
  const rem = m % 60
  return rem === 0 ? `${hours} jam` : `${hours} jam ${rem} menit`
}
