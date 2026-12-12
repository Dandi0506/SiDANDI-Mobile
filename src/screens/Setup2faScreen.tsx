import React, { useCallback, useEffect, useState } from 'react'
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Linking,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native'
import { useApp } from '../context/AppContext.tsx'
import { ApiError } from '../index.ts'

export function Setup2faScreen() {
  const { theme, sdk, session, completeTwoFaSetup, logout } = useApp()

  const [secret, setSecret] = useState('')
  const [otpauthUri, setOtpauthUri] = useState('')
  const [code, setCode] = useState('')
  const [loadingSetup, setLoadingSetup] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const [cooldownSec, setCooldownSec] = useState(0)

  const loadSetup = useCallback(async () => {
    setLoadingSetup(true)
    setErrorMsg('')
    try {
      const res = await sdk.profile.setup2fa()
      setSecret(res.secret)
      setOtpauthUri(res.otpauthUri)
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 429) {
          setCooldownSec(Math.max(1, err.retryAfterSec ?? 30))
        }
        setErrorMsg(err.message)
      } else {
        setErrorMsg('Gagal menyiapkan kunci autentikasi 2FA dari server.')
      }
    } finally {
      setLoadingSetup(false)
    }
  }, [sdk])

  useEffect(() => {
    void loadSetup()
  }, [loadSetup])

  useEffect(() => {
    if (cooldownSec <= 0) return
    const timer = setInterval(() => {
      setCooldownSec((prev) => (prev > 1 ? prev - 1 : 0))
    }, 1000)
    return () => clearInterval(timer)
  }, [cooldownSec])

  async function handleVerify() {
    if (submitting || cooldownSec > 0) return
    const clean = code.replace(/\D/g, '').slice(0, 6)
    if (clean.length !== 6) {
      setErrorMsg('Masukkan 6 digit kode dari aplikasi Authenticator Anda.')
      return
    }
    setSubmitting(true)
    setErrorMsg('')
    try {
      await sdk.profile.verify2fa(clean)
      await completeTwoFaSetup()
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 429) {
          setCooldownSec(Math.max(1, err.retryAfterSec ?? 30))
        }
        setErrorMsg(err.message)
      } else {
        setErrorMsg('Gagal memverifikasi kode 2FA. Periksa jam perangkat lalu coba lagi.')
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <KeyboardAvoidingView
      style={[styles.root, { backgroundColor: theme.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <Text style={[styles.eyebrow, { color: theme.primary }]}>KEAMANAN WAJIB 2FA</Text>
          <Text style={[styles.title, { color: theme.text }]}>Aktifkan Authenticator</Text>
          <Text style={[styles.sub, { color: theme.textMuted }]}>
            Akun @{session?.username} ({(session?.role || 'user').toUpperCase()}) wajib mengaktifkan
            verifikasi dua langkah sebelum mengakses Arsip, Persetujuan, &amp; Direktori.
          </Text>

          {errorMsg ? (
            <View style={[styles.errBox, { borderColor: theme.danger }]}>
              <Text style={[styles.errText, { color: theme.danger }]}>{errorMsg}</Text>
            </View>
          ) : null}

          {cooldownSec > 0 ? (
            <Text style={[styles.cooldownText, { color: theme.warning }]}>
              Terlalu banyak percobaan. Coba lagi dalam {cooldownSec} detik.
            </Text>
          ) : null}

          {loadingSetup ? (
            <View style={styles.loadingWrap}>
              <ActivityIndicator color={theme.primary} />
              <Text style={[styles.sub, { color: theme.textMuted }]}>
                Menyiapkan kunci 2FA dari server...
              </Text>
            </View>
          ) : !secret ? (
            <TouchableOpacity
              disabled={cooldownSec > 0}
              onPress={() => void loadSetup()}
              style={[styles.primaryBtn, { backgroundColor: theme.primary, opacity: cooldownSec > 0 ? 0.6 : 1 }]}
            >
              <Text style={[styles.primaryBtnText, { color: theme.primaryText }]}>Coba Muat Ulang</Text>
            </TouchableOpacity>
          ) : (
            <>
              <Text style={[styles.stepText, { color: theme.text }]}>
                1. Buka Google Authenticator atau Microsoft Authenticator, pilih Tambah Akun →
                Masukkan Kunci Penyiapan:
              </Text>
              <Text
                selectable
                style={[
                  styles.secretBox,
                  { color: theme.primary, borderColor: theme.borderStrong, backgroundColor: theme.surface },
                ]}
              >
                {secret}
              </Text>

              {otpauthUri ? (
                <TouchableOpacity
                  onPress={() => void Linking.openURL(otpauthUri).catch(() => {})}
                  style={styles.linkBtn}
                >
                  <Text style={[styles.linkText, { color: theme.primary }]}>
                    Buka langsung di aplikasi Authenticator →
                  </Text>
                </TouchableOpacity>
              ) : null}

              <Text style={[styles.stepText, { color: theme.text }]}>
                2. Masukkan 6 digit kode verifikasi:
              </Text>
              <TextInput
                value={code}
                onChangeText={(txt) => {
                  setCode(txt.replace(/\D/g, '').slice(0, 6))
                  if (errorMsg) setErrorMsg('')
                }}
                keyboardType="number-pad"
                maxLength={6}
                placeholder="000000"
                placeholderTextColor={theme.textMuted}
                style={[
                  styles.otpInput,
                  {
                    color: theme.text,
                    borderColor: theme.borderStrong,
                    backgroundColor: theme.surface,
                  },
                ]}
              />

              <TouchableOpacity
                disabled={submitting || cooldownSec > 0}
                onPress={() => void handleVerify()}
                style={[
                  styles.primaryBtn,
                  { backgroundColor: theme.primary, opacity: submitting || cooldownSec > 0 ? 0.65 : 1 },
                ]}
              >
                <Text style={[styles.primaryBtnText, { color: theme.primaryText }]}>
                  {submitting
                    ? 'Memverifikasi...'
                    : cooldownSec > 0
                      ? `Tunggu ${cooldownSec}d`
                      : 'Aktifkan & Lanjutkan'}
                </Text>
              </TouchableOpacity>
            </>
          )}

          <TouchableOpacity
            onPress={() => void logout()}
            style={[styles.logoutBtn, { borderColor: theme.borderStrong }]}
          >
            <Text style={[styles.logoutText, { color: theme.textMuted }]}>Keluar / Ganti Akun</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { flexGrow: 1, justifyContent: 'center', padding: 18 },
  card: {
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 18,
    gap: 12,
  },
  eyebrow: { fontSize: 11, fontWeight: '700', letterSpacing: 0.8 },
  title: { fontSize: 20, fontWeight: '700' },
  sub: { fontSize: 13, lineHeight: 19 },
  errBox: { borderWidth: 1, borderRadius: 8, padding: 10 },
  errText: { fontSize: 12.5, lineHeight: 18 },
  cooldownText: { fontSize: 12.5, fontWeight: '600' },
  loadingWrap: { alignItems: 'center', paddingVertical: 18, gap: 10 },
  stepText: { fontSize: 13, lineHeight: 18, fontWeight: '500' },
  secretBox: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: 1.5,
  },
  linkBtn: { minHeight: 44, justifyContent: 'center' },
  linkText: { fontSize: 13, fontWeight: '600' },
  otpInput: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 14,
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: 4,
    textAlign: 'center',
  },
  primaryBtn: {
    minHeight: 46,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  primaryBtnText: { fontSize: 14, fontWeight: '700' },
  logoutBtn: {
    minHeight: 44,
    borderRadius: 9,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  logoutText: { fontSize: 13, fontWeight: '600' },
})
