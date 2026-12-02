import type { SiDandiApiClient } from '../api/client.ts'
import type { HealthResponse, LoginRequest, LoginResponse } from '../api/types.ts'

export function createAuthService(client: SiDandiApiClient) {
  return {
    getHealth(): Promise<HealthResponse> {
      return client.requestJson<HealthResponse>('/api/health', {
        method: 'GET',
        skipAuth: true,
        timeoutMs: 8_000,
      })
    },

    login(payload: LoginRequest): Promise<LoginResponse> {
      return client.requestJson<LoginResponse>('/api/auth/login', {
        method: 'POST',
        skipAuth: true,
        body: {
          username: payload.username.trim(),
          password: payload.password,
          clientType: payload.clientType ?? 'mobile',
          ...(payload.totpCode ? { totpCode: payload.totpCode.trim() } : {}),
          ...(payload.deviceToken ? { deviceToken: payload.deviceToken.trim() } : {}),
          ...(payload.trustDevice ? { trustDevice: true } : {}),
        },
      })
    },

    async logout(): Promise<void> {
      await client.requestJson<{ ok: boolean }>('/api/auth/logout', {
        method: 'POST',
      })
    },
  }
}
