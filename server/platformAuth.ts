import type { Prisma, PrismaClient } from '@prisma/client'

import { createId } from '../src/domain/ids.ts'
import { resourceTypeForPlatform } from '../src/domain/creatorIntel/urlSafety.ts'
import type { IntelPlatform } from '../src/domain/creatorIntel/types.ts'
import { decryptSecret, encryptSecret, isTokenVaultConfigured } from './crypto/tokenVault.ts'
import { serverEnv } from './env.ts'
import { ApiError } from './http.ts'
import { isActiveCreator, reassignPlatformAccount } from './reassignCreatorAccount.ts'
import { getAuthAdapter, type AuthProviderId, type AuthorizedResource } from './providers/auth/index.ts'
import { createPkcePair, randomUrlSafe, sha256Hex } from './providers/auth/pkce.ts'

const STATE_TTL_MS = 10 * 60 * 1000
const ALLOWED_REDIRECTS = new Set<string>()

function allowedRedirectUri(candidate?: string): string {
  const redirectUri = candidate?.trim() || serverEnv.oauthRedirectUri
  ALLOWED_REDIRECTS.clear()
  ALLOWED_REDIRECTS.add(serverEnv.oauthRedirectUri)
  ALLOWED_REDIRECTS.add(`http://127.0.0.1:${serverEnv.port}/api/platform-authorizations/callback`)
  ALLOWED_REDIRECTS.add(`http://localhost:${serverEnv.port}/api/platform-authorizations/callback`)
  if (!ALLOWED_REDIRECTS.has(redirectUri)) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'redirectUri is not allow-listed')
  }
  return redirectUri
}

async function requireBrand(prisma: PrismaClient, brandId: string) {
  const brand = await prisma.brand.findUnique({ where: { id: brandId } })
  if (!brand) throw new ApiError(404, 'NOT_FOUND', 'Brand not found')
  return brand
}

function publicConnection(row: {
  id: string
  workspaceId: string
  brandId: string
  provider: string
  externalSubjectId: string
  status: string
  scopesJson: Prisma.JsonValue | null
  expiresAt: Date | null
  lastRefreshedAt: Date | null
  createdAt: Date
  updatedAt: Date
  revokedAt: Date | null
}) {
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    brandId: row.brandId,
    provider: row.provider,
    externalSubjectId: row.status === 'pending' ? null : row.externalSubjectId,
    status: row.status,
    scopes: Array.isArray(row.scopesJson) ? row.scopesJson : [],
    expiresAt: row.expiresAt?.toISOString() ?? null,
    lastRefreshedAt: row.lastRefreshedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    revokedAt: row.revokedAt?.toISOString() ?? null,
  }
}

