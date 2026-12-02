// Konfigurasi URL backend SiDANDI Web.
// Dapat di-override lewat .env (EXPO_PUBLIC_API_BASE_URL) atau pengaturan di layar Login.

export const DEFAULT_API_BASE_URL = (
  process.env.EXPO_PUBLIC_API_BASE_URL || 'http://192.168.1.10:3001'
).replace(/\/+$/, '')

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
