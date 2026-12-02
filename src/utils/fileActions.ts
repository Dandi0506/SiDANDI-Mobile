// Helper menyimpan PDF/DOCX ke cache lokal perangkat & membuka/membagikannya via native Share Sheet.
import * as FileSystem from 'expo-file-system'
import * as Sharing from 'expo-sharing'

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer)
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
  let out = ''
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i] ?? 0
    const b1 = bytes[i + 1] ?? 0
    const b2 = bytes[i + 2] ?? 0
    const triplet = (b0 << 16) | (b1 << 8) | b2
    out += chars[(triplet >> 18) & 63]
    out += chars[(triplet >> 12) & 63]
    out += i + 1 < bytes.length ? chars[(triplet >> 6) & 63] : '='
    out += i + 2 < bytes.length ? chars[triplet & 63] : '='
  }
  return out
}

function sanitizeFileName(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 100) || 'dokumen'
}

export async function shareCachedFileIfExists(params: {
  cacheKey: string
  extension: string
  mimeType: string
  dialogTitle: string
}): Promise<string | null> {
  const dir = FileSystem.cacheDirectory
  if (!dir) return null
  const safeName = `${sanitizeFileName(params.cacheKey)}.${params.extension.replace(/^\./, '')}`
  const targetUri = `${dir}${safeName}`
  const info = await FileSystem.getInfoAsync(targetUri)
  if (!info.exists) return null

  const canShare = await Sharing.isAvailableAsync()
  if (canShare) {
    await Sharing.shareAsync(targetUri, {
      mimeType: params.mimeType,
      dialogTitle: params.dialogTitle,
    })
  }
  return targetUri
}

export async function saveAndShareBinaryFile(params: {
  buffer: ArrayBuffer
  fileName: string
  mimeType: string
  dialogTitle: string
}): Promise<string> {
  const dir = FileSystem.cacheDirectory
  if (!dir) {
    throw new Error('Direktori cache perangkat tidak tersedia.')
  }
  const safeName = sanitizeFileName(params.fileName)
  const targetUri = `${dir}${safeName}`
  const base64 = arrayBufferToBase64(params.buffer)
  await FileSystem.writeAsStringAsync(targetUri, base64, {
    encoding: FileSystem.EncodingType.Base64,
  })

  const canShare = await Sharing.isAvailableAsync()
  if (canShare) {
    await Sharing.shareAsync(targetUri, {
      mimeType: params.mimeType,
      dialogTitle: params.dialogTitle,
    })
  }
  return targetUri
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
