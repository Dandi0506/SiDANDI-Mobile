import type { SiDandiApiClient } from '../api/client.ts'
import type {
  BorrowableEmployeeItem,
  CompanyId,
  ElevationItem,
  KsoLoanItem,
} from '../api/types.ts'

export interface CreateElevationParams {
  companyId: CompanyId
  requestedMinutes: number
  reason: string
}

export interface ResolveElevationParams {
  id: string
  action: 'approve' | 'reject' | 'revoke'
  approvedMinutes?: number
}

export interface CreateKsoLoanParams {
  employeeId: number
  projectName: string
  startDate?: string
  endDate?: string
  approvalMode?: 'request' | 'direct'
  directNote?: string
}

export function createApprovalService(client: SiDandiApiClient) {
  return {
    // --- Admin Sementara (JIT Elevation) ---
    async listElevations(): Promise<ElevationItem[]> {
      const data = await client.requestJson<{ ok: boolean; items?: ElevationItem[] }>(
        '/api/auth/elevations',
        { method: 'GET' }
      )
      return Array.isArray(data.items) ? data.items : []
    },

    async requestElevation(params: CreateElevationParams): Promise<void> {
      await client.requestJson<{ ok: boolean }>('/api/auth/elevations', {
        method: 'POST',
        body: {
          companyId: params.companyId,
          requestedMinutes: Math.min(1440, Math.max(1, Math.round(params.requestedMinutes))),
          reason: params.reason.trim(),
        },
        companyId: params.companyId,
      })
    },

    async resolveElevation(params: ResolveElevationParams): Promise<void> {
      await client.requestJson<{ ok: boolean }>(
        `/api/auth/elevations/${encodeURIComponent(params.id)}`,
        {
          method: 'PATCH',
          body: {
            action: params.action,
            ...(params.action === 'approve' && params.approvedMinutes !== undefined
              ? { approvedMinutes: Math.min(1440, Math.max(1, Math.round(params.approvedMinutes))) }
              : {}),
          },
        }
      )
    },

    // --- Peminjaman Tenaga Ahli KSO ---
    async listKsoLoans(): Promise<{
      activeCompanyId: CompanyId
      loans: KsoLoanItem[]
      borrowableEmployees: BorrowableEmployeeItem[]
    }> {
      const data = await client.requestJson<{
        ok: boolean
        activeCompanyId: CompanyId
        loans?: KsoLoanItem[]
        borrowableEmployees?: BorrowableEmployeeItem[]
      }>('/api/employees/loans', { method: 'GET' })
      return {
        activeCompanyId: data.activeCompanyId,
        loans: Array.isArray(data.loans) ? data.loans : [],
        borrowableEmployees: Array.isArray(data.borrowableEmployees) ? data.borrowableEmployees : [],
      }
    },

    async createKsoLoan(params: CreateKsoLoanParams): Promise<void> {
      await client.requestJson<{ ok: boolean }>('/api/employees/loans', {
        method: 'POST',
        body: {
          employeeId: params.employeeId,
          projectName: params.projectName.trim(),
          startDate: params.startDate ?? '',
          endDate: params.endDate ?? '',
          approvalMode: params.approvalMode ?? 'request',
          directNote: params.directNote?.trim() ?? '',
        },
      })
    },

    async resolveKsoLoan(loanId: string, action: 'approve' | 'reject' | 'return'): Promise<void> {
      await client.requestJson<{ ok: boolean }>(
        `/api/employees/loans/${encodeURIComponent(loanId)}`,
        {
          method: 'PATCH',
          body: { action },
        }
      )
    },
  }
}
