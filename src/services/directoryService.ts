import type { SiDandiApiClient } from '../api/client.ts'
import type {
  CompanyId,
  EmployeeItem,
  EmployeeStatus,
  OnlineUserItem,
  ProjectItem,
  RegisteredAccountItem,
} from '../api/types.ts'

export interface ListEmployeesParams {
  q?: string
  status?: EmployeeStatus | 'Semua'
  companyId?: CompanyId
}

export function createDirectoryService(client: SiDandiApiClient) {
  return {
    async listEmployees(params: ListEmployeesParams = {}): Promise<{
      activeCompanyId: CompanyId
      employees: EmployeeItem[]
    }> {
      const qs = new URLSearchParams()
      if (params.q?.trim()) qs.set('q', params.q.trim())
      if (params.status && params.status !== 'Semua') qs.set('status', params.status)
      const suffix = qs.toString() ? `?${qs.toString()}` : ''

      const data = await client.requestJson<{
        ok: boolean
        activeCompanyId: CompanyId
        employees?: EmployeeItem[]
      }>(`/api/employees${suffix}`, {
        method: 'GET',
        ...(params.companyId ? { companyId: params.companyId } : {}),
      })
      return {
        activeCompanyId: data.activeCompanyId,
        employees: Array.isArray(data.employees) ? data.employees : [],
      }
    },

    async updateEmployeeContact(params: {
      employee: EmployeeItem
      whatsapp: string
      allowedRoles: string[]
      companyId?: CompanyId
    }): Promise<EmployeeItem | null> {
      const { employee, whatsapp, allowedRoles, companyId } = params
      const cleaned = whatsapp.trim()
      const rolesStr = Array.from(new Set(['dev', ...allowedRoles])).join(',')
      const nextPlaceholders: Record<string, string> = {
        ...(employee.placeholders ?? {}),
        whatsapp: cleaned,
        no_wa: cleaned,
        ...(cleaned ? {} : { no_hp: '', telepon: '' }),
        whatsapp_roles: cleaned ? rolesStr : '',
      }
      const data = await client.requestJson<{ ok: boolean; employee?: EmployeeItem }>(
        `/api/employees/${encodeURIComponent(String(employee.id))}`,
        {
          method: 'PUT',
          ...(companyId ? { companyId } : {}),
          body: {
            kodeUnik: employee.kodeUnik ?? '',
            nama: employee.nama,
            nip: employee.nip,
            jabatan: employee.jabatan,
            unit: employee.unit,
            status: employee.status,
            skk: employee.skk ?? null,
            placeholders: nextPlaceholders,
          },
        }
      )
      return data.employee ?? null
    },

    async listProjects(companyId?: CompanyId): Promise<{
      activeCompanyId: CompanyId
      projects: ProjectItem[]
    }> {
      const data = await client.requestJson<{
        ok: boolean
        activeCompanyId: CompanyId
        projects?: ProjectItem[]
      }>('/api/projects', {
        method: 'GET',
        ...(companyId ? { companyId } : {}),
      })
      return {
        activeCompanyId: data.activeCompanyId,
        projects: Array.isArray(data.projects) ? data.projects : [],
      }
    },

    async listOnlineUsers(): Promise<OnlineUserItem[]> {
      const data = await client.requestJson<{ ok: boolean; users?: OnlineUserItem[] }>(
        '/api/users/online',
        { method: 'GET' }
      )
      return Array.isArray(data.users) ? data.users : []
    },

    async listAccounts(): Promise<RegisteredAccountItem[]> {
      const data = await client.requestJson<{ ok: boolean; accounts?: RegisteredAccountItem[] }>(
        '/api/accounts',
        { method: 'GET' }
      )
      return Array.isArray(data.accounts) ? data.accounts : []
    },

    async sendHeartbeat(page: string): Promise<void> {
      await client.requestJson<{ ok: boolean }>('/api/users/heartbeat', {
        method: 'POST',
        body: { page },
        timeoutMs: 8_000,
      })
    },

    async sendOffline(): Promise<void> {
      await client.requestJson<{ ok: boolean }>('/api/users/offline', {
        method: 'POST',
        timeoutMs: 5_000,
      })
    },
  }
}
