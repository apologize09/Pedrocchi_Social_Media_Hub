import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { bootstrapLocalWorkspace } from '../src/application/workspace/bootstrapLocalWorkspace.ts'
import { buildServer } from './app.ts'
import { disconnectPrisma, enableSqliteForeignKeys, getPrisma } from './prisma.ts'
import { createPrismaRepositories } from './repositories.ts'

const tempDir = mkdtempSync(path.join(tmpdir(), 'pedrocchi-oauth-settings-'))
const dbFile = path.join(tempDir, 'test.db')
const envFile = path.join(tempDir, 'oauth.env')
const originalEnv = {
  path: process.env.PLATFORM_OAUTH_ENV_PATH,
  googleId: process.env.GOOGLE_OAUTH_CLIENT_ID,
  googleSecret: process.env.GOOGLE_OAUTH_CLIENT_SECRET,
  metaId: process.env.META_OAUTH_CLIENT_ID,
  metaSecret: process.env.META_OAUTH_CLIENT_SECRET,
  tiktokId: process.env.TIKTOK_OAUTH_CLIENT_ID,
  tiktokSecret: process.env.TIKTOK_OAUTH_CLIENT_SECRET,
  youtube: process.env.YOUTUBE_API_KEY,
  key: process.env.TOKEN_ENCRYPTION_KEY,
  keyId: process.env.TOKEN_ENCRYPTION_KEY_ID,
  redirect: process.env.OAUTH_REDIRECT_URI,
  success: process.env.OAUTH_SUCCESS_REDIRECT,
}

function restore(name: string, value: string | undefined) {
  if (value === undefined) delete process.env[name]
  else process.env[name] = value
}

function clearOauthEnv() {
  delete process.env.GOOGLE_OAUTH_CLIENT_ID
  delete process.env.GOOGLE_OAUTH_CLIENT_SECRET
  delete process.env.META_OAUTH_CLIENT_ID
  delete process.env.META_OAUTH_CLIENT_SECRET
  delete process.env.TIKTOK_OAUTH_CLIENT_ID
  delete process.env.TIKTOK_OAUTH_CLIENT_SECRET
  delete process.env.YOUTUBE_API_KEY
  delete process.env.TOKEN_ENCRYPTION_KEY
  delete process.env.TOKEN_ENCRYPTION_KEY_ID
  delete process.env.OAUTH_REDIRECT_URI
  delete process.env.OAUTH_SUCCESS_REDIRECT
}

