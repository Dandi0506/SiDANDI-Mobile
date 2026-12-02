import React, { useCallback, useEffect, useRef, useState } from 'react'
import {
  ActivityIndicator,
  Alert,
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
import type { ArchiveDocumentItem } from '../index.ts'
import {
  formatBytes,
  formatDateTimeShort,
  saveAndShareBinaryFile,
  shareCachedFileIfExists,
} from '../utils/fileActions.ts'

const DOC_FILTERS = ['Semua', 'Referensi', 'CV', 'PQ', 'Invoice', 'Umum', 'Milik Saya'] as const

export function ArsipScreen() {
  const { theme, sdk, activeCompanyId } = useApp()

  const [items, setItems] = useState<ArchiveDocumentItem[]>([])
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<string>('Semua')
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')

  const [selectedDoc, setSelectedDoc] = useState<ArchiveDocumentItem | null>(null)
  const [requestNote, setRequestNote] = useState('')
  const [busyAction, setBusyAction] = useState<'preview' | 'download' | 'request' | null>(null)
  const reqIdRef = useRef(0)

  const closeDocModal = useCallback(() => {
    setSelectedDoc(null)
    setRequestNote('')
  }, [])

  const loadArchive = useCallback(async () => {
    const reqId = ++reqIdRef.current
    setRefreshing(true)
    setError('')
    try {
      const list = await sdk.archive.list({
        q: query,
        docType: filter === 'Milik Saya' ? 'Semua' : filter,
        mineOnly: filter === 'Milik Saya',
        companyId: activeCompanyId,
      })
      if (reqId === reqIdRef.current) {
        setItems(list)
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

  async function handlePreviewPdf(doc: ArchiveDocumentItem) {
    setBusyAction('preview')
    try {
      const cacheKey = `preview_${doc.id}_${doc.updatedAt}`
      const dialogTitle = `Pratinjau PDF — ${doc.title}`
      const cached = await shareCachedFileIfExists({
        cacheKey,
        extension: 'pdf',
        mimeType: 'application/pdf',
        dialogTitle,
      })
      if (cached) return

      const res = await sdk.archive.getPreviewPdf(doc.id)
      await saveAndShareBinaryFile({
        buffer: res.buffer,
        fileName: `${cacheKey}.pdf`,
        mimeType: 'application/pdf',
        dialogTitle,
      })
    } catch (err) {
      Alert.alert('Gagal Pratinjau PDF', err instanceof Error ? err.message : 'Terjadi kesalahan.')
    } finally {
      setBusyAction(null)
    }
  }

  async function handleDownloadDocx(doc: ArchiveDocumentItem) {
    setBusyAction('download')
    try {
      const res = await sdk.archive.downloadDocx(doc.id)
      const fileName = doc.fileName.endsWith('.docx') ? doc.fileName : `${doc.fileName}.docx`
      await saveAndShareBinaryFile({
        buffer: res.buffer,
        fileName,
        mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        dialogTitle: `Unduh / Bagikan — ${doc.title}`,
      })
    } catch (err) {
      Alert.alert('Gagal Unduh Dokumen', err instanceof Error ? err.message : 'Terjadi kesalahan.')
    } finally {
      setBusyAction(null)
    }
  }

  async function handleRequestAccess(doc: ArchiveDocumentItem) {
    setBusyAction('request')
    try {
      await sdk.archive.requestAccess(doc.id, requestNote)
      setRequestNote('')
      setSelectedDoc(null)
      Alert.alert('Berhasil', 'Permintaan akses dokumen telah dikirim ke Author.')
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
      </View>

      <ScrollView
        contentContainerStyle={styles.listContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void loadArchive()} />}
      >
        {error ? <Text style={{ color: theme.danger, fontSize: 12.5 }}>{error}</Text> : null}
        {items.length === 0 && !refreshing ? (
          <Text style={[styles.empty, { color: theme.textMuted }]}>
            Tidak ada dokumen arsip yang sesuai filter.
          </Text>
        ) : (
          items.map((doc) => (
            <TouchableOpacity
              key={doc.id}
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
                <View style={[styles.badge, { backgroundColor: theme.badgeBg }]}>
                  <Text style={[styles.badgeText, { color: theme.textMuted }]}>{doc.docType}</Text>
                </View>
              </View>
              <View style={styles.rowBetween}>
                <Text style={[styles.meta, { color: theme.textMuted }]}>
                  @{doc.authorUsername} · {formatBytes(doc.fileSize)}
                </Text>
                <Text
                  style={[
                    styles.statusText,
                    { color: doc.canDownload ? theme.success : theme.warning },
                  ]}
                >
                  {doc.canDownload
                    ? 'Akses Penuh'
                    : doc.myRequest?.status === 'pending'
                      ? 'Menunggu ACC'
                      : 'Perlu Request'}
                </Text>
              </View>
            </TouchableOpacity>
          ))
        )}
      </ScrollView>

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
                  {selectedDoc.docType} · {(selectedDoc.companyCode || activeCompanyId).toUpperCase()} ·{' '}
                  {formatBytes(selectedDoc.fileSize)}
                </Text>
                <Text style={[styles.sheetTitle, { color: theme.text }]}>{selectedDoc.title}</Text>
                <Text style={[styles.sheetMeta, { color: theme.textMuted }]}>
                  Author: @{selectedDoc.authorUsername} · Diperbarui {formatDateTimeShort(selectedDoc.updatedAt)}
                </Text>

                <View style={styles.actionRow}>
                  <TouchableOpacity
                    disabled={busyAction !== null}
                    onPress={() => void handlePreviewPdf(selectedDoc)}
                    style={[styles.primaryBtn, { backgroundColor: theme.primary }]}
                  >
                    {busyAction === 'preview' ? (
                      <ActivityIndicator color={theme.primaryText} />
                    ) : (
                      <Text style={[styles.primaryBtnText, { color: theme.primaryText }]}>
                        Preview PDF
                      </Text>
                    )}
                  </TouchableOpacity>

                  {selectedDoc.canDownload && (
                    <TouchableOpacity
                      disabled={busyAction !== null}
                      onPress={() => void handleDownloadDocx(selectedDoc)}
                      style={[styles.outlineBtn, { borderColor: theme.border }]}
                    >
                      {busyAction === 'download' ? (
                        <ActivityIndicator color={theme.text} />
                      ) : (
                        <Text style={[styles.outlineBtnText, { color: theme.text }]}>
                          Unduh / Share
                        </Text>
                      )}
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
                      style={[styles.outlineBtn, { borderColor: theme.primary }]}
                    >
                      {busyAction === 'request' ? (
                        <ActivityIndicator color={theme.primary} />
                      ) : (
                        <Text style={[styles.outlineBtnText, { color: theme.primary }]}>
                          Ajukan Akses Unduh
                        </Text>
                      )}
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
  topControls: { paddingHorizontal: 16, paddingTop: 12, gap: 10 },
  searchInput: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 9, fontSize: 13.5 },
  chips: { gap: 8, paddingBottom: 4 },
  chip: { borderWidth: 1, borderRadius: 18, paddingHorizontal: 12, paddingVertical: 6 },
  chipText: { fontSize: 12, fontWeight: '600' },
  listContent: { padding: 16, gap: 10 },
  empty: { textAlign: 'center', marginTop: 28, fontSize: 13 },
  card: { padding: 14, borderRadius: 12, borderWidth: 1, gap: 8 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  docTitle: { flex: 1, fontSize: 13.5, fontWeight: '600' },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  badgeText: { fontSize: 11, fontWeight: '600' },
  meta: { fontSize: 12 },
  statusText: { fontSize: 12, fontWeight: '600' },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: 18, borderTopRightRadius: 18, borderTopWidth: 1, padding: 18, gap: 10 },
  sheetMeta: { fontSize: 12 },
  sheetTitle: { fontSize: 16, fontWeight: '700' },
  actionRow: { flexDirection: 'row', gap: 10, marginTop: 6 },
  primaryBtn: { flex: 1, borderRadius: 10, paddingVertical: 11, alignItems: 'center' },
  primaryBtnText: { fontSize: 13.5, fontWeight: '700' },
  outlineBtn: { flex: 1, borderWidth: 1, borderRadius: 10, paddingVertical: 11, alignItems: 'center' },
  outlineBtnText: { fontSize: 13.5, fontWeight: '600' },
  reqBox: { gap: 8, marginTop: 6 },
})
