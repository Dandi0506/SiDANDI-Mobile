import type { SiDandiApiClient } from '../api/client.ts'
import type { Setup2faResponse, User2faStatus, UserProfile } from '../api/types.ts'

export interface UpdateProfileParams {
  namaLengkap?: string
  currentPassword?: string
  newPassword?: string
}

export function createProfileService(client: SiDandiApiClient) {
  return {
    async getProfile(): Promise<UserProfile> {
      const data = await client.requestJson<{ ok: boolean; profile?: UserProfile } & Partial<UserProfile>>(
        '/api/profile',
        { method: 'GET' }
      )
      if (data.profile) return data.profile
      return {
        username: data.username ?? '',
        role: data.role ?? 'user',
        namaLengkap: data.namaLengkap ?? '',
        createdAt: data.createdAt ?? null,
      }
    },

    async updateProfile(params: UpdateProfileParams): Promise<void> {
      await client.requestJson<{ ok: boolean }>('/api/profile', {
        method: 'PUT',
        body: params,
      })
    },

    async get2faStatus(): Promise<User2faStatus> {
      const data = await client.requestJson<{
        ok: boolean
        enabled: boolean
        enabledAt?: string | null
        policy?: User2faStatus['rolePolicy']
        rolePolicy?: User2faStatus['rolePolicy']
        trustDays: number
        trustedDevices?: User2faStatus['trustedDevices']
      }>('/api/profile/2fa', { method: 'GET' })
      return {
        enabled: Boolean(data.enabled),
        enabledAt: data.enabledAt ?? null,
        rolePolicy: data.policy ?? data.rolePolicy ?? 'off',
        trustDays: Number(data.trustDays ?? 30),
        trustedDevices: Array.isArray(data.trustedDevices) ? data.trustedDevices : [],
      }
    },

    setup2fa(): Promise<Setup2faResponse> {
      return client.requestJson<Setup2faResponse>('/api/profile/2fa/setup', {
        method: 'POST',
      })
    },

    async verify2fa(code: string): Promise<void> {
      await client.requestJson<{ ok: boolean }>('/api/profile/2fa/verify', {
        method: 'POST',
        body: { code: code.trim() },
      })
    },

    async disable2fa(currentPassword: string): Promise<void> {
      await client.requestJson<{ ok: boolean }>('/api/profile/2fa/disable', {
        method: 'POST',
        body: { currentPassword },
      })
    },

    async revokeTrustedDevices(): Promise<void> {
      await client.requestJson<{ ok: boolean }>('/api/profile/trusted-devices', {
        method: 'DELETE',
      })
    },
  }
}
