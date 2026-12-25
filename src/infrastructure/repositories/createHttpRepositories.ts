import type {
  AppRepositories,
  CreatorIntelBackupSnapshot,
  PaginatedResult,
  PostListQuery,
} from '@/application/ports'
import type {
  Asset,
  Brand,
  Campaign,
  Creator,
  MetricSnapshot,
  Post,
  Tag,
  Workspace,
} from '@/domain/entities'
import type { CreatorIntelCapabilitiesResponse } from '@/domain/creatorIntel/types'
import type { BackupRecords } from '@/domain/schemas/entities'

interface ApiSuccess<T> {
  ok: true
  data: T
}

interface ApiFailure {
  ok: false
  error: { code: string; message: string }
}

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers)
  if (init?.body != null && init.body !== '' && !headers.has('content-type')) {
    headers.set('content-type', 'application/json')
  }
  const response = await fetch(path, {
    ...init,
    headers,
  })
  const payload = (await response.json()) as ApiSuccess<T> | ApiFailure | Record<string, unknown>
  if (!response.ok || !('ok' in payload) || payload.ok !== true) {
    const nestedError =
      payload && typeof payload === 'object' && 'error' in payload ? payload.error : undefined
    const nestedMessage =
      nestedError && typeof nestedError === 'object' && nestedError && 'message' in nestedError
        ? nestedError.message
        : undefined
    const fallbackMessage =
      payload && typeof payload === 'object' && 'message' in payload ? payload.message : undefined
    const message =
      (typeof nestedMessage === 'string' && nestedMessage) ||
      (typeof fallbackMessage === 'string' && fallbackMessage) ||
      response.statusText
    throw new Error(message)
  }
  return (payload as ApiSuccess<T>).data
}

function queryString(params: Record<string, string | number | boolean | undefined>): string {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined) continue
    search.set(key, String(value))
  }
  const encoded = search.toString()
  return encoded ? `?${encoded}` : ''
}

