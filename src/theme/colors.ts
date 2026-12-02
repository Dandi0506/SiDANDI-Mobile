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

// Selaras 100% dengan SiDANDI Web (src/style.css):
// 60% Charcoal Slate (#2B2D31) · 30% Sandstone Klasik (#D2C6B4) · 10% Electric Cyan (#00E2F2)
export const DARK_THEME: ThemePalette = {
  mode: 'dark',
  background: '#2B2D31',
  surface: '#232529',
  card: '#24262A',
  surfaceAlt: '#33363C',
  text: '#F3EFE8',
  textMuted: '#D2C6B4',
  border: 'rgba(210, 198, 180, 0.14)',
  borderStrong: 'rgba(210, 198, 180, 0.28)',
  badgeBg: '#33363C',
  primary: '#00E2F2',
  primaryText: '#14171A',
  primarySoft: 'rgba(0, 226, 242, 0.11)',
  success: '#4ADE80',
  successSoft: 'rgba(34, 197, 94, 0.16)',
  warning: '#FBBF24',
  warningSoft: 'rgba(245, 158, 11, 0.14)',
  danger: '#F87171',
  dangerSoft: 'rgba(239, 68, 68, 0.16)',
}

// Mode Terang SiDANDI Web:
// 60% Kanvas Hangat (#F4EFE7) · 30% Charcoal (#2B2D31) · 10% Cyan (#0097A7)
export const LIGHT_THEME: ThemePalette = {
  mode: 'light',
  background: '#F4EFE7',
  surface: '#ECE5DA',
  card: '#FAF7F2',
  surfaceAlt: '#EAE2D6',
  text: '#2B2D31',
  textMuted: '#686259',
  border: 'rgba(43, 45, 49, 0.11)',
  borderStrong: 'rgba(43, 45, 49, 0.22)',
  badgeBg: '#EAE2D6',
  primary: '#0097A7',
  primaryText: '#FFFFFF',
  primarySoft: 'rgba(0, 151, 167, 0.10)',
  success: '#0E7A3E',
  successSoft: '#ECFDF3',
  warning: '#A15C07',
  warningSoft: '#FFFBEB',
  danger: '#C42B1C',
  dangerSoft: '#FEF2F2',
}

export function getThemePalette(mode: ThemeMode): ThemePalette {
  return mode === 'light' ? LIGHT_THEME : DARK_THEME
}
