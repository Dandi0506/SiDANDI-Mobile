import React, { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native'
import { useApp } from '../context/AppContext.tsx'
import { SkeletonBox } from '../components/Skeleton.tsx'
import type { OnlineUserItem, User2faStatus } from '../index.ts'
import { JIT_PRESET_MINUTES } from '../config/env.ts'
import { secureStorage } from '../storage/secureStorage.ts'
import { formatDateTimeShort } from '../utils/fileActions.ts'

export function ProfilScreen() {
  const {
    theme,
    themeMode,
    toggleTheme,
    sdk,
    session,
    companyCtx,
    activeCompanyId,
    effectiveRole,
    canManage,
    updateSessionProfile,
    refreshCompanyContext,
    clearLocalSessionWithNotice,
    logout,
  } = useApp()

  const [refreshing, setRefreshing] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [twoFa, setTwoFa] = useState<User2faStatus | null>(null)
  const [onlineUsers, setOnlineUsers] = useState<OnlineUserItem[]>([])

  // Modal Ubah Profil & Ganti Kata Sandi
  const [editProfileOpen, setEditProfileOpen] = useState(false)
  const [namaDraft, setNamaDraft] = useState('')
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [savingProfile, setSavingProfile] = useState(false)

  // Modal Kelola 2FA (Setup / Verify / Disable)
  const [twoFaModalMode, setTwoFaModalMode] = useState<'setup' | 'disable' | null>(null)
  const [setupSecret, setSetupSecret] = useState('')
  const [verifyCode, setVerifyCode] = useState('')
  const [disablePassword, setDisablePassword] = useState('')
  const [busy2fa, setBusy2fa] = useState(false)

  // Form Pengajuan JIT Admin Sementara (untuk baseRole === 'user')
  const [jitMinutes, setJitMinutes] = useState<number>(60)
  const [jitReason, setJitReason] = useState('')
  const [submittingJit, setSubmittingJit] = useState(false)

  const eligibleForJit =
    Boolean(activeCompanyId) &&
    (companyCtx?.memberships.some((m) => m.companyId === activeCompanyId && m.baseRole === 'user') ??
      false)

  const loadData = useCallback(async () => {
    setRefreshing(true)
    setLoadError('')
    try {
      const [status2fa, online] = await Promise.all([
        sdk.profile.get2faStatus(),
        canManage ? sdk.directory.listOnlineUsers() : Promise.resolve([]),
      ])
      setTwoFa(status2fa)
      setOnlineUsers(online)
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Gagal memuat status profil dan keamanan.')
    } finally {
      setRefreshing(false)
    }
  }, [sdk, canManage])

  const userPresenceList = useMemo(() => {
    const onlineByUsername = new Map<string, OnlineUserItem>()
    for (const u of onlineUsers) {
      const key = String(u.username || '').toLowerCase()
      const existing = onlineByUsername.get(key)
      if (!existing || (u.lastSeen || 0) > (existing.lastSeen || 0)) {
        onlineByUsername.set(key, u)
      }
    }

    return Array.from(onlineByUsername.values())
      .map((live) => {
        const isOnline = live.online !== false
        return {
          username: live.username,
          namaLengkap: live.namaLengkap || live.username,
          role: String(live.role || 'user'),
          isOnline,
          page: isOnline ? live.page : undefined,
          lastSeen: isOnline ? (live.lastSeen ?? undefined) : undefined,
        }
      })
      .sort((a, b) => {
        if (a.isOnline !== b.isOnline) return a.isOnline ? -1 : 1
        return a.username.localeCompare(b.username, 'id')
      })
  }, [onlineUsers])

  const onlineCount = useMemo(
    () => userPresenceList.filter((u) => u.isOnline).length,
    [userPresenceList]
  )

  useEffect(() => {
    void loadData()
  }, [loadData])

  async function handleRequestJit() {
    if (!activeCompanyId) {
      Alert.alert('Validasi', 'Perusahaan aktif belum tersedia.')
      return
    }
    if (!jitReason.trim()) {
      Alert.alert('Validasi', 'Alasan pengajuan Admin Sementara wajib diisi.')
      return
    }
    setSubmittingJit(true)
    try {
      await sdk.approval.requestElevation({
        companyId: activeCompanyId,
        requestedMinutes: jitMinutes,
        reason: jitReason.trim(),
      })
      setJitReason('')
      Alert.alert('Terkirim', 'Pengajuan Admin Sementara telah dikirim ke pengelola sistem (DEV).')
    } catch (err) {
      Alert.alert('Gagal', err instanceof Error ? err.message : 'Gagal mengirim pengajuan Admin Sementara.')
    } finally {
      setSubmittingJit(false)
    }
  }

  async function handleRevokeAllDevices() {
    try {
      await sdk.profile.revokeTrustedDevices()
      await secureStorage.clearDeviceToken(session?.username)
      Alert.alert('Berhasil', 'Seluruh perangkat terpercaya telah dicabut.')
      void loadData()
    } catch (err) {
      Alert.alert('Gagal', err instanceof Error ? err.message : 'Gagal mencabut perangkat.')
    }
  }

  function openEditProfile() {
    setNamaDraft(session?.namaLengkap || '')
    setCurrentPassword('')
    setNewPassword('')
    setEditProfileOpen(true)
  }

  async function handleSaveProfile() {
    const nama = namaDraft.trim()
    if (!nama) {
      Alert.alert('Validasi', 'Nama lengkap tidak boleh kosong.')
      return
    }
    if (newPassword && !currentPassword) {
      Alert.alert('Validasi', 'Masukkan kata sandi saat ini untuk mengganti kata sandi.')
      return
    }
    setSavingProfile(true)
    try {
      await sdk.profile.updateProfile({
        namaLengkap: nama,
        ...(newPassword ? { currentPassword, newPassword } : {}),
      })
      setEditProfileOpen(false)
      setCurrentPassword('')
      if (newPassword) {
        setNewPassword('')
        await clearLocalSessionWithNotice(
          'Kata sandi berhasil diperbarui dan sesi lama dicabut. Silakan masuk kembali.'
        )
        return
      }
      await updateSessionProfile({ namaLengkap: nama })
      Alert.alert('Berhasil', 'Nama profil berhasil diperbarui.')
    } catch (err) {
      Alert.alert('Gagal Menyimpan', err instanceof Error ? err.message : 'Tidak dapat memperbarui profil.')
    } finally {
      setSavingProfile(false)
    }
  }

  async function handleStartSetup2fa() {
    setBusy2fa(true)
    try {
      const res = await sdk.profile.setup2fa()
      setSetupSecret(res.secret)
      setVerifyCode('')
      setTwoFaModalMode('setup')
    } catch (err) {
      Alert.alert('Gagal', err instanceof Error ? err.message : 'Tidak dapat memulai pengaturan 2FA.')
    } finally {
      setBusy2fa(false)
    }
  }

  async function handleVerify2fa() {
    if (verifyCode.trim().length < 6) {
      Alert.alert('Validasi', 'Masukkan kode 6 digit dari aplikasi autentikator.')
      return
    }
    setBusy2fa(true)
    try {
      await sdk.profile.verify2fa(verifyCode.trim())
      await updateSessionProfile({ requires2faSetup: false, scope: 'full' })
      setTwoFaModalMode(null)
      setSetupSecret('')
      setVerifyCode('')
      Alert.alert('Berhasil', 'Verifikasi Dua Langkah (2FA) kini aktif.')
      await Promise.all([refreshCompanyContext(), loadData()])
    } catch (err) {
      Alert.alert('Gagal Verifikasi', err instanceof Error ? err.message : 'Kode 2FA tidak valid.')
    } finally {
      setBusy2fa(false)
    }
  }

  async function handleDisable2fa() {
    if (!disablePassword) {
      Alert.alert('Validasi', 'Masukkan kata sandi saat ini untuk menonaktifkan 2FA.')
      return
    }
    setBusy2fa(true)
    try {
      await sdk.profile.disable2fa(disablePassword)
      await secureStorage.clearDeviceToken(session?.username)
      setTwoFaModalMode(null)
      setDisablePassword('')
      await clearLocalSessionWithNotice(
        'Verifikasi Dua Langkah (2FA) telah dinonaktifkan dan sesi dicabut. Silakan masuk kembali.'
      )
    } catch (err) {
      Alert.alert('Gagal', err instanceof Error ? err.message : 'Tidak dapat menonaktifkan 2FA.')
    } finally {
      setBusy2fa(false)
    }
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.background }}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={false} onRefresh={() => void loadData()} />}
    >
      <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
        <View style={styles.rowBetween}>
          <Text style={[styles.name, { color: theme.text, flex: 1 }]} numberOfLines={1}>
            {session?.namaLengkap || session?.username || '-'}
          </Text>
          <TouchableOpacity
            onPress={openEditProfile}
            style={[styles.smallBtn, { borderColor: theme.borderStrong, backgroundColor: theme.surfaceAlt }]}
          >
            <Text style={[styles.smallBtnText, { color: theme.primary }]}>Ubah Profil</Text>
          </TouchableOpacity>
        </View>
        <Text style={[styles.muted, { color: theme.textMuted }]}>
          @{session?.username} · Peran Aktif: {effectiveRole.toUpperCase()} · Perusahaan:{' '}
          {(activeCompanyId || '-').toUpperCase()}
        </Text>
      </View>

      {loadError ? (
        <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.danger }]}>
          <Text style={{ color: theme.danger, fontSize: 12.5 }}>{loadError}</Text>
          <TouchableOpacity
            onPress={() => void loadData()}
            style={[styles.outlineBtn, { borderColor: theme.danger, alignSelf: 'flex-start', paddingHorizontal: 14 }]}
          >
            <Text style={[styles.outlineText, { color: theme.danger }]}>Coba Lagi</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
        <View style={styles.rowBetween}>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>Tema Gelap</Text>
          <Switch
            value={themeMode === 'dark'}
            onValueChange={() => void toggleTheme()}
            trackColor={{ false: theme.borderStrong, true: theme.primary }}
            thumbColor={themeMode === 'dark' ? theme.primaryText : theme.text}
          />
        </View>
      </View>

      <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
        <View style={styles.rowBetween}>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>Keamanan 2FA &amp; Perangkat</Text>
          {session?.requires2faSetup && !twoFa?.enabled && (
            <View style={[styles.redDot, { backgroundColor: theme.danger }]} />
          )}
        </View>
        {refreshing ? (
          <View style={{ gap: 8 }}>
            <SkeletonBox width="100%" height={14} borderRadius={5} />
            <SkeletonBox width="75%" height={14} borderRadius={5} />
          </View>
        ) : (
          <>
            <View style={styles.rowBetween}>
              <Text style={[styles.muted, { color: theme.textMuted }]}>Verifikasi Dua Langkah (2FA)</Text>
              <Text style={{ color: twoFa?.enabled ? theme.success : theme.warning, fontWeight: '700', fontSize: 12.5 }}>
                {twoFa?.enabled ? 'Aktif' : 'Belum Aktif'}
              </Text>
            </View>
            {session?.requires2faSetup && !twoFa?.enabled ? (
              <Text style={[styles.muted, { color: theme.warning }]}>
                Kebijakan peran Anda mewajibkan 2FA. Ketuk Aktifkan 2FA di bawah untuk menyiapkannya langsung di aplikasi ini.
              </Text>
            ) : null}
            <View style={styles.rowBetween}>
              <Text style={[styles.muted, { color: theme.textMuted }]}>Perangkat Terpercaya</Text>
              <Text style={[styles.muted, { color: theme.text }]}>
                {twoFa?.trustedDevices.length ?? 0} perangkat
              </Text>
            </View>
            <View style={styles.btnRow}>
              {twoFa?.enabled ? (
                <TouchableOpacity
                  disabled={busy2fa}
                  onPress={() => {
                    setDisablePassword('')
                    setTwoFaModalMode('disable')
                  }}
                  style={[styles.outlineBtn, { flex: 1, borderColor: theme.danger }]}
                >
                  <Text style={[styles.outlineText, { color: theme.danger }]}>Nonaktifkan 2FA</Text>
                </TouchableOpacity>
              ) : (
                <TouchableOpacity
                  disabled={busy2fa}
                  onPress={() => void handleStartSetup2fa()}
                  style={[styles.primaryBtn, { flex: 1, backgroundColor: theme.primary, opacity: busy2fa ? 0.7 : 1 }]}
                >
                  <Text style={{ color: theme.primaryText, fontWeight: '700', fontSize: 12.5 }}>
                    {busy2fa ? 'Menyiapkan...' : 'Aktifkan 2FA'}
                  </Text>
                </TouchableOpacity>
              )}
              {(twoFa?.trustedDevices.length ?? 0) > 0 && (
                <TouchableOpacity
                  onPress={() => void handleRevokeAllDevices()}
                  style={[styles.outlineBtn, { flex: 1, borderColor: theme.border }]}
                >
                  <Text style={[styles.outlineText, { color: theme.text }]}>Cabut Perangkat</Text>
                </TouchableOpacity>
              )}
            </View>
          </>
        )}
      </View>

      {eligibleForJit && (
        <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>
            Ajukan Admin Sementara ({(activeCompanyId || '-').toUpperCase()})
          </Text>
          <View style={styles.presetRow}>
            {JIT_PRESET_MINUTES.map((p) => {
              const active = jitMinutes === p.minutes
              return (
                <TouchableOpacity
                  key={p.minutes}
                  onPress={() => setJitMinutes(p.minutes)}
                  style={[
                    styles.presetChip,
                    {
                      backgroundColor: active ? theme.primary : theme.background,
                      borderColor: active ? theme.primary : theme.border,
                    },
                  ]}
                >
                  <Text style={{ color: active ? theme.primaryText : theme.text, fontSize: 11.5, fontWeight: '600' }}>
                    {p.label}
                  </Text>
                </TouchableOpacity>
              )
            })}
          </View>
          <TextInput
            value={jitReason}
            onChangeText={setJitReason}
            placeholder="Alasan kebutuhan akses Admin sementara..."
            placeholderTextColor={theme.textMuted}
            style={[styles.input, { color: theme.text, backgroundColor: theme.background, borderColor: theme.border }]}
          />
          <TouchableOpacity
            disabled={submittingJit}
            onPress={() => void handleRequestJit()}
            style={[styles.primaryBtn, { backgroundColor: theme.primary, opacity: submittingJit ? 0.7 : 1 }]}
          >
            <Text style={{ color: theme.primaryText, fontWeight: '700', fontSize: 13 }}>
              {submittingJit ? 'Mengirim...' : 'Kirim Pengajuan'}
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {canManage && (
        <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <View style={styles.rowBetween}>
            <Text style={[styles.sectionTitle, { color: theme.text }]}>
              Status Pengguna ({onlineCount} Online / {userPresenceList.length} Total)
            </Text>
          </View>
          {refreshing ? (
            <View style={{ gap: 8 }}>
              <SkeletonBox width="88%" height={13} borderRadius={5} />
              <SkeletonBox width="68%" height={13} borderRadius={5} />
            </View>
          ) : userPresenceList.length === 0 ? (
            <Text style={[styles.muted, { color: theme.textMuted }]}>Belum ada pengguna tercatat.</Text>
          ) : (
            userPresenceList.map((u) => (
              <View key={u.username} style={[styles.userRow, { borderTopColor: theme.border }]}>
                <View style={styles.userLeft}>
                  <View
                    style={[
                      styles.presenceDot,
                      { backgroundColor: u.isOnline ? theme.success : theme.textMuted },
                    ]}
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.userName, { color: theme.text }]} numberOfLines={1}>
                      {u.namaLengkap} (@{u.username})
                    </Text>
                    <Text style={[styles.userMeta, { color: theme.textMuted }]} numberOfLines={1}>
                      {u.role.toUpperCase()}
                      {u.isOnline
                        ? ` · #${u.page || 'beranda'} · ${formatDateTimeShort(u.lastSeen)}`
                        : ' · Tidak aktif'}
                    </Text>
                  </View>
                </View>
                <Text
                  style={[
                    styles.presenceLabel,
                    { color: u.isOnline ? theme.success : theme.textMuted },
                  ]}
                >
                  {u.isOnline ? 'Online' : 'Offline'}
                </Text>
              </View>
            ))
          )}
        </View>
      )}

      <TouchableOpacity
        onPress={() =>
          Alert.alert('Keluar', 'Yakin ingin keluar dari SiDANDI Monitor?', [
            { text: 'Batal', style: 'cancel' },
            { text: 'Keluar', style: 'destructive', onPress: () => void logout() },
          ])
        }
        style={[styles.logoutBtn, { borderColor: theme.danger }]}
      >
        <Text style={{ color: theme.danger, fontWeight: '700', fontSize: 14 }}>Keluar</Text>
      </TouchableOpacity>

      <Modal
        visible={editProfileOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setEditProfileOpen(false)}
      >
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <Pressable style={styles.backdrop} onPress={() => setEditProfileOpen(false)}>
            <Pressable
              onPress={() => {}}
              style={[styles.sheet, { backgroundColor: theme.card, borderColor: theme.border }]}
            >
              <Text style={[styles.sectionTitle, { color: theme.text }]}>Ubah Profil &amp; Kata Sandi</Text>
              <Text style={[styles.fieldLabel, { color: theme.textMuted }]}>Nama Lengkap</Text>
              <TextInput
                value={namaDraft}
                onChangeText={setNamaDraft}
                placeholder="Nama lengkap Anda"
                placeholderTextColor={theme.textMuted}
                style={[styles.input, { color: theme.text, backgroundColor: theme.background, borderColor: theme.border }]}
              />
              <Text style={[styles.fieldLabel, { color: theme.textMuted }]}>
                Kata Sandi Saat Ini (isi jika ingin ganti kata sandi)
              </Text>
              <TextInput
                value={currentPassword}
                onChangeText={setCurrentPassword}
                secureTextEntry
                placeholder="Kata sandi saat ini"
                placeholderTextColor={theme.textMuted}
                style={[styles.input, { color: theme.text, backgroundColor: theme.background, borderColor: theme.border }]}
              />
              <Text style={[styles.fieldLabel, { color: theme.textMuted }]}>Kata Sandi Baru (opsional)</Text>
              <TextInput
                value={newPassword}
                onChangeText={setNewPassword}
                secureTextEntry
                placeholder="Kata sandi baru"
                placeholderTextColor={theme.textMuted}
                style={[styles.input, { color: theme.text, backgroundColor: theme.background, borderColor: theme.border }]}
              />
              <TouchableOpacity
                disabled={savingProfile}
                onPress={() => void handleSaveProfile()}
                style={[styles.primaryBtn, { backgroundColor: theme.primary, opacity: savingProfile ? 0.7 : 1 }]}
              >
                <Text style={{ color: theme.primaryText, fontWeight: '700', fontSize: 13 }}>
                  {savingProfile ? 'Menyimpan...' : 'Simpan Perubahan'}
                </Text>
              </TouchableOpacity>
            </Pressable>
          </Pressable>
        </KeyboardAvoidingView>
      </Modal>

      <Modal
        visible={twoFaModalMode !== null}
        transparent
        animationType="slide"
        onRequestClose={() => {
          setTwoFaModalMode(null)
          setSetupSecret('')
          setVerifyCode('')
          setDisablePassword('')
        }}
      >
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <Pressable
            style={styles.backdrop}
            onPress={() => {
              setTwoFaModalMode(null)
              setSetupSecret('')
              setVerifyCode('')
              setDisablePassword('')
            }}
          >
            <Pressable
              onPress={() => {}}
              style={[styles.sheet, { backgroundColor: theme.card, borderColor: theme.border }]}
            >
              {twoFaModalMode === 'setup' ? (
                <>
                  <Text style={[styles.sectionTitle, { color: theme.text }]}>Aktifkan Verifikasi 2FA</Text>
                  <Text style={[styles.muted, { color: theme.textMuted }]}>
                    Masukkan kunci rahasia berikut ke aplikasi autentikator (Google Authenticator / Authy), lalu masukkan kode 6 digit yang muncul:
                  </Text>
                  <View style={[styles.secretBox, { backgroundColor: theme.background, borderColor: theme.borderStrong }]}>
                    <Text selectable style={[styles.secretText, { color: theme.primary }]}>
                      {setupSecret}
                    </Text>
                  </View>
                  <TextInput
                    value={verifyCode}
                    onChangeText={setVerifyCode}
                    keyboardType="number-pad"
                    maxLength={6}
                    placeholder="000000"
                    placeholderTextColor={theme.textMuted}
                    style={[
                      styles.input,
                      styles.otpInput,
                      { color: theme.text, backgroundColor: theme.background, borderColor: theme.border },
                    ]}
                  />
                  <TouchableOpacity
                    disabled={busy2fa}
                    onPress={() => void handleVerify2fa()}
                    style={[styles.primaryBtn, { backgroundColor: theme.primary, opacity: busy2fa ? 0.7 : 1 }]}
                  >
                    <Text style={{ color: theme.primaryText, fontWeight: '700', fontSize: 13 }}>
                      {busy2fa ? 'Memverifikasi...' : 'Verifikasi & Aktifkan'}
                    </Text>
                  </TouchableOpacity>
                </>
              ) : (
                <>
                  <Text style={[styles.sectionTitle, { color: theme.text }]}>Nonaktifkan 2FA</Text>
                  <Text style={[styles.muted, { color: theme.textMuted }]}>
                    Masukkan kata sandi akun Anda untuk konfirmasi menonaktifkan 2FA.
                  </Text>
                  <TextInput
                    value={disablePassword}
                    onChangeText={setDisablePassword}
                    secureTextEntry
                    placeholder="Kata sandi saat ini"
                    placeholderTextColor={theme.textMuted}
                    style={[styles.input, { color: theme.text, backgroundColor: theme.background, borderColor: theme.border }]}
                  />
                  <TouchableOpacity
                    disabled={busy2fa}
                    onPress={() => void handleDisable2fa()}
                    style={[styles.outlineBtn, { borderColor: theme.danger, opacity: busy2fa ? 0.7 : 1 }]}
                  >
                    <Text style={[styles.outlineText, { color: theme.danger }]}>
                      {busy2fa ? 'Memproses...' : 'Konfirmasi Nonaktifkan 2FA'}
                    </Text>
                  </TouchableOpacity>
                </>
              )}
            </Pressable>
          </Pressable>
        </KeyboardAvoidingView>
      </Modal>
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 18, paddingVertical: 16, gap: 12 },
  card: { padding: 15, borderRadius: 10, borderWidth: StyleSheet.hairlineWidth, gap: 9 },
  name: { fontSize: 16, fontWeight: '700', letterSpacing: -0.2 },
  sectionTitle: { fontSize: 13.5, fontWeight: '600', letterSpacing: -0.1 },
  muted: { fontSize: 12, lineHeight: 17.5, opacity: 0.9 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  redDot: { width: 7, height: 7, borderRadius: 4 },
  userRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingTop: 9,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  userLeft: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, minWidth: 0 },
  presenceDot: { width: 7, height: 7, borderRadius: 4, flexShrink: 0 },
  userName: { fontSize: 13, fontWeight: '600' },
  userMeta: { fontSize: 11.5, marginTop: 1, opacity: 0.85 },
  presenceLabel: { fontSize: 11, fontWeight: '600', flexShrink: 0 },
  presetRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  presetChip: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 6, paddingHorizontal: 10, paddingVertical: 5 },
  input: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13.5,
  },
  primaryBtn: { borderRadius: 8, paddingVertical: 10, alignItems: 'center' },
  outlineBtn: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 8, paddingVertical: 9, alignItems: 'center', marginTop: 4 },
  outlineText: { fontSize: 12.5, fontWeight: '600' },
  logoutBtn: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 8, paddingVertical: 11, alignItems: 'center', marginTop: 4 },
  smallBtn: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 7, paddingHorizontal: 10, paddingVertical: 5 },
  smallBtnText: { fontSize: 11.5, fontWeight: '600' },
  btnRow: { flexDirection: 'row', gap: 8, marginTop: 4, alignItems: 'center' },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.52)', justifyContent: 'flex-end' },
  sheet: {
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 22,
    gap: 10,
  },
  fieldLabel: { fontSize: 11.5, fontWeight: '600', marginTop: 2 },
  secretBox: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 8, padding: 12, alignItems: 'center' },
  secretText: { fontSize: 15, fontWeight: '700', letterSpacing: 1.5 },
  otpInput: { textAlign: 'center', fontSize: 20, letterSpacing: 6, fontWeight: '700' },
})