export function createHttpRepositories(): AppRepositories {
  return {
    workspaces: {
      getPrimary: () => api<Workspace | null>('/api/workspaces/primary'),
      getById: (id) => api<Workspace>(`/api/workspaces/${id}`).catch(() => null),
      upsert: (workspace) =>
        api<Workspace>(`/api/workspaces/${workspace.id}`, {
          method: 'PUT',
          body: JSON.stringify(workspace),
        }),
      clear: async () => {
        throw new Error('Clearing workspaces is not exposed over HTTP')
      },
    },
    brands: {
      listByWorkspace: (workspaceId) =>
        api<Brand[]>(`/api/brands${queryString({ workspaceId })}`),
      getById: (id) => api<Brand>(`/api/brands/${id}`).catch(() => null),
      upsert: (brand) =>
        api<Brand>(`/api/brands/${brand.id}`, {
          method: 'PUT',
          body: JSON.stringify(brand),
        }),
      clear: async () => {
        throw new Error('Clearing brands is not exposed over HTTP')
      },
    },
    posts: {
      list: (query: PostListQuery) =>
        api<PaginatedResult<Post>>(
          `/api/posts${queryString({
            workspaceId: query.workspaceId,
            brandId: query.brandId,
            includeDeleted: query.includeDeleted,
            page: query.page,
            pageSize: query.pageSize,
            status: query.status,
            platform: query.platform,
            search: query.search,
          })}`,
        ),
      getById: async (id) => {
        try {
          return await api<Post>(`/api/posts/${id}`)
        } catch {
          return null
        }
      },
      create: (input) =>
        api<Post>('/api/posts', { method: 'POST', body: JSON.stringify(input) }),
      update: (id, input) =>
        api<Post>(`/api/posts/${id}`, { method: 'PATCH', body: JSON.stringify(input) }),
      softDelete: async (ids) => {
        await api('/api/posts/soft-delete', { method: 'POST', body: JSON.stringify({ ids }) })
      },
      restore: async (ids) => {
        await api('/api/posts/restore', { method: 'POST', body: JSON.stringify({ ids }) })
      },
      duplicate: (id) => api<Post>(`/api/posts/${id}/duplicate`, { method: 'POST' }),
      bulkUpdate: async (ids, patch) => {
        const serialized = Object.fromEntries(
          Object.entries(patch).map(([key, value]) => [key, value === undefined ? null : value]),
        )
        await api('/api/posts/bulk-update', {
          method: 'POST',
          body: JSON.stringify({ ids, patch: serialized }),
        })
      },
    },
    metricSnapshots: {
      listByPost: (postId) => api<MetricSnapshot[]>(`/api/metrics${queryString({ postId })}`),
      listByBrand: (brandId) => api<MetricSnapshot[]>(`/api/metrics${queryString({ brandId })}`),
      create: (input) =>
        api<MetricSnapshot>('/api/metrics', { method: 'POST', body: JSON.stringify(input) }),
      clear: async () => {
        throw new Error('Clearing metrics is not exposed over HTTP')
      },
    },
    creators: {
      listByBrand: (brandId, options) =>
        api<Creator[]>(
          `/api/creators${queryString({
            brandId,
            includeDeleted: options?.includeDeleted,
          })}`,
        ),
      getById: async (id) => {
        try {
          return await api<Creator>(`/api/creators/${id}`)
        } catch {
          return null
        }
      },
      upsert: (creator) =>
        api<Creator>(`/api/creators/${creator.id}`, {
          method: 'PUT',
          body: JSON.stringify(creator),
        }),
      softDelete: async (id) => {
        await api(`/api/creators/${id}/soft-delete`, { method: 'POST' })
      },
      clear: async () => {
        throw new Error('Clearing creators is not exposed over HTTP')
      },
    },
    campaigns: {
      listByBrand: (brandId) => api<Campaign[]>(`/api/campaigns${queryString({ brandId })}`),
      getById: async (id) => {
        try {
          return await api<Campaign>(`/api/campaigns/${id}`)
        } catch {
          return null
        }
      },
      upsert: (campaign) =>
        api<Campaign>(`/api/campaigns/${campaign.id}`, {
          method: 'PUT',
          body: JSON.stringify(campaign),
        }),
      clear: async () => {
        throw new Error('Clearing campaigns is not exposed over HTTP')
      },
    },
    assets: {
      listByBrand: (brandId) => api<Asset[]>(`/api/assets${queryString({ brandId })}`),
      getById: async (id) => {
        try {
          return await api<Asset>(`/api/assets/${id}`)
        } catch {
          return null
        }
      },
      upsert: (asset) =>
        api<Asset>(`/api/assets/${asset.id}`, {
          method: 'PUT',
          body: JSON.stringify(asset),
        }),
      clear: async () => {
        throw new Error('Clearing assets is not exposed over HTTP')
      },
    },
    tags: {
      listByBrand: (brandId) => api<Tag[]>(`/api/tags${queryString({ brandId })}`),
      getById: async (id) => {
        try {
          return await api<Tag>(`/api/tags/${id}`)
        } catch {
          return null
        }
      },
      upsert: (tag) =>
        api<Tag>(`/api/tags/${tag.id}`, {
          method: 'PUT',
          body: JSON.stringify(tag),
        }),
      clear: async () => {
        throw new Error('Clearing tags is not exposed over HTTP')
      },
    },
    backup: {
      exportBackup: () => api<BackupRecords>('/api/backup'),
      restoreBackup: async (backup) => {
        await api('/api/backup/restore', {
          method: 'POST',
          body: JSON.stringify(backup),
        })
      },
      snapshotCreatorIntel: () => api<CreatorIntelBackupSnapshot | null>('/api/backup/intel-snapshot'),
      restoreCreatorIntelSnapshot: async (snapshot) => {
        await api('/api/backup/intel-restore', {
          method: 'POST',
          body: JSON.stringify(snapshot),
        })
      },
      previewBackup: (backup) => ({
        brands: backup.brands.length,
        posts: backup.posts.length,
        metricSnapshots: backup.metricSnapshots.length,
        creators: backup.creators.length,
        campaigns: backup.campaigns.length,
        assets: backup.assets.length,
        tags: backup.tags.length,
      }),
    },
  }
}

export interface CreatorIntelCandidate {
  id: string
  workspaceId: string
  brandId: string
  platform: string
  platformUserId: string | null
  dedupeKey: string
  handle: string | null
  displayName: string | null
  profileUrl: string | null
  source: string
  query: string | null
  status: string
  matchedCreatorId: string | null
  createdAt: string
  updatedAt: string
  decidedAt: string | null
}

