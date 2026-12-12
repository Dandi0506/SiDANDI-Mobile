// Gate AUDIT-2 — P0 Resuscitation & Contract Parity Regression Suite for SiDANDI Monitor
// Covers: CRIT-07..11, HIGH-MON-01..05, 08 (zero native runtime required).
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { ApiError, createSiDandiMobileSdk } from '../src/index.ts'
import { DEFAULT_API_BASE_URL, validateServerUrl } from '../src/config/env.ts'
import { canApproveKsoLoanRule, canReturnKsoLoanRule } from '../src/services/approvalRules.ts'
import {
  buildTenantCacheRelativePath,
  filterDocsForActiveCompany,
  resolveDownloadFileMeta,
  sanitizeFileNameWithExt,
  sanitizeTenantSegment,
} from '../src/utils/documentCacheHelpers.ts'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT_DIR = path.resolve(__dirname, '..')

function jsonResponse(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  })
}

describe('Gate AUDIT-2 — SiDANDI Monitor P0 & High Fixes', () => {
  it('[CRIT-07] omits X-Company-Id when unset/null and supports 403 retry via omitCompanyHeader', async () => {
    const capturedHeadersList: Array<Record<string, string>> = []
    let activeCid: string | null = null

    const sdk = createSiDandiMobileSdk({
      baseUrl: 'https://sidandi.onrender.com',
      getToken: () => 'sd_phl_user',
      getCompanyId: () => activeCid,
      fetchImpl: (async (_url: string | URL | Request, init?: RequestInit) => {
        const hdrs = { ...((init?.headers ?? {}) as Record<string, string>) }
        capturedHeadersList.push(hdrs)
        if (hdrs['X-Company-Id'] === 'nkp') {
          return jsonResponse(
            { error: 'Forbidden: akses perusahaan tidak sah.', code: 'TENANT_ACCESS_DENIED' },
            403
          )
        }
        return jsonResponse({
          ok: true,
          activeCompanyId: 'phl',
          activeCompanyCode: 'PHL',
          activeCompanyName: 'PT Putra Hegar Lugina',
          baseRole: 'user',
          effectiveRole: 'user',
          elevatedUntil: null,
          memberships: [
            {
              companyId: 'phl',
              code: 'PHL',
              name: 'PT Putra Hegar Lugina',
              baseRole: 'user',
              effectiveRole: 'user',
              elevatedUntil: null,
            },
          ],
        })
      }) as typeof fetch,
    })

    // 1. Default null activeCompanyId -> X-Company-Id omitted completely -> succeeds with PHL
    const initialCtx = await sdk.company.getContext()
    assert.equal(initialCtx.activeCompanyId, 'phl')
    assert.equal(capturedHeadersList[0]['X-Company-Id'], undefined)

    // 2. Stale/unauthorized stored company 'nkp' returns 403 TENANT_ACCESS_DENIED -> retry with omitCompanyHeader: true succeeds
    activeCid = 'nkp'
    await assert.rejects(
      () => sdk.company.getContext('nkp'),
      (err: unknown) =>
        err instanceof ApiError && err.status === 403 && err.code === 'TENANT_ACCESS_DENIED'
    )
    const fallbackCtx = await sdk.company.getContext(undefined, { omitCompanyHeader: true })
    assert.equal(fallbackCtx.activeCompanyId, 'phl')
    assert.equal(capturedHeadersList[2]['X-Company-Id'], undefined)

    const ctxSrc = fs.readFileSync(path.join(ROOT_DIR, 'src/context/AppContext.tsx'), 'utf8')
    assert.match(ctxSrc, /useState<CompanyId \| null>\(null\)/)
    assert.match(ctxSrc, /omitCompanyHeader:\s*true/)
    assert.match(ctxSrc, /secureStorage\.clearCompanyId\(\)/)
  })

  it('[CRIT-08] triggers onTwoFaSetupRequired on 403 TWO_FA_SETUP_REQUIRED and wires Setup2faScreen gate', async () => {
    let gateTriggered = 0
    const sdk = createSiDandiMobileSdk({
      baseUrl: 'https://sidandi.onrender.com',
      getToken: () => 'sd_setup_tok',
      onTwoFaSetupRequired: () => {
        gateTriggered += 1
      },
      fetchImpl: (async () =>
        jsonResponse(
          { ok: false, code: 'TWO_FA_SETUP_REQUIRED', error: 'Aktivasi 2FA diwajibkan.' },
          403
        )) as typeof fetch,
    })

    await assert.rejects(
      () => sdk.company.getContext(),
      (err: unknown) =>
        err instanceof ApiError && err.status === 403 && err.code === 'TWO_FA_SETUP_REQUIRED'
    )
    assert.equal(gateTriggered, 1)

    const appSrc = fs.readFileSync(path.join(ROOT_DIR, 'App.tsx'), 'utf8')
    assert.match(appSrc, /isTwoFaSetupLocked/)
    assert.match(appSrc, /<Setup2faScreen/)
  })

  it('[CRIT-09 & HIGH-MON-05] resolves .pdf/.xlsx/.docx MIME accurately, namespaces tenant cache, wipes on logout/401, and supports ETag 304', async () => {
    const pdfMeta = resolveDownloadFileMeta('Dokumen_Kontrak.pdf')
    assert.deepEqual(pdfMeta, {
      fileName: 'Dokumen_Kontrak.pdf',
      extension: 'pdf',
      mimeType: 'application/pdf',
    })

    const xlsxMeta = resolveDownloadFileMeta('Rekap_Biaya', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
    assert.deepEqual(xlsxMeta, {
      fileName: 'Rekap_Biaya.xlsx',
      extension: 'xlsx',
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    })

    const docxMeta = resolveDownloadFileMeta('Surat_Tugas')
    assert.deepEqual(docxMeta, {
      fileName: 'Surat_Tugas.docx',
      extension: 'docx',
      mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    })

    assert.equal(sanitizeTenantSegment('../PHL '), '___phl')
    assert.equal(buildTenantCacheRelativePath('PHL', 'Kontrak.pdf'), 'sidandi-docs/phl/Kontrak.pdf')
    assert.equal(buildTenantCacheRelativePath(null, 'Kontrak.pdf'), 'sidandi-docs/default/Kontrak.pdf')

    const longStem =
      'dl_11111111-2222-3333-4444-555555555555_2026-12-12T08:30:00.000Z_Dokumen_Kontrak_Konstruksi_Jembatan_Panjang_Sekali'
    const safePdfName = sanitizeFileNameWithExt(longStem, 'pdf')
    assert.ok(safePdfName.length <= 100)
    assert.ok(safePdfName.endsWith('.pdf'))
    const safeDocxName = sanitizeFileNameWithExt(longStem, 'docx')
    assert.ok(safeDocxName.length <= 100)
    assert.ok(safeDocxName.endsWith('.docx'))

    const ctxSrc = fs.readFileSync(path.join(ROOT_DIR, 'src/context/AppContext.tsx'), 'utf8')
    assert.match(ctxSrc, /clearDocumentCache\(\)/)

    // ETag 304 + stream descriptor test
    const sentIfNoneMatch: string[] = []
    const sdk = createSiDandiMobileSdk({
      baseUrl: 'https://sidandi.onrender.com',
      getToken: () => 'sd_tok',
      getCompanyId: () => 'phl',
      fetchImpl: (async (_url: string | URL | Request, init?: RequestInit) => {
        const hdrs = (init?.headers ?? {}) as Record<string, string>
        if (hdrs['If-None-Match']) sentIfNoneMatch.push(hdrs['If-None-Match'])
        return new Response(null, { status: 304, headers: { ETag: '"etag-v1"' } })
      }) as typeof fetch,
    })

    const preview304 = await sdk.archive.getPreviewPdf('doc-1', { companyId: 'phl', etag: '"etag-v1"' })
    assert.equal(preview304.notModified, true)
    assert.equal(preview304.etag, '"etag-v1"')
    assert.equal(sentIfNoneMatch[0], '"etag-v1"')

    const desc = await sdk.archive.getDownloadDescriptor('doc-1', { companyId: 'phl' })
    assert.equal(desc.url, 'https://sidandi.onrender.com/api/archive/doc-1/download')
    assert.equal(desc.headers['X-Company-Id'], 'phl')
  })

  it('[CRIT-10] sends scope=active when listing archive per company and clears stale lists on switch', async () => {
    let capturedUrl = ''
    const sdk = createSiDandiMobileSdk({
      baseUrl: 'https://sidandi.onrender.com',
      getToken: () => 'sd_tok',
      fetchImpl: (async (url: string | URL | Request) => {
        capturedUrl = String(url)
        return jsonResponse({ ok: true, items: [] })
      }) as typeof fetch,
    })

    await sdk.archive.list({ companyId: 'phl', q: 'SKK' })
    assert.equal(capturedUrl, 'https://sidandi.onrender.com/api/archive?q=SKK&scope=active')

    const arsipSrc = fs.readFileSync(path.join(ROOT_DIR, 'src/screens/ArsipScreen.tsx'), 'utf8')
    assert.match(arsipSrc, /setItems\(\[\]\)/)
    const berandaSrc = fs.readFileSync(path.join(ROOT_DIR, 'src/screens/BerandaScreen.tsx'), 'utf8')
    assert.match(berandaSrc, /setPendingTotal\(0\)/)
    assert.match(berandaSrc, /setMyPendingReqs\(0\)/)
    assert.match(berandaSrc, /filterDocsForActiveCompany/)
    const dirSrc = fs.readFileSync(path.join(ROOT_DIR, 'src/screens/DirektoriScreen.tsx'), 'utf8')
    assert.match(dirSrc, /setEmployees\(\[\]\)/)
    assert.match(dirSrc, /setProjects\(\[\]\)/)

    const mixedDocs = [
      { id: '1', companyId: 'nkp' },
      { id: '2', companyId: 'phl' },
      { id: '3', companyId: 'shared' },
    ]
    assert.deepEqual(
      filterDocsForActiveCompany(mixedDocs, 'phl').map((d) => d.id),
      ['2', '3']
    )
  })

  it('[CRIT-11 & HIGH-MON-04] extracts ApiError.code, 429 Retry-After, and triggers network/503 hooks', async () => {
    let offlineCalls = 0
    let maintenanceCalls = 0
    let recoveredCalls = 0

    const sdk429 = createSiDandiMobileSdk({
      baseUrl: 'https://sidandi.onrender.com',
      getToken: () => null,
      onNetworkError: () => {
        offlineCalls += 1
      },
      onServiceUnavailable: () => {
        maintenanceCalls += 1
      },
      onRequestSuccess: () => {
        recoveredCalls += 1
      },
      fetchImpl: (async (url: string | URL | Request) => {
        const u = String(url)
        if (u.endsWith('/api/auth/login')) {
          return jsonResponse(
            { ok: false, code: 'RATE_LIMIT_EXCEEDED', error: 'Terlalu banyak percobaan.' },
            429,
            { 'Retry-After': '45' }
          )
        }
        if (u.endsWith('/api/health')) {
          return jsonResponse({ ok: true }, 200)
        }
        return jsonResponse({ error: 'Booting' }, 503)
      }) as typeof fetch,
    })

    await assert.rejects(
      () => sdk429.auth.login({ username: 'a', password: 'b' }),
      (err: unknown) =>
        err instanceof ApiError &&
        err.status === 429 &&
        err.code === 'RATE_LIMIT_EXCEEDED' &&
        err.retryAfterSec === 45
    )

    await assert.rejects(() => sdk429.archive.list())
    assert.equal(maintenanceCalls, 1)

    await sdk429.auth.getHealth()
    assert.equal(recoveredCalls, 1)

    const offlineSdk = createSiDandiMobileSdk({
      baseUrl: 'https://sidandi.onrender.com',
      getToken: () => 't',
      onNetworkError: () => {
        offlineCalls += 1
      },
      fetchImpl: (async () => {
        throw new TypeError('Network request failed')
      }) as typeof fetch,
    })
    await assert.rejects(() => offlineSdk.archive.list())
    assert.equal(offlineCalls, 1)
  })

  it('[HIGH-MON-01] enforces HTTPS default & blocks cleartext http:// outside __DEV__', () => {
    assert.ok(DEFAULT_API_BASE_URL.startsWith('https://'))

    const prodHttp = validateServerUrl('http://192.168.1.10:3001/', false)
    assert.equal(prodHttp.ok, false)

    const prodHttps = validateServerUrl('https://sidandi.onrender.com/', false)
    assert.deepEqual(prodHttps, { ok: true, url: 'https://sidandi.onrender.com' })

    const devHttp = validateServerUrl('http://192.168.1.10:3001/', true)
    assert.deepEqual(devHttp, { ok: true, url: 'http://192.168.1.10:3001' })

    const eas = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'eas.json'), 'utf8')) as {
      build: {
        preview?: { env?: Record<string, string> }
        production?: { env?: Record<string, string> }
      }
    }
    assert.equal(eas.build.preview?.env?.EXPO_PUBLIC_API_BASE_URL, 'https://sidandi.onrender.com')
    assert.equal(eas.build.production?.env?.EXPO_PUBLIC_API_BASE_URL, 'https://sidandi.onrender.com')
  })

  it('[HIGH-MON-02 & HIGH-MON-03] enforces KSO self-approval/owner-admin guard, wipes WA alias fields on delete, and removes /api/accounts from ProfilScreen', async () => {
    const memberships = [
      { companyId: 'nkp', effectiveRole: 'user' as const },
      { companyId: 'phl', effectiveRole: 'admin' as const },
    ]
    // Self-approval blocked even as PHL admin
    assert.equal(
      canApproveKsoLoanRule({
        loan: { ownerCompanyId: 'phl', requestedBy: 'Budi' },
        memberships,
        currentUsername: 'budi',
      }),
      false
    )
    // Dev/Admin on NKP cannot approve PHL-owned KSO loan
    assert.equal(
      canApproveKsoLoanRule({
        loan: { ownerCompanyId: 'nkp', requestedBy: 'other' },
        memberships: [{ companyId: 'phl', effectiveRole: 'dev' }],
        currentUsername: 'dev_phl',
      }),
      false
    )
    assert.equal(
      canApproveKsoLoanRule({
        loan: { ownerCompanyId: 'phl', requestedBy: 'other' },
        memberships,
        currentUsername: 'admin_phl',
      }),
      true
    )
    assert.equal(
      canReturnKsoLoanRule({
        loan: { ownerCompanyId: 'phl', borrowerCompanyId: 'nkp', requestedBy: 'other' },
        memberships: [{ companyId: 'nkp', effectiveRole: 'admin' }],
        currentUsername: 'admin_nkp',
      }),
      true
    )

    // WA delete clears no_hp & telepon too
    let sentPlaceholders: Record<string, string> = {}
    const sdk = createSiDandiMobileSdk({
      baseUrl: 'https://sidandi.onrender.com',
      getToken: () => 'sd_dev',
      fetchImpl: (async (_u: string | URL | Request, init?: RequestInit) => {
        const body = JSON.parse(String(init?.body || '{}')) as { placeholders: Record<string, string> }
        sentPlaceholders = body.placeholders
        return jsonResponse({ ok: true, employee: { id: 7 } })
      }) as typeof fetch,
    })

    await sdk.directory.updateEmployeeContact({
      employee: {
        id: 7,
        nama: 'Rudi',
        nip: '777',
        jabatan: 'TA',
        unit: 'Eng',
        status: 'Aktif',
        placeholders: { whatsapp: '62811', no_wa: '62811', no_hp: '0811', telepon: '0811' },
      },
      whatsapp: '',
      allowedRoles: ['dev'],
      companyId: 'nkp',
    })
    assert.equal(sentPlaceholders.whatsapp, '')
    assert.equal(sentPlaceholders.no_wa, '')
    assert.equal(sentPlaceholders.no_hp, '')
    assert.equal(sentPlaceholders.telepon, '')

    // ProfilScreen no longer fetches global /api/accounts & clears local session on password change / 2FA disable
    const profilSrc = fs.readFileSync(path.join(ROOT_DIR, 'src/screens/ProfilScreen.tsx'), 'utf8')
    assert.equal(profilSrc.includes('listAccounts'), false)
    assert.match(profilSrc, /clearLocalSessionWithNotice/)
    assert.match(profilSrc, /refreshCompanyContext/)
  })
})
