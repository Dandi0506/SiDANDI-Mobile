import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Alert,
  KeyboardAvoidingView,
  Linking,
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
import { Ionicons } from '@expo/vector-icons'
import { useApp } from '../context/AppContext.tsx'
import { CardListSkeleton } from '../components/Skeleton.tsx'
import { SortBar, type SortOption } from '../components/SortBar.tsx'
import type { EmployeeItem, ProjectItem, UserRole } from '../index.ts'

type EmployeeSort = 'name_asc' | 'name_desc' | 'status' | 'role_asc'
type ProjectSort = 'progress_desc' | 'progress_asc' | 'name_asc' | 'code_asc'

const EMPLOYEE_SORT_OPTIONS: readonly SortOption<EmployeeSort>[] = [
  { value: 'name_asc', label: 'Nama A–Z' },
  { value: 'name_desc', label: 'Nama Z–A' },
  { value: 'status', label: 'Status' },
  { value: 'role_asc', label: 'Jabatan A–Z' },
]

const PROJECT_SORT_OPTIONS: readonly SortOption<ProjectSort>[] = [
  { value: 'progress_desc', label: 'Progres Tertinggi' },
  { value: 'progress_asc', label: 'Progres Terendah' },
  { value: 'name_asc', label: 'Nama A–Z' },
  { value: 'code_asc', label: 'Kode A–Z' },
]

const STATUS_RANK: Record<string, number> = {
  Aktif: 0,
  Cuti: 1,
  Nonaktif: 2,
}

function getEmployeeWhatsapp(emp: EmployeeItem): string {
  const ph = emp.placeholders ?? {}
  return String(ph.whatsapp || ph.no_wa || ph.no_hp || ph.telepon || '').trim()
}

function getAllowedWhatsappRoles(emp: EmployeeItem): UserRole[] {
  const raw = String(emp.placeholders?.whatsapp_roles || '').trim()
  if (!raw) return ['dev', 'admin']
  const parsed = raw
    .split(',')
    .map((r) => r.trim().toLowerCase())
    .filter((r): r is UserRole => r === 'dev' || r === 'admin' || r === 'user')
  return parsed.includes('dev') ? parsed : ['dev', ...parsed]
}

function normalizeWhatsappForUrl(raw: string): string {
  const digits = raw.replace(/\D/g, '')
  if (!digits) return ''
  if (digits.startsWith('0')) return `62${digits.slice(1)}`
  if (digits.startsWith('62')) return digits
  return digits
}

