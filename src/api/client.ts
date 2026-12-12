// HTTP Client terpusat untuk SiDANDI Mobile.
// Menangani Authorization: Bearer, X-Company-Id, timeout, error code/Retry-After, ETag/304, & global health/auth hooks.

import type { CompanyId } from './types.ts'

export class ApiError extends Error {
  readonly status: number
  readonly code?: string
  readonly body?: unknown
  readonly retryAfterSec?: number

  constructor(
    message: string,
    status: number,
    body?: unknown,
    code?: string,
    retryAfterSec?: number
  ) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.body = body
    this.code = code
    this.retryAfterSec = retryAfterSec
  }
}

export function extractErrorCode(body: unknown): string | undefined {
  if (!body || typeof body !== 'object') return undefined
  const raw = (body as { code?: unknown }).code
  if (typeof raw !== 'string') return undefined
  const clean = raw.trim()
  return clean ? clean : undefined
}

export function parseRetryAfterSec(res: Response, body?: unknown): number | undefined {
  const headerVal = res.headers?.get?.('retry-after')?.trim()
  if (headerVal) {
    if (/^\d+$/.test(headerVal)) {
      const secs = Number(headerVal)
      if (Number.isFinite(secs) && secs >= 0) return secs
    } else {
      const targetMs = Date.parse(headerVal)
      if (Number.isFinite(targetMs)) {
        const diffSec = Math.ceil((targetMs - Date.now()) / 1000)
        return Math.max(0, diffSec)
      }
    }
  }
  if (body && typeof body === 'object' && 'retryAfterSec' in body) {
    const rawBody = Number((body as { retryAfterSec?: unknown }).retryAfterSec)
    if (Number.isFinite(rawBody) && rawBody >= 0) return Math.ceil(rawBody)
  }
  return undefined
}

export interface ApiClientConfig {
  baseUrl: string
  getToken: () => string | null | Promise<string | null>
  getCompanyId?: () => CompanyId | null | Promise<CompanyId | null>
  onSessionExpired?: () => void | Promise<void>
  onTwoFaSetupRequired?: () => void | Promise<void>
  onNetworkError?: () => void
  onServiceUnavailable?: (message?: string) => void
  onRequestSuccess?: () => void
  timeoutMs?: number
  fetchImpl?: typeof fetch
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  body?: unknown
  headers?: Record<string, string>
  companyId?: CompanyId
  omitCompanyHeader?: boolean
  etag?: string
  skipAuth?: boolean
  timeoutMs?: number
  signal?: AbortSignal
}

export interface BinaryDownloadResult {
  buffer: ArrayBuffer
  contentType: string
  etag: string | null
  notModified: boolean
}

export class SiDandiApiClient {
  private readonly baseUrl: string
  private readonly getToken: ApiClientConfig['getToken']
  private readonly getCompanyId?: ApiClientConfig['getCompanyId']
  private readonly onSessionExpired?: ApiClientConfig['onSessionExpired']
  private readonly onTwoFaSetupRequired?: ApiClientConfig['onTwoFaSetupRequired']
  private readonly onNetworkError?: ApiClientConfig['onNetworkError']
  private readonly onServiceUnavailable?: ApiClientConfig['onServiceUnavailable']
  private readonly onRequestSuccess?: ApiClientConfig['onRequestSuccess']
  private readonly defaultTimeoutMs: number
  private readonly fetchImpl: typeof fetch

  constructor(config: ApiClientConfig) {
    this.baseUrl = config.baseUrl.trim().replace(/\/+$/, '')
    this.getToken = config.getToken
    this.getCompanyId = config.getCompanyId
    this.onSessionExpired = config.onSessionExpired
    this.onTwoFaSetupRequired = config.onTwoFaSetupRequired
    this.onNetworkError = config.onNetworkError
    this.onServiceUnavailable = config.onServiceUnavailable
    this.onRequestSuccess = config.onRequestSuccess
    this.defaultTimeoutMs = config.timeoutMs ?? 20_000
    this.fetchImpl = config.fetchImpl ?? ((input, init) => globalThis.fetch(input, init))
  }

  private async buildHeaders(
    opts: RequestOptions,
    isJsonBody: boolean
  ): Promise<Record<string, string>> {
    const headers: Record<string, string> = { ...(opts.headers ?? {}) }
    if (isJsonBody && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json'
    }
    if (!opts.skipAuth) {
      const token = await this.getToken()
      if (token && !headers['Authorization']) {
        headers['Authorization'] = `Bearer ${token}`
      }
    }
    if (!opts.omitCompanyHeader) {
      const companyId = opts.companyId ?? (this.getCompanyId ? await this.getCompanyId() : null)
      const cleanCid = companyId ? String(companyId).trim().toLowerCase() : ''
      if (cleanCid && !headers['X-Company-Id']) {
        headers['X-Company-Id'] = cleanCid
      }
    }
    if (opts.etag && !headers['If-None-Match']) {
      headers['If-None-Match'] = opts.etag
    }
    return headers
  }

