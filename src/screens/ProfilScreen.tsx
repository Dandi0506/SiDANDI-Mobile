import React, { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Alert,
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
import type { OnlineUserItem, RegisteredAccountItem, User2faStatus } from '../index.ts'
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
    isDev,
    logout,
  } = useApp()

  const [refreshing, setRefreshing] = useState(false)
  const [twoFa, setTwoFa] = useState<User2faStatus | null>(null)
  const [onlineUsers, setOnlineUsers] = useState<OnlineUserItem[]>([])
  const [accounts, setAccounts] = useState<RegisteredAccountItem[]>([])

  // Form Pengajuan JIT Admin Sementara (untuk baseRole === 'user')
  const [jitMinutes, setJitMinutes] = useState<number>(60)
  const [jitReason, setJitReason] = useState('')
  const [submittingJit, setSubmittingJit] = useState(false)

  const eligibleForJit =
    companyCtx?.memberships.some((m) => m.companyId === activeCompanyId && m.baseRole === 'user') ??
    false

  const loadData = useCallback(async () => {
    setRefreshing(true)
    try {
      const [status2fa, online, accList] = await Promise.all([
        sdk.profile.get2faStatus().catch(() => null),
        canManage ? sdk.directory.listOnlineUsers().catch(() => []) : Promise.resolve([]),
        isDev ? sdk.directory.listAccounts().catch(() => []) : Promise.resolve([]),
      ])
      setTwoFa(status2fa)
      setOnlineUsers(online)
      setAccounts(accList)
    } finally {
      setRefreshing(false)
    }
  }, [sdk, canManage, isDev])

  const userPresenceList = useMemo(() => {
    const onlineByUsername = new Map<string, OnlineUserItem>()
    for (const u of onlineUsers) {
      const key = String(u.username || '').toLowerCase()
      const existing = onlineByUsername.get(key)
      if (!existing || (u.lastSeen || 0) > (existing.lastSeen || 0)) {
        onlineByUsername.set(key, u)
      }
    }

    const merged = new Map<
      string,
      {
        username: string
        namaLengkap: string
        role: string
        isOnline: boolean
        page?: string
        lastSeen?: number
      }
    >()

    for (const acc of accounts) {
      const key = String(acc.username || '').toLowerCase()
      const live = onlineByUsername.get(key)
      merged.set(key, {
        username: acc.username,
        namaLengkap: acc.namaLengkap || acc.username,
        role: String(acc.role || 'user'),
        isOnline: Boolean(live && live.online !== false),
        page: live && live.online !== false ? live.page : undefined,
        lastSeen: live && live.online !== false ? (live.lastSeen ?? undefined) : undefined,
      })
    }

    for (const [key, live] of onlineByUsername.entries()) {
      const isOnline = live.online !== false
      const prev = merged.get(key)
      if (!prev) {
        merged.set(key, {
          username: live.username,
          namaLengkap: live.namaLengkap || live.username,
          role: String(live.role || 'user'),
          isOnline,
          page: isOnline ? live.page : undefined,
          lastSeen: isOnline ? (live.lastSeen ?? undefined) : undefined,
        })
      } else {
        merged.set(key, {
          ...prev,
          isOnline,
          page: isOnline ? live.page : undefined,
          lastSeen: isOnline ? (live.lastSeen ?? undefined) : undefined,
        })
      }
    }

    return Array.from(merged.values()).sort((a, b) => {
      if (a.isOnline !== b.isOnline) return a.isOnline ? -1 : 1
      return a.username.localeCompare(b.username, 'id')
    })
  }, [accounts, onlineUsers])

  const onlineCount = useMemo(
    () => userPresenceList.filter((u) => u.isOnline).length,
    [userPresenceList]
  )

  useEffect(() => {
    void loadData()
  }, [loadData])

  async function handleRequestJit() {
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
      await secureStorage.clearDeviceToken()
      Alert.alert('Berhasil', 'Seluruh perangkat terpercaya telah dicabut.')
      void loadData()
    } catch (err) {
      Alert.alert('Gagal', err instanceof Error ? err.message : 'Gagal mencabut perangkat.')
    }
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.background }}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={false} onRefresh={() => void loadData()} />}
    >
      <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
        <Text style={[styles.name, { color: theme.text }]}>
          {session?.namaLengkap || session?.username || '-'}
        </Text>
        <Text style={[styles.muted, { color: theme.textMuted }]}>
          @{session?.username} · Peran Aktif: {effectiveRole.toUpperCase()} · Perusahaan:{' '}
          {activeCompanyId.toUpperCase()}
        </Text>
      </View>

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
                Kebijakan peran Anda mewajibkan 2FA. Silakan aktifkan melalui menu Profil di SiDANDI Web.
              </Text>
            ) : null}
            <View style={styles.rowBetween}>
              <Text style={[styles.muted, { color: theme.textMuted }]}>Perangkat Terpercaya</Text>
              <Text style={[styles.muted, { color: theme.text }]}>
                {twoFa?.trustedDevices.length ?? 0} perangkat
              </Text>
            </View>
            {(twoFa?.trustedDevices.length ?? 0) > 0 && (
              <TouchableOpacity
                onPress={() => void handleRevokeAllDevices()}
                style={[styles.outlineBtn, { borderColor: theme.border }]}
              >
                <Text style={[styles.outlineText, { color: theme.text }]}>Cabut Semua Perangkat Terpercaya</Text>
              </TouchableOpacity>
            )}
          </>
        )}
      </View>

      {eligibleForJit && (
        <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>
            Ajukan Admin Sementara ({activeCompanyId.toUpperCase()})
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
          Alert.alert('Keluar', 'Yakin ingin keluar dari SiDANDI Mobile?', [
            { text: 'Batal', style: 'cancel' },
            { text: 'Keluar', style: 'destructive', onPress: () => void logout() },
          ])
        }
        style={[styles.logoutBtn, { borderColor: theme.danger }]}
      >
        <Text style={{ color: theme.danger, fontWeight: '700', fontSize: 14 }}>Keluar</Text>
      </TouchableOpacity>
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 12 },
  card: { padding: 14, borderRadius: 12, borderWidth: 1, gap: 8 },
  name: { fontSize: 16, fontWeight: '700' },
  sectionTitle: { fontSize: 14, fontWeight: '700' },
  muted: { fontSize: 12.5, lineHeight: 18 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  redDot: { width: 8, height: 8, borderRadius: 4 },
  userRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingTop: 8,
    borderTopWidth: 1,
  },
  userLeft: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, minWidth: 0 },
  presenceDot: { width: 8, height: 8, borderRadius: 4, flexShrink: 0 },
  userName: { fontSize: 13, fontWeight: '600' },
  userMeta: { fontSize: 11.5, marginTop: 1 },
  presenceLabel: { fontSize: 11.5, fontWeight: '700', flexShrink: 0 },
  presetRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  presetChip: { borderWidth: 1, borderRadius: 14, paddingHorizontal: 10, paddingVertical: 5 },
  input: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 9, fontSize: 13 },
  primaryBtn: { borderRadius: 10, paddingVertical: 11, alignItems: 'center' },
  outlineBtn: { borderWidth: 1, borderRadius: 9, paddingVertical: 9, alignItems: 'center', marginTop: 4 },
  outlineText: { fontSize: 12.5, fontWeight: '600' },
  logoutBtn: { borderWidth: 1, borderRadius: 10, paddingVertical: 12, alignItems: 'center', marginTop: 4 },
})
