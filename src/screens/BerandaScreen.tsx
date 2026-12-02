import React, { useCallback, useEffect, useState } from 'react'
import { RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import { useApp } from '../context/AppContext.tsx'
import { BerandaSkeleton } from '../components/Skeleton.tsx'
import type { ArchiveDocumentItem } from '../index.ts'
import { formatDateTimeShort } from '../utils/fileActions.ts'

export function BerandaScreen() {
  const {
    theme,
    sdk,
    companyCtx,
    activeCompanyId,
    effectiveRole,
    canManage,
    isDev,
    setActiveTab,
    setPendingApprovalCount,
  } = useApp()

  const [refreshing, setRefreshing] = useState(false)
  const [recentDocs, setRecentDocs] = useState<ArchiveDocumentItem[]>([])
  const [totalDocs, setTotalDocs] = useState(0)
  const [pendingTotal, setPendingTotal] = useState(0)
  const [myPendingReqs, setMyPendingReqs] = useState(0)
  const [error, setError] = useState('')

  const loadSummary = useCallback(async () => {
    setRefreshing(true)
    setError('')
    try {
      const [docs, elevations, kso] = await Promise.all([
        sdk.archive.list({ companyId: activeCompanyId }),
        sdk.approval.listElevations().catch(() => []),
        canManage ? sdk.approval.listKsoLoans().catch(() => ({ loans: [] })) : Promise.resolve({ loans: [] }),
      ])

      setTotalDocs(docs.length)
      setRecentDocs(docs.slice(0, 5))

      const pendingArchiveIncoming = docs.reduce(
        (sum, d) => sum + d.incomingRequests.filter((r) => r.status === 'pending').length,
        0
      )
      const pendingMyArchive = docs.filter((d) => d.myRequest?.status === 'pending').length
      const pendingJit = isDev ? elevations.filter((e) => e.status === 'pending').length : 0
      const pendingKso = canManage
        ? kso.loans.filter((l) => {
            if (l.status !== 'pending') return false
            if (isDev) return true
            const ownerMem = companyCtx?.memberships.find((m) => m.companyId === l.ownerCompanyId)
            return ownerMem?.effectiveRole === 'admin' || ownerMem?.effectiveRole === 'dev'
          }).length
        : 0

      const inboxCount = pendingArchiveIncoming + pendingJit + pendingKso
      setPendingTotal(inboxCount)
      setPendingApprovalCount(inboxCount)
      setMyPendingReqs(pendingMyArchive + elevations.filter((e) => e.status === 'pending').length)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat ringkasan.')
    } finally {
      setRefreshing(false)
    }
  }, [sdk, companyCtx, activeCompanyId, canManage, isDev, setPendingApprovalCount])

  useEffect(() => {
    void loadSummary()
  }, [loadSummary])

  if (refreshing) {
    return (
      <ScrollView
        style={{ flex: 1, backgroundColor: theme.background }}
        contentContainerStyle={styles.content}
      >
        <BerandaSkeleton />
      </ScrollView>
    )
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.background }}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={false} onRefresh={() => void loadSummary()} />}
    >
      {error ? (
        <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.danger }]}>
          <Text style={{ color: theme.danger, fontSize: 12.5 }}>{error}</Text>
        </View>
      ) : null}

      <View style={styles.kpiGrid}>
        <TouchableOpacity
          onPress={() => setActiveTab('arsip')}
          style={[styles.kpiCard, { backgroundColor: theme.card, borderColor: theme.border }]}
        >
          <Text style={[styles.kpiLabel, { color: theme.textMuted }]}>
            Arsip ({activeCompanyId.toUpperCase()})
          </Text>
          <Text style={[styles.kpiVal, { color: theme.text }]}>{totalDocs}</Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => setActiveTab('approval')}
          style={[styles.kpiCard, { backgroundColor: theme.card, borderColor: theme.border }]}
        >
          <Text style={[styles.kpiLabel, { color: theme.textMuted }]}>
            {canManage || pendingTotal > 0 ? 'Perlu Persetujuan' : 'Pengajuan Saya'}
          </Text>
          <Text
            style={[
              styles.kpiVal,
              {
                color:
                  (canManage || pendingTotal > 0 ? pendingTotal : myPendingReqs) > 0
                    ? theme.warning
                    : theme.text,
              },
            ]}
          >
            {canManage || pendingTotal > 0 ? pendingTotal : myPendingReqs}
          </Text>
        </TouchableOpacity>
      </View>

      <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
        <View style={styles.rowBetween}>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>
            {canManage ? 'Perlu Tindakan Cepat' : 'Status Pengajuan'}
          </Text>
          <TouchableOpacity onPress={() => setActiveTab('approval')}>
            <Text style={[styles.link, { color: theme.primary }]}>Buka Kotak Masuk</Text>
          </TouchableOpacity>
        </View>
        <Text style={[styles.muted, { color: theme.textMuted }]}>
          {canManage
            ? pendingTotal > 0
              ? `Terdapat ${pendingTotal} permintaan (Arsip${isDev ? ' / Admin Sementara' : ''} / KSO) yang menunggu persetujuan Anda.`
              : 'Semua permintaan telah diproses. Tidak ada antrean tertunda.'
            : myPendingReqs > 0
              ? `Anda memiliki ${myPendingReqs} pengajuan yang sedang menunggu persetujuan.`
              : `Masuk sebagai ${effectiveRole.toUpperCase()}. Buka menu Arsip untuk mengakses atau mengajukan dokumen.`}
        </Text>
      </View>

      <View style={styles.sectionHeader}>
        <Text style={[styles.sectionTitle, { color: theme.text }]}>Dokumen Arsip Terbaru</Text>
        <TouchableOpacity onPress={() => setActiveTab('arsip')}>
          <Text style={[styles.link, { color: theme.primary }]}>Lihat Semua</Text>
        </TouchableOpacity>
      </View>

      {recentDocs.length === 0 ? (
        <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <Text style={[styles.muted, { color: theme.textMuted }]}>
            Belum ada dokumen arsip untuk perusahaan ini.
          </Text>
        </View>
      ) : (
        recentDocs.map((doc) => (
          <TouchableOpacity
            key={doc.id}
            onPress={() => setActiveTab('arsip')}
            style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}
          >
            <View style={styles.rowBetween}>
              <Text style={[styles.docTitle, { color: theme.text }]} numberOfLines={1}>
                {doc.title}
              </Text>
              <View style={[styles.pill, { backgroundColor: theme.badgeBg }]}>
                <Text style={[styles.pillText, { color: theme.textMuted }]}>{doc.docType}</Text>
              </View>
            </View>
            <Text style={[styles.docMeta, { color: theme.textMuted }]}>
              @{doc.authorUsername} · {formatDateTimeShort(doc.updatedAt)}
            </Text>
          </TouchableOpacity>
        ))
      )}
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 12 },
  kpiGrid: { flexDirection: 'row', gap: 12 },
  kpiCard: { flex: 1, padding: 14, borderRadius: 12, borderWidth: 1 },
  kpiLabel: { fontSize: 12, fontWeight: '500' },
  kpiVal: { fontSize: 24, fontWeight: '700', marginTop: 4 },
  card: { padding: 14, borderRadius: 12, borderWidth: 1, gap: 6 },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  sectionTitle: { fontSize: 14, fontWeight: '700' },
  link: { fontSize: 12.5, fontWeight: '600' },
  muted: { fontSize: 12.5, lineHeight: 18 },
  docTitle: { flex: 1, fontSize: 13.5, fontWeight: '600' },
  docMeta: { fontSize: 12 },
  pill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  pillText: { fontSize: 11, fontWeight: '600' },
})
