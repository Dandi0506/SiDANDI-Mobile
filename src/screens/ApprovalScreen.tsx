import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { Alert, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useApp } from '../context/AppContext.tsx'
import { CardListSkeleton } from '../components/Skeleton.tsx'
import { SortBar, type SortOption } from '../components/SortBar.tsx'
import type { ArchiveDocumentItem, ElevationItem, KsoLoanItem } from '../index.ts'
import { canApproveKsoLoanRule, canReturnKsoLoanRule } from '../services/approvalRules.ts'
import { JIT_PRESET_MINUTES, formatMinutesId } from '../config/env.ts'
import { filterDocsForActiveCompany, formatDateTimeShort } from '../utils/fileActions.ts'

type SubTab = 'arsip' | 'jit' | 'kso'

const SUBTAB_LABELS: Record<SubTab, string> = {
  arsip: 'Arsip',
  jit: 'Admin Sementara',
  kso: 'KSO',
}

function formatStatusId(status?: string | null): string {
  switch ((status || '').toLowerCase()) {
    case 'pending':
      return 'Menunggu'
    case 'approved':
      return 'Disetujui'
    case 'rejected':
      return 'Ditolak'
    case 'revoked':
      return 'Dicabut'
    case 'returned':
      return 'Dikembalikan'
    default:
      return status ? status.toUpperCase() : '-'
  }
}

type ApprovalSort = 'pending_first' | 'newest' | 'oldest'

const APPROVAL_SORT_OPTIONS: readonly SortOption<ApprovalSort>[] = [
  { value: 'pending_first', label: 'Menunggu Dulu' },
  { value: 'newest', label: 'Terbaru' },
  { value: 'oldest', label: 'Terlama' },
]

