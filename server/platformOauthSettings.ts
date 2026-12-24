import { randomBytes } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'

import { isTokenVaultConfigured } from './crypto/tokenVault.ts'
import {
  PLATFORM_OAUTH_ENV_KEYS,
  platformOauthEnvPath,
  serverEnv,
  type PlatformOauthEnvKey,
} from './env.ts'
import { ApiError } from './http.ts'
import { isAllowedLocalOrigin } from './localOrigin.ts'

const LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]'])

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

export interface PlatformOauthSettingsInput {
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
}

function providerStatus(
  clientId: string | undefined,
  secret: string | undefined,
): PlatformOauthProviderStatus {
  return {
    clientId: clientId ?? null,
    secretConfigured: Boolean(secret),
    configured: Boolean(clientId && secret),
  }
}

export function readPlatformOauthSettings(): PlatformOauthSettingsStatus {
  return {
    vaultConfigured: isTokenVaultConfigured(),
    vaultKeyId: serverEnv.tokenEncryptionKeyId ?? null,
    youtubeApiKeyConfigured: Boolean(serverEnv.youtubeApiKey),
    google: providerStatus(serverEnv.googleOauthClientId, serverEnv.googleOauthClientSecret),
    meta: providerStatus(serverEnv.metaOauthClientId, serverEnv.metaOauthClientSecret),
    tiktok: providerStatus(serverEnv.tiktokOauthClientId, serverEnv.tiktokOauthClientSecret),
    oauthRedirectUri: serverEnv.oauthRedirectUri,
    oauthSuccessRedirect: serverEnv.oauthSuccessRedirect,
  }
}

function trimValue(value: string | undefined): string | undefined {
  if (value === undefined) return undefined
  const trimmed = value.trim()
  return trimmed ? trimmed : undefined
}

function assertNoNewlines(value: string, field: string) {
  if (/[\r\n]/.test(value)) {
    throw new ApiError(400, 'VALIDATION_ERROR', `${field} cannot contain line breaks`)
  }
}

function assertLocalHttpUrl(value: string, field: string, pathname: string) {
  let parsed: URL
  try {
    parsed = new URL(value)
  } catch {
    throw new ApiError(400, 'VALIDATION_ERROR', `${field} is not a valid URL`)
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new ApiError(400, 'VALIDATION_ERROR', `${field} must be a local http URL`)
  }
  if (!LOCAL_HOSTS.has(parsed.hostname) || !isAllowedLocalOrigin(parsed.origin)) {
    throw new ApiError(400, 'VALIDATION_ERROR', `${field} must stay on this machine`)
  }
  if (parsed.username || parsed.password || parsed.search || parsed.hash) {
    throw new ApiError(400, 'VALIDATION_ERROR', `${field} cannot include credentials or query values`)
  }
  if (parsed.pathname !== pathname) {
    throw new ApiError(400, 'VALIDATION_ERROR', `${field} path must be ${pathname}`)
  }
}

function assertVaultKey(value: string) {
  assertNoNewlines(value, 'tokenEncryptionKey')
  if (/^[0-9a-fA-F]{64}$/.test(value)) return
  try {
    if (Buffer.from(value, 'base64').length === 32) return
  } catch {
    // Fall through to utf8 length check.
  }
  if (Buffer.from(value, 'utf8').length === 32) return
  throw new ApiError(400, 'VALIDATION_ERROR', 'TOKEN_ENCRYPTION_KEY must be 32 bytes')
}

