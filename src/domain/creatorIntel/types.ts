import type { Platform } from '@/domain/enums'

export type IntelPlatform = Platform

export type ProviderErrorCode =
  | 'UNAVAILABLE'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'RATE_LIMITED'
  | 'QUOTA_EXCEEDED'
  | 'TRANSIENT'
  | 'INVALID_URL'

export interface ProviderCapabilities {
  platform: IntelPlatform
  publicAccountDiscovery: boolean
  urlImport: boolean
  fetchAccountProfile: boolean
  fetchContentList: boolean
  fetchContentMetrics: boolean
  fetchAccountMetrics: boolean
  supportsIncrementalSync: boolean
  supportsBatchMetrics: boolean
  requiresOauth: boolean
  requiresPlatformReview: boolean
  notes: string[]
}

export interface PageRequest {
  cursor?: string
  pageSize?: number
  publishedAfter?: string
}

export interface PageResult<T> {
  items: T[]
  nextCursor?: string
}

export interface ProviderResult<T> {
  ok: boolean
  errorCode?: ProviderErrorCode
  unavailableReason?: string
  retryAfterSeconds?: number
  quotaRemaining?: number
  data?: T
}

export interface DiscoveredAccount {
  platform: IntelPlatform
  platformUserId?: string
  handle?: string
  displayName?: string
  profileUrl?: string
  raw: unknown
}

export interface ProviderContext {
  workspaceId: string
  brandId: string
  authorizationId?: string
}

export interface CreatorIntelOauthStatus {
  google: boolean
  meta: boolean
  tiktok: boolean
}

export interface CreatorIntelCapabilitiesResponse {
  backend: 'sqlite'
  brandId: string
  workspaceId: string
  youtubeApiKeyConfigured: boolean
  oauthConfigured: CreatorIntelOauthStatus
  platforms: ProviderCapabilities[]
}
