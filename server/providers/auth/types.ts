import type { ProviderResult } from '../../../src/domain/creatorIntel/types.ts'

export type AuthProviderId = 'google' | 'meta' | 'tiktok'

export interface TokenExchangeResult {
  accessToken: string
  refreshToken?: string
  expiresAt?: string
  scopes: string[]
  subjectId: string
}

export interface AuthorizedResource {
  platform: 'youtube' | 'instagram' | 'facebook' | 'tiktok'
  platformUserId: string
  handle?: string
  displayName?: string
  profileUrl?: string
  parentPlatformUserId?: string
  resourceToken?: string
}

export interface PlatformAuthAdapter {
  readonly provider: AuthProviderId
  isConfigured(): boolean
  getAuthorizationUrl(input: {
    state: string
    redirectUri: string
    codeChallenge: string
  }): ProviderResult<string>
  exchangeCode(input: {
    code: string
    redirectUri: string
    codeVerifier: string
  }): Promise<ProviderResult<TokenExchangeResult>>
  refresh(refreshToken: string): Promise<ProviderResult<TokenExchangeResult>>
  revoke(accessToken: string): Promise<ProviderResult<true>>
  listResources(accessToken: string): Promise<ProviderResult<AuthorizedResource[]>>
}