describe('Platform OAuth settings API', () => {
  beforeAll(async () => {
    process.env.PLATFORM_OAUTH_ENV_PATH = envFile
    process.env.DATABASE_URL = `file:${dbFile}`
    const { execSync } = await import('node:child_process')
    execSync('npx prisma migrate deploy', {
      cwd: path.resolve(import.meta.dirname, '..'),
      env: { ...process.env, DATABASE_URL: `file:${dbFile}` },
      stdio: 'pipe',
    })
    await disconnectPrisma()
    await enableSqliteForeignKeys()
  })

  beforeEach(() => {
    clearOauthEnv()
    rmSync(envFile, { force: true })
  })

  afterAll(async () => {
    restore('PLATFORM_OAUTH_ENV_PATH', originalEnv.path)
    restore('GOOGLE_OAUTH_CLIENT_ID', originalEnv.googleId)
    restore('GOOGLE_OAUTH_CLIENT_SECRET', originalEnv.googleSecret)
    restore('META_OAUTH_CLIENT_ID', originalEnv.metaId)
    restore('META_OAUTH_CLIENT_SECRET', originalEnv.metaSecret)
    restore('TIKTOK_OAUTH_CLIENT_ID', originalEnv.tiktokId)
    restore('TIKTOK_OAUTH_CLIENT_SECRET', originalEnv.tiktokSecret)
    restore('YOUTUBE_API_KEY', originalEnv.youtube)
    restore('TOKEN_ENCRYPTION_KEY', originalEnv.key)
    restore('TOKEN_ENCRYPTION_KEY_ID', originalEnv.keyId)
    restore('OAUTH_REDIRECT_URI', originalEnv.redirect)
    restore('OAUTH_SUCCESS_REDIRECT', originalEnv.success)
    await disconnectPrisma()
    rmSync(tempDir, { recursive: true, force: true })
  })

  it('saves local credentials, generates a vault key, and never returns secrets', async () => {
    const app = await buildServer()
    const empty = await app.inject({ method: 'GET', url: '/api/platform-oauth/settings' })
    expect(empty.statusCode).toBe(200)
    expect(empty.json()).toMatchObject({
      ok: true,
      data: {
        vaultConfigured: false,
        google: { configured: false },
        meta: { configured: false },
        tiktok: { configured: false },
      },
    })

    const saved = await app.inject({
      method: 'PUT',
      url: '/api/platform-oauth/settings',
      payload: {
        googleClientId: 'google-client',
        googleClientSecret: 'google-secret-value',
        metaClientId: 'meta-client',
        metaClientSecret: 'meta-secret-value',
        tiktokClientId: 'tiktok-client',
        tiktokClientSecret: 'tiktok-secret-value',
        youtubeApiKey: 'youtube-key-value',
        oauthRedirectUri: 'http://127.0.0.1:8787/api/platform-authorizations/callback',
        oauthSuccessRedirect: 'http://127.0.0.1:5173/creators',
      },
    })
    expect(saved.statusCode).toBe(200)
    const payload = saved.json() as {
      data: {
        vaultConfigured: boolean
        google: { clientId: string; secretConfigured: boolean; configured: boolean }
      }
    }
    expect(payload.data.vaultConfigured).toBe(true)
    expect(payload.data.google).toEqual({
      clientId: 'google-client',
      secretConfigured: true,
      configured: true,
    })
    expect(JSON.stringify(saved.json())).not.toMatch(
      /google-secret-value|meta-secret-value|tiktok-secret-value|youtube-key-value|TOKEN_ENCRYPTION_KEY/,
    )

    const written = readFileSync(envFile, 'utf8')
    expect(written).toContain('GOOGLE_OAUTH_CLIENT_SECRET=google-secret-value')
    expect(written).toContain('TOKEN_ENCRYPTION_KEY=')

    const repos = createPrismaRepositories(getPrisma())
    const boot = await bootstrapLocalWorkspace(repos)
    const capabilities = await app.inject({
      method: 'GET',
      url: `/api/creator-intel/capabilities?brandId=${boot.brand.id}`,
    })
    expect(capabilities.json()).toMatchObject({
      data: {
        youtubeApiKeyConfigured: true,
        oauthConfigured: { google: true, meta: true, tiktok: true },
      },
    })

    const started = await app.inject({
      method: 'POST',
      url: '/api/platform-authorizations/google/start',
      payload: { brandId: boot.brand.id },
    })
    expect(started.statusCode).toBe(200)
    expect(JSON.stringify(started.json())).not.toMatch(/google-secret-value/)

    await app.close()
  })

  it('keeps an existing secret when the save payload leaves it blank', async () => {
    const app = await buildServer()
    await app.inject({
      method: 'PUT',
      url: '/api/platform-oauth/settings',
      payload: {
        googleClientId: 'google-client',
        googleClientSecret: 'keep-this-secret',
      },
    })
    const again = await app.inject({
      method: 'PUT',
      url: '/api/platform-oauth/settings',
      payload: {
        googleClientId: 'google-client-updated',
        googleClientSecret: '',
      },
    })
    expect(again.statusCode).toBe(200)
    expect(again.json()).toMatchObject({
      data: { google: { clientId: 'google-client-updated', secretConfigured: true } },
    })
    expect(readFileSync(envFile, 'utf8')).toContain('GOOGLE_OAUTH_CLIENT_SECRET=keep-this-secret')
    expect(JSON.stringify(again.json())).not.toContain('keep-this-secret')
    await app.close()
  })

  it('rejects a non-local callback URL', async () => {
    const app = await buildServer()
    const rejected = await app.inject({
      method: 'PUT',
      url: '/api/platform-oauth/settings',
      payload: {
        oauthRedirectUri: 'https://example.com/api/platform-authorizations/callback',
      },
    })
    expect(rejected.statusCode).toBe(400)
    await app.close()
  })
})