export interface CreatorIntelAccount {
  id: string
  workspaceId: string
  brandId: string
  creatorId: string
  platform: string
  platformUserId: string
  handle: string | null
  displayName: string | null
  profileUrl: string | null
  avatarUrl: string | null
  bio: string | null
  followerCount: number | null
  followingCount: number | null
  contentCount: number | null
  verified: boolean | null
  profilePublic: boolean | null
  profileFetchedAt: string | null
  profileSource: string | null
  profileFetchStatus: string | null
  profileMissingFields: string[]
  profileFailureReason: string | null
  resourceType: string
  status: string
  discoverySource: string
  connectionId: string | null
  createdAt: string
  updatedAt: string
}

export interface CreatorPublicProfilePreview {
  parsed: {
    platform: string
    kind: string
    handle?: string
    platformUserId?: string
    profileUrl: string
  }
  profile: {
    platform: string
    profileUrl: string
    handle: string | null
    platformUserId: string | null
    displayName: string | null
    avatarUrl: string | null
    bio: string | null
    followerCount: number | null
    followingCount: number | null
    contentCount: number | null
    verified: boolean | null
    profilePublic: boolean | null
    fetchStatus: string
    missingFields: string[]
    fetchedAt: string
    source: string
    failureReason: string | null
  }
}

export interface CreatorIntelConnection {
  id: string
  provider: string
  status: string
  externalSubjectId: string | null
  expiresAt: string | null
}

export interface CreatorIntelResource {
  platform: string
  platformUserId: string
  handle: string | null
  displayName: string | null
  profileUrl: string | null
  parentPlatformUserId: string | null
}

export interface CreatorIntelContent {
  id: string
  platform: string
  title: string | null
  permalink: string | null
  publishedAt: string | null
  views: string | null
  likes: string | null
  comments: string | null
  reach: string | null
  impressions: string | null
}

export interface CreatorIntelSyncJob {
  id: string
  brandId?: string
  creatorId?: string | null
  platformAccountId: string | null
  platform?: string | null
  jobType?: string
  status: string
  attempt?: number
  pageCursor?: string | null
  errorCode: string | null
  errorMessage: string | null
  createdAt?: string
  updatedAt?: string
  finishedAt?: string | null
}

export interface CreatorIntelSyncLog {
  id: string
  jobId: string
  level: string
  message: string
  code: string | null
  createdAt: string
}

export interface CreatorIntelSearchResult {
  items: CreatorIntelCandidate[]
  nextCursor: string | null
  pageSize: number
  query: string
  platform: string
}

export async function fetchCreatorIntelCapabilities(brandId: string) {
  return api<CreatorIntelCapabilitiesResponse>(
    `/api/creator-intel/capabilities${queryString({ brandId })}`,
  )
}

export async function importCreatorDiscoveryUrl(input: {
  brandId: string
  url: string
  platform?: string
}) {
  return api<CreatorIntelCandidate>('/api/creator-discovery/import-url', {
    method: 'POST',
    body: JSON.stringify(input),
  })
}

export async function searchCreatorDiscovery(input: {
  brandId: string
  platform: string
  query: string
  cursor?: string
  pageSize?: number
}) {
  return api<CreatorIntelSearchResult>('/api/creator-discovery/search', {
    method: 'POST',
    body: JSON.stringify(input),
  })
}

export async function listCreatorDiscoveryCandidates(input: {
  brandId: string
  status?: string
  page?: number
  pageSize?: number
}) {
  return api<{ items: CreatorIntelCandidate[]; total: number; page: number; pageSize: number }>(
    `/api/creator-discovery/candidates${queryString(input)}`,
  )
}

export async function acceptCreatorDiscoveryCandidate(input: {
  id: string
  brandId: string
  creatorId: string
}) {
  return api<{ candidate: CreatorIntelCandidate; account: CreatorIntelAccount }>(
    `/api/creator-discovery/candidates/${input.id}/accept`,
    {
      method: 'POST',
      body: JSON.stringify({ brandId: input.brandId, creatorId: input.creatorId }),
    },
  )
}

export async function rejectCreatorDiscoveryCandidate(input: { id: string; brandId: string }) {
  return api<CreatorIntelCandidate>(`/api/creator-discovery/candidates/${input.id}/reject`, {
    method: 'POST',
    body: JSON.stringify({ brandId: input.brandId }),
  })
}