function sortApprovalList<T extends { status: string; createdAt: string }>(
  list: T[],
  sortBy: ApprovalSort
): T[] {
  const copy = [...list]
  copy.sort((a, b) => {
    if (sortBy === 'pending_first') {
      const aP = a.status === 'pending' ? 0 : 1
      const bP = b.status === 'pending' ? 0 : 1
      if (aP !== bP) return aP - bP
      return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
    }
    if (sortBy === 'oldest') {
      return new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime()
    }
    return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
  })
  return copy
}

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
    session,
    companyCtx,
    activeCompanyId,
    canManage,
    isDev,
    setActiveTab,
    setPendingApprovalCount,
  } = useApp()

  const availableTabs: SubTab[] = isDev ? ['arsip', 'jit', 'kso'] : ['arsip', 'kso']
  const [subTab, setSubTab] = useState<SubTab>('arsip')
  const [sortBy, setSortBy] = useState<ApprovalSort>('pending_first')
  const [refreshing, setRefreshing] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState('')

  const [archiveReqs, setArchiveReqs] = useState<FlattenedArchiveReq[]>([])
  const [myDocs, setMyDocs] = useState<ArchiveDocumentItem[]>([])
  const [elevations, setElevations] = useState<ElevationItem[]>([])
  const [jitOverrides, setJitOverrides] = useState<Record<string, number>>({})
  const [ksoLoans, setKsoLoans] = useState<KsoLoanItem[]>([])

  useEffect(() => {
    setArchiveReqs([])
    setMyDocs([])
    setKsoLoans([])
    setPendingApprovalCount(0)
    setError('')
  }, [activeCompanyId, setPendingApprovalCount])

  useEffect(() => {
    if (!isDev && subTab === 'jit') {
      setSubTab('arsip')
    }
  }, [isDev, subTab])

  const canApproveKsoLoan = useCallback(
    (loan: KsoLoanItem) =>
      canApproveKsoLoanRule({
        loan,
        memberships: companyCtx?.memberships ?? [],
        currentUsername: session?.username,
      }),
    [companyCtx, session?.username]
  )

  const canReturnKsoLoan = useCallback(
    (loan: KsoLoanItem) =>
      canReturnKsoLoanRule({
        loan,
        memberships: companyCtx?.memberships ?? [],
        currentUsername: session?.username,
      }),
    [companyCtx, session?.username]
  )

  const loadData = useCallback(async () => {
    setRefreshing(true)
    setError('')
    try {
      const [rawDocs, elList, ksoRes] = await Promise.all([
        sdk.archive.list(activeCompanyId ? { companyId: activeCompanyId } : {}),
        sdk.approval.listElevations().catch(() => []),
        canManage ? sdk.approval.listKsoLoans().catch(() => ({ loans: [] })) : Promise.resolve({ loans: [] }),
      ])
      const docs = filterDocsForActiveCompany(rawDocs, activeCompanyId)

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
      setError(err instanceof Error ? err.message : 'Gagal memuat data persetujuan.')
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
      const approvedMinutes = jitOverrides[item.id] ?? item.requestedMinutes
      await sdk.approval.resolveElevation({
        id: item.id,
        action,
        approvedMinutes: action === 'approve' ? approvedMinutes : undefined,
      })
      await loadData()
    } catch (err) {
      Alert.alert('Gagal', err instanceof Error ? err.message : 'Tidak dapat memproses pengajuan Admin Sementara.')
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

  const sortedArchiveReqs = useMemo(() => sortApprovalList(archiveReqs, sortBy), [archiveReqs, sortBy])
  const sortedElevations = useMemo(() => sortApprovalList(elevations, sortBy), [elevations, sortBy])
  const sortedKsoLoans = useMemo(() => sortApprovalList(ksoLoans, sortBy), [ksoLoans, sortBy])

  const tabPendingCounts = useMemo<Record<SubTab, number>>(
    () => ({
      arsip: archiveReqs.filter((r) => r.status === 'pending').length,
      jit: isDev ? elevations.filter((e) => e.status === 'pending').length : 0,
      kso: canManage ? ksoLoans.filter((l) => l.status === 'pending' && canApproveKsoLoan(l)).length : 0,
    }),
    [archiveReqs, elevations, ksoLoans, isDev, canManage, canApproveKsoLoan]
  )

  const myPendingArchiveCount = useMemo(
    () => myDocs.filter((d) => d.myRequest?.status === 'pending').length,
    [myDocs]
  )
  const myPendingJitCount = useMemo(
    () => elevations.filter((e) => e.status === 'pending').length,
    [elevations]
  )

  if (refreshing) {
    return (
      <ScrollView
        style={{ flex: 1, backgroundColor: theme.background }}
        contentContainerStyle={styles.content}
      >
        <CardListSkeleton count={4} variant="approval" />
      </ScrollView>
    )
  }

  if (!canManage) {
    return (
      <ScrollView
        style={{ flex: 1, backgroundColor: theme.background }}
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={false} onRefresh={() => void loadData()} />}
      >
        {error ? <Text style={{ color: theme.danger, fontSize: 12.5 }}>{error}</Text> : null}

        {archiveReqs.length > 0 && (
          <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <View style={styles.titleRow}>
              <Text style={[styles.title, { color: theme.text }]}>Permintaan Masuk untuk Dokumen Saya</Text>
              {tabPendingCounts.arsip > 0 && (
                <View style={[styles.redBadge, { backgroundColor: theme.danger }]}>
                  <Text style={[styles.redBadgeText, { color: theme.primaryText }]}>
                    {tabPendingCounts.arsip > 99 ? '99+' : tabPendingCounts.arsip}
                  </Text>
                </View>
              )}
            </View>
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
                  <Text style={[styles.statusTag, { color: theme.textMuted }]}>{formatStatusId(r.status)}</Text>
                )}
              </View>
            ))}
          </View>
        )}

        <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <View style={styles.titleRow}>
            <Text style={[styles.title, { color: theme.text }]}>Permintaan Akses Arsip Saya</Text>
            {myPendingArchiveCount > 0 && (
              <View style={[styles.redBadge, { backgroundColor: theme.danger }]}>
                <Text style={[styles.redBadgeText, { color: theme.primaryText }]}>
                  {myPendingArchiveCount > 99 ? '99+' : myPendingArchiveCount}
                </Text>
              </View>
            )}
          </View>
          {myDocs.length === 0 ? (
            <Text style={[styles.muted, { color: theme.textMuted }]}>
              Belum ada permintaan akses dokumen.
            </Text>
          ) : (
            myDocs.map((d) => (
              <View key={d.id} style={[styles.subCard, { borderColor: theme.border }]}>
                <Text style={[styles.itemTitle, { color: theme.text }]}>{d.title}</Text>
                <Text style={[styles.muted, { color: theme.textMuted }]}>
                  Status: {formatStatusId(d.myRequest?.status)}
                </Text>
              </View>
            ))
          )}
        </View>

        <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <View style={styles.titleRow}>
            <Text style={[styles.title, { color: theme.text }]}>Pengajuan Admin Sementara</Text>
            {myPendingJitCount > 0 && (
              <View style={[styles.redBadge, { backgroundColor: theme.danger }]}>
                <Text style={[styles.redBadgeText, { color: theme.primaryText }]}>
                  {myPendingJitCount > 99 ? '99+' : myPendingJitCount}
                </Text>
              </View>
            )}
          </View>
          {elevations.length === 0 ? (
            <Text style={[styles.muted, { color: theme.textMuted }]}>
              Belum ada riwayat pengajuan Admin Sementara.
            </Text>
          ) : (
            elevations.map((e) => (
              <View key={e.id} style={[styles.subCard, { borderColor: theme.border }]}>
                <Text style={[styles.itemTitle, { color: theme.text }]}>
                  {e.companyCode} · {formatMinutesId(e.approvedMinutes ?? e.requestedMinutes)}
                </Text>
                <Text style={[styles.muted, { color: theme.textMuted }]}>
                  Status: {formatStatusId(e.status)} · {e.reason}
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
          const pendingCount = tabPendingCounts[t]
          return (
            <TouchableOpacity
              key={t}
              onPress={() => setSubTab(t)}
              style={[
                styles.segBtn,
                { flex: t === 'jit' ? 1.6 : 1 },
                active && { backgroundColor: theme.primary },
              ]}
            >
              <View style={styles.segLabelWrap}>
                <Text
                  style={[
                    styles.segText,
                    { color: active ? theme.primaryText : theme.textMuted },
                  ]}
                  numberOfLines={1}
                  ellipsizeMode="tail"
                >
                  {SUBTAB_LABELS[t]}
                </Text>
                {pendingCount > 0 && (
                  <View style={[styles.redBadge, { backgroundColor: theme.danger }]}>
                    <Text style={[styles.redBadgeText, { color: theme.primaryText }]}>
                      {pendingCount > 99 ? '99+' : pendingCount}
                    </Text>
                  </View>
                )}
              </View>
            </TouchableOpacity>
          )
        })}
      </View>

      <View style={styles.sortWrap}>
        <SortBar options={APPROVAL_SORT_OPTIONS} value={sortBy} onChange={setSortBy} />
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={false} onRefresh={() => void loadData()} />}
      >
        {error ? <Text style={{ color: theme.danger, fontSize: 12.5 }}>{error}</Text> : null}

        {subTab === 'arsip' &&
          (sortedArchiveReqs.length === 0 ? (
            <View style={styles.emptyWrap}>
              <View style={[styles.emptyIconBox, { backgroundColor: theme.surfaceAlt, borderColor: theme.border }]}>
                <Ionicons name="checkmark-done-outline" size={26} color={theme.textMuted} />
              </View>
              <Text style={[styles.emptyTitle, { color: theme.text }]}>Semua Permintaan Selesai</Text>
              <Text style={[styles.emptyDesc, { color: theme.textMuted }]}>
                Belum ada permintaan akses arsip masuk yang perlu ditinjau saat ini.
              </Text>
            </View>
          ) : (
            sortedArchiveReqs.map((r) => (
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
                  <Text style={[styles.statusTag, { color: theme.textMuted }]}>{formatStatusId(r.status)}</Text>
                )}
              </View>
            ))
          ))}

        {subTab === 'jit' &&
          isDev &&
          (sortedElevations.length === 0 ? (
            <View style={styles.emptyWrap}>
              <View style={[styles.emptyIconBox, { backgroundColor: theme.surfaceAlt, borderColor: theme.border }]}>
                <Ionicons name="shield-checkmark-outline" size={26} color={theme.textMuted} />
              </View>
              <Text style={[styles.emptyTitle, { color: theme.text }]}>Tidak Ada Pengajuan</Text>
              <Text style={[styles.emptyDesc, { color: theme.textMuted }]}>
                Belum ada pengajuan akses Admin Sementara yang menunggu persetujuan.
              </Text>
            </View>
          ) : (
            sortedElevations.map((e) => (
              <View key={e.id} style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
                <View style={styles.rowBetween}>
                  <Text style={[styles.itemTitle, styles.flexText, { color: theme.text }]}>
                    {e.namaLengkap} (@{e.username})
                  </Text>
                  <Text style={[styles.pillText, { color: theme.primary }]}>
                    {e.companyCode} · {formatMinutesId(e.requestedMinutes)}
                  </Text>
                </View>
                <Text style={[styles.muted, { color: theme.textMuted }]}>{e.reason}</Text>
                {e.status === 'pending' ? (
                  <>
                    <View style={styles.presetRow}>
                      {JIT_PRESET_MINUTES.map((p) => {
                        const selectedMinutes = jitOverrides[e.id] ?? e.requestedMinutes
                        const active = selectedMinutes === p.minutes
                        return (
                          <TouchableOpacity
                            key={p.minutes}
                            onPress={() =>
                              setJitOverrides((prev) => ({ ...prev, [e.id]: p.minutes }))
                            }
                            style={[
                              styles.presetChip,
                              {
                                backgroundColor: active ? theme.primarySoft : theme.background,
                                borderColor: active ? theme.primary : theme.border,
                              },
                            ]}
                          >
                            <Text
                              style={{
                                color: active ? theme.primary : theme.textMuted,
                                fontSize: 11,
                                fontWeight: '600',
                              }}
                            >
                              {p.label}
                            </Text>
                          </TouchableOpacity>
                        )
                      })}
                    </View>
                    <View style={styles.btnRow}>
                      <TouchableOpacity
                        disabled={busyId === e.id}
                        onPress={() => void handleJitAction(e, 'approve')}
                        style={[styles.okBtn, { backgroundColor: theme.success }]}
                      >
                        <Text style={[styles.okBtnText, { color: theme.primaryText }]}>
                          Setujui ({formatMinutesId(jitOverrides[e.id] ?? e.requestedMinutes)})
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
                  </>
                ) : e.isActiveNow ? (
                  <TouchableOpacity
                    disabled={busyId === e.id}
                    onPress={() => void handleJitAction(e, 'revoke')}
                    style={[styles.outlineBtn, { borderColor: theme.danger }]}
                  >
                    <Text style={[styles.outlineText, { color: theme.danger }]}>Cabut Akses</Text>
                  </TouchableOpacity>
                ) : (
                  <Text style={[styles.statusTag, { color: theme.textMuted }]}>{formatStatusId(e.status)}</Text>
                )}
              </View>
            ))
          ))}

        {subTab === 'kso' &&
          (sortedKsoLoans.length === 0 ? (
            <View style={styles.emptyWrap}>
              <View style={[styles.emptyIconBox, { backgroundColor: theme.surfaceAlt, borderColor: theme.border }]}>
                <Ionicons name="people-outline" size={26} color={theme.textMuted} />
              </View>
              <Text style={[styles.emptyTitle, { color: theme.text }]}>Belum Ada Data KSO</Text>
              <Text style={[styles.emptyDesc, { color: theme.textMuted }]}>
                Tidak ada peminjaman tenaga ahli antar perusahaan yang aktif atau menunggu.
              </Text>
            </View>
          ) : (
            sortedKsoLoans.map((l) => (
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
                      Menunggu Persetujuan Admin {l.ownerCode}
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
                  <Text style={[styles.statusTag, { color: theme.textMuted }]}>{formatStatusId(l.status)}</Text>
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
    marginHorizontal: 18,
    marginTop: 12,
    padding: 3,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 3,
  },
  segBtn: {
    paddingVertical: 7,
    paddingHorizontal: 6,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 0,
    overflow: 'hidden',
  },
  segLabelWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    maxWidth: '100%',
  },
  segText: { fontSize: 11.5, fontWeight: '600', flexShrink: 1 },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  flexText: { flex: 1 },
  redBadge: {
    minWidth: 15,
    height: 15,
    borderRadius: 8,
    paddingHorizontal: 3.5,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  redBadgeText: { fontSize: 9.5, fontWeight: '700' },
  sortWrap: { paddingHorizontal: 18, paddingTop: 10, paddingBottom: 4 },
  content: { paddingHorizontal: 18, paddingVertical: 10, gap: 10 },
  emptyWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 44,
    paddingHorizontal: 24,
    gap: 8,
  },
  emptyIconBox: {
    width: 52,
    height: 52,
    borderRadius: 26,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  emptyTitle: {
    fontSize: 14.5,
    fontWeight: '600',
    letterSpacing: -0.1,
    textAlign: 'center',
  },
  emptyDesc: {
    fontSize: 12.5,
    lineHeight: 18,
    textAlign: 'center',
    maxWidth: 280,
  },
  card: { padding: 14, borderRadius: 10, borderWidth: StyleSheet.hairlineWidth, gap: 7 },
  subCard: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 10, marginTop: 4, gap: 3 },
  title: { fontSize: 13.5, fontWeight: '600', letterSpacing: -0.1 },
  itemTitle: { fontSize: 13.5, fontWeight: '600', letterSpacing: -0.1 },
  muted: { fontSize: 12, lineHeight: 17.5, opacity: 0.9 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  pillText: { fontSize: 11.5, fontWeight: '600', flexShrink: 0 },
  presetRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 2 },
  presetChip: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 6, paddingHorizontal: 9, paddingVertical: 4 },
  btnRow: { flexDirection: 'row', gap: 8, marginTop: 4 },
  okBtn: { flex: 1, borderRadius: 7, paddingVertical: 9, alignItems: 'center' },
  okBtnText: { fontSize: 12.5, fontWeight: '700' },
  outlineBtn: { flex: 1, borderWidth: StyleSheet.hairlineWidth, borderRadius: 7, paddingVertical: 9, alignItems: 'center' },
  outlineText: { fontSize: 12.5, fontWeight: '600' },
  primaryBtn: { borderRadius: 8, paddingVertical: 10, alignItems: 'center', marginTop: 4 },
  statusTag: { fontSize: 11.5, fontWeight: '600', letterSpacing: 0.2 },
})
