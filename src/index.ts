import { SiDandiApiClient, type ApiClientConfig } from './api/client.ts'
import { createAuthService } from './services/authService.ts'
import { createCompanyService } from './services/companyService.ts'
import { createArchiveService } from './services/archiveService.ts'
import { createApprovalService } from './services/approvalService.ts'
import { createDirectoryService } from './services/directoryService.ts'
import { createProfileService } from './services/profileService.ts'

export { SiDandiApiClient, ApiError } from './api/client.ts'
export type { ApiClientConfig, RequestOptions } from './api/client.ts'
export * from './api/types.ts'

/** Factory utama SDK MVP SiDANDI Mobile — menggabungkan seluruh service backend terverifikasi. */
export function createSiDandiMobileSdk(config: ApiClientConfig) {
  const client = new SiDandiApiClient(config)
  return {
    client,
    auth: createAuthService(client),
    company: createCompanyService(client),
    archive: createArchiveService(client),
    approval: createApprovalService(client),
    directory: createDirectoryService(client),
    profile: createProfileService(client),
  }
}

export type SiDandiMobileSdk = ReturnType<typeof createSiDandiMobileSdk>