export async function deleteCreatorDiscoveryCandidate(input: {
  id: string
  brandId: string
}) {
  return api<{ id: string }>(`/api/creator-discovery/candidates/${input.id}/delete`, {
    method: 'POST',
    body: JSON.stringify({ brandId: input.brandId }),
  })
}

export async function listCreatorPlatformAccounts(input: { creatorId: string; brandId: string }) {
  return api<CreatorIntelAccount[]>(
    `/api/creators/${input.creatorId}/accounts${queryString({ brandId: input.brandId })}`,
  )
}

export async function bindCreatorPlatformAccount(input: {
  creatorId: string
  brandId: string
  url: string
}) {
  return api<CreatorIntelAccount>(`/api/creators/${input.creatorId}/accounts`, {
    method: 'POST',
    body: JSON.stringify({ brandId: input.brandId, url: input.url }),
  })
}

export async function previewCreatorPublicProfile(input: { brandId: string; url: string }) {
  return api<CreatorPublicProfilePreview>('/api/creator-discovery/profile-preview', {
    method: 'POST',
    body: JSON.stringify(input),
  })
}

export async function refreshCreatorPublicProfile(input: {
  creatorId: string
  accountId: string
  brandId: string
}) {
  return api<CreatorIntelAccount>(
    `/api/creators/${input.creatorId}/accounts/${input.accountId}/refresh-profile`,
    {
      method: 'POST',
      body: JSON.stringify({ brandId: input.brandId }),
    },
  )
}

export interface PlatformOauthProviderStatus {
  clientId: string | null
  secretConfigured: boolean
  configured: boolean
}

export interface PlatformOauthSettingsStatus {
  vaultConfigured: boolean
  vaultKeyId: string | null
  youtubeApiKeyConfigured: boolean
  google: PlatformOauthProviderStatus
  meta: PlatformOauthProviderStatus
  tiktok: PlatformOauthProviderStatus
  oauthRedirectUri: string
  oauthSuccessRedirect: string
}

export async function fetchPlatformOauthSettings() {
  return api<PlatformOauthSettingsStatus>('/api/platform-oauth/settings')
}

export async function savePlatformOauthSettings(input: {
  youtubeApiKey?: string
  googleClientId?: string
  googleClientSecret?: string
  metaClientId?: string
  metaClientSecret?: string
  tiktokClientId?: string
  tiktokClientSecret?: string
  tokenEncryptionKey?: string
  generateVaultKey?: boolean
  confirmRotateVault?: boolean
  oauthRedirectUri?: string
  oauthSuccessRedirect?: string
}) {
  return api<PlatformOauthSettingsStatus>('/api/platform-oauth/settings', {
    method: 'PUT',
    body: JSON.stringify(input),
  })
}

export async function startPlatformAuthorization(input: { provider: string; brandId: string }) {
  return api<{ connectionId: string; authorizationUrl: string }>(
    `/api/platform-authorizations/${input.provider}/start`,
    {
      method: 'POST',
      body: JSON.stringify({ brandId: input.brandId }),
    },
  )
}

export async function listPlatformAuthorizations(brandId: string) {
  return api<CreatorIntelConnection[]>(`/api/platform-authorizations${queryString({ brandId })}`)
}

export async function listAuthorizationResources(input: { connectionId: string; brandId: string }) {
  return api<CreatorIntelResource[]>(
    `/api/platform-authorizations/${input.connectionId}/resources${queryString({ brandId: input.brandId })}`,
  )
}

export async function bindAuthorizationResource(input: {
  connectionId: string
  brandId: string
  creatorId: string
  platform: string
  platformUserId: string
}) {
  return api<{ id: string }>(`/api/platform-authorizations/${input.connectionId}/bind`, {
    method: 'POST',
    body: JSON.stringify({
      brandId: input.brandId,
      creatorId: input.creatorId,
      platform: input.platform,
      platformUserId: input.platformUserId,
    }),
  })
}

export async function revokePlatformAuthorization(input: { connectionId: string; brandId: string }) {
  return api<CreatorIntelConnection>(`/api/platform-authorizations/${input.connectionId}/revoke`, {
    method: 'POST',
    body: JSON.stringify({ brandId: input.brandId }),
  })
}

export async function enqueueCreatorSyncJob(input: { brandId: string; platformAccountId: string }) {
  return api<CreatorIntelSyncJob>('/api/creator-sync/jobs', {
    method: 'POST',
    body: JSON.stringify(input),
  })
}

