// Helper menyimpan PDF/DOCX/XLSX ke cache per-tenant & membuka/membagikannya secara streaming via Share Sheet.
import { Directory, File, Paths } from 'expo-file-system'
import * as Sharing from 'expo-sharing'
import {
  DOC_CACHE_ROOT_DIR,
  buildTenantCacheRelativePath,
  filterDocsForActiveCompany,
  resolveDownloadFileMeta,
  sanitizeFileName,
  sanitizeFileNameWithExt,
  sanitizeTenantSegment,
} from './documentCacheHelpers.ts'

export {
  DOC_CACHE_ROOT_DIR,
  buildTenantCacheRelativePath,
  filterDocsForActiveCompany,
  resolveDownloadFileMeta,
  sanitizeFileName,
  sanitizeFileNameWithExt,
  sanitizeTenantSegment,
}
export type { DownloadFileMeta } from './documentCacheHelpers.ts'

function ensureTenantCacheDir(companyId?: string | null): Directory {
  const dir = new Directory(Paths.cache, DOC_CACHE_ROOT_DIR, sanitizeTenantSegment(companyId))
  if (!dir.exists) {
    dir.create({ intermediates: true, idempotent: true })
  }
  return dir
}

/**
 * Deletes cached documents recursively for a specific tenant or all tenants (on logout/401/server switch).
 */
export async function clearDocumentCache(companyId?: string | null): Promise<void> {
  try {
    const target = companyId
      ? new Directory(Paths.cache, DOC_CACHE_ROOT_DIR, sanitizeTenantSegment(companyId))
      : new Directory(Paths.cache, DOC_CACHE_ROOT_DIR)
    if (target.exists) {
      target.delete()
    }
  } catch {
    // Abaikan kegagalan hapus cache non-kritis agar proses logout tetap berjalan
  }
}

export async function shareCachedFileIfExists(params: {
  companyId?: string | null
  cacheKey: string
  extension: string
  mimeType: string
  dialogTitle: string
}): Promise<string | null> {
  const safeName = sanitizeFileNameWithExt(params.cacheKey, params.extension)
  const dir = ensureTenantCacheDir(params.companyId)
  const file = new File(dir, safeName)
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
  companyId?: string | null
  buffer: ArrayBuffer
  fileName: string
  mimeType: string
  dialogTitle: string
}): Promise<string> {
  const match = /^(.+?)\.([a-zA-Z0-9]+)$/.exec(params.fileName)
  const safeName = match
    ? sanitizeFileNameWithExt(match[1]!, match[2]!)
    : sanitizeFileName(params.fileName)
  const dir = ensureTenantCacheDir(params.companyId)
  const file = new File(dir, safeName)
  await file.write(new Uint8Array(params.buffer))

  const canShare = await Sharing.isAvailableAsync()
  if (canShare) {
    await Sharing.shareAsync(file.uri, {
      mimeType: params.mimeType,
      dialogTitle: params.dialogTitle,
    })
  }
  return file.uri
}

/**
 * Streams a document download straight to tenant-scoped cache storage via `File.downloadFileAsync`,
 * using identical extension-preserving filenames as `shareCachedFileIfExists`, atomic temp relocation,
 * and best-effort classification of native HTTP/network download failures.
 */
export async function streamDownloadAndShareFile(params: {
  url: string
  headers: Record<string, string>
  companyId?: string | null
  cacheKey: string
  extension: string
  mimeType: string
  dialogTitle: string
  signal?: AbortSignal
  onHttpError?: (status: number) => void | Promise<void>
  onNetworkError?: () => void
}): Promise<string> {
  const dir = ensureTenantCacheDir(params.companyId)
  const safeName = sanitizeFileNameWithExt(params.cacheKey, params.extension)
  const targetFile = new File(dir, safeName)
  const tempFile = new File(dir, sanitizeFileNameWithExt(`tmp_${Date.now()}_${safeName}`, params.extension))

  try {
    await File.downloadFileAsync(params.url, tempFile, {
      headers: params.headers,
      idempotent: true,
      signal: params.signal,
    })
    tempFile.moveSync(targetFile, { overwrite: true })
  } catch (err) {
    try {
      if (tempFile.exists) tempFile.delete()
    } catch {
      // Abaikan kegagalan pembersihan berkas parsial
    }
    if (!params.signal?.aborted) {
      const msg = err instanceof Error ? err.message : String(err || '')
      if (/\b401\b/.test(msg)) {
        await params.onHttpError?.(401)
      } else if (/\b403\b/.test(msg)) {
        await params.onHttpError?.(403)
      } else if (/\b503\b/.test(msg)) {
        await params.onHttpError?.(503)
      } else if (/network|resolve|connect|timed out|unable to download/i.test(msg)) {
        params.onNetworkError?.()
      }
    }
    throw err
  }

  const canShare = await Sharing.isAvailableAsync()
  if (canShare) {
    await Sharing.shareAsync(targetFile.uri, {
      mimeType: params.mimeType,
      dialogTitle: params.dialogTitle,
    })
  }
  return targetFile.uri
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