export function DirektoriScreen() {
  const { theme, sdk, activeCompanyId, effectiveRole, isDev } = useApp()

  const [subTab, setSubTab] = useState<'pegawai' | 'proyek'>('pegawai')
  const [query, setQuery] = useState('')
  const [empSort, setEmpSort] = useState<EmployeeSort>('name_asc')
  const [projSort, setProjSort] = useState<ProjectSort>('progress_desc')
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')

  const [employees, setEmployees] = useState<EmployeeItem[]>([])
  const [projects, setProjects] = useState<ProjectItem[]>([])
  const reqIdRef = useRef(0)

  // Modal Kelola Kontak WhatsApp TA (khusus mode DEV)
  const [editingEmp, setEditingEmp] = useState<EmployeeItem | null>(null)
  const [waDraft, setWaDraft] = useState('')
  const [allowAdmin, setAllowAdmin] = useState(true)
  const [allowUser, setAllowUser] = useState(false)
  const [savingContact, setSavingContact] = useState(false)

  useEffect(() => {
    setEmployees([])
    setProjects([])
    setError('')
  }, [activeCompanyId])

  const loadData = useCallback(
    async (searchQuery?: string) => {
      const reqId = ++reqIdRef.current
      setRefreshing(true)
      setError('')
      try {
        if (subTab === 'pegawai') {
          const res = await sdk.directory.listEmployees({
            q: searchQuery ?? '',
            ...(activeCompanyId ? { companyId: activeCompanyId } : {}),
          })
          if (reqId === reqIdRef.current) {
            setEmployees(res.employees)
          }
        } else {
          const res = await sdk.directory.listProjects(activeCompanyId ?? undefined)
          if (reqId === reqIdRef.current) {
            setProjects(res.projects)
          }
        }
      } catch (err) {
        if (reqId === reqIdRef.current) {
          setError(err instanceof Error ? err.message : 'Gagal memuat direktori.')
        }
      } finally {
        if (reqId === reqIdRef.current) {
          setRefreshing(false)
        }
      }
    },
    [sdk, subTab, activeCompanyId]
  )

  useEffect(() => {
    if (subTab === 'pegawai') {
      const timer = setTimeout(() => {
        void loadData(query)
      }, 280)
      return () => clearTimeout(timer)
    }
  }, [subTab, query, loadData])

  useEffect(() => {
    if (subTab === 'proyek') {
      void loadData()
    }
  }, [subTab, loadData])

  const sortedEmployees = useMemo(() => {
    const copy = [...employees]
    copy.sort((a, b) => {
      if (empSort === 'name_desc') return b.nama.localeCompare(a.nama, 'id')
      if (empSort === 'status') {
        const diff = (STATUS_RANK[a.status] ?? 9) - (STATUS_RANK[b.status] ?? 9)
        return diff !== 0 ? diff : a.nama.localeCompare(b.nama, 'id')
      }
      if (empSort === 'role_asc') {
        const diff = (a.jabatan || '').localeCompare(b.jabatan || '', 'id')
        return diff !== 0 ? diff : a.nama.localeCompare(b.nama, 'id')
      }
      return a.nama.localeCompare(b.nama, 'id')
    })
    return copy
  }, [employees, empSort])

  const filteredAndSortedProjects = useMemo(() => {
    const q = query.trim().toLowerCase()
    const base = q
      ? projects.filter(
          (p) =>
            p.nama.toLowerCase().includes(q) ||
            p.kode.toLowerCase().includes(q) ||
            p.pic.toLowerCase().includes(q)
        )
      : [...projects]

    base.sort((a, b) => {
      if (projSort === 'progress_asc') return (Number(a.progres) || 0) - (Number(b.progres) || 0)
      if (projSort === 'name_asc') return a.nama.localeCompare(b.nama, 'id')
      if (projSort === 'code_asc') return a.kode.localeCompare(b.kode, 'id')
      return (Number(b.progres) || 0) - (Number(a.progres) || 0)
    })
    return base
  }, [projects, query, projSort])

  async function handleOpenWhatsapp(emp: EmployeeItem) {
    const raw = getEmployeeWhatsapp(emp)
    const normalized = normalizeWhatsappForUrl(raw)
    if (!normalized) {
      Alert.alert('Kontak Tidak Tersedia', 'Nomor WhatsApp tenaga ahli ini belum diatur.')
      return
    }
    const url = `https://wa.me/${normalized}`
    try {
      const supported = await Linking.canOpenURL(url)
      if (!supported) {
        Alert.alert('Tidak Dapat Membuka WhatsApp', `Pastikan aplikasi WhatsApp terpasang. Nomor: ${raw}`)
        return
      }
      await Linking.openURL(url)
    } catch {
      Alert.alert('Gagal Membuka WhatsApp', 'Terjadi kendala saat membuka aplikasi WhatsApp.')
    }
  }

  function openContactEditor(emp: EmployeeItem) {
    const existingWa = getEmployeeWhatsapp(emp)
    const roles = getAllowedWhatsappRoles(emp)
    setEditingEmp(emp)
    setWaDraft(existingWa)
    setAllowAdmin(roles.includes('admin'))
    setAllowUser(roles.includes('user'))
  }

  function closeContactEditor() {
    setEditingEmp(null)
    setWaDraft('')
  }

  async function handleSaveContact() {
    if (!editingEmp) return
    const normalized = normalizeWhatsappForUrl(waDraft)
    if (!normalized || normalized.length < 9) {
      Alert.alert('Validasi', 'Masukkan nomor WhatsApp yang valid (minimal 9 digit).')
      return
    }
    setSavingContact(true)
    try {
      const allowedRoles: UserRole[] = ['dev']
      if (allowAdmin) allowedRoles.push('admin')
      if (allowUser) allowedRoles.push('user')

      const updated = await sdk.directory.updateEmployeeContact({
        employee: editingEmp,
        whatsapp: normalized,
        allowedRoles,
        companyId: activeCompanyId ?? undefined,
      })
      if (updated) {
        setEmployees((prev) => prev.map((item) => (item.id === updated.id ? { ...item, ...updated } : item)))
      } else {
        void loadData(query)
      }
      closeContactEditor()
      Alert.alert('Berhasil', 'Nomor kontak WhatsApp tenaga ahli berhasil disimpan.')
    } catch (err) {
      Alert.alert('Gagal Menyimpan', err instanceof Error ? err.message : 'Tidak dapat menyimpan nomor kontak.')
    } finally {
      setSavingContact(false)
    }
  }

  function handleDeleteContact() {
    if (!editingEmp) return
    const target = editingEmp
    Alert.alert('Hapus Kontak WhatsApp', `Hapus nomor kontak WhatsApp milik ${target.nama}?`, [
      { text: 'Batal', style: 'cancel' },
      {
        text: 'Hapus',
        style: 'destructive',
        onPress: () => {
          void (async () => {
            setSavingContact(true)
            try {
              const updated = await sdk.directory.updateEmployeeContact({
                employee: target,
                whatsapp: '',
                allowedRoles: ['dev'],
                companyId: activeCompanyId ?? undefined,
              })
              if (updated) {
                setEmployees((prev) =>
                  prev.map((item) => (item.id === updated.id ? { ...item, ...updated } : item))
                )
              } else {
                void loadData(query)
              }
              closeContactEditor()
              Alert.alert('Berhasil', 'Nomor kontak WhatsApp telah dihapus.')
            } catch (err) {
              Alert.alert('Gagal Menghapus', err instanceof Error ? err.message : 'Tidak dapat menghapus nomor.')
            } finally {
              setSavingContact(false)
            }
          })()
        },
      },
    ])
  }

  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      <View style={styles.controls}>
        <View style={[styles.segmented, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <TouchableOpacity
            onPress={() => setSubTab('pegawai')}
            style={[styles.segBtn, subTab === 'pegawai' && { backgroundColor: theme.primary }]}
          >
            <Text style={[styles.segText, { color: subTab === 'pegawai' ? theme.primaryText : theme.textMuted }]}>
              Pegawai &amp; TA
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => setSubTab('proyek')}
            style={[styles.segBtn, subTab === 'proyek' && { backgroundColor: theme.primary }]}
          >
            <Text style={[styles.segText, { color: subTab === 'proyek' ? theme.primaryText : theme.textMuted }]}>
              Proyek
            </Text>
          </TouchableOpacity>
        </View>

        <TextInput
          value={query}
          onChangeText={setQuery}
          onSubmitEditing={() => void loadData(query)}
          returnKeyType="search"
          placeholder={subTab === 'pegawai' ? 'Cari nama atau jabatan...' : 'Cari kode, nama proyek, atau PIC...'}
          placeholderTextColor={theme.textMuted}
          style={[styles.searchInput, { color: theme.text, backgroundColor: theme.card, borderColor: theme.border }]}
        />

        {subTab === 'pegawai' ? (
          <SortBar options={EMPLOYEE_SORT_OPTIONS} value={empSort} onChange={setEmpSort} />
        ) : (
          <SortBar options={PROJECT_SORT_OPTIONS} value={projSort} onChange={setProjSort} />
        )}
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={false} onRefresh={() => void loadData(query)} />}
      >
        {error ? <Text style={{ color: theme.danger, fontSize: 12.5 }}>{error}</Text> : null}

        {subTab === 'pegawai' ? (
          refreshing ? (
            <CardListSkeleton count={4} variant="pegawai" />
          ) : sortedEmployees.length === 0 ? (
            <Text style={[styles.empty, { color: theme.textMuted }]}>Tidak ada data pegawai ditemukan.</Text>
          ) : (
            sortedEmployees.map((e) => {
              const waNumber = getEmployeeWhatsapp(e)
              const allowedRoles = getAllowedWhatsappRoles(e)
              const canContactWa = Boolean(waNumber) && (isDev || allowedRoles.includes(effectiveRole))

              return (
                <View key={e.id} style={[styles.rowItem, { backgroundColor: theme.card, borderColor: theme.border }]}>
                  <View style={styles.rowBetween}>
                    <Text style={[styles.itemTitle, { color: theme.text }]}>{e.nama}</Text>
                    <View
                      style={[
                        styles.badge,
                        {
                          backgroundColor:
                            e.status === 'Aktif'
                              ? theme.successSoft
                              : e.status === 'Cuti'
                                ? theme.warningSoft
                                : theme.dangerSoft,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.badgeText,
                          {
                            color:
                              e.status === 'Aktif'
                                ? theme.success
                                : e.status === 'Cuti'
                                  ? theme.warning
                                  : theme.danger,
                          },
                        ]}
                      >
                        {e.status}
                      </Text>
                    </View>
                  </View>
                  <Text style={[styles.muted, { color: theme.textMuted }]}>{e.jabatan}</Text>
                  {e.activeLoan ? (
                    <Text style={[styles.loanTag, { color: theme.primary }]}>
                      KSO aktif (dari {e.activeLoan.ownerCode}) · {e.activeLoan.projectName}
                    </Text>
                  ) : null}

                  {(canContactWa || isDev) && (
                    <View style={[styles.contactRow, { borderTopColor: theme.border }]}>
                      {canContactWa ? (
                        <TouchableOpacity
                          onPress={() => void handleOpenWhatsapp(e)}
                          style={styles.waBtn}
                          accessibilityLabel={`Hubungi ${e.nama} via WhatsApp`}
                        >
                          <Ionicons name="logo-whatsapp" size={16} color="#FFFFFF" />
                          <Text style={styles.waBtnText}>Hubungi</Text>
                        </TouchableOpacity>
                      ) : (
                        <Text style={[styles.noContactText, { color: theme.textMuted }]}>
                          Belum ada nomor WhatsApp
                        </Text>
                      )}

                      {isDev && (
                        <TouchableOpacity
                          onPress={() => openContactEditor(e)}
                          style={[styles.devEditBtn, { borderColor: theme.borderStrong, backgroundColor: theme.surfaceAlt }]}
                        >
                          <Ionicons
                            name={waNumber ? 'create-outline' : 'add-outline'}
                            size={14}
                            color={theme.primary}
                          />
                          <Text style={[styles.devEditText, { color: theme.primary }]}>
                            {waNumber ? 'Ubah Kontak' : 'Tambah WA'}
                          </Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  )}
                </View>
              )
            })
          )
        ) : refreshing ? (
          <CardListSkeleton count={4} variant="proyek" />
        ) : filteredAndSortedProjects.length === 0 ? (
          <Text style={[styles.empty, { color: theme.textMuted }]}>Tidak ada data proyek ditemukan.</Text>
        ) : (
          filteredAndSortedProjects.map((p) => {
            const clampedProgress = Math.min(100, Math.max(0, Math.round(Number(p.progres) || 0)))
            return (
              <View key={p.id} style={[styles.rowItem, { backgroundColor: theme.card, borderColor: theme.border }]}>
                <View style={styles.rowBetween}>
                  <Text style={[styles.itemTitle, { color: theme.text }]} numberOfLines={2}>
                    {p.kode} — {p.nama}
                  </Text>
                  <View style={[styles.badge, { backgroundColor: theme.surfaceAlt }]}>
                    <Text style={[styles.badgeText, { color: theme.textMuted }]}>{p.status}</Text>
                  </View>
                </View>
                <Text style={[styles.muted, { color: theme.textMuted }]}>
                  PIC: {p.pic} · {p.periode}
                </Text>
                <View style={styles.progressRow}>
                  <View style={[styles.progressTrack, { backgroundColor: theme.background }]}>
                    <View
                      style={[
                        styles.progressFill,
                        { backgroundColor: theme.primary, width: `${clampedProgress}%` },
                      ]}
                    />
                  </View>
                  <Text style={[styles.progressLabel, { color: theme.text }]}>{clampedProgress}%</Text>
                </View>
              </View>
            )
          })
        )}
      </ScrollView>

      <Modal
        visible={Boolean(editingEmp)}
        transparent
        animationType="slide"
        onRequestClose={closeContactEditor}
      >
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <Pressable style={styles.backdrop} onPress={closeContactEditor}>
            <Pressable
              onPress={() => {}}
              style={[styles.sheet, { backgroundColor: theme.card, borderColor: theme.border }]}
            >
              <View style={[styles.handle, { backgroundColor: theme.borderStrong }]} />
              {editingEmp && (
                <>
                  <Text style={[styles.sheetTitle, { color: theme.text }]}>Kelola Kontak WhatsApp TA</Text>
                  <Text style={[styles.muted, { color: theme.textMuted }]}>
                    {editingEmp.nama} · {editingEmp.jabatan}
                  </Text>

                  <Text style={[styles.fieldLabel, { color: theme.textMuted }]}>Nomor WhatsApp</Text>
                  <TextInput
                    value={waDraft}
                    onChangeText={setWaDraft}
                    keyboardType="phone-pad"
                    placeholder="Contoh: 081234567890 atau 6281234567890"
                    placeholderTextColor={theme.textMuted}
                    style={[
                      styles.searchInput,
                      { color: theme.text, backgroundColor: theme.background, borderColor: theme.border },
                    ]}
                  />

                  <Text style={[styles.fieldLabel, { color: theme.textMuted }]}>
                    Izin Peran untuk Tombol WhatsApp
                  </Text>
                  <View style={styles.permRow}>
                    <Text style={[styles.permText, { color: theme.text }]}>Izinkan Admin</Text>
                    <Switch
                      value={allowAdmin}
                      onValueChange={setAllowAdmin}
                      trackColor={{ false: theme.borderStrong, true: theme.primary }}
                      thumbColor={allowAdmin ? theme.primaryText : theme.text}
                    />
                  </View>
                  <View style={styles.permRow}>
                    <Text style={[styles.permText, { color: theme.text }]}>Izinkan Pengguna (User)</Text>
                    <Switch
                      value={allowUser}
                      onValueChange={setAllowUser}
                      trackColor={{ false: theme.borderStrong, true: theme.primary }}
                      thumbColor={allowUser ? theme.primaryText : theme.text}
                    />
                  </View>
                  <Text style={[styles.hintText, { color: theme.textMuted }]}>
                    Peran DEV selalu memiliki akses penuh ke tombol WhatsApp.
                  </Text>

                  <View style={styles.sheetActions}>
                    <TouchableOpacity
                      disabled={savingContact}
                      onPress={() => void handleSaveContact()}
                      style={[
                        styles.saveBtn,
                        { backgroundColor: theme.primary, opacity: savingContact ? 0.7 : 1 },
                      ]}
                    >
                      <Text style={[styles.saveBtnText, { color: theme.primaryText }]}>
                        {savingContact ? 'Menyimpan...' : 'Simpan Kontak'}
                      </Text>
                    </TouchableOpacity>

                    {Boolean(getEmployeeWhatsapp(editingEmp)) && (
                      <TouchableOpacity
                        disabled={savingContact}
                        onPress={handleDeleteContact}
                        style={[styles.deleteBtn, { borderColor: theme.danger }]}
                      >
                        <Text style={[styles.deleteBtnText, { color: theme.danger }]}>Hapus</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                </>
              )}
            </Pressable>
          </Pressable>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  )
}

const styles = StyleSheet.create({
  controls: { paddingHorizontal: 18, paddingTop: 12, paddingBottom: 8, gap: 9 },
  segmented: {
    flexDirection: 'row',
    padding: 3,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 3,
  },
  segBtn: { flex: 1, paddingVertical: 7, borderRadius: 6, alignItems: 'center' },
  segText: { fontSize: 12, fontWeight: '600' },
  searchInput: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13.5,
  },
  content: { paddingHorizontal: 18, paddingTop: 4, paddingBottom: 24, gap: 10 },
  empty: { textAlign: 'center', marginTop: 32, fontSize: 13 },
  rowItem: {
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 14,
    gap: 6,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  itemTitle: { flex: 1, fontSize: 13.5, fontWeight: '600', letterSpacing: -0.1 },
  badge: { paddingHorizontal: 7, paddingVertical: 2.5, borderRadius: 5 },
  badgeText: { fontSize: 10.5, fontWeight: '600' },
  muted: { fontSize: 12, opacity: 0.85 },
  loanTag: { fontSize: 11.5, fontWeight: '600' },
  contactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginTop: 6,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  waBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#25D366',
    paddingHorizontal: 11,
    paddingVertical: 5.5,
    borderRadius: 7,
  },
  waBtnText: { color: '#FFFFFF', fontSize: 11.5, fontWeight: '700' },
  noContactText: { fontSize: 11.5, fontStyle: 'italic', opacity: 0.75 },
  devEditBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 7,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  devEditText: { fontSize: 11.5, fontWeight: '600' },
  progressRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 3 },
  progressTrack: { flex: 1, height: 5, borderRadius: 3, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 3 },
  progressLabel: { fontSize: 11.5, fontWeight: '600', width: 34, textAlign: 'right', fontVariant: ['tabular-nums'] },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.52)', justifyContent: 'flex-end' },
  sheet: {
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 22,
    gap: 10,
  },
  handle: { width: 36, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: 4 },
  sheetTitle: { fontSize: 15, fontWeight: '600' },
  fieldLabel: { fontSize: 11.5, fontWeight: '600', marginTop: 2 },
  permRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  permText: { fontSize: 13 },
  hintText: { fontSize: 11.5 },
  sheetActions: { flexDirection: 'row', gap: 10, marginTop: 6 },
  saveBtn: { flex: 1, borderRadius: 8, paddingVertical: 11, alignItems: 'center' },
  saveBtnText: { fontSize: 13, fontWeight: '700' },
  deleteBtn: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 8, paddingHorizontal: 16, paddingVertical: 11, alignItems: 'center' },
  deleteBtnText: { fontSize: 13, fontWeight: '700' },
})
