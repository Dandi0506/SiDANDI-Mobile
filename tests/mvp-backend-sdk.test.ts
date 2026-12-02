import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { ApiError, createSiDandiMobileSdk } from '../src/index.ts'

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

describe('SiDANDI Mobile MVP Backend SDK', () => {
  it('menyisipkan Authorization Bearer dan X-Company-Id pada request terproteksi', async () => {
    let capturedUrl = ''
    let capturedHeaders: Record<string, string> = {}

    const sdk = createSiDandiMobileSdk({
      baseUrl: 'https://sidandi.example.com/',
      getToken: () => 'sd_token_123',
      getCompanyId: () => 'phl',
      fetchImpl: (async (url: string | URL | Request, init?: RequestInit) => {
        capturedUrl = String(url)
        capturedHeaders = (init?.headers ?? {}) as Record<string, string>
        return jsonResponse({ ok: true, items: [] })
      }) as typeof fetch,
    })

    const items = await sdk.archive.list({ q: 'DED', docType: 'Referensi', mineOnly: true })
    assert.deepEqual(items, [])
    assert.equal(capturedUrl, 'https://sidandi.example.com/api/archive?q=DED&docType=Referensi&mine=1')
    assert.equal(capturedHeaders['Authorization'], 'Bearer sd_token_123')
    assert.equal(capturedHeaders['X-Company-Id'], 'phl')
  })

  it('mendukung alur login 2 tahap (require2fa -> verifikasi totpCode + trustDevice)', async () => {
    let step = 0
    const sdk = createSiDandiMobileSdk({
      baseUrl: 'https://sidandi.example.com',
      getToken: () => null,
      fetchImpl: (async (_url: string | URL | Request, init?: RequestInit) => {
        step += 1
        const payload = JSON.parse(String(init?.body || '{}'))
        if (step === 1) {
          assert.equal(payload.username, 'dev')
          assert.equal(payload.clientType, 'mobile')
          return jsonResponse({
            ok: false,
            require2fa: true,
            allowTrustDevice: true,
            trustDays: 30,
            message: 'Masukkan kode 6 digit.',
          })
        }
        assert.equal(payload.totpCode, '123456')
        assert.equal(payload.trustDevice, true)
        return jsonResponse({
          ok: true,
          token: 'sd_new_token',
          username: 'dev',
          role: 'dev',
          namaLengkap: 'Developer',
          requires2faSetup: false,
          deviceToken: 'dev_trusted_xyz',
        })
      }) as typeof fetch,
    })

    const first = await sdk.auth.login({ username: 'dev', password: 'secret' })
    assert.equal(first.ok, false)
    if (!first.ok) assert.equal(first.require2fa, true)

    const second = await sdk.auth.login({
      username: 'dev',
      password: 'secret',
      totpCode: '123456',
      trustDevice: true,
    })
    assert.equal(second.ok, true)
    if (second.ok) {
      assert.equal(second.token, 'sd_new_token')
      assert.equal(second.deviceToken, 'dev_trusted_xyz')
    }
  })

  it('memicu onSessionExpired dan melempar ApiError(401) saat sesi digantikan perangkat lain', async () => {
    let expiredCalled = false
    const sdk = createSiDandiMobileSdk({
      baseUrl: 'https://sidandi.example.com',
      getToken: () => 'sd_old_token',
      onSessionExpired: () => {
        expiredCalled = true
      },
      fetchImpl: (async () =>
        jsonResponse({ error: 'Sesi tidak valid atau sudah berakhir.' }, 401)) as typeof fetch,
    })

    await assert.rejects(
      () => sdk.company.getContext(),
      (err: unknown) => err instanceof ApiError && err.status === 401
    )
    assert.equal(expiredCalled, true)
  })

  it('mengirim payload approval JIT (clamp menit 1..1440) dan KSO dengan tepat', async () => {
    const calls: Array<{ url: string; method: string; body: Record<string, unknown> }> = []
    const sdk = createSiDandiMobileSdk({
      baseUrl: 'https://sidandi.example.com',
      getToken: () => 'sd_dev',
      getCompanyId: () => 'nkp',
      fetchImpl: (async (url: string | URL | Request, init?: RequestInit) => {
        calls.push({
          url: String(url),
          method: String(init?.method || 'GET'),
          body: JSON.parse(String(init?.body || '{}')),
        })
        return jsonResponse({ ok: true })
      }) as typeof fetch,
    })

    await sdk.approval.resolveElevation({ id: 'el-1', action: 'approve', approvedMinutes: 9999 })
    await sdk.approval.resolveKsoLoan('loan-1', 'approve')

    assert.equal(calls.length, 2)
    assert.equal(calls[0].url, 'https://sidandi.example.com/api/auth/elevations/el-1')
    assert.equal(calls[0].method, 'PATCH')
    assert.deepEqual(calls[0].body, { action: 'approve', approvedMinutes: 1440 })

    assert.equal(calls[1].url, 'https://sidandi.example.com/api/employees/loans/loan-1')
    assert.deepEqual(calls[1].body, { action: 'approve' })
  })

  it('mengunduh pratinjau PDF biner dari /api/archive/:id/preview', async () => {
    const pdfBytes = new Uint8Array([0x25, 0x50, 0x44, 0x46]) // %PDF
    const sdk = createSiDandiMobileSdk({
      baseUrl: 'https://sidandi.example.com',
      getToken: () => 'sd_user',
      fetchImpl: (async () =>
        new Response(pdfBytes, {
          status: 200,
          headers: { 'Content-Type': 'application/pdf' },
        })) as typeof fetch,
    })

    const res = await sdk.archive.getPreviewPdf('arc-99')
    assert.equal(res.contentType, 'application/pdf')
    assert.equal(res.buffer.byteLength, 4)
  })

  it('menyelaraskan kontrak 2FA (policy & currentPassword) dengan backend SiDANDI Web', async () => {
    const calls: Array<{ url: string; method: string; body: Record<string, unknown> | null }> = []
    const sdk = createSiDandiMobileSdk({
      baseUrl: 'https://sidandi.example.com',
      getToken: () => 'sd_user',
      fetchImpl: (async (url: string | URL | Request, init?: RequestInit) => {
        const urlStr = String(url)
        const method = String(init?.method || 'GET')
        const body = init?.body ? JSON.parse(String(init.body)) : null
        calls.push({ url: urlStr, method, body })

        if (urlStr.endsWith('/api/profile/2fa') && method === 'GET') {
          return jsonResponse({
            ok: true,
            enabled: true,
            enabledAt: '2026-12-01T10:00:00.000Z',
            policy: 'new_device',
            trustDays: 30,
            trustedDevices: [],
          })
        }
        return jsonResponse({ ok: true, enabled: false })
      }) as typeof fetch,
    })

    const status = await sdk.profile.get2faStatus()
    assert.equal(status.enabled, true)
    assert.equal(status.rolePolicy, 'new_device')
    assert.equal(status.trustDays, 30)

    await sdk.profile.disable2fa('rahasia123')
    assert.equal(calls.length, 2)
    assert.equal(calls[1].url, 'https://sidandi.example.com/api/profile/2fa/disable')
    assert.deepEqual(calls[1].body, { currentPassword: 'rahasia123' })
  })

  it('menyimpan dan menghapus nomor WhatsApp & izin peran TA lewat PUT /api/employees/:id', async () => {
    const calls: Array<{ url: string; method: string; body: Record<string, unknown> }> = []
    const sdk = createSiDandiMobileSdk({
      baseUrl: 'https://sidandi.example.com',
      getToken: () => 'sd_dev',
      getCompanyId: () => 'nkp',
      fetchImpl: (async (url: string | URL | Request, init?: RequestInit) => {
        const body = JSON.parse(String(init?.body || '{}')) as Record<string, unknown>
        calls.push({ url: String(url), method: String(init?.method || 'GET'), body })
        return jsonResponse({ ok: true, employee: { id: 42, ...body } })
      }) as typeof fetch,
    })

    await sdk.directory.updateEmployeeContact({
      employee: {
        id: 42,
        kodeUnik: 'TA-042',
        nama: 'Budi Santoso',
        nip: '12345',
        jabatan: 'Tenaga Ahli Sipil',
        unit: 'Teknik',
        status: 'Aktif',
        placeholders: { existing: 'ok' },
      },
      whatsapp: '6281234567890',
      allowedRoles: ['dev', 'admin'],
    })

    assert.equal(calls.length, 1)
    assert.equal(calls[0].url, 'https://sidandi.example.com/api/employees/42')
    assert.equal(calls[0].method, 'PUT')
    const ph = calls[0].body.placeholders as Record<string, string>
    assert.equal(ph.existing, 'ok')
    assert.equal(ph.whatsapp, '6281234567890')
    assert.equal(ph.whatsapp_roles, 'dev,admin')
  })

  it('menangani respons 503 non-JSON (mis. Render suspended HTML) dengan ApiError(503) tanpa crash', async () => {
    const sdk = createSiDandiMobileSdk({
      baseUrl: 'https://sidandi.onrender.com',
      getToken: () => null,
      fetchImpl: (async () =>
        new Response('<html><body>Service Suspended</body></html>', {
          status: 503,
          headers: { 'Content-Type': 'text/html' },
        })) as typeof fetch,
    })

    await assert.rejects(
      () => sdk.auth.login({ username: 'dev', password: 'secret' }),
      (err: unknown) => err instanceof ApiError && err.status === 503 && err.message.includes('503')
    )
  })

  it('menangani error jaringan offline (NETWORK_ERROR) dan timeout (TIMEOUT / 408)', async () => {
    const offlineSdk = createSiDandiMobileSdk({
      baseUrl: 'https://sidandi.example.com',
      getToken: () => 'sd_token',
      fetchImpl: (async () => {
        throw new TypeError('Network request failed')
      }) as typeof fetch,
    })

    await assert.rejects(
      () => offlineSdk.directory.listProjects('nkp'),
      (err: unknown) => err instanceof ApiError && err.status === 0 && err.code === 'NETWORK_ERROR'
    )

    const timeoutSdk = createSiDandiMobileSdk({
      baseUrl: 'https://sidandi.example.com',
      getToken: () => 'sd_token',
      timeoutMs: 25,
      fetchImpl: (async (_url: string | URL | Request, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')))
        })) as typeof fetch,
    })

    await assert.rejects(
      () => timeoutSdk.archive.list({ companyId: 'nkp' }),
      (err: unknown) => err instanceof ApiError && err.status === 408 && err.code === 'TIMEOUT'
    )
  })

  it('menolak akses lintas perusahaan / RBAC (403) tanpa memicu logout sesi', async () => {
    let expiredCalled = false
    let sentCompanyHeader = ''
    const sdk = createSiDandiMobileSdk({
      baseUrl: 'https://sidandi.example.com',
      getToken: () => 'sd_user_nkp',
      getCompanyId: () => 'nkp',
      onSessionExpired: () => {
        expiredCalled = true
      },
      fetchImpl: (async (_url: string | URL | Request, init?: RequestInit) => {
        const headers = (init?.headers ?? {}) as Record<string, string>
        sentCompanyHeader = headers['X-Company-Id'] || ''
        return jsonResponse({ error: 'Forbidden: Anda tidak memiliki akses ke dokumen perusahaan ini.' }, 403)
      }) as typeof fetch,
    })

    await assert.rejects(
      () => sdk.archive.downloadDocx('arc-phl-secret'),
      (err: unknown) => err instanceof ApiError && err.status === 403
    )
    assert.equal(sentCompanyHeader, 'nkp')
    assert.equal(expiredCalled, false)
  })
})