export async function listCreatorSyncJobs(brandId: string) {
  return api<CreatorIntelSyncJob[]>(`/api/creator-sync/jobs${queryString({ brandId })}`)
}

export async function listCreatorSyncJobLogs(input: { jobId: string; brandId: string }) {
  return api<CreatorIntelSyncLog[]>(
    `/api/creator-sync/jobs/${input.jobId}/logs${queryString({ brandId: input.brandId })}`,
  )
}

export async function retryCreatorSyncJob(input: { jobId: string; brandId: string }) {
  return api<CreatorIntelSyncJob>(`/api/creator-sync/jobs/${input.jobId}/retry`, {
    method: 'POST',
    body: JSON.stringify({ brandId: input.brandId }),
  })
}

export async function listCreatorContents(input: { creatorId: string; brandId: string }) {
  return api<CreatorIntelContent[]>(
    `/api/creators/${input.creatorId}/contents${queryString({ brandId: input.brandId })}`,
  )
}

export interface CreatorIntelAnalyticsResponse {
  brandId: string
  contentCount: number
  accountCount: number
  totals: {
    views: string | null
    reach: string | null
    impressions: string | null
    likes: string | null
    comments: string | null
    shares: string | null
    saves: string | null
  }
  coverage: Record<string, { knownCount: number; missingCount: number }>
  followerCount: string | null
  followerCoverage: { knownCount: number; missingCount: number }
  byPlatform: Array<{
    platform: string
    contentCount: number
    views: string | null
    likes: string | null
    comments: string | null
  }>
  byCreator: Array<{
    creatorId: string
    creatorName: string
    creatorDeleted?: boolean
    contentCount: number
    views: string | null
    likes: string | null
    comments: string | null
  }>
  topContents: Array<{
    id: string
    creatorId?: string
    creatorName: string
    creatorDeleted?: boolean
    platformAccountId?: string
    platform: string
    title: string | null
    views: string | null
    likes: string | null
    comments: string | null
    reach: string | null
    impressions: string | null
  }>
  orphanedAccounts?: Array<{
    id: string
    creatorId: string
    creatorName: string
    platform: string
    handle: string | null
    displayName: string | null
    profileUrl: string | null
    contentCount: number
  }>
  trend: Array<{
    captureBucket: string
    views: string | null
    likes: string | null
  }>
}

export async function rebindCreatorPlatformAccount(input: {
  accountId: string
  brandId: string
  creatorId: string
}) {
  return api<CreatorIntelAccount>(`/api/creator-accounts/${input.accountId}/rebind`, {
    method: 'POST',
    body: JSON.stringify({ brandId: input.brandId, creatorId: input.creatorId }),
  })
}

export interface CreatorIntelInsight {
  id: string
  category: 'executive_summary' | 'what_worked' | 'creator' | 'data_limitation'
  code:
    | 'no_authorization'
    | 'no_authorized_content'
    | 'missing_views'
    | 'top_content'
    | 'top_creator'
    | 'follower_snapshot'
    | 'small_sample'
    | 'authorized_summary'
  params: Record<string, string>
  evidence: Array<{
    label: string
    value: string
    source: string
    capturedAt: string | null
  }>
  confidence: 'high' | 'medium' | 'low'
  sampleSize: number
  source: string
  capturedAt: string | null
}

export interface CreatorIntelInsightsResponse {
  brandId: string
  generatedAt: string
  provider: string
  source: string
  authorizedAccountCount: number
  unauthorizedAccountCount: number
  contentCount: number
  insights: CreatorIntelInsight[]
}

export async function fetchCreatorIntelInsights(brandId: string) {
  return api<CreatorIntelInsightsResponse>(
    `/api/creator-intel/insights${queryString({ brandId })}`,
  )
}

export async function fetchCreatorIntelAnalytics(input: {
  brandId: string
  platform?: string
  creatorId?: string
}) {
  return api<CreatorIntelAnalyticsResponse>(
    `/api/creator-intel/analytics${queryString(input)}`,
  )
}

export async function fetchMigrationStatus() {
  return api<{
    migrated: boolean
    sqliteCounts: { workspaces: number; posts: number }
  }>('/api/migration/status')
}

export async function importBackupToSqlite(backup: unknown) {
  return api<{
    idempotent: boolean
    runId: string
    counts: { posts: number }
  }>('/api/migration/import', {
    method: 'POST',
    body: JSON.stringify(backup),
  })
}
