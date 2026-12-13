import React, { useEffect, useRef, useState, type ComponentRef } from 'react'
import {
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useApp } from '../context/AppContext.tsx'
import { ApiError } from '../index.ts'
import { isDevRuntime, validateServerUrl } from '../config/env.ts'

const LOGO_SIDANDI = require('../../assets/logo-sidandi.png')
import { secureStorage } from '../storage/secureStorage.ts'

export function LoginScreen() {
  const { theme, sdk, apiBaseUrl, setApiBaseUrl, completeLogin, sessionNotice, clearSessionNotice } = useApp()

  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)

  // Step 2FA TOTP
  const [needs2fa, setNeeds2fa] = useState(false)
  const [totpMessage, setTotpMessage] = useState('')
  const [allowTrustDevice, setAllowTrustDevice] = useState(false)
  const [trustDays, setTrustDays] = useState(30)
  const [totpCode, setTotpCode] = useState('')
  const [trustDevice, setTrustDevice] = useState(true)

  // Server URL config
  const [showServerConfig, setShowServerConfig] = useState(false)
  const [serverUrlDraft, setServerUrlDraft] = useState(apiBaseUrl)
  const [testingConn, setTestingConn] = useState(false)
  const [connStatus, setConnStatus] = useState<{ ok: boolean; text: string } | null>(null)

  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [cooldownSec, setCooldownSec] = useState(0)
  const [keyboardHeight, setKeyboardHeight] = useState(0)
  const devMode = isDevRuntime()
  const passwordInputRef = useRef<ComponentRef<typeof TextInput> | null>(null)
  const scrollRef = useRef<ComponentRef<typeof ScrollView> | null>(null)

  useEffect(() => {
    setServerUrlDraft(apiBaseUrl)
  }, [apiBaseUrl])

  useEffect(() => {
    const showSub = Keyboard.addListener('keyboardDidShow', (e) => {
      setKeyboardHeight(e.endCoordinates?.height ?? 0)
    })
    const hideSub = Keyboard.addListener('keyboardDidHide', () => {
      setKeyboardHeight(0)
    })
    return () => {
      showSub.remove()
      hideSub.remove()
    }
  }, [])

  useEffect(() => {
    if (cooldownSec <= 0) return
    const timer = setInterval(() => {
      setCooldownSec((prev) => (prev > 1 ? prev - 1 : 0))
    }, 1000)
    return () => clearInterval(timer)
  }, [cooldownSec])

  const isInsecureHttp = /^http:\/\//i.test(apiBaseUrl)

  async function handleSubmit() {
    if (busy || cooldownSec > 0) return
    setError('')
    clearSessionNotice()
    if (!username.trim() || !password) {
      setError('Nama pengguna dan kata sandi wajib diisi.')
      return
    }
    if (needs2fa && totpCode.trim().length < 6) {
      setError('Masukkan kode 6 digit dari aplikasi autentikator.')
      return
    }

    setBusy(true)
    try {
      const savedDeviceToken = await secureStorage.getDeviceToken(username.trim())
      const res = await sdk.auth.login({
        username: username.trim(),
        password,
        deviceToken: savedDeviceToken || undefined,
        totpCode: needs2fa ? totpCode.trim() : undefined,
        trustDevice: needs2fa && allowTrustDevice ? trustDevice : false,
      })

      if (!res.ok && res.require2fa) {
        setNeeds2fa(true)
        setTotpMessage(res.message)
        setAllowTrustDevice(res.allowTrustDevice)
        setTrustDays(res.trustDays)
        return
      }

      if (res.ok) {
        const sessionScope =
          res.scope === '2fa_setup_only' || res.requires2faSetup ? '2fa_setup_only' : 'full'
        await completeLogin(
          {
            token: res.token,
            username: res.username,
            role: res.role,
            namaLengkap: res.namaLengkap,
            requires2faSetup: sessionScope === '2fa_setup_only',
            scope: sessionScope,
          },
          res.deviceToken
        )
        return
      }

      setError('Respons login dari server tidak valid. Silakan coba lagi.')
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 429) {
          setCooldownSec(Math.max(1, err.retryAfterSec ?? 30))
        }
        setError(err.message)
      } else {
        setError('Gagal terhubung ke server SiDANDI. Periksa koneksi atau alamat server.')
      }
    } finally {
      setBusy(false)
    }
  }

  async function handleSaveServerUrl() {
    const validated = validateServerUrl(serverUrlDraft)
    if (!validated.ok) {
      setError(validated.error)
      return
    }
    try {
      await setApiBaseUrl(validated.url)
      setShowServerConfig(false)
      setConnStatus(null)
      setError('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Alamat server tidak valid.')
    }
  }

  async function handleTestConnection() {
    const validated = validateServerUrl(serverUrlDraft)
    if (!validated.ok) {
      setConnStatus({ ok: false, text: validated.error })
      return
    }
    const clean = validated.url
    setTestingConn(true)
    setConnStatus(null)
    try {
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), 8000)
      const res = await fetch(`${clean}/api/health`, { method: 'GET', signal: controller.signal })
      clearTimeout(timer)
      const data = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null
      if (res.ok && data?.ok) {
        setConnStatus({ ok: true, text: 'Server SiDANDI aktif dan siap digunakan.' })
      } else if (res.status === 503) {
        setConnStatus({ ok: false, text: 'Server sedang tidak aktif / menunggu bangun (HTTP 503).' })
      } else {
        setConnStatus({ ok: false, text: data?.error || `Server merespons HTTP ${res.status}.` })
      }
    } catch {
      setConnStatus({ ok: false, text: 'Tidak dapat terhubung ke server. Periksa alamat atau jaringan.' })
    } finally {
      setTestingConn(false)
    }
  }

  return (
    <KeyboardAvoidingView
      style={[styles.root, { backgroundColor: theme.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 16}
    >
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={[
          styles.scroll,
          keyboardHeight > 0 && {
            justifyContent: 'flex-start',
            paddingTop: 28,
            paddingBottom: Platform.OS === 'android' ? keyboardHeight + 32 : 32,
          },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        automaticallyAdjustKeyboardInsets
      >
        <View style={styles.header}>
          <View style={[styles.logoBox, { borderColor: theme.border }]}>
            <Image source={LOGO_SIDANDI} style={styles.logoImg} resizeMode="contain" />
          </View>
          <Text style={[styles.title, { color: theme.text }]}>SiDANDI Monitor</Text>
          <Text style={[styles.subtitle, { color: theme.textMuted }]}>
            Pantau Arsip, Persetujuan, &amp; Direktori
          </Text>
        </View>

        {sessionNotice ? (
          <View style={[styles.alertBox, { borderColor: theme.warning, backgroundColor: theme.card }]}>
            <Text style={[styles.alertText, { color: theme.warning }]}>{sessionNotice}</Text>
          </View>
        ) : null}

        {isInsecureHttp ? (
          <View style={[styles.alertBox, { borderColor: theme.warning, backgroundColor: theme.card }]}>
            <Text style={[styles.alertText, { color: theme.warning }]}>
              Peringatan: Alamat server memakai HTTP (tidak terenkripsi). Gunakan HTTPS untuk produksi.
            </Text>
          </View>
        ) : null}

        <View
          style={[
            styles.card,
            {
              backgroundColor: theme.card,
              borderColor: theme.border,
              shadowColor: theme.mode === 'dark' ? '#000000' : '#0F172A',
            },
          ]}
        >
          {!needs2fa ? (
            <>
              <Text style={[styles.cardTitle, { color: theme.text }]}>Masuk</Text>
              <Text style={[styles.cardSub, { color: theme.textMuted }]}>
                Gunakan akun yang diberikan administrator.
              </Text>

              <Text style={[styles.label, { color: theme.text, marginTop: 6 }]}>Nama Pengguna</Text>
              <TextInput
                value={username}
                onChangeText={setUsername}
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="next"
                onSubmitEditing={() => passwordInputRef.current?.focus()}
                placeholder="Masukkan nama pengguna"
                placeholderTextColor={theme.textMuted}
                style={[
                  styles.input,
                  {
                    color: theme.text,
                    borderColor: theme.borderStrong,
                    backgroundColor: theme.surface,
                  },
                ]}
              />

              <Text style={[styles.label, { color: theme.text, marginTop: 4 }]}>Kata Sandi</Text>
              <View
                style={[
                  styles.passRow,
                  { borderColor: theme.borderStrong, backgroundColor: theme.surface },
                ]}
              >
                <TextInput
                  ref={passwordInputRef}
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry={!showPassword}
                  returnKeyType="done"
                  onSubmitEditing={() => void handleSubmit()}
                  placeholder="Masukkan kata sandi"
                  placeholderTextColor={theme.textMuted}
                  style={[styles.passInput, { color: theme.text }]}
                />
                <TouchableOpacity onPress={() => setShowPassword((v) => !v)} style={styles.eyeBtn}>
                  <Ionicons name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={18} color={theme.textMuted} />
                </TouchableOpacity>
              </View>
            </>
          ) : (
            <>
              <Text style={[styles.totpTitle, { color: theme.text }]}>Verifikasi Dua Langkah (2FA)</Text>
              <Text style={[styles.totpMsg, { color: theme.textMuted }]}>{totpMessage}</Text>
              <TextInput
                value={totpCode}
                onChangeText={setTotpCode}
                keyboardType="number-pad"
                maxLength={6}
                placeholder="000000"
                placeholderTextColor={theme.textMuted}
                style={[
                  styles.input,
                  styles.otpInput,
                  {
                    color: theme.text,
                    borderColor: theme.borderStrong,
                    backgroundColor: theme.surface,
                  },
                ]}
              />
              {allowTrustDevice && (
                <View style={styles.trustRow}>
                  <Text style={[styles.trustText, { color: theme.text }]}>
                    Percayai perangkat ini ({trustDays} hari)
                  </Text>
                  <Switch
                    value={trustDevice}
                    onValueChange={setTrustDevice}
                    trackColor={{ false: theme.borderStrong, true: theme.primary }}
                    thumbColor={trustDevice ? theme.primaryText : theme.text}
                  />
                </View>
              )}
              <TouchableOpacity
                onPress={() => {
                  setNeeds2fa(false)
                  setTotpCode('')
                  setError('')
                }}
              >
                <Text style={[styles.backLink, { color: theme.primary }]}>← Kembali ke halaman masuk</Text>
              </TouchableOpacity>
            </>
          )}

          {error ? <Text style={[styles.errText, { color: theme.danger }]}>{error}</Text> : null}
          {cooldownSec > 0 ? (
            <Text style={[styles.errText, { color: theme.warning }]}>
              Terlalu banyak percobaan. Tunggu {cooldownSec} detik sebelum mencoba kembali.
            </Text>
          ) : null}

          <TouchableOpacity
            disabled={busy || cooldownSec > 0}
            onPress={() => void handleSubmit()}
            style={[styles.submitBtn, { backgroundColor: theme.primary, opacity: busy || cooldownSec > 0 ? 0.65 : 1 }]}
          >
            <Text style={[styles.submitText, { color: theme.primaryText }]}>
              {busy
                ? needs2fa
                  ? 'Memverifikasi...'
                  : 'Sedang masuk...'
                : cooldownSec > 0
                  ? `Tunggu ${cooldownSec}d`
                  : needs2fa
                    ? 'Verifikasi & Masuk'
                    : 'Masuk'}
            </Text>
          </TouchableOpacity>
        </View>

        {devMode && (
          <>
            <TouchableOpacity onPress={() => setShowServerConfig((v) => !v)} style={styles.serverToggle}>
              <Ionicons name="server-outline" size={14} color={theme.textMuted} />
              <Text style={[styles.serverToggleText, { color: theme.textMuted }]}>
                Alamat Server (Dev): {apiBaseUrl}
              </Text>
            </TouchableOpacity>

            {showServerConfig && (
              <View style={[styles.card, { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border, paddingTop: 14 }]}>
                <Text style={[styles.label, { color: theme.textMuted }]}>Alamat Server SiDANDI</Text>
                <TextInput
                  value={serverUrlDraft}
                  onChangeText={setServerUrlDraft}
                  autoCapitalize="none"
                  autoCorrect={false}
                  returnKeyType="done"
                  onFocus={() => setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 120)}
                  onSubmitEditing={() => void handleSaveServerUrl()}
                  placeholder="https://sidandi.onrender.com"
                  placeholderTextColor={theme.textMuted}
                  style={[styles.input, { color: theme.text, borderBottomColor: theme.borderStrong }]}
                />
                {connStatus ? (
                  <Text style={[styles.errText, { color: connStatus.ok ? theme.success : theme.danger }]}>
                    {connStatus.text}
                  </Text>
                ) : null}
                <View style={styles.serverBtnRow}>
                  <TouchableOpacity
                    disabled={testingConn}
                    onPress={() => void handleTestConnection()}
                    style={[styles.secondaryBtn, { flex: 1, borderColor: theme.primary, opacity: testingConn ? 0.7 : 1 }]}
                  >
                    <Text style={[styles.secondaryBtnText, { color: theme.primary }]}>
                      {testingConn ? 'Menguji...' : 'Tes Koneksi'}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => void handleSaveServerUrl()}
                    style={[styles.secondaryBtn, { flex: 1, borderColor: theme.border }]}
                  >
                    <Text style={[styles.secondaryBtnText, { color: theme.text }]}>Simpan</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { flexGrow: 1, justifyContent: 'center', padding: 20, gap: 16 },
  header: { alignItems: 'center', gap: 6, marginBottom: 4 },
  logoBox: {
    width: 64,
    height: 64,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    backgroundColor: '#FFFFFF',
    padding: 4,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoImg: { width: '100%', height: '100%' },
  title: { fontSize: 21, fontWeight: '700', letterSpacing: -0.3 },
  subtitle: { fontSize: 12.5, opacity: 0.85 },
  alertBox: { padding: 11, borderRadius: 8, borderWidth: StyleSheet.hairlineWidth },
  alertText: { fontSize: 12, lineHeight: 17 },
  card: {
    padding: 22,
    borderRadius: 22,
    borderWidth: 1,
    gap: 10,
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.1,
    shadowRadius: 24,
    elevation: 4,
  },
  cardTitle: { fontSize: 20, fontWeight: '700', letterSpacing: -0.3 },
  cardSub: { fontSize: 12.5, lineHeight: 18, marginBottom: 4 },
  label: { fontSize: 12.5, fontWeight: '600', letterSpacing: 0.1 },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 13,
    paddingVertical: 11,
    fontSize: 14.5,
  },
  passRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 12,
  },
  passInput: { flex: 1, paddingHorizontal: 13, paddingVertical: 11, fontSize: 14.5 },
  eyeBtn: { paddingHorizontal: 12, paddingVertical: 10 },
  totpTitle: { fontSize: 16, fontWeight: '700' },
  totpMsg: { fontSize: 12.5, lineHeight: 18 },
  otpInput: { textAlign: 'center', fontSize: 22, letterSpacing: 6, fontWeight: '700' },
  trustRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 },
  trustText: { fontSize: 13 },
  backLink: { fontSize: 12.5, fontWeight: '600', marginTop: 2 },
  errText: { fontSize: 12.5, fontWeight: '500' },
  submitBtn: { borderRadius: 12, paddingVertical: 13, alignItems: 'center', marginTop: 6 },
  submitText: { fontSize: 13.5, fontWeight: '700' },
  serverToggle: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  serverToggleText: { fontSize: 11.5 },
  serverBtnRow: { flexDirection: 'row', gap: 8 },
  secondaryBtn: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 8, paddingVertical: 10, alignItems: 'center' },
  secondaryBtnText: { fontSize: 12.5, fontWeight: '600' },
})
