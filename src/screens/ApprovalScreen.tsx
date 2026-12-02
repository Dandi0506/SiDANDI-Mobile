import React, { useCallback, useEffect, useState } from 'react'
import { Alert, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import { useApp } from '../context/AppContext.tsx'
import type { ArchiveDocumentItem, ElevationItem, KsoLoanItem } from '../index.ts'
import { formatMinutesId } from '../config/env.ts'
import { formatDateTimeShort } from '../utils/fileActions.ts'

type SubTab = 'arsip' | 'jit' | 'kso'

interface FlattenedArchiveReq {
  requestId: string
  docTitle: string
  requesterName: string
  requesterRole: string
  note: string
  status: 'pending' | 'approved' | 'rejected'
  createdAt: string
}

export function ApprovalScreen() {
  const {
    theme,
    sdk,
    companyCtx,
    activeCompanyId,
    canManage,
    isDev,
    setActiveTab,
    setPendingApprovalCount,
  } = useApp()

  const availableTabs: SubTab[] = isDev ? ['arsip', 'jit', 'kso'] : ['arsip', 'kso']
  const [subTab, setSubTab] = useState<SubTab>('arsip')
  const [refreshing, setRefreshing] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState('')

  const [archiveReqs, setArchiveReqs] = useState<FlattenedArchiveReq[]>([])
  const [myDocs, setMyDocs] = useState<ArchiveDocumentItem[]>([])
  const [elevations, setElevations] = useState<ElevationItem[]>([])
  const [ksoLoans, setKsoLoans] = useState<KsoLoanItem[]>([])

  useEffect(() => {
    if (!isDev && subTab === 'jit') {
      setSubTab('arsip')
    }
  }, [isDev, subTab])

  const canApproveKsoLoan = useCallback(
    (loan: KsoLoanItem) => {
      if (isDev) return true
      const ownerMem = companyCtx?.memberships.find((m) => m.companyId === loan.ownerCompanyId)
      return ownerMem?.effectiveRole === 'admin' || ownerMem?.effectiveRole === 'dev'
    },
    [companyCtx, isDev]
  )

  const canReturnKsoLoan = useCallback(
    (loan: KsoLoanItem) => {
      if (canApproveKsoLoan(loan)) return true
      const borrowerMem = companyCtx?.memberships.find((m) => m.companyId === loan.borrowerCompanyId)
      return borrowerMem?.effectiveRole === 'admin' || borrowerMem?.effectiveRole === 'dev'
    },
    [canApproveKsoLoan, companyCtx]
  )

  const loadData = useCallback(async () => {
    setRefreshing(true)
    setError('')
    try {
      const [docs, elList, ksoRes] = await Promise.all([
        sdk.archive.list({ companyId: activeCompanyId }),
        sdk.approval.listElevations().catch(() => []),
        canManage ? sdk.approval.listKsoLoans().catch(() => ({ loans: [] })) : Promise.resolve({ loans: [] }),
      ])

      const flat: FlattenedArchiveReq[] = []
      for (const d of docs) {
        for (const r of d.incomingRequests) {
          flat.push({
            requestId: r.id,
            docTitle: d.title,
            requesterName: r.requesterName || r.requesterUsername,
            requesterRole: r.requesterRole,
            note: r.note,
            status: r.status,
            createdAt: r.createdAt,
          })
        }
      }

      setArchiveReqs(flat)
      setMyDocs(docs.filter((d) => d.myRequest !== null))
      setElevations(elList)
      setKsoLoans(ksoRes.loans)

      const pendingTotal =
        flat.filter((r) => r.status === 'pending').length +
        (isDev ? elList.filter((e) => e.status === 'pending').length : 0) +
        (canManage ? ksoRes.loans.filter((l) => l.status === 'pending' && canApproveKsoLoan(l)).length : 0)
      setPendingApprovalCount(pendingTotal)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data approval.')
    } finally {
      setRefreshing(false)
    }
  }, [sdk, activeCompanyId, canManage, isDev, canApproveKsoLoan, setPendingApprovalCount])

  useEffect(() => {
    void loadData()
  }, [loadData])

  async function handleArchiveAction(requestId: string, status: 'approved' | 'rejected') {
    setBusyId(requestId)
    try {
      await sdk.archive.resolveAccessRequest(requestId, status)
      await loadData()
    } catch (err) {
      Alert.alert('Gagal', err instanceof Error ? err.message : 'Tidak dapat memproses permintaan.')
    } finally {
      setBusyId(null)
    }
  }

  async function handleJitAction(item: ElevationItem, action: 'approve' | 'reject' | 'revoke') {
    setBusyId(item.id)
    try {
      await sdk.approval.resolveElevation({
        id: item.id,
        action,
        approvedMinutes: action === 'approve' ? item.requestedMinutes : undefined,
      })
      await loadData()
    } catch (err) {
      Alert.alert('Gagal', err instanceof Error ? err.message : 'Tidak dapat memproses JIT.')
    } finally {
      setBusyId(null)
    }
  }

  async function handleKsoAction(loanId: string, action: 'approve' | 'reject' | 'return') {
    setBusyId(loanId)
    try {
      await sdk.approval.resolveKsoLoan(loanId, action)
      await loadData()
    } catch (err) {
      Alert.alert('Gagal', err instanceof Error ? err.message : 'Tidak dapat memproses KSO.')
    } finally {
      setBusyId(null)
    }
  }

  if (!canManage) {
    return (
      <ScrollView
        style={{ flex: 1, backgroundColor: theme.background }}
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void loadData()} />}
      >
        {error ? <Text style={{ color: theme.danger, fontSize: 12.5 }}>{error}</Text> : null}

        {archiveReqs.length > 0 && (
          <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <Text style={[styles.title, { color: theme.text }]}>Permintaan Masuk untuk Dokumen Saya</Text>
            {archiveReqs.map((r) => (
              <View key={r.requestId} style={[styles.subCard, { borderColor: theme.border }]}>
                <Text style={[styles.itemTitle, { color: theme.text }]}>{r.docTitle}</Text>
                <Text style={[styles.muted, { color: theme.textMuted }]}>
                  Pemohon: {r.requesterName} ({r.requesterRole.toUpperCase()}) · {formatDateTimeShort(r.createdAt)}
                </Text>
                {r.note ? <Text style={[styles.muted, { color: theme.text }]}>Catatan: "{r.note}"</Text> : null}
                {r.status === 'pending' ? (
                  <View style={styles.btnRow}>
                    <TouchableOpacity
                      disabled={busyId === r.requestId}
                      onPress={() => void handleArchiveAction(r.requestId, 'approved')}
                      style={[styles.okBtn, { backgroundColor: theme.success }]}
                    >
                      <Text style={[styles.okBtnText, { color: theme.primaryText }]}>Setujui</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      disabled={busyId === r.requestId}
                      onPress={() => void handleArchiveAction(r.requestId, 'rejected')}
                      style={[styles.outlineBtn, { borderColor: theme.border }]}
                    >
                      <Text style={[styles.outlineText, { color: theme.text }]}>Tolak</Text>
                    </TouchableOpacity>
                  </View>
                ) : (
                  <Text style={[styles.statusTag, { color: theme.textMuted }]}>{r.status.toUpperCase()}</Text>
                )}
              </View>
            ))}
          </View>
        )}

        <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <Text style={[styles.title, { color: theme.text }]}>Permintaan Akses Arsip Saya</Text>
          {myDocs.length === 0 ? (
            <Text style={[styles.muted, { color: theme.textMuted }]}>
              Belum ada permintaan akses dokumen.
            </Text>
          ) : (
            myDocs.map((d) => (
              <View key={d.id} style={[styles.subCard, { borderColor: theme.border }]}>
                <Text style={[styles.itemTitle, { color: theme.text }]}>{d.title}</Text>
                <Text style={[styles.muted, { color: theme.textMuted }]}>
                  Status: {(d.myRequest?.status || '-').toUpperCase()}
                </Text>
              </View>
            ))
          )}
        </View>

        <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <Text style={[styles.title, { color: theme.text }]}>Pengajuan Admin Sementara (JIT)</Text>
          {elevations.length === 0 ? (
            <Text style={[styles.muted, { color: theme.textMuted }]}>
              Belum ada riwayat pengajuan JIT.
            </Text>
          ) : (
            elevations.map((e) => (
              <View key={e.id} style={[styles.subCard, { borderColor: theme.border }]}>
                <Text style={[styles.itemTitle, { color: theme.text }]}>
                  {e.companyCode} · {formatMinutesId(e.approvedMinutes ?? e.requestedMinutes)}
                </Text>
                <Text style={[styles.muted, { color: theme.textMuted }]}>
                  Status: {e.status.toUpperCase()} · {e.reason}
                </Text>
              </View>
            ))
          )}
          <TouchableOpacity
            onPress={() => setActiveTab('profil')}
            style={[styles.primaryBtn, { backgroundColor: theme.primary }]}
          >
            <Text style={{ color: theme.primaryText, fontWeight: '700', fontSize: 13 }}>
              Ajukan Admin Sementara di Profil
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    )
  }

  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      <View style={[styles.segmented, { backgroundColor: theme.card, borderColor: theme.border }]}>
        {availableTabs.map((t) => {
          const active = subTab === t
          return (
            <TouchableOpacity
              key={t}
              onPress={() => setSubTab(t)}
              style={[styles.segBtn, active && { backgroundColor: theme.primary }]}
            >
              <Text
                style={[
                  styles.segText,
                  { color: active ? theme.primaryText : theme.textMuted },
                ]}
              >
                {t.toUpperCase()}
              </Text>
            </TouchableOpacity>
          )
        })}
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void loadData()} />}
      >
        {error ? <Text style={{ color: theme.danger, fontSize: 12.5 }}>{error}</Text> : null}

        {subTab === 'arsip' &&
          (archiveReqs.length === 0 ? (
            <Text style={[styles.empty, { color: theme.textMuted }]}>
              Tidak ada permintaan akses arsip masuk.
            </Text>
          ) : (
            archiveReqs.map((r) => (
              <View key={r.requestId} style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
                <Text style={[styles.itemTitle, { color: theme.text }]}>{r.docTitle}</Text>
                <Text style={[styles.muted, { color: theme.textMuted }]}>
                  Pemohon: {r.requesterName} ({r.requesterRole.toUpperCase()}) · {formatDateTimeShort(r.createdAt)}
                </Text>
                {r.note ? <Text style={[styles.muted, { color: theme.text }]}>Catatan: "{r.note}"</Text> : null}
                {r.status === 'pending' ? (
                  <View style={styles.btnRow}>
                    <TouchableOpacity
                      disabled={busyId === r.requestId}
                      onPress={() => void handleArchiveAction(r.requestId, 'approved')}
                      style={[styles.okBtn, { backgroundColor: theme.success }]}
                    >
                      <Text style={[styles.okBtnText, { color: theme.primaryText }]}>Setujui</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      disabled={busyId === r.requestId}
                      onPress={() => void handleArchiveAction(r.requestId, 'rejected')}
                      style={[styles.outlineBtn, { borderColor: theme.border }]}
                    >
                      <Text style={[styles.outlineText, { color: theme.text }]}>Tolak</Text>
                    </TouchableOpacity>
                  </View>
                ) : (
                  <Text style={[styles.statusTag, { color: theme.textMuted }]}>{r.status.toUpperCase()}</Text>
                )}
              </View>
            ))
          ))}

        {subTab === 'jit' &&
          isDev &&
          (elevations.length === 0 ? (
            <Text style={[styles.empty, { color: theme.textMuted }]}>
              Tidak ada pengajuan Admin Sementara (JIT).
            </Text>
          ) : (
            elevations.map((e) => (
              <View key={e.id} style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
                <View style={styles.rowBetween}>
                  <Text style={[styles.itemTitle, { color: theme.text }]}>
                    {e.namaLengkap} (@{e.username})
                  </Text>
                  <Text style={[styles.pillText, { color: theme.primary }]}>
                    {e.companyCode} · {formatMinutesId(e.requestedMinutes)}
                  </Text>
                </View>
                <Text style={[styles.muted, { color: theme.textMuted }]}>{e.reason}</Text>
                {e.status === 'pending' ? (
                  <View style={styles.btnRow}>
                    <TouchableOpacity
                      disabled={busyId === e.id}
                      onPress={() => void handleJitAction(e, 'approve')}
                      style={[styles.okBtn, { backgroundColor: theme.success }]}
                    >
                      <Text style={[styles.okBtnText, { color: theme.primaryText }]}>
                        ACC ({formatMinutesId(e.requestedMinutes)})
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      disabled={busyId === e.id}
                      onPress={() => void handleJitAction(e, 'reject')}
                      style={[styles.outlineBtn, { borderColor: theme.border }]}
                    >
                      <Text style={[styles.outlineText, { color: theme.text }]}>Tolak</Text>
                    </TouchableOpacity>
                  </View>
                ) : e.isActiveNow ? (
                  <TouchableOpacity
                    disabled={busyId === e.id}
                    onPress={() => void handleJitAction(e, 'revoke')}
                    style={[styles.outlineBtn, { borderColor: theme.danger }]}
                  >
                    <Text style={[styles.outlineText, { color: theme.danger }]}>Cabut Akses JIT</Text>
                  </TouchableOpacity>
                ) : (
                  <Text style={[styles.statusTag, { color: theme.textMuted }]}>{e.status.toUpperCase()}</Text>
                )}
              </View>
            ))
          ))}

        {subTab === 'kso' &&
          (ksoLoans.length === 0 ? (
            <Text style={[styles.empty, { color: theme.textMuted }]}>
              Tidak ada data peminjaman tenaga ahli KSO.
            </Text>
          ) : (
            ksoLoans.map((l) => (
              <View key={l.id} style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
                <Text style={[styles.itemTitle, { color: theme.text }]}>
                  {l.employeeName} ({l.ownerCode} → {l.borrowerCode})
                </Text>
                <Text style={[styles.muted, { color: theme.textMuted }]}>
                  Proyek: {l.projectName} · Diminta oleh @{l.requestedBy}
                </Text>
                {l.status === 'pending' ? (
                  canApproveKsoLoan(l) ? (
                    <View style={styles.btnRow}>
                      <TouchableOpacity
                        disabled={busyId === l.id}
                        onPress={() => void handleKsoAction(l.id, 'approve')}
                        style={[styles.okBtn, { backgroundColor: theme.success }]}
                      >
                        <Text style={[styles.okBtnText, { color: theme.primaryText }]}>Setujui KSO</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        disabled={busyId === l.id}
                        onPress={() => void handleKsoAction(l.id, 'reject')}
                        style={[styles.outlineBtn, { borderColor: theme.border }]}
                      >
                        <Text style={[styles.outlineText, { color: theme.text }]}>Tolak</Text>
                      </TouchableOpacity>
                    </View>
                  ) : (
                    <Text style={[styles.statusTag, { color: theme.warning }]}>
                      MENUNGGU ACC ADMIN {l.ownerCode}
                    </Text>
                  )
                ) : l.status === 'approved' && canReturnKsoLoan(l) ? (
                  <TouchableOpacity
                    disabled={busyId === l.id}
                    onPress={() => void handleKsoAction(l.id, 'return')}
                    style={[styles.outlineBtn, { borderColor: theme.primary }]}
                  >
                    <Text style={[styles.outlineText, { color: theme.primary }]}>Tandai Dikembalikan</Text>
                  </TouchableOpacity>
                ) : (
                  <Text style={[styles.statusTag, { color: theme.textMuted }]}>{l.status.toUpperCase()}</Text>
                )}
              </View>
            ))
          ))}
      </ScrollView>
    </View>
  )
}

