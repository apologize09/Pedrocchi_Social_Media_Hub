import { unavailableResult } from '../../../src/domain/creatorIntel/capabilities.ts'
import type { ProviderResult } from '../../../src/domain/creatorIntel/types.ts'
import { serverEnv } from '../../env.ts'
import { officialFetch } from '../../net/officialFetch.ts'
import type {
  AuthorizedResource,
  PlatformAuthAdapter,
  TokenExchangeResult,
} from './types.ts'

const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth'
const TOKEN_URL = 'https://oauth2.googleapis.com/token'
const REVOKE_URL = 'https://oauth2.googleapis.com/revoke'
const SCOPES = [
  'openid',
  'https://www.googleapis.com/auth/userinfo.profile',
  'https://www.googleapis.com/auth/youtube.readonly',
]

async function readJson(response: Response): Promise<Record<string, unknown>> {
  return (await response.json()) as Record<string, unknown>
}

function fail(reason: string, code: ProviderResult<never>['errorCode'] = 'UNAVAILABLE'): ProviderResult<never> {
  return { ok: false, errorCode: code, unavailableReason: reason }
}

export function createGoogleAuthAdapter(): PlatformAuthAdapter {
  return {
    provider: 'google',
    isConfigured() {
      return Boolean(serverEnv.googleOauthClientId && serverEnv.googleOauthClientSecret)
    },
    getAuthorizationUrl(input) {
      if (!this.isConfigured()) {
        return unavailableResult('Google OAuth is not configured on the server.')
      }
      const url = new URL(AUTH_URL)
      url.searchParams.set('client_id', serverEnv.googleOauthClientId!)
      url.searchParams.set('redirect_uri', input.redirectUri)
      url.searchParams.set('response_type', 'code')
      url.searchParams.set('scope', SCOPES.join(' '))
      url.searchParams.set('state', input.state)
      url.searchParams.set('code_challenge', input.codeChallenge)
      url.searchParams.set('code_challenge_method', 'S256')
      url.searchParams.set('access_type', 'offline')
      url.searchParams.set('prompt', 'consent')
      return { ok: true, data: url.toString() }
    },
    async exchangeCode(input) {
      if (!this.isConfigured()) {
        return unavailableResult('Google OAuth is not configured on the server.')
      }
      const body = new URLSearchParams({
        client_id: serverEnv.googleOauthClientId!,
        client_secret: serverEnv.googleOauthClientSecret!,
        code: input.code,
        code_verifier: input.codeVerifier,
        grant_type: 'authorization_code',
        redirect_uri: input.redirectUri,
      })
      const response = await officialFetch(TOKEN_URL, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body,
      })
      const payload = await readJson(response)
      if (!response.ok || typeof payload.access_token !== 'string') {
        return fail('Google token exchange failed', response.status === 401 ? 'UNAUTHORIZED' : 'UNAVAILABLE')
      }
      const accessToken = payload.access_token
      const userResponse = await officialFetch('https://www.googleapis.com/oauth2/v3/userinfo', {
        headers: { authorization: `Bearer ${accessToken}` },
      })
      const user = await readJson(userResponse)
      if (!userResponse.ok || typeof user.sub !== 'string') {
        return fail('Google subject lookup failed')
      }
      const expiresIn = typeof payload.expires_in === 'number' ? payload.expires_in : Number(payload.expires_in)
      const result: TokenExchangeResult = {
        accessToken,
        refreshToken: typeof payload.refresh_token === 'string' ? payload.refresh_token : undefined,
        expiresAt: Number.isFinite(expiresIn)
          ? new Date(Date.now() + expiresIn * 1000).toISOString()
          : undefined,
        scopes: typeof payload.scope === 'string' ? payload.scope.split(' ') : SCOPES,
        subjectId: user.sub,
      }
      return { ok: true, data: result }
    },
    async refresh(refreshToken) {
      if (!this.isConfigured()) {
        return unavailableResult('Google OAuth is not configured on the server.')
      }
      const body = new URLSearchParams({
        client_id: serverEnv.googleOauthClientId!,
        client_secret: serverEnv.googleOauthClientSecret!,
        refresh_token: refreshToken,
        grant_type: 'refresh_token',
      })
      const response = await officialFetch(TOKEN_URL, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body,
      })
      const payload = await readJson(response)
      if (!response.ok || typeof payload.access_token !== 'string') {
        return fail('Google token refresh failed', 'UNAUTHORIZED')
      }
      const expiresIn = typeof payload.expires_in === 'number' ? payload.expires_in : Number(payload.expires_in)
      return {
        ok: true,
        data: {
          accessToken: payload.access_token,
          refreshToken,
          expiresAt: Number.isFinite(expiresIn)
            ? new Date(Date.now() + expiresIn * 1000).toISOString()
            : undefined,
          scopes: typeof payload.scope === 'string' ? payload.scope.split(' ') : SCOPES,
          subjectId: '',
        },
      }
    },
    async revoke(accessToken) {
      const url = new URL(REVOKE_URL)
      url.searchParams.set('token', accessToken)
      await officialFetch(url.toString(), { method: 'POST' })
      return { ok: true, data: true }
    },
    async listResources(accessToken) {
      const url = new URL('https://www.googleapis.com/youtube/v3/channels')
      url.searchParams.set('part', 'id,snippet')
      url.searchParams.set('mine', 'true')
      const response = await officialFetch(url.toString(), {
        headers: { authorization: `Bearer ${accessToken}` },
      })
      const payload = await readJson(response)
      if (!response.ok) {
        return fail('Unable to list authorized YouTube channels', response.status === 401 ? 'UNAUTHORIZED' : 'FORBIDDEN')
      }
      const items = Array.isArray(payload.items) ? payload.items : []
      const resources: AuthorizedResource[] = items.flatMap((item) => {
        const row = item as { id?: string; snippet?: { title?: string; customUrl?: string } }
        if (!row.id) return []
        return [
          {
            platform: 'youtube' as const,
            platformUserId: row.id,
            handle: row.snippet?.customUrl,
            displayName: row.snippet?.title,
            profileUrl: `https://www.youtube.com/channel/${row.id}`,
          },
        ]
      })
      return { ok: true, data: resources }
    },
  }
}
