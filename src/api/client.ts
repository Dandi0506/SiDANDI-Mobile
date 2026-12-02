// HTTP Client terpusat untuk SiDANDI Mobile.
// Menangani Authorization: Bearer, X-Company-Id, timeout, error parsing, & callback 401 session-expired.

import type { CompanyId } from './types.ts'

export class ApiError extends Error {
  readonly status: number
  readonly code?: string
  readonly body?: unknown

  constructor(message: string, status: number, body?: unknown, code?: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.body = body
    this.code = code
  }
}

export interface ApiClientConfig {
  baseUrl: string
  getToken: () => string | null | Promise<string | null>
  getCompanyId?: () => CompanyId | null | Promise<CompanyId | null>
  onSessionExpired?: () => void | Promise<void>
  timeoutMs?: number
  fetchImpl?: typeof fetch
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  body?: unknown
  headers?: Record<string, string>
  companyId?: CompanyId
  skipAuth?: boolean
  timeoutMs?: number
  signal?: AbortSignal
}

export class SiDandiApiClient {
  private readonly baseUrl: string
  private readonly getToken: ApiClientConfig['getToken']
  private readonly getCompanyId?: ApiClientConfig['getCompanyId']
  private readonly onSessionExpired?: ApiClientConfig['onSessionExpired']
  private readonly defaultTimeoutMs: number
  private readonly fetchImpl: typeof fetch

  constructor(config: ApiClientConfig) {
    this.baseUrl = config.baseUrl.trim().replace(/\/+$/, '')
    this.getToken = config.getToken
    this.getCompanyId = config.getCompanyId
    this.onSessionExpired = config.onSessionExpired
    this.defaultTimeoutMs = config.timeoutMs ?? 20_000
    this.fetchImpl = config.fetchImpl ?? ((input, init) => globalThis.fetch(input, init))
  }

  private async buildHeaders(opts: RequestOptions, isJsonBody: boolean): Promise<Record<string, string>> {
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
    const companyId = opts.companyId ?? (this.getCompanyId ? await this.getCompanyId() : null)
    if (companyId && !headers['X-Company-Id']) {
      headers['X-Company-Id'] = String(companyId).trim().toLowerCase()
    }
    return headers
  }

  private async execute(path: string, opts: RequestOptions = {}): Promise<Response> {
    const cleanPath = path.startsWith('/') ? path : `/${path}`
    const url = `${this.baseUrl}${cleanPath}`
    const isJsonBody = opts.body !== undefined && !(opts.body instanceof Uint8Array) && typeof opts.body !== 'string'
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

      const isAuthEndpoint = cleanPath.startsWith('/api/auth/login') || cleanPath.startsWith('/api/auth/logout')
      if (res.status === 401 && !opts.skipAuth && !isAuthEndpoint) {
        await this.onSessionExpired?.()
      }

      return res
    } catch (err) {
      if (controller.signal.aborted) {
        throw new ApiError('Permintaan melebihi batas waktu atau dibatalkan.', 408, err, 'TIMEOUT')
      }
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
      const message =
        (data && typeof data === 'object' && 'error' in data && typeof data.error === 'string'
          ? data.error
          : null) || `Permintaan gagal (HTTP ${res.status}).`
      throw new ApiError(message, res.status, data)
    }
    return data as T
  }

  async requestBinary(path: string, opts: RequestOptions = {}): Promise<{ buffer: ArrayBuffer; contentType: string }> {
    const res = await this.execute(path, opts)
    if (!res.ok) {
      const data = await res.json().catch(() => null)
      const message =
        (data && typeof data === 'object' && 'error' in data && typeof data.error === 'string'
          ? data.error
          : null) || `Gagal mengunduh berkas (HTTP ${res.status}).`
      throw new ApiError(message, res.status, data)
    }
    return {
      buffer: await res.arrayBuffer(),
      contentType: res.headers.get('content-type') || 'application/octet-stream',
    }
  }
}