const styles = StyleSheet.create({
  segmented: {
    flexDirection: 'row',
    marginHorizontal: 16,
    marginTop: 12,
    padding: 4,
    borderRadius: 10,
    borderWidth: 1,
    gap: 4,
  },
  segBtn: { flex: 1, paddingVertical: 8, borderRadius: 7, alignItems: 'center' },
  segText: { fontSize: 12, fontWeight: '700' },
  content: { padding: 16, gap: 10 },
  empty: { textAlign: 'center', marginTop: 28, fontSize: 13 },
  card: { padding: 14, borderRadius: 12, borderWidth: 1, gap: 8 },
  subCard: { borderTopWidth: 1, paddingTop: 8, gap: 2 },
  title: { fontSize: 14.5, fontWeight: '700' },
  itemTitle: { fontSize: 13.5, fontWeight: '700' },
  muted: { fontSize: 12.5, lineHeight: 18 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  pillText: { fontSize: 11.5, fontWeight: '700' },
  btnRow: { flexDirection: 'row', gap: 8, marginTop: 4 },
  okBtn: { flex: 1, borderRadius: 9, paddingVertical: 9, alignItems: 'center' },
  okBtnText: { color: '#ffffff', fontSize: 12.5, fontWeight: '700' },
  outlineBtn: { flex: 1, borderWidth: 1, borderRadius: 9, paddingVertical: 9, alignItems: 'center' },
  outlineText: { fontSize: 12.5, fontWeight: '600' },
  primaryBtn: { borderRadius: 9, paddingVertical: 10, alignItems: 'center', marginTop: 4 },
  statusTag: { fontSize: 11.5, fontWeight: '700' },
})
