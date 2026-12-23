import { unavailableResult } from '../../../src/domain/creatorIntel/capabilities.ts'
import type { ProviderResult } from '../../../src/domain/creatorIntel/types.ts'
import { serverEnv } from '../../env.ts'
import { officialFetch } from '../../net/officialFetch.ts'
import type {
  AuthorizedResource,
  PlatformAuthAdapter,
  TokenExchangeResult,
} from './types.ts'

const AUTH_URL = 'https://www.facebook.com/v21.0/dialog/oauth'
const TOKEN_URL = 'https://graph.facebook.com/v21.0/oauth/access_token'
const SCOPES = [
  'pages_show_list',
  'pages_read_engagement',
  'instagram_basic',
  'instagram_manage_insights',
  'read_insights',
]

async function readJson(response: Response): Promise<Record<string, unknown>> {
  return (await response.json()) as Record<string, unknown>
}

function fail(reason: string, code: ProviderResult<never>['errorCode'] = 'UNAVAILABLE'): ProviderResult<never> {
  return { ok: false, errorCode: code, unavailableReason: reason }
}

export function createMetaAuthAdapter(): PlatformAuthAdapter {
  return {
    provider: 'meta',
    isConfigured() {
      return Boolean(serverEnv.metaOauthClientId && serverEnv.metaOauthClientSecret)
    },
    getAuthorizationUrl(input) {
      if (!this.isConfigured()) {
        return unavailableResult('Meta OAuth is not configured on the server.')
      }
      const url = new URL(AUTH_URL)
      url.searchParams.set('client_id', serverEnv.metaOauthClientId!)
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
        return unavailableResult('Meta OAuth is not configured on the server.')
      }
      const url = new URL(TOKEN_URL)
      url.searchParams.set('client_id', serverEnv.metaOauthClientId!)
      url.searchParams.set('client_secret', serverEnv.metaOauthClientSecret!)
      url.searchParams.set('redirect_uri', input.redirectUri)
      url.searchParams.set('code', input.code)
      url.searchParams.set('code_verifier', input.codeVerifier)
      const response = await officialFetch(url.toString())
      const payload = await readJson(response)
      if (!response.ok || typeof payload.access_token !== 'string') {
        return fail('Meta token exchange failed', response.status === 401 ? 'UNAUTHORIZED' : 'UNAVAILABLE')
      }
      const accessToken = payload.access_token
      const meUrl = new URL('https://graph.facebook.com/v21.0/me')
      meUrl.searchParams.set('fields', 'id,name')
      meUrl.searchParams.set('access_token', accessToken)
      const meResponse = await officialFetch(meUrl.toString())
      const me = await readJson(meResponse)
      if (!meResponse.ok || typeof me.id !== 'string') {
        return fail('Meta subject lookup failed')
      }
      const expiresIn = typeof payload.expires_in === 'number' ? payload.expires_in : Number(payload.expires_in)
      const result: TokenExchangeResult = {
        accessToken,
        expiresAt: Number.isFinite(expiresIn)
          ? new Date(Date.now() + expiresIn * 1000).toISOString()
          : undefined,
        scopes: SCOPES,
        subjectId: me.id,
      }
      return { ok: true, data: result }
    },
    async refresh() {
      return unavailableResult('Meta long-lived token refresh is not enabled in this local flow.')
    },
    async revoke(accessToken) {
      const url = new URL('https://graph.facebook.com/v21.0/me/permissions')
      url.searchParams.set('access_token', accessToken)
      await officialFetch(url.toString(), { method: 'DELETE' })
      return { ok: true, data: true }
    },
    async listResources(accessToken) {
      const url = new URL('https://graph.facebook.com/v21.0/me/accounts')
      url.searchParams.set(
        'fields',
        'id,name,access_token,instagram_business_account{id,username,name}',
      )
      url.searchParams.set('access_token', accessToken)
      const response = await officialFetch(url.toString())
      const payload = await readJson(response)
      if (!response.ok) {
        return fail('Unable to list authorized Pages', response.status === 401 ? 'UNAUTHORIZED' : 'FORBIDDEN')
      }
      const resources: AuthorizedResource[] = []
      for (const item of Array.isArray(payload.data) ? payload.data : []) {
        const page = item as {
          id?: string
          name?: string
          access_token?: string
          instagram_business_account?: { id?: string; username?: string; name?: string }
        }
        if (!page.id) continue
        resources.push({
          platform: 'facebook',
          platformUserId: page.id,
          displayName: page.name,
          profileUrl: `https://www.facebook.com/${page.id}`,
          resourceToken: page.access_token,
        })
        const ig = page.instagram_business_account
        if (ig?.id) {
          resources.push({
            platform: 'instagram',
            platformUserId: ig.id,
            handle: ig.username,
            displayName: ig.name ?? ig.username,
            profileUrl: ig.username ? `https://www.instagram.com/${ig.username}/` : undefined,
            parentPlatformUserId: page.id,
            resourceToken: page.access_token,
          })
        }
      }
      return { ok: true, data: resources }
    },
  }
}
