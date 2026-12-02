// Helper menyimpan PDF/DOCX ke cache lokal perangkat & membuka/membagikannya via native Share Sheet.
import { File, Paths } from 'expo-file-system'
import * as Sharing from 'expo-sharing'

function sanitizeFileName(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 100) || 'dokumen'
}

export async function shareCachedFileIfExists(params: {
  cacheKey: string
  extension: string
  mimeType: string
  dialogTitle: string
}): Promise<string | null> {
  const safeName = `${sanitizeFileName(params.cacheKey)}.${params.extension.replace(/^\./, '')}`
  const file = new File(Paths.cache, safeName)
  if (!file.exists) return null

  const canShare = await Sharing.isAvailableAsync()
  if (canShare) {
    await Sharing.shareAsync(file.uri, {
      mimeType: params.mimeType,
      dialogTitle: params.dialogTitle,
    })
  }
  return file.uri
}

export async function saveAndShareBinaryFile(params: {
  buffer: ArrayBuffer
  fileName: string
  mimeType: string
  dialogTitle: string
}): Promise<string> {
  const safeName = sanitizeFileName(params.fileName)
  const file = new File(Paths.cache, safeName)
  file.write(new Uint8Array(params.buffer))

  const canShare = await Sharing.isAvailableAsync()
  if (canShare) {
    await Sharing.shareAsync(file.uri, {
      mimeType: params.mimeType,
      dialogTitle: params.dialogTitle,
    })
  }
  return file.uri
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 KB'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

export function formatDateTimeShort(raw?: string | number | null): string {
  if (raw === null || raw === undefined || raw === '') return '-'
  const d = new Date(raw)
  if (Number.isNaN(d.getTime())) return String(raw)
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d)
}
