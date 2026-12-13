import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native'
import { useApp } from '../context/AppContext.tsx'
import { CardListSkeleton } from '../components/Skeleton.tsx'
import { SortBar, type SortOption } from '../components/SortBar.tsx'
import type { ArchiveDocumentItem } from '../index.ts'
import {
  filterDocsForActiveCompany,
  formatBytes,
  formatDateTimeShort,
  resolveDownloadFileMeta,
  shareCachedFileIfExists,
  streamDownloadAndShareFile,
} from '../utils/fileActions.ts'

const DOC_FILTERS = ['Semua', 'Referensi', 'CV', 'PQ', 'Invoice', 'Umum', 'Milik Saya'] as const

type ArchiveSort = 'newest' | 'oldest' | 'title_asc' | 'title_desc' | 'size_desc'

const ARCHIVE_SORT_OPTIONS: readonly SortOption<ArchiveSort>[] = [
  { value: 'newest', label: 'Terbaru' },
  { value: 'oldest', label: 'Terlama' },
  { value: 'title_asc', label: 'Judul A–Z' },
  { value: 'title_desc', label: 'Judul Z–A' },
  { value: 'size_desc', label: 'Ukuran Terbesar' },
]

export function ArsipScreen() {
  const { theme, sdk, activeCompanyId, retryConnection, clearLocalSessionWithNotice } = useApp()

  const [items, setItems] = useState<ArchiveDocumentItem[]>([])
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<string>('Semua')
  const [sortBy, setSortBy] = useState<ArchiveSort>('newest')
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')

  const [selectedDoc, setSelectedDoc] = useState<ArchiveDocumentItem | null>(null)
  const [requestNote, setRequestNote] = useState('')
  const [busyAction, setBusyAction] = useState<'preview' | 'download' | 'request' | null>(null)
  const reqIdRef = useRef(0)
  const downloadAbortRef = useRef<AbortController | null>(null)

  const closeDocModal = useCallback(() => {
    downloadAbortRef.current?.abort()
    downloadAbortRef.current = null
    setSelectedDoc(null)
    setRequestNote('')
  }, [])

  useEffect(() => {
    return () => {
      downloadAbortRef.current?.abort()
      downloadAbortRef.current = null
    }
  }, [])

  // Kosongkan segera daftar & modal dokumen saat berpindah perusahaan aktif agar zero kontaminasi lintas-tenant
  useEffect(() => {
    downloadAbortRef.current?.abort()
    downloadAbortRef.current = null
    setItems([])
    setSelectedDoc(null)
    setRequestNote('')
    setError('')
  }, [activeCompanyId])

  const loadArchive = useCallback(async () => {
    const reqId = ++reqIdRef.current
    setRefreshing(true)
    setError('')
    try {
      const list = await sdk.archive.list({
        q: query,
        docType: filter === 'Milik Saya' ? 'Semua' : filter,
        mineOnly: filter === 'Milik Saya',
        ...(activeCompanyId ? { companyId: activeCompanyId } : {}),
      })
      if (reqId === reqIdRef.current) {
        setItems(filterDocsForActiveCompany(list, activeCompanyId))
      }
    } catch (err) {
      if (reqId === reqIdRef.current) {
        setError(err instanceof Error ? err.message : 'Gagal memuat arsip dokumen.')
      }
    } finally {
      if (reqId === reqIdRef.current) {
        setRefreshing(false)
      }
    }
  }, [sdk, query, filter, activeCompanyId])

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadArchive()
    }, 280)
    return () => clearTimeout(timer)
  }, [loadArchive])

  const sortedItems = useMemo(() => {
    const copy = [...items]
    copy.sort((a, b) => {
      if (sortBy === 'newest') {
        return new Date(b.updatedAt || 0).getTime() - new Date(a.updatedAt || 0).getTime()
      }
      if (sortBy === 'oldest') {
        return new Date(a.updatedAt || 0).getTime() - new Date(b.updatedAt || 0).getTime()
      }
      if (sortBy === 'title_asc') {
        return a.title.localeCompare(b.title, 'id')
      }
      if (sortBy === 'title_desc') {
        return b.title.localeCompare(a.title, 'id')
      }
      return (b.fileSize || 0) - (a.fileSize || 0)
    })
    return copy
  }, [items, sortBy])

  async function handlePreviewPdf(doc: ArchiveDocumentItem) {
    setBusyAction('preview')
    const docCompany = doc.companyId || activeCompanyId
    downloadAbortRef.current?.abort()
    const ctrl = new AbortController()
    downloadAbortRef.current = ctrl
    try {
      const cacheKey = `preview_${doc.id}_${doc.updatedAt}`
      const dialogTitle = `Pratinjau PDF — ${doc.title}`
      const cached = await shareCachedFileIfExists({
        companyId: docCompany,
        cacheKey,
        extension: 'pdf',
        mimeType: 'application/pdf',
        dialogTitle,
      })
      if (cached) return

      const desc = await sdk.archive.getPreviewDescriptor(doc.id, {
        ...(docCompany ? { companyId: docCompany } : {}),
      })
      await streamDownloadAndShareFile({
        url: desc.url,
        headers: desc.headers,
        companyId: docCompany,
        cacheKey,
        extension: 'pdf',
        mimeType: 'application/pdf',
        dialogTitle,
        signal: ctrl.signal,
        onHttpError: async (status) => {
          if (status === 401) {
            await clearLocalSessionWithNotice(
              'Sesi Anda telah berakhir. Silakan masuk kembali untuk membuka dokumen.'
            )
          } else if (status === 503) {
            void retryConnection()
          }
        },
        onNetworkError: () => {
          void retryConnection()
        },
      })
    } catch (err) {
      if (!ctrl.signal.aborted) {
        Alert.alert('Gagal Pratinjau PDF', err instanceof Error ? err.message : 'Terjadi kesalahan.')
      }
    } finally {
      if (downloadAbortRef.current === ctrl) {
        downloadAbortRef.current = null
      }
      setBusyAction(null)
    }
  }

  async function handleDownloadDocx(doc: ArchiveDocumentItem) {
    setBusyAction('download')
    const docCompany = doc.companyId || activeCompanyId
    downloadAbortRef.current?.abort()
    const ctrl = new AbortController()
    downloadAbortRef.current = ctrl
    try {
      const meta = resolveDownloadFileMeta(doc.fileName)
      const cacheKey = `dl_${doc.id}_${doc.updatedAt}_${meta.fileName.replace(/\.[^.]+$/, '')}`
      const dialogTitle = `Unduh / Bagikan — ${doc.title}`
      const cached = await shareCachedFileIfExists({
        companyId: docCompany,
        cacheKey,
        extension: meta.extension,
        mimeType: meta.mimeType,
        dialogTitle,
      })
      if (cached) return

      const desc = await sdk.archive.getDownloadDescriptor(doc.id, {
        ...(docCompany ? { companyId: docCompany } : {}),
      })
      await streamDownloadAndShareFile({
        url: desc.url,
        headers: desc.headers,
        companyId: docCompany,
        cacheKey,
        extension: meta.extension,
        mimeType: meta.mimeType,
        dialogTitle,
        signal: ctrl.signal,
        onHttpError: async (status) => {
          if (status === 401) {
            await clearLocalSessionWithNotice(
              'Sesi Anda telah berakhir. Silakan masuk kembali untuk mengunduh dokumen.'
            )
          } else if (status === 503) {
            void retryConnection()
          }
        },
        onNetworkError: () => {
          void retryConnection()
        },
      })
    } catch (err) {
      if (!ctrl.signal.aborted) {
        Alert.alert('Gagal Unduh Dokumen', err instanceof Error ? err.message : 'Terjadi kesalahan.')
      }
    } finally {
      if (downloadAbortRef.current === ctrl) {
        downloadAbortRef.current = null
      }
      setBusyAction(null)
    }
  }

  async function handleRequestAccess(doc: ArchiveDocumentItem) {
    setBusyAction('request')
    try {
      await sdk.archive.requestAccess(doc.id, requestNote, doc.companyId || activeCompanyId || undefined)
      setRequestNote('')
      setSelectedDoc(null)
      Alert.alert('Berhasil', 'Permintaan akses dokumen telah dikirim ke pembuat dokumen.')
      void loadArchive()
    } catch (err) {
      Alert.alert('Gagal Mengajukan Akses', err instanceof Error ? err.message : 'Terjadi kesalahan.')
    } finally {
      setBusyAction(null)
    }
  }

  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      <View style={styles.topControls}>
        <TextInput
          value={query}
          onChangeText={setQuery}
          onSubmitEditing={() => void loadArchive()}
          returnKeyType="search"
          placeholder="Cari judul dokumen arsip..."
          placeholderTextColor={theme.textMuted}
          style={[styles.searchInput, { color: theme.text, backgroundColor: theme.card, borderColor: theme.border }]}
        />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {DOC_FILTERS.map((f) => {
            const active = filter === f
            return (
              <TouchableOpacity
                key={f}
                onPress={() => setFilter(f)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? theme.primary : theme.card,
                    borderColor: active ? theme.primary : theme.border,
                  },
                ]}
              >
                <Text style={[styles.chipText, { color: active ? theme.primaryText : theme.text }]}>
                  {f}
                </Text>
              </TouchableOpacity>
            )
          })}
        </ScrollView>
        <SortBar options={ARCHIVE_SORT_OPTIONS} value={sortBy} onChange={setSortBy} />
      </View>

      <FlatList
        data={refreshing && items.length === 0 ? [] : sortedItems}
        keyExtractor={(doc) => doc.id}
        contentContainerStyle={styles.listContent}
        initialNumToRender={12}
        maxToRenderPerBatch={12}
        windowSize={7}
        refreshControl={
          <RefreshControl refreshing={refreshing && items.length > 0} onRefresh={() => void loadArchive()} />
        }
        ListHeaderComponent={
          error ? <Text style={{ color: theme.danger, fontSize: 12.5 }}>{error}</Text> : undefined
        }
        ListEmptyComponent={
          refreshing ? (
            <CardListSkeleton count={5} variant="arsip" />
          ) : (
            <Text style={[styles.empty, { color: theme.textMuted }]}>
              Tidak ada dokumen arsip yang sesuai pencarian atau filter.
            </Text>
          )
        }
        renderItem={({ item: doc }) => (
          <TouchableOpacity
            activeOpacity={0.78}
            onPress={() => {
              setRequestNote('')
              setSelectedDoc(doc)
            }}
            style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}
          >
            <View style={styles.rowBetween}>
              <Text style={[styles.docTitle, { color: theme.text }]} numberOfLines={2}>
                {doc.title}
              </Text>
              <View style={[styles.badge, { backgroundColor: theme.surfaceAlt }]}>
                <Text style={[styles.badgeText, { color: theme.textMuted }]}>{doc.docType}</Text>
              </View>
            </View>
            <View style={styles.rowBetween}>
              <Text style={[styles.meta, { color: theme.textMuted }]}>
                @{doc.authorUsername} · {formatBytes(doc.fileSize)}
              </Text>
              <View
                style={[
                  styles.statusPill,
                  { backgroundColor: doc.canDownload ? theme.successSoft : theme.warningSoft },
                ]}
              >
                <Text
                  style={[
                    styles.statusText,
                    { color: doc.canDownload ? theme.success : theme.warning },
                  ]}
                >
                  {doc.canDownload
                    ? 'Akses Penuh'
                    : doc.myRequest?.status === 'pending'
                      ? 'Menunggu Persetujuan'
                      : 'Perlu Izin Akses'}
                </Text>
              </View>
            </View>
          </TouchableOpacity>
        )}
      />

      <Modal
        visible={Boolean(selectedDoc)}
        transparent
        animationType="slide"
        onRequestClose={closeDocModal}
      >
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <Pressable style={styles.backdrop} onPress={closeDocModal}>
            <Pressable
              onPress={() => {}}
              style={[styles.sheet, { backgroundColor: theme.card, borderColor: theme.border }]}
            >
            {selectedDoc && (
              <>
                <Text style={[styles.sheetMeta, { color: theme.textMuted }]}>
                  {selectedDoc.docType} · {(selectedDoc.companyCode || activeCompanyId || '-').toUpperCase()} ·{' '}
                  {formatBytes(selectedDoc.fileSize)}
                </Text>
                <Text style={[styles.sheetTitle, { color: theme.text }]}>{selectedDoc.title}</Text>
                  <Text style={[styles.sheetMeta, { color: theme.textMuted }]}>
                    Pembuat: @{selectedDoc.authorUsername} · Diperbarui {formatDateTimeShort(selectedDoc.updatedAt)}
                  </Text>

                  <View style={styles.actionRow}>
                    <TouchableOpacity
                      disabled={busyAction !== null}
                      onPress={() => void handlePreviewPdf(selectedDoc)}
                      style={[
                        styles.primaryBtn,
                        { backgroundColor: theme.primary, opacity: busyAction === 'preview' ? 0.7 : 1 },
                      ]}
                    >
                      <Text style={[styles.primaryBtnText, { color: theme.primaryText }]}>
                        {busyAction === 'preview' ? 'Menyiapkan PDF...' : 'Pratinjau PDF'}
                      </Text>
                    </TouchableOpacity>

                    {selectedDoc.canDownload && (
                      <TouchableOpacity
                        disabled={busyAction !== null}
                        onPress={() => void handleDownloadDocx(selectedDoc)}
                        style={[
                          styles.outlineBtn,
                          { borderColor: theme.border, opacity: busyAction === 'download' ? 0.7 : 1 },
                        ]}
                      >
                        <Text style={[styles.outlineBtnText, { color: theme.text }]}>
                          {busyAction === 'download' ? 'Mengunduh...' : 'Unduh / Bagikan'}
                        </Text>
                      </TouchableOpacity>
                    )}
                  </View>

                  {!selectedDoc.canDownload && selectedDoc.myRequest?.status !== 'pending' && (
                    <View style={styles.reqBox}>
                      <TextInput
                        value={requestNote}
                        onChangeText={setRequestNote}
                        placeholder="Catatan permintaan akses (opsional)"
                        placeholderTextColor={theme.textMuted}
                        style={[
                          styles.searchInput,
                          { color: theme.text, backgroundColor: theme.background, borderColor: theme.border },
                        ]}
                      />
                      <TouchableOpacity
                        disabled={busyAction !== null}
                        onPress={() => void handleRequestAccess(selectedDoc)}
                        style={[
                          styles.outlineBtn,
                          { borderColor: theme.primary, opacity: busyAction === 'request' ? 0.7 : 1 },
                        ]}
                      >
                        <Text style={[styles.outlineBtnText, { color: theme.primary }]}>
                          {busyAction === 'request' ? 'Mengirim...' : 'Ajukan Akses Unduh'}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  )}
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
  topControls: { paddingHorizontal: 18, paddingTop: 12, paddingBottom: 8, gap: 9 },
  searchInput: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13.5,
  },
  chips: { gap: 6, paddingBottom: 2 },
  chip: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 6, paddingHorizontal: 10, paddingVertical: 5 },
  chipText: { fontSize: 11.5, fontWeight: '600' },
  listContent: { paddingHorizontal: 18, paddingTop: 4, paddingBottom: 24, gap: 10 },
  empty: { textAlign: 'center', marginTop: 32, fontSize: 13 },
  card: {
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 14,
    gap: 8,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  docTitle: { flex: 1, fontSize: 13.5, fontWeight: '600', letterSpacing: -0.1 },
  badge: { paddingHorizontal: 7, paddingVertical: 2.5, borderRadius: 5 },
  badgeText: { fontSize: 10.5, fontWeight: '600' },
  meta: { fontSize: 11.5, opacity: 0.85 },
  statusPill: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 5 },
  statusText: { fontSize: 11, fontWeight: '600' },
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
  sheetMeta: { fontSize: 12 },
  sheetTitle: { fontSize: 15.5, fontWeight: '600' },
  actionRow: { flexDirection: 'row', gap: 10, marginTop: 6 },
  primaryBtn: { flex: 1, borderRadius: 8, paddingVertical: 11, alignItems: 'center' },
  primaryBtnText: { fontSize: 13, fontWeight: '700' },
  outlineBtn: { flex: 1, borderWidth: StyleSheet.hairlineWidth, borderRadius: 8, paddingVertical: 11, alignItems: 'center' },
  outlineBtnText: { fontSize: 13, fontWeight: '600' },
  reqBox: { gap: 8, marginTop: 6 },
})
