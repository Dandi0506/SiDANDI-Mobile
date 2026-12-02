import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { RefreshControl, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native'
import { useApp } from '../context/AppContext.tsx'
import type { EmployeeItem, ProjectItem } from '../index.ts'

export function DirektoriScreen() {
  const { theme, sdk, activeCompanyId } = useApp()

  const [subTab, setSubTab] = useState<'pegawai' | 'proyek'>('pegawai')
  const [query, setQuery] = useState('')
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')

  const [employees, setEmployees] = useState<EmployeeItem[]>([])
  const [projects, setProjects] = useState<ProjectItem[]>([])
  const reqIdRef = useRef(0)

  const loadData = useCallback(
    async (searchQuery?: string) => {
      const reqId = ++reqIdRef.current
      setRefreshing(true)
      setError('')
      try {
        if (subTab === 'pegawai') {
          const res = await sdk.directory.listEmployees({
            q: searchQuery ?? '',
            companyId: activeCompanyId,
          })
          if (reqId === reqIdRef.current) {
            setEmployees(res.employees)
          }
        } else {
          const res = await sdk.directory.listProjects(activeCompanyId)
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

  const filteredProjects = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return projects
    return projects.filter(
      (p) =>
        p.nama.toLowerCase().includes(q) ||
        p.kode.toLowerCase().includes(q) ||
        p.pic.toLowerCase().includes(q)
    )
  }, [projects, query])

  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      <View style={styles.controls}>
        <View style={[styles.segmented, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <TouchableOpacity
            onPress={() => setSubTab('pegawai')}
            style={[styles.segBtn, subTab === 'pegawai' && { backgroundColor: theme.primary }]}
          >
            <Text style={[styles.segText, { color: subTab === 'pegawai' ? theme.primaryText : theme.textMuted }]}>
              Pegawai / TA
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
          placeholder={subTab === 'pegawai' ? 'Cari nama, jabatan, atau SKK...' : 'Cari kode, nama proyek, atau PIC...'}
          placeholderTextColor={theme.textMuted}
          style={[styles.searchInput, { color: theme.text, backgroundColor: theme.card, borderColor: theme.border }]}
        />
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void loadData(query)} />}
      >
        {error ? <Text style={{ color: theme.danger, fontSize: 12.5 }}>{error}</Text> : null}

        {subTab === 'pegawai' ? (
          employees.length === 0 && !refreshing ? (
            <Text style={[styles.empty, { color: theme.textMuted }]}>Tidak ada data pegawai ditemukan.</Text>
          ) : (
            employees.map((e) => (
              <View key={e.id} style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
                <View style={styles.rowBetween}>
                  <Text style={[styles.itemTitle, { color: theme.text }]}>{e.nama}</Text>
                  <View style={[styles.badge, { backgroundColor: theme.badgeBg }]}>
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
                <Text style={[styles.muted, { color: theme.textMuted }]}>
                  {e.jabatan} · {e.unit}
                </Text>
                {e.skk ? <Text style={[styles.skk, { color: theme.text }]}>SKK: {e.skk}</Text> : null}
                {e.activeLoan ? (
                  <Text style={[styles.loanTag, { color: theme.primary }]}>
                    KSO aktif (dari {e.activeLoan.ownerCode}) · {e.activeLoan.projectName}
                  </Text>
                ) : null}
              </View>
            ))
          )
        ) : filteredProjects.length === 0 && !refreshing ? (
          <Text style={[styles.empty, { color: theme.textMuted }]}>Tidak ada data proyek ditemukan.</Text>
        ) : (
          filteredProjects.map((p) => {
            const clampedProgress = Math.min(100, Math.max(0, Math.round(Number(p.progres) || 0)))
            return (
              <View key={p.id} style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
                <View style={styles.rowBetween}>
                  <Text style={[styles.itemTitle, { color: theme.text }]} numberOfLines={2}>
                    {p.kode} — {p.nama}
                  </Text>
                  <View style={[styles.badge, { backgroundColor: theme.badgeBg }]}>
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
    </View>
  )
}

const styles = StyleSheet.create({
  controls: { paddingHorizontal: 16, paddingTop: 12, gap: 10 },
  segmented: { flexDirection: 'row', padding: 4, borderRadius: 10, borderWidth: 1, gap: 4 },
  segBtn: { flex: 1, paddingVertical: 8, borderRadius: 7, alignItems: 'center' },
  segText: { fontSize: 12.5, fontWeight: '700' },
  searchInput: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 9, fontSize: 13.5 },
  content: { padding: 16, gap: 10 },
  empty: { textAlign: 'center', marginTop: 28, fontSize: 13 },
  card: { padding: 14, borderRadius: 12, borderWidth: 1, gap: 6 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  itemTitle: { flex: 1, fontSize: 13.5, fontWeight: '700' },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  badgeText: { fontSize: 11, fontWeight: '700' },
  muted: { fontSize: 12.5 },
  skk: { fontSize: 12, fontWeight: '500' },
  loanTag: { fontSize: 12, fontWeight: '600' },
  progressRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 2 },
  progressTrack: { flex: 1, height: 6, borderRadius: 3, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 3 },
  progressLabel: { fontSize: 12, fontWeight: '700', width: 36, textAlign: 'right' },
})
