import { unavailableResult } from '../../../src/domain/creatorIntel/capabilities.ts'
import type { ProviderResult } from '../../../src/domain/creatorIntel/types.ts'
import { serverEnv } from '../../env.ts'
import { officialFetch } from '../../net/officialFetch.ts'
import type {
  AuthorizedResource,
  PlatformAuthAdapter,
  TokenExchangeResult,
} from './types.ts'

const AUTH_URL = 'https://www.tiktok.com/v2/auth/authorize/'
const TOKEN_URL = 'https://open.tiktokapis.com/v2/oauth/token/'
const SCOPES = ['user.info.basic', 'video.list']

async function readJson(response: Response): Promise<Record<string, unknown>> {
  return (await response.json()) as Record<string, unknown>
}

function fail(reason: string, code: ProviderResult<never>['errorCode'] = 'UNAVAILABLE'): ProviderResult<never> {
  return { ok: false, errorCode: code, unavailableReason: reason }
}

export function createTiktokAuthAdapter(): PlatformAuthAdapter {
  return {
    provider: 'tiktok',
    isConfigured() {
      return Boolean(serverEnv.tiktokOauthClientId && serverEnv.tiktokOauthClientSecret)
    },
    getAuthorizationUrl(input) {
      if (!this.isConfigured()) {
        return unavailableResult('TikTok OAuth is not configured on the server.')
      }
      const url = new URL(AUTH_URL)
      url.searchParams.set('client_key', serverEnv.tiktokOauthClientId!)
      url.searchParams.set('redirect_uri', input.redirectUri)
      url.searchParams.set('response_type', 'code')
      url.searchParams.set('scope', SCOPES.join(','))
      url.searchParams.set('state', input.state)
      url.searchParams.set('code_challenge', input.codeChallenge)
      url.searchParams.set('code_challenge_method', 'S256')
      return { ok: true, data: url.toString() }
    },
    async exchangeCode(input) {
      if (!this.isConfigured()) {
        return unavailableResult('TikTok OAuth is not configured on the server.')
      }
      const body = new URLSearchParams({
        client_key: serverEnv.tiktokOauthClientId!,
        client_secret: serverEnv.tiktokOauthClientSecret!,
        code: input.code,
        grant_type: 'authorization_code',
        redirect_uri: input.redirectUri,
        code_verifier: input.codeVerifier,
      })
      const response = await officialFetch(TOKEN_URL, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body,
      })
      const payload = await readJson(response)
      const data = (payload.data ?? payload) as Record<string, unknown>
      if (!response.ok || typeof data.access_token !== 'string') {
        return fail('TikTok token exchange failed', response.status === 401 ? 'UNAUTHORIZED' : 'UNAVAILABLE')
      }
      const accessToken = data.access_token
      const userUrl = new URL('https://open.tiktokapis.com/v2/user/info/')
      userUrl.searchParams.set('fields', 'open_id,union_id,display_name,username')
      const userResponse = await officialFetch(userUrl.toString(), {
        headers: { authorization: `Bearer ${accessToken}` },
      })
      const userPayload = await readJson(userResponse)
      const user = ((userPayload.data as { user?: Record<string, unknown> } | undefined)?.user ??
        {}) as Record<string, unknown>
      const subjectId =
        (typeof data.open_id === 'string' && data.open_id) ||
        (typeof user.open_id === 'string' && user.open_id) ||
        (typeof user.union_id === 'string' && user.union_id)
      if (!subjectId) {
        return fail('TikTok subject lookup failed')
      }
      const expiresIn = typeof data.expires_in === 'number' ? data.expires_in : Number(data.expires_in)
      const result: TokenExchangeResult = {
        accessToken,
        refreshToken: typeof data.refresh_token === 'string' ? data.refresh_token : undefined,
        expiresAt: Number.isFinite(expiresIn)
          ? new Date(Date.now() + expiresIn * 1000).toISOString()
          : undefined,
        scopes: typeof data.scope === 'string' ? data.scope.split(',') : SCOPES,
        subjectId,
      }
      return { ok: true, data: result }
    },
    async refresh(refreshToken) {
      if (!this.isConfigured()) {
        return unavailableResult('TikTok OAuth is not configured on the server.')
      }
      const body = new URLSearchParams({
        client_key: serverEnv.tiktokOauthClientId!,
        client_secret: serverEnv.tiktokOauthClientSecret!,
        grant_type: 'refresh_token',
        refresh_token: refreshToken,
      })
      const response = await officialFetch(TOKEN_URL, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body,
      })
      const payload = await readJson(response)
      const data = (payload.data ?? payload) as Record<string, unknown>
      if (!response.ok || typeof data.access_token !== 'string') {
        return fail('TikTok token refresh failed', 'UNAUTHORIZED')
      }
      const expiresIn = typeof data.expires_in === 'number' ? data.expires_in : Number(data.expires_in)
      return {
        ok: true,
        data: {
          accessToken: data.access_token,
          refreshToken: typeof data.refresh_token === 'string' ? data.refresh_token : refreshToken,
          expiresAt: Number.isFinite(expiresIn)
            ? new Date(Date.now() + expiresIn * 1000).toISOString()
            : undefined,
          scopes: typeof data.scope === 'string' ? data.scope.split(',') : SCOPES,
          subjectId: typeof data.open_id === 'string' ? data.open_id : '',
        },
      }
    },
    async revoke(accessToken) {
      const body = new URLSearchParams({
        client_key: serverEnv.tiktokOauthClientId ?? '',
        client_secret: serverEnv.tiktokOauthClientSecret ?? '',
        token: accessToken,
      })
      await officialFetch('https://open.tiktokapis.com/v2/oauth/revoke/', {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body,
      })
      return { ok: true, data: true }
    },
    async listResources(accessToken) {
      const userUrl = new URL('https://open.tiktokapis.com/v2/user/info/')
      userUrl.searchParams.set('fields', 'open_id,union_id,display_name,username')
      const response = await officialFetch(userUrl.toString(), {
        headers: { authorization: `Bearer ${accessToken}` },
      })
      const payload = await readJson(response)
      if (!response.ok) {
        return fail('Unable to read the authorized TikTok user', response.status === 401 ? 'UNAUTHORIZED' : 'FORBIDDEN')
      }
      const user = ((payload.data as { user?: Record<string, unknown> } | undefined)?.user ??
        {}) as Record<string, unknown>
      const platformUserId =
        (typeof user.open_id === 'string' && user.open_id) ||
        (typeof user.union_id === 'string' && user.union_id)
      if (!platformUserId) return { ok: true, data: [] }
      const resources: AuthorizedResource[] = [
        {
          platform: 'tiktok',
          platformUserId,
          handle: typeof user.username === 'string' ? user.username : undefined,
          displayName: typeof user.display_name === 'string' ? user.display_name : undefined,
          profileUrl:
            typeof user.username === 'string' ? `https://www.tiktok.com/@${user.username}` : undefined,
        },
      ]
      return { ok: true, data: resources }
    },
  }
}
