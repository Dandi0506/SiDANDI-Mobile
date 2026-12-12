import type { SiDandiApiClient } from '../api/client.ts'
import type { ArchiveDocumentItem, CompanyId } from '../api/types.ts'

export interface ListArchiveParams {
  q?: string
  docType?: string
  mineOnly?: boolean
  companyId?: CompanyId
}

export interface UploadArchiveParams {
  title: string
  docType: string
  fileName: string
  contentBase64: string
  companyId?: CompanyId
}

export interface UpdateArchiveParams {
  id: string
  title: string
  docType: string
  fileName?: string
  contentBase64?: string
}

export interface ArchiveBinaryRequestOptions {
  companyId?: CompanyId
  etag?: string
  signal?: AbortSignal
}

export function createArchiveService(client: SiDandiApiClient) {
  return {
    async list(params: ListArchiveParams = {}): Promise<ArchiveDocumentItem[]> {
      const qs = new URLSearchParams()
      if (params.q?.trim()) qs.set('q', params.q.trim())
      if (params.docType && params.docType !== 'Semua') qs.set('docType', params.docType)
      if (params.mineOnly) qs.set('mine', '1')
      if (params.companyId) qs.set('scope', 'active')
      const suffix = qs.toString() ? `?${qs.toString()}` : ''

      const data = await client.requestJson<{ ok: boolean; items?: ArchiveDocumentItem[] }>(
        `/api/archive${suffix}`,
        {
          method: 'GET',
          ...(params.companyId ? { companyId: params.companyId } : {}),
        }
      )
      return Array.isArray(data.items) ? data.items : []
    },

    getPreviewDescriptor(
      id: string,
      opts: ArchiveBinaryRequestOptions = {}
    ): Promise<{ url: string; headers: Record<string, string> }> {
      return client.buildRequestDescriptor(`/api/archive/${encodeURIComponent(id)}/preview`, {
        method: 'GET',
        ...(opts.companyId ? { companyId: opts.companyId } : {}),
        ...(opts.etag ? { etag: opts.etag } : {}),
      })
    },

    getDownloadDescriptor(
      id: string,
      opts: ArchiveBinaryRequestOptions = {}
    ): Promise<{ url: string; headers: Record<string, string> }> {
      return client.buildRequestDescriptor(`/api/archive/${encodeURIComponent(id)}/download`, {
        method: 'GET',
        ...(opts.companyId ? { companyId: opts.companyId } : {}),
        ...(opts.etag ? { etag: opts.etag } : {}),
      })
    },

    getPreviewPdf(
      id: string,
      optsOrSignal?: ArchiveBinaryRequestOptions | AbortSignal
    ): Promise<{ buffer: ArrayBuffer; contentType: string; etag: string | null; notModified: boolean }> {
      const opts: ArchiveBinaryRequestOptions =
        optsOrSignal && 'aborted' in optsOrSignal ? { signal: optsOrSignal } : optsOrSignal ?? {}
      return client.requestBinary(`/api/archive/${encodeURIComponent(id)}/preview`, {
        method: 'GET',
        timeoutMs: 65_000,
        ...(opts.companyId ? { companyId: opts.companyId } : {}),
        ...(opts.etag ? { etag: opts.etag } : {}),
        signal: opts.signal,
      })
    },

    downloadDocx(
      id: string,
      optsOrSignal?: ArchiveBinaryRequestOptions | AbortSignal
    ): Promise<{ buffer: ArrayBuffer; contentType: string; etag: string | null; notModified: boolean }> {
      const opts: ArchiveBinaryRequestOptions =
        optsOrSignal && 'aborted' in optsOrSignal ? { signal: optsOrSignal } : optsOrSignal ?? {}
      return client.requestBinary(`/api/archive/${encodeURIComponent(id)}/download`, {
        method: 'GET',
        timeoutMs: 45_000,
        ...(opts.companyId ? { companyId: opts.companyId } : {}),
        ...(opts.etag ? { etag: opts.etag } : {}),
        signal: opts.signal,
      })
    },

    async upload(params: UploadArchiveParams): Promise<ArchiveDocumentItem | null> {
      const data = await client.requestJson<{ ok: boolean; item?: ArchiveDocumentItem }>('/api/archive', {
        method: 'POST',
        body: {
          title: params.title,
          docType: params.docType,
          fileName: params.fileName,
          contentBase64: params.contentBase64,
          ...(params.companyId ? { companyId: params.companyId } : {}),
        },
        ...(params.companyId ? { companyId: params.companyId } : {}),
      })
      return data.item ?? null
    },

    async update(params: UpdateArchiveParams): Promise<void> {
      await client.requestJson<{ ok: boolean }>(`/api/archive/${encodeURIComponent(params.id)}`, {
        method: 'PUT',
        body: {
          title: params.title,
          docType: params.docType,
          ...(params.fileName && params.contentBase64
            ? { fileName: params.fileName, contentBase64: params.contentBase64 }
            : {}),
        },
      })
    },

    async remove(id: string): Promise<void> {
      await client.requestJson<{ ok: boolean }>(`/api/archive/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      })
    },

    async requestAccess(id: string, note = '', companyId?: CompanyId): Promise<void> {
      await client.requestJson<{ ok: boolean }>(`/api/archive/${encodeURIComponent(id)}/request`, {
        method: 'POST',
        body: { note: note.trim() },
        ...(companyId ? { companyId } : {}),
      })
    },

    async resolveAccessRequest(requestId: string, status: 'approved' | 'rejected'): Promise<void> {
      await client.requestJson<{ ok: boolean }>(
        `/api/archive/requests/${encodeURIComponent(requestId)}`,
        {
          method: 'PATCH',
          body: { status },
        }
      )
    },
  }
}
