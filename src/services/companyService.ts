import type { SiDandiApiClient } from '../api/client.ts'
import type { CompanyContextResponse, CompanyId } from '../api/types.ts'

export interface GetCompanyContextOptions {
  omitCompanyHeader?: boolean
}

export function createCompanyService(client: SiDandiApiClient) {
  return {
    getContext(
      preferredCompanyId?: CompanyId,
      opts: GetCompanyContextOptions = {}
    ): Promise<CompanyContextResponse> {
      return client.requestJson<CompanyContextResponse>('/api/companies/context', {
        method: 'GET',
        ...(opts.omitCompanyHeader
          ? { omitCompanyHeader: true }
          : preferredCompanyId
            ? { companyId: preferredCompanyId }
            : {}),
      })
    },
  }
}
