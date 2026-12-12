// Pure cache-path, extension-safe filename, & tenant-scope helpers (zero native runtime deps; unit-testable in Node).

export const DOC_CACHE_ROOT_DIR = 'sidandi-docs'

export const MIME_BY_EXT = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  doc: 'application/msword',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  xls: 'application/vnd.ms-excel',
} as const

export function sanitizeFileName(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 100) || 'dokumen'
}

/**
 * Sanitizes stem + extension to at most `maxLen` chars while NEVER slicing off `.${ext}`.
 */
export function sanitizeFileNameWithExt(stem: string, ext: string, maxLen = 100): string {
  const cleanExt = ext.replace(/^\.+/, '').replace(/[^a-zA-Z0-9]/g, '').toLowerCase() || 'bin'
  const cleanStemRaw = stem.replace(/[^a-zA-Z0-9._-]/g, '_') || 'dokumen'
  const maxStemLen = Math.max(8, maxLen - cleanExt.length - 1)
  const suffix = `.${cleanExt}`
  const strippedStem = cleanStemRaw.toLowerCase().endsWith(suffix)
    ? cleanStemRaw.slice(0, -suffix.length)
    : cleanStemRaw
  const truncatedStem = strippedStem.slice(0, maxStemLen) || 'dokumen'
  return `${truncatedStem}${suffix}`
}

export function sanitizeTenantSegment(companyId?: string | null): string {
  const clean = String(companyId || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '_')
  return clean || 'default'
}

export function buildTenantCacheRelativePath(
  companyId: string | null | undefined,
  fileName: string
): string {
  const m = /^(.+?)\.([a-zA-Z0-9]+)$/.exec(fileName)
  const safeName = m ? sanitizeFileNameWithExt(m[1]!, m[2]!) : sanitizeFileName(fileName)
  return `${DOC_CACHE_ROOT_DIR}/${sanitizeTenantSegment(companyId)}/${safeName}`
}

export function filterDocsForActiveCompany<T extends { companyId?: string }>(
  docs: ReadonlyArray<T>,
  activeCompanyId?: string | null
): T[] {
  const cleanActive = activeCompanyId ? String(activeCompanyId).trim().toLowerCase() : ''
  if (!cleanActive) return [...docs]
  return docs.filter((d) => {
    const docCid = String(d.companyId || '').trim().toLowerCase()
    return !docCid || docCid === cleanActive || docCid === 'shared'
  })
}

export interface DownloadFileMeta {
  readonly fileName: string
  readonly extension: string
  readonly mimeType: string
}

/**
 * Resolves exact extension & MIME type from server `Content-Type` header and original `fileName`,
 * fixing the bug where `.pdf` archives were saved as `*.pdf.docx` with Word MIME type.
 */
export function resolveDownloadFileMeta(
  rawFileName: string,
  contentType?: string | null
): DownloadFileMeta {
  const safeBase = sanitizeFileName(rawFileName)
  const ct = String(contentType || '').split(';')[0]!.trim().toLowerCase()
  const lowerName = safeBase.toLowerCase()

  let extension: keyof typeof MIME_BY_EXT | null = null

  if (ct === 'application/pdf') {
    extension = 'pdf'
  } else if (ct === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet') {
    extension = 'xlsx'
  } else if (ct === 'application/vnd.ms-excel') {
    extension = 'xls'
  } else if (ct === 'application/msword') {
    extension = 'doc'
  } else if (ct === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
    extension = 'docx'
  }

  if (!extension) {
    if (lowerName.endsWith('.pdf')) extension = 'pdf'
    else if (lowerName.endsWith('.xlsx')) extension = 'xlsx'
    else if (lowerName.endsWith('.xls')) extension = 'xls'
    else if (lowerName.endsWith('.doc')) extension = 'doc'
    else extension = 'docx'
  }

  const fileName = lowerName.endsWith(`.${extension}`)
    ? safeBase
    : `${safeBase.replace(/\.(pdf|docx?|xlsx?)$/i, '')}.${extension}`

  return {
    fileName,
    extension,
    mimeType: MIME_BY_EXT[extension],
  }
}