function quoteEnvValue(value: string): string {
  if (value === '' || /[\s#"']/.test(value)) return JSON.stringify(value)
  return value
}

function upsertEnvFile(filePath: string, updates: Partial<Record<PlatformOauthEnvKey, string>>) {
  const existing = existsSync(filePath)
    ? readFileSync(filePath, 'utf8')
    : existsSync(path.join(serverEnv.rootDir, '.env.example'))
      ? readFileSync(path.join(serverEnv.rootDir, '.env.example'), 'utf8')
      : ''
  const lines = existing.split('\n')
  const pending = new Map(Object.entries(updates) as Array<[PlatformOauthEnvKey, string]>)

  const next = lines.map((line) => {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) return line
    const separator = trimmed.indexOf('=')
    if (separator <= 0) return line
    const key = trimmed.slice(0, separator).trim() as PlatformOauthEnvKey
    if (!pending.has(key)) return line
    const value = pending.get(key)!
    pending.delete(key)
    return `${key}=${quoteEnvValue(value)}`
  })

  if (pending.size > 0) {
    if (next.length > 0 && next[next.length - 1] !== '') next.push('')
    next.push('# Saved from local Settings. Do not commit this file.')
    for (const [key, value] of pending) {
      next.push(`${key}=${quoteEnvValue(value)}`)
    }
    next.push('')
  }

  writeFileSync(filePath, next.join('\n'), { encoding: 'utf8', mode: 0o600 })
}

function applyEnvUpdates(updates: Partial<Record<PlatformOauthEnvKey, string>>) {
  for (const key of PLATFORM_OAUTH_ENV_KEYS) {
    const value = updates[key]
    if (value === undefined) continue
    process.env[key] = value
  }
}

export function savePlatformOauthSettings(input: PlatformOauthSettingsInput): PlatformOauthSettingsStatus {
  const updates: Partial<Record<PlatformOauthEnvKey, string>> = {}

  const youtubeApiKey = trimValue(input.youtubeApiKey)
  if (youtubeApiKey) {
    assertNoNewlines(youtubeApiKey, 'youtubeApiKey')
    updates.YOUTUBE_API_KEY = youtubeApiKey
  }

  const googleClientId = trimValue(input.googleClientId)
  const googleClientSecret = trimValue(input.googleClientSecret)
  if (googleClientId) {
    assertNoNewlines(googleClientId, 'googleClientId')
    updates.GOOGLE_OAUTH_CLIENT_ID = googleClientId
  }
  if (googleClientSecret) {
    assertNoNewlines(googleClientSecret, 'googleClientSecret')
    updates.GOOGLE_OAUTH_CLIENT_SECRET = googleClientSecret
  }

  const metaClientId = trimValue(input.metaClientId)
  const metaClientSecret = trimValue(input.metaClientSecret)
  if (metaClientId) {
    assertNoNewlines(metaClientId, 'metaClientId')
    updates.META_OAUTH_CLIENT_ID = metaClientId
  }
  if (metaClientSecret) {
    assertNoNewlines(metaClientSecret, 'metaClientSecret')
    updates.META_OAUTH_CLIENT_SECRET = metaClientSecret
  }

  const tiktokClientId = trimValue(input.tiktokClientId)
  const tiktokClientSecret = trimValue(input.tiktokClientSecret)
  if (tiktokClientId) {
    assertNoNewlines(tiktokClientId, 'tiktokClientId')
    updates.TIKTOK_OAUTH_CLIENT_ID = tiktokClientId
  }
  if (tiktokClientSecret) {
    assertNoNewlines(tiktokClientSecret, 'tiktokClientSecret')
    updates.TIKTOK_OAUTH_CLIENT_SECRET = tiktokClientSecret
  }

  const oauthRedirectUri = trimValue(input.oauthRedirectUri)
  if (oauthRedirectUri) {
    assertLocalHttpUrl(oauthRedirectUri, 'oauthRedirectUri', '/api/platform-authorizations/callback')
    updates.OAUTH_REDIRECT_URI = oauthRedirectUri
  }

  const oauthSuccessRedirect = trimValue(input.oauthSuccessRedirect)
  if (oauthSuccessRedirect) {
    assertLocalHttpUrl(oauthSuccessRedirect, 'oauthSuccessRedirect', '/creators')
    updates.OAUTH_SUCCESS_REDIRECT = oauthSuccessRedirect
  }

  const tokenEncryptionKey = trimValue(input.tokenEncryptionKey)
  if (tokenEncryptionKey) {
    assertVaultKey(tokenEncryptionKey)
    if (isTokenVaultConfigured() && tokenEncryptionKey !== serverEnv.tokenEncryptionKey) {
      if (!input.confirmRotateVault) {
        throw new ApiError(
          409,
          'CONFLICT',
          'Replacing the token vault key requires confirmation. Existing platform authorizations must be connected again.',
        )
      }
    }
    updates.TOKEN_ENCRYPTION_KEY = tokenEncryptionKey
    updates.TOKEN_ENCRYPTION_KEY_ID = serverEnv.tokenEncryptionKeyId ?? 'k1'
  } else if (input.generateVaultKey || !isTokenVaultConfigured()) {
    if (isTokenVaultConfigured() && input.generateVaultKey && !input.confirmRotateVault) {
      throw new ApiError(
        409,
        'CONFLICT',
        'Replacing the token vault key requires confirmation. Existing platform authorizations must be connected again.',
      )
    }
    if (!isTokenVaultConfigured() || input.generateVaultKey) {
      updates.TOKEN_ENCRYPTION_KEY = randomBytes(32).toString('hex')
      updates.TOKEN_ENCRYPTION_KEY_ID = serverEnv.tokenEncryptionKeyId ?? 'k1'
    }
  }

  if (Object.keys(updates).length === 0) {
    return readPlatformOauthSettings()
  }

  upsertEnvFile(platformOauthEnvPath(), updates)
  applyEnvUpdates(updates)
  return readPlatformOauthSettings()
}
