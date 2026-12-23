import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

function loadDotEnv() {
  const envPath = path.join(rootDir, '.env')
  if (!existsSync(envPath)) return
  for (const rawLine of readFileSync(envPath, 'utf8').split('\n')) {
    const line = rawLine.trim()
    if (!line || line.startsWith('#')) continue
    const separator = line.indexOf('=')
    if (separator <= 0) continue
    const key = line.slice(0, separator).trim()
    const value = line.slice(separator + 1).trim().replace(/^['"]|['"]$/g, '')
    if (process.env[key] === undefined) process.env[key] = value
  }
}

loadDotEnv()

export const serverEnv = {
  rootDir,
  get host() {
    return process.env.API_HOST ?? '127.0.0.1'
  },
  get port() {
    return Number(process.env.API_PORT ?? 8787)
  },
  get databaseUrl() {
    return process.env.DATABASE_URL ?? 'file:../data/pedrocchi.db'
  },
  get youtubeApiKey() {
    const value = process.env.YOUTUBE_API_KEY?.trim()
    return value ? value : undefined
  },
  get googleOauthClientId() {
    return process.env.GOOGLE_OAUTH_CLIENT_ID?.trim() || undefined
  },
  get googleOauthClientSecret() {
    return process.env.GOOGLE_OAUTH_CLIENT_SECRET?.trim() || undefined
  },
  get metaOauthClientId() {
    return process.env.META_OAUTH_CLIENT_ID?.trim() || undefined
  },
  get metaOauthClientSecret() {
    return process.env.META_OAUTH_CLIENT_SECRET?.trim() || undefined
  },
  get tiktokOauthClientId() {
    return process.env.TIKTOK_OAUTH_CLIENT_ID?.trim() || undefined
  },
  get tiktokOauthClientSecret() {
    return process.env.TIKTOK_OAUTH_CLIENT_SECRET?.trim() || undefined
  },
  get googleOauthConfigured() {
    return Boolean(this.googleOauthClientId && this.googleOauthClientSecret)
  },
  get metaOauthConfigured() {
    return Boolean(this.metaOauthClientId && this.metaOauthClientSecret)
  },
  get tiktokOauthConfigured() {
    return Boolean(this.tiktokOauthClientId && this.tiktokOauthClientSecret)
  },
  get tokenEncryptionKey() {
    return process.env.TOKEN_ENCRYPTION_KEY?.trim() || undefined
  },
  get tokenEncryptionKeyId() {
    return process.env.TOKEN_ENCRYPTION_KEY_ID?.trim() || undefined
  },
  get tokenEncryptionKeyPrevious() {
    return process.env.TOKEN_ENCRYPTION_KEY_PREVIOUS?.trim() || undefined
  },
  get tokenEncryptionKeyPreviousId() {
    return process.env.TOKEN_ENCRYPTION_KEY_PREVIOUS_ID?.trim() || undefined
  },
  get oauthRedirectUri() {
    const configured = process.env.OAUTH_REDIRECT_URI?.trim()
    if (configured) return configured
    return `http://127.0.0.1:${this.port}/api/platform-authorizations/callback`
  },
  get oauthSuccessRedirect() {
    return process.env.OAUTH_SUCCESS_REDIRECT?.trim() || 'http://127.0.0.1:5173/creators'
  },
  dataDir: path.join(rootDir, 'data'),
  backupDir: path.join(rootDir, 'backups'),
}

export function sqliteFilePath(databaseUrl = serverEnv.databaseUrl): string {
  const raw = databaseUrl.replace(/^file:/, '')
  if (path.isAbsolute(raw)) return raw
  return path.resolve(rootDir, 'prisma', raw)
}

export function sqliteSidecarPaths(dbPath = sqliteFilePath()): string[] {
  return [`${dbPath}-wal`, `${dbPath}-shm`, `${dbPath}-journal`]
}
