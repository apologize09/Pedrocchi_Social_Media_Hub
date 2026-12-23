import type {
  DiscoveredAccount,
  IntelPlatform,
  PageRequest,
  PageResult,
  ProviderCapabilities,
  ProviderContext,
  ProviderResult,
} from './types'

export type {
  DiscoveredAccount,
  IntelPlatform,
  PageRequest,
  PageResult,
  ProviderCapabilities,
  ProviderContext,
  ProviderResult,
}

export interface CreatorPlatformProvider {
  readonly platform: IntelPlatform
  capabilities(): ProviderCapabilities
  parseUrl(url: string): ProviderResult<{ kind: 'account' | 'content'; idOrHandle: string }>
  discoverAccounts(
    query: string,
    page: PageRequest,
    ctx: ProviderContext,
  ): Promise<ProviderResult<PageResult<DiscoveredAccount>>>
  importFromUrl(url: string, ctx: ProviderContext): Promise<ProviderResult<DiscoveredAccount>>
  fetchAccountProfile(
    account: { platformUserId: string },
    ctx: ProviderContext,
  ): Promise<ProviderResult<unknown>>
  fetchContentList(
    account: { platformUserId: string },
    page: PageRequest,
    ctx: ProviderContext,
  ): Promise<ProviderResult<PageResult<unknown>>>
  fetchContentMetrics(
    contents: Array<{ platformContentId: string }>,
    ctx: ProviderContext,
  ): Promise<ProviderResult<Array<Record<string, number | null>>>>
  fetchAccountMetrics(
    account: { platformUserId: string },
    ctx: ProviderContext,
  ): Promise<ProviderResult<Record<string, number | null>>>
}

export interface PlatformAuthAdapter {
  readonly provider: 'google' | 'meta' | 'tiktok'
  getAuthorizationUrl(input: { state: string; redirectUri: string }): ProviderResult<string>
  exchangeCode(input: {
    code: string
    redirectUri: string
  }): Promise<ProviderResult<{ expiresAt?: string; scopes: string[] }>>
  refresh(connectionId: string): Promise<ProviderResult<{ expiresAt?: string }>>
  revoke(connectionId: string): Promise<ProviderResult<true>>
}