function parseResourceMap(cipher: string | null): Record<string, string> {
  if (!cipher) return {}
  try {
    const parsed = JSON.parse(decryptSecret(cipher)) as Record<string, string>
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

export function createPlatformAuthService(prisma: PrismaClient) {
  return {
    async start(input: { provider: string; brandId: string; redirectUri?: string }) {
      if (input.provider !== 'google' && input.provider !== 'meta' && input.provider !== 'tiktok') {
        throw new ApiError(400, 'VALIDATION_ERROR', 'Unknown authorization provider')
      }
      if (!isTokenVaultConfigured()) {
        throw new ApiError(503, 'UNAVAILABLE', 'Token vault is not configured')
      }
      const adapter = getAuthAdapter(input.provider)
      if (!adapter.isConfigured()) {
        throw new ApiError(503, 'UNAVAILABLE', `${input.provider} OAuth is not configured`)
      }
      const brand = await requireBrand(prisma, input.brandId)
      const redirectUri = allowedRedirectUri(input.redirectUri)
      const state = randomUrlSafe(32)
      const pkce = createPkcePair()
      const authorization = adapter.getAuthorizationUrl({
        state,
        redirectUri,
        codeChallenge: pkce.challenge,
      })
      if (!authorization.ok || !authorization.data) {
        throw new ApiError(503, 'UNAVAILABLE', authorization.unavailableReason ?? 'OAuth is unavailable')
      }

      const now = new Date()
      const id = createId()
      const encryptedVerifier = encryptSecret(pkce.verifier)
      await prisma.platformConnection.create({
        data: {
          id,
          workspaceId: brand.workspaceId,
          brandId: brand.id,
          provider: input.provider,
          externalSubjectId: `pending:${id}`,
          status: 'pending',
          oauthStateHash: sha256Hex(state),
          oauthStateExpiresAt: new Date(now.getTime() + STATE_TTL_MS),
          pkceVerifierCipher: encryptedVerifier.cipher,
          tokenKeyId: encryptedVerifier.keyId,
          createdAt: now,
          updatedAt: now,
        },
      })

      return {
        connectionId: id,
        provider: input.provider,
        authorizationUrl: authorization.data,
        expiresAt: new Date(now.getTime() + STATE_TTL_MS).toISOString(),
      }
    },

    async callback(input: { code?: string; state?: string; error?: string }) {
      if (input.error) {
        throw new ApiError(400, 'UNAUTHORIZED', 'Authorization was cancelled or denied')
      }
      if (!input.code || !input.state) {
        throw new ApiError(400, 'VALIDATION_ERROR', 'Callback is missing code or state')
      }
      const pending = await prisma.platformConnection.findFirst({
        where: { oauthStateHash: sha256Hex(input.state), status: 'pending' },
      })
      if (!pending) {
        throw new ApiError(400, 'UNAUTHORIZED', 'OAuth state is invalid')
      }
      if (!pending.oauthStateExpiresAt || pending.oauthStateExpiresAt.getTime() < Date.now()) {
        await prisma.platformConnection.update({
          where: { id: pending.id },
          data: {
            status: 'expired',
            oauthStateHash: null,
            oauthStateExpiresAt: null,
            pkceVerifierCipher: null,
            updatedAt: new Date(),
          },
        })
        throw new ApiError(400, 'UNAUTHORIZED', 'OAuth state has expired')
      }
      if (!pending.pkceVerifierCipher) {
        throw new ApiError(400, 'UNAUTHORIZED', 'OAuth PKCE verifier is missing')
      }

      const adapter = getAuthAdapter(pending.provider)
      const exchanged = await adapter.exchangeCode({
        code: input.code,
        redirectUri: serverEnv.oauthRedirectUri,
        codeVerifier: decryptSecret(pending.pkceVerifierCipher),
      })
      if (!exchanged.ok || !exchanged.data) {
        throw new ApiError(400, 'UNAUTHORIZED', 'OAuth callback could not be completed')
      }

      const access = encryptSecret(exchanged.data.accessToken)
      const refresh = exchanged.data.refreshToken ? encryptSecret(exchanged.data.refreshToken) : null
      const now = new Date()
      const existing = await prisma.platformConnection.findUnique({
        where: {
          brandId_provider_externalSubjectId: {
            brandId: pending.brandId,
            provider: pending.provider,
            externalSubjectId: exchanged.data.subjectId,
          },
        },
      })

      const targetId = existing && existing.id !== pending.id ? existing.id : pending.id
      await prisma.$transaction(async (tx) => {
        await tx.platformConnection.update({
          where: { id: targetId },
          data: {
            externalSubjectId: exchanged.data!.subjectId,
            status: 'active',
            scopesJson: exchanged.data!.scopes,
            accessTokenCipher: access.cipher,
            refreshTokenCipher: refresh?.cipher ?? null,
            tokenKeyId: access.keyId,
            oauthStateHash: null,
            oauthStateExpiresAt: null,
            pkceVerifierCipher: null,
            expiresAt: exchanged.data!.expiresAt ? new Date(exchanged.data!.expiresAt) : null,
            lastRefreshedAt: now,
            revokedAt: null,
            updatedAt: now,
          },
        })
        if (existing && existing.id !== pending.id) {
          await tx.platformConnection.delete({ where: { id: pending.id } })
        }
      })

      return { connectionId: targetId, brandId: pending.brandId, provider: pending.provider }
    },

    async list(brandId: string) {
      const brand = await requireBrand(prisma, brandId)
      const rows = await prisma.platformConnection.findMany({
        where: { brandId: brand.id, workspaceId: brand.workspaceId, status: { not: 'pending' } },
        orderBy: { updatedAt: 'desc' },
      })
      return rows.map(publicConnection)
    },

    async listResources(input: { connectionId: string; brandId: string }) {
      const connection = await requireActiveConnection(prisma, input)
      const token = decryptSecret(connection.accessTokenCipher!)
      const listed = await getAuthAdapter(connection.provider).listResources(token)
      if (!listed.ok || !listed.data) {
        throw new ApiError(503, listed.errorCode ?? 'UNAVAILABLE', listed.unavailableReason ?? 'Resources unavailable')
      }
      await persistResourceTokens(prisma, connection.id, listed.data)
      return listed.data.map((resource) => ({
        platform: resource.platform,
        platformUserId: resource.platformUserId,
        handle: resource.handle ?? null,
        displayName: resource.displayName ?? null,
        profileUrl: resource.profileUrl ?? null,
        parentPlatformUserId: resource.parentPlatformUserId ?? null,
      }))
    },

    async bindResource(input: {
      connectionId: string
      brandId: string
      creatorId: string
      platform: IntelPlatform
      platformUserId: string
    }) {
      const connection = await requireActiveConnection(prisma, input)
      const creator = await prisma.creator.findUnique({ where: { id: input.creatorId } })
      if (!creator || creator.brandId !== connection.brandId || creator.deletedAt) {
        throw new ApiError(404, 'NOT_FOUND', 'Creator not found')
      }
      const resources = await this.listResources(input)
      const resource = resources.find(
        (item) => item.platform === input.platform && item.platformUserId === input.platformUserId,
      )
      if (!resource) {
        throw new ApiError(403, 'FORBIDDEN', 'Resource is not available on this authorization')
      }

      const now = new Date()
      const existing = await prisma.creatorPlatformAccount.findUnique({
        where: {
          workspaceId_brandId_platform_platformUserId: {
            workspaceId: connection.workspaceId,
            brandId: connection.brandId,
            platform: input.platform,
            platformUserId: input.platformUserId,
          },
        },
      })
      if (existing && existing.creatorId !== creator.id) {
        if (await isActiveCreator(prisma, existing.creatorId, connection.brandId)) {
          throw new ApiError(409, 'CONFLICT', 'Platform account is already bound to another creator')
        }
        await reassignPlatformAccount(prisma, {
          accountId: existing.id,
          brandId: connection.brandId,
          creatorId: creator.id,
        })
      }

      const account = existing
        ? await prisma.creatorPlatformAccount.update({
            where: { id: existing.id },
            data: {
              connectionId: connection.id,
              status: 'linked',
              parentPlatformUserId: resource.parentPlatformUserId,
              handle: resource.handle ?? existing.handle,
              displayName: resource.displayName ?? existing.displayName,
              profileUrl: resource.profileUrl ?? existing.profileUrl,
              updatedAt: now,
              unlinkedAt: null,
            },
          })
        : await prisma.creatorPlatformAccount.create({
            data: {
              id: createId(),
              workspaceId: connection.workspaceId,
              brandId: connection.brandId,
              creatorId: creator.id,
              platform: input.platform,
              platformUserId: input.platformUserId,
              handle: resource.handle,
              displayName: resource.displayName,
              profileUrl: resource.profileUrl,
              resourceType: resourceTypeForPlatform(input.platform),
              status: 'linked',
              discoverySource: 'oauth',
              connectionId: connection.id,
              parentPlatformUserId: resource.parentPlatformUserId,
              createdAt: now,
              updatedAt: now,
            },
          })

      return {
        id: account.id,
        creatorId: account.creatorId,
        platform: account.platform,
        platformUserId: account.platformUserId,
        displayName: account.displayName,
        status: account.status,
        connectionId: account.connectionId,
      }
    },

    async revoke(input: { connectionId: string; brandId: string }) {
      const brand = await requireBrand(prisma, input.brandId)
      const connection = await prisma.platformConnection.findUnique({ where: { id: input.connectionId } })
      if (!connection || connection.brandId !== brand.id) {
        throw new ApiError(404, 'NOT_FOUND', 'Authorization not found')
      }

      if (connection.accessTokenCipher) {
        try {
          await getAuthAdapter(connection.provider).revoke(decryptSecret(connection.accessTokenCipher))
        } catch {
          // Local revoke still proceeds if the platform call fails.
        }
      }

      const now = new Date()
      await prisma.$transaction(async (tx) => {
        await tx.platformConnection.update({
          where: { id: connection.id },
          data: {
            status: 'revoked',
            accessTokenCipher: null,
            refreshTokenCipher: null,
            resourceCredentialsCipher: null,
            pkceVerifierCipher: null,
            oauthStateHash: null,
            oauthStateExpiresAt: null,
            tokenKeyId: null,
            revokedAt: now,
            updatedAt: now,
          },
        })
        const accounts = await tx.creatorPlatformAccount.findMany({
          where: { connectionId: connection.id },
        })
        for (const account of accounts) {
          await tx.creatorSyncJob.updateMany({
            where: {
              platformAccountId: account.id,
              status: { in: ['queued', 'running', 'retry_wait'] },
            },
            data: {
              status: 'blocked',
              errorCode: 'UNAUTHORIZED',
              errorMessage: 'Authorization was revoked',
              lockedBy: null,
              leaseUntil: null,
              finishedAt: now,
              updatedAt: now,
            },
          })
        }
      })

      return publicConnection({
        ...connection,
        status: 'revoked',
        revokedAt: now,
        updatedAt: now,
      })
    },
  }
}

async function requireActiveConnection(
  prisma: PrismaClient,
  input: { connectionId: string; brandId: string },
) {
  const brand = await requireBrand(prisma, input.brandId)
  const connection = await prisma.platformConnection.findUnique({ where: { id: input.connectionId } })
  if (!connection || connection.brandId !== brand.id) {
    throw new ApiError(404, 'NOT_FOUND', 'Authorization not found')
  }
  if (connection.status !== 'active' || !connection.accessTokenCipher) {
    throw new ApiError(401, 'UNAUTHORIZED', 'Authorization is not active')
  }
  return connection
}

async function persistResourceTokens(
  prisma: PrismaClient,
  connectionId: string,
  resources: AuthorizedResource[],
) {
  const tokens: Record<string, string> = {}
  for (const resource of resources) {
    if (resource.resourceToken) {
      tokens[`${resource.platform}:${resource.platformUserId}`] = resource.resourceToken
    }
  }
  if (Object.keys(tokens).length === 0) return
  const encrypted = encryptSecret(JSON.stringify(tokens))
  await prisma.platformConnection.update({
    where: { id: connectionId },
    data: {
      resourceCredentialsCipher: encrypted.cipher,
      tokenKeyId: encrypted.keyId,
      updatedAt: new Date(),
    },
  })
}

export async function readConnectionAccessToken(
  prisma: PrismaClient,
  connectionId: string,
  platform: IntelPlatform,
  platformUserId: string,
): Promise<string | null> {
  const connection = await prisma.platformConnection.findUnique({ where: { id: connectionId } })
  if (!connection || connection.status !== 'active' || !connection.accessTokenCipher) return null
  const resourceMap = parseResourceMap(connection.resourceCredentialsCipher)
  return resourceMap[`${platform}:${platformUserId}`] ?? decryptSecret(connection.accessTokenCipher)
}

export type { AuthProviderId }
