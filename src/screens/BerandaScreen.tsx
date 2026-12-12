import React, { useCallback, useEffect, useState } from 'react'
import { RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import { useApp } from '../context/AppContext.tsx'
import { BerandaSkeleton } from '../components/Skeleton.tsx'
import type { ArchiveDocumentItem } from '../index.ts'
import { canApproveKsoLoanRule } from '../services/approvalRules.ts'
import { filterDocsForActiveCompany, formatDateTimeShort } from '../utils/fileActions.ts'

export function BerandaScreen() {
  const {
    theme,
    sdk,
    session,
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

  useEffect(() => {
    setRecentDocs([])
    setTotalDocs(0)
    setPendingTotal(0)
    setMyPendingReqs(0)
    setPendingApprovalCount(0)
    setError('')
  }, [activeCompanyId, setPendingApprovalCount])

  const loadSummary = useCallback(async () => {
    setRefreshing(true)
    setError('')
    try {
      const [rawDocs, elevations, kso] = await Promise.all([
        sdk.archive.list(activeCompanyId ? { companyId: activeCompanyId } : {}),
        sdk.approval.listElevations().catch(() => []),
        canManage ? sdk.approval.listKsoLoans().catch(() => ({ loans: [] })) : Promise.resolve({ loans: [] }),
      ])
      const docs = filterDocsForActiveCompany(rawDocs, activeCompanyId)

      setTotalDocs(docs.length)
      setRecentDocs(docs.slice(0, 5))

      const pendingArchiveIncoming = docs.reduce(
        (sum, d) => sum + d.incomingRequests.filter((r) => r.status === 'pending').length,
        0
      )
      const pendingMyArchive = docs.filter((d) => d.myRequest?.status === 'pending').length
      const pendingJit = isDev ? elevations.filter((e) => e.status === 'pending').length : 0
      const pendingKso = canManage
        ? kso.loans.filter(
            (l) =>
              l.status === 'pending' &&
              canApproveKsoLoanRule({
                loan: l,
                memberships: companyCtx?.memberships ?? [],
                currentUsername: session?.username,
              })
          ).length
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
  }, [sdk, session?.username, companyCtx, activeCompanyId, canManage, isDev, setPendingApprovalCount])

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

      <View style={[styles.kpiStrip, { backgroundColor: theme.card, borderColor: theme.border }]}>
        <TouchableOpacity onPress={() => setActiveTab('arsip')} style={styles.kpiCell}>
          <Text style={[styles.eyebrow, { color: theme.textMuted }]}>
            ARSIP · {(activeCompanyId || '-').toUpperCase()}
          </Text>
          <Text style={[styles.kpiVal, { color: theme.text }]}>{totalDocs}</Text>
        </TouchableOpacity>

        <View style={[styles.kpiDivider, { backgroundColor: theme.border }]} />

        <TouchableOpacity onPress={() => setActiveTab('approval')} style={styles.kpiCell}>
          <Text style={[styles.eyebrow, { color: theme.textMuted }]}>
            {canManage || pendingTotal > 0 ? 'PERLU PERSETUJUAN' : 'PENGAJUAN SAYA'}
          </Text>
          <Text
            style={[
              styles.kpiVal,
              {
                color:
                  (canManage || pendingTotal > 0 ? pendingTotal : myPendingReqs) > 0
                    ? theme.primary
                    : theme.text,
              },
            ]}
          >
            {canManage || pendingTotal > 0 ? pendingTotal : myPendingReqs}
          </Text>
        </TouchableOpacity>
      </View>

      <View style={[styles.callout, { backgroundColor: theme.card, borderLeftColor: theme.primary, borderColor: theme.border }]}>
        <View style={styles.rowBetween}>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>
            {canManage ? 'Perlu Tindakan Cepat' : 'Status Pengajuan'}
          </Text>
          <TouchableOpacity onPress={() => setActiveTab('approval')}>
            <Text style={[styles.link, { color: theme.primary }]}>Buka Kotak Masuk →</Text>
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

      <View style={[styles.sectionHeader, { borderBottomColor: theme.border }]}>
        <Text style={[styles.eyebrow, { color: theme.textMuted }]}>DOKUMEN ARSIP TERBARU</Text>
        <TouchableOpacity onPress={() => setActiveTab('arsip')}>
          <Text style={[styles.link, { color: theme.primary }]}>Lihat Semua</Text>
        </TouchableOpacity>
      </View>

      {recentDocs.length === 0 ? (
        <View style={styles.emptyWrap}>
          <Text style={[styles.muted, { color: theme.textMuted }]}>
            Belum ada dokumen arsip untuk perusahaan ini.
          </Text>
        </View>
      ) : (
        <View>
          {recentDocs.map((doc) => (
            <TouchableOpacity
              key={doc.id}
              onPress={() => setActiveTab('arsip')}
              style={[styles.docRow, { borderBottomColor: theme.border }]}
            >
              <View style={styles.rowBetween}>
                <Text style={[styles.docTitle, { color: theme.text }]} numberOfLines={1}>
                  {doc.title}
                </Text>
                <View style={[styles.pill, { backgroundColor: theme.surfaceAlt }]}>
                  <Text style={[styles.pillText, { color: theme.textMuted }]}>{doc.docType}</Text>
                </View>
              </View>
              <Text style={[styles.docMeta, { color: theme.textMuted }]}>
                @{doc.authorUsername} · {formatDateTimeShort(doc.updatedAt)}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      )}
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 18, paddingVertical: 16, gap: 14 },
  kpiStrip: {
    flexDirection: 'row',
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  kpiCell: { flex: 1, paddingVertical: 14, paddingHorizontal: 14 },
  kpiDivider: { width: StyleSheet.hairlineWidth, marginVertical: 12 },
  eyebrow: { fontSize: 10.5, fontWeight: '600', letterSpacing: 0.7 },
  kpiVal: { fontSize: 26, fontWeight: '700', marginTop: 4, fontVariant: ['tabular-nums'] },
  card: { padding: 14, borderRadius: 10, borderWidth: StyleSheet.hairlineWidth, gap: 6 },
  callout: {
    padding: 14,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderLeftWidth: 3,
    gap: 6,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: 8,
    marginTop: 4,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  sectionTitle: { fontSize: 13.5, fontWeight: '600' },
  link: { fontSize: 12, fontWeight: '600' },
  muted: { fontSize: 12.5, lineHeight: 18 },
  emptyWrap: { paddingVertical: 16 },
  docRow: {
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 4,
  },
  docTitle: { flex: 1, fontSize: 13.5, fontWeight: '600', letterSpacing: -0.1 },
  docMeta: { fontSize: 11.5, opacity: 0.85 },
  pill: { paddingHorizontal: 7, paddingVertical: 2.5, borderRadius: 5 },
  pillText: { fontSize: 10.5, fontWeight: '600' },
})
