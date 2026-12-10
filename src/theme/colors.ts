export type ThemeMode = 'dark' | 'light'

export interface ThemePalette {
  mode: ThemeMode
  // 60% Kanvas utama & lapisan permukaan
  background: string
  surface: string
  card: string
  surfaceAlt: string
  // 30% Tipografi, garis pemisah, & elemen sekunder
  text: string
  textMuted: string
  border: string
  borderStrong: string
  badgeBg: string
  // 10% Aksen utama (Electric Cyan)
  primary: string
  primaryText: string
  primarySoft: string
  // Status semantik (selaras SiDANDI Web style.css)
  success: string
  successSoft: string
  warning: string
  warningSoft: string
  danger: string
  dangerSoft: string
}

// Selaras 100% dengan SiDANDI Main & Field (Clean Light Enterprise + Dark Studio):
// Dark Studio: Kanvas #080C15 · Kartu #11192B · Teks #F8FAFC · Aksen #3B82F6
export const DARK_THEME: ThemePalette = {
  mode: 'dark',
  background: '#080C15',
  surface: '#0E1422',
  card: '#11192B',
  surfaceAlt: '#162036',
  text: '#F8FAFC',
  textMuted: '#94A3B8',
  border: 'rgba(255, 255, 255, 0.08)',
  borderStrong: 'rgba(255, 255, 255, 0.16)',
  badgeBg: '#162036',
  primary: '#3B82F6',
  primaryText: '#FFFFFF',
  primarySoft: 'rgba(59, 130, 246, 0.14)',
  success: '#34D399',
  successSoft: 'rgba(52, 211, 153, 0.14)',
  warning: '#FBBF24',
  warningSoft: 'rgba(251, 191, 36, 0.14)',
  danger: '#F87171',
  dangerSoft: 'rgba(248, 113, 113, 0.14)',
}

// Mode Terang SiDANDI Main & Field:
// Kanvas #ECF0F6 · Kartu #FFFFFF · Teks #0F172A · Aksen Korporat #1D4ED8
export const LIGHT_THEME: ThemePalette = {
  mode: 'light',
  background: '#ECF0F6',
  surface: '#F8FAFC',
  card: '#FFFFFF',
  surfaceAlt: '#F1F5F9',
  text: '#0F172A',
  textMuted: '#64748B',
  border: 'rgba(15, 23, 42, 0.09)',
  borderStrong: 'rgba(15, 23, 42, 0.17)',
  badgeBg: '#F1F5F9',
  primary: '#1D4ED8',
  primaryText: '#FFFFFF',
  primarySoft: 'rgba(29, 78, 216, 0.10)',
  success: '#059669',
  successSoft: 'rgba(16, 185, 129, 0.12)',
  warning: '#D97706',
  warningSoft: 'rgba(245, 158, 11, 0.13)',
  danger: '#DC2626',
  dangerSoft: 'rgba(239, 68, 68, 0.11)',
}

export function getThemePalette(mode: ThemeMode): ThemePalette {
  return mode === 'light' ? LIGHT_THEME : DARK_THEME
}
