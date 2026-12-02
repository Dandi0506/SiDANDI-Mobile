import type { SiDandiApiClient } from '../api/client.ts'
import type { CompanyContextResponse, CompanyId } from '../api/types.ts'

export function createCompanyService(client: SiDandiApiClient) {
  return {
    getContext(preferredCompanyId?: CompanyId): Promise<CompanyContextResponse> {
      return client.requestJson<CompanyContextResponse>('/api/companies/context', {
        method: 'GET',
        ...(preferredCompanyId ? { companyId: preferredCompanyId } : {}),
      })
    },
  }
}
