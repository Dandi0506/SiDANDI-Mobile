export type ThemeMode = 'dark' | 'light'

export interface ThemePalette {
  mode: ThemeMode
  background: string
  surface: string
  card: string
  border: string
  text: string
  textMuted: string
  primary: string
  primaryText: string
  success: string
  warning: string
  danger: string
  badgeBg: string
}

export const DARK_THEME: ThemePalette = {
  mode: 'dark',
  background: '#0b1120',
  surface: '#0f172a',
  card: '#111c33',
  border: '#1e293b',
  text: '#f1f5f9',
  textMuted: '#94a3b8',
  primary: '#3b82f6',
  primaryText: '#ffffff',
  success: '#10b981',
  warning: '#f59e0b',
  danger: '#ef4444',
  badgeBg: '#1e293b',
}

export const LIGHT_THEME: ThemePalette = {
  mode: 'light',
  background: '#f8fafc',
  surface: '#ffffff',
  card: '#ffffff',
  border: '#e2e8f0',
  text: '#0f172a',
  textMuted: '#64748b',
  primary: '#2563eb',
  primaryText: '#ffffff',
  success: '#059669',
  warning: '#d97706',
  danger: '#dc2626',
  badgeBg: '#f1f5f9',
}

export function getThemePalette(mode: ThemeMode): ThemePalette {
  return mode === 'light' ? LIGHT_THEME : DARK_THEME
}