  async buildRequestDescriptor(
    path: string,
    opts: RequestOptions = {}
  ): Promise<{ url: string; headers: Record<string, string> }> {
    const cleanPath = path.startsWith('/') ? path : `/${path}`
    const url = `${this.baseUrl}${cleanPath}`
    const headers = await this.buildHeaders(opts, false)
    return { url, headers }
  }

  private async execute(path: string, opts: RequestOptions = {}): Promise<Response> {
    const cleanPath = path.startsWith('/') ? path : `/${path}`
    const url = `${this.baseUrl}${cleanPath}`
    const isJsonBody =
      opts.body !== undefined && !(opts.body instanceof Uint8Array) && typeof opts.body !== 'string'
    const headers = await this.buildHeaders(opts, isJsonBody)

    const controller = new AbortController()
    const timeoutMs = opts.timeoutMs ?? this.defaultTimeoutMs
    const timer = setTimeout(() => controller.abort(), timeoutMs)

    const onParentAbort = () => controller.abort()
    opts.signal?.addEventListener('abort', onParentAbort, { once: true })

    try {
      const res = await this.fetchImpl(url, {
        method: opts.method ?? 'GET',
        headers,
        body:
          opts.body === undefined
            ? undefined
            : isJsonBody
              ? JSON.stringify(opts.body)
              : (opts.body as BodyInit),
        signal: controller.signal,
      })

      const isAuthEndpoint =
        cleanPath.startsWith('/api/auth/login') || cleanPath.startsWith('/api/auth/logout')
      const isTwoFaEndpoint = cleanPath.startsWith('/api/profile/2fa/')

      if (res.status === 401 && !opts.skipAuth && !isAuthEndpoint) {
        await this.onSessionExpired?.()
      } else if (res.status === 403 && !opts.skipAuth && !isAuthEndpoint && !isTwoFaEndpoint) {
        const cloned = await res
          .clone()
          .json()
          .catch(() => null)
        if (extractErrorCode(cloned) === 'TWO_FA_SETUP_REQUIRED') {
          await this.onTwoFaSetupRequired?.()
        }
      } else if (res.status === 503) {
        const cloned = await res
          .clone()
          .json()
          .catch(() => null)
        const msg =
          cloned && typeof cloned === 'object' && 'error' in cloned && typeof cloned.error === 'string'
            ? cloned.error
            : undefined
        this.onServiceUnavailable?.(msg)
      } else if (res.ok || res.status === 304) {
        this.onRequestSuccess?.()
      }

      return res
    } catch (err) {
      if (controller.signal.aborted) {
        throw new ApiError('Permintaan melebihi batas waktu atau dibatalkan.', 408, err, 'TIMEOUT')
      }
      this.onNetworkError?.()
      throw new ApiError(
        err instanceof Error ? err.message : 'Gagal terhubung ke server SiDANDI.',
        0,
        err,
        'NETWORK_ERROR'
      )
    } finally {
      clearTimeout(timer)
      opts.signal?.removeEventListener('abort', onParentAbort)
    }
  }

  async requestJson<T>(path: string, opts: RequestOptions = {}): Promise<T> {
    const res = await this.execute(path, opts)
    const data = await res.json().catch(() => null)
    if (!res.ok) {
      const code = extractErrorCode(data)
      const retryAfterSec = parseRetryAfterSec(res, data)
      const message =
        (data && typeof data === 'object' && 'error' in data && typeof data.error === 'string'
          ? data.error
          : null) || `Permintaan gagal (HTTP ${res.status}).`
      throw new ApiError(message, res.status, data, code, retryAfterSec)
    }
    return data as T
  }

  async requestBinary(path: string, opts: RequestOptions = {}): Promise<BinaryDownloadResult> {
    const res = await this.execute(path, opts)
    if (res.status === 304) {
      return {
        buffer: new ArrayBuffer(0),
        contentType: res.headers.get('content-type') || 'application/octet-stream',
        etag: res.headers.get('etag') || opts.etag || null,
        notModified: true,
      }
    }
    if (!res.ok) {
      const data = await res.json().catch(() => null)
      const code = extractErrorCode(data)
      const retryAfterSec = parseRetryAfterSec(res, data)
      const message =
        (data && typeof data === 'object' && 'error' in data && typeof data.error === 'string'
          ? data.error
          : null) || `Gagal mengunduh berkas (HTTP ${res.status}).`
      throw new ApiError(message, res.status, data, code, retryAfterSec)
    }
    return {
      buffer: await res.arrayBuffer(),
      contentType: res.headers.get('content-type') || 'application/octet-stream',
      etag: res.headers.get('etag') || null,
      notModified: false,
    }
  }
}
