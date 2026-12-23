import type { Prisma, PrismaClient } from '@prisma/client'

import type { CreatorIntelBackupSnapshot } from '../src/application/ports.ts'

type DbClient = PrismaClient | Prisma.TransactionClient

const INTEL_TABLES = [
  'platformIntegration',
  'platformConnection',
  'creatorPlatformAccount',
  'creatorDiscoveryCandidate',
  'creatorContent',
  'creatorContentMetricSnapshot',
  'creatorAccountMetricSnapshot',
  'creatorSyncJob',
  'creatorSyncLog',
] as const

type IntelTable = (typeof INTEL_TABLES)[number]

const SNAPSHOT_REDACT_KEYS = new Set([
  'accessTokenCipher',
  'refreshTokenCipher',
  'resourceCredentialsCipher',
  'pkceVerifierCipher',
  'oauthStateHash',
])

function serializeValue(value: unknown): unknown {
  if (typeof value === 'bigint') return value.toString()
  if (value instanceof Date) return value.toISOString()
  if (Array.isArray(value)) return value.map((item) => serializeValue(item))
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([key, nested]) => [
        key,
        serializeValue(nested),
      ]),
    )
  }
  return value
}

function reviveRow(row: Record<string, unknown>): Record<string, unknown> {
  const revived: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(row)) {
    if (
      typeof value === 'string' &&
      /^\d{4}-\d{2}-\d{2}T/.test(value) &&
      !Number.isNaN(Date.parse(value))
    ) {
      revived[key] = new Date(value)
      continue
    }
    if (
      typeof value === 'string' &&
      /^(views|reach|impressions|likes|comments|shares|saves|followerCount|followingCount|contentCount)$/.test(
        key,
      )
    ) {
      revived[key] = BigInt(value)
      continue
    }
    revived[key] = value
  }
  return revived
}

/** Delete Creator Intelligence rows before creators/brands so RESTRICT FKs do not block restore. */
export async function deleteCreatorIntelRecords(db: DbClient): Promise<void> {
  await db.creatorSyncLog.deleteMany()
  await db.creatorSyncJob.deleteMany()
  await db.creatorContentMetricSnapshot.deleteMany()
  await db.creatorAccountMetricSnapshot.deleteMany()
  await db.creatorContent.deleteMany()
  await db.creatorDiscoveryCandidate.deleteMany()
  await db.creatorPlatformAccount.deleteMany()
  await db.platformConnection.deleteMany()
  await db.platformIntegration.deleteMany()
}

export async function countCreatorIntelRecords(db: DbClient): Promise<number> {
  const counts = await Promise.all([
    db.platformIntegration.count(),
    db.platformConnection.count(),
    db.creatorPlatformAccount.count(),
    db.creatorDiscoveryCandidate.count(),
    db.creatorContent.count(),
    db.creatorContentMetricSnapshot.count(),
    db.creatorAccountMetricSnapshot.count(),
    db.creatorSyncJob.count(),
    db.creatorSyncLog.count(),
  ])
  return counts.reduce((sum, count) => sum + count, 0)
}

export async function snapshotCreatorIntelRecords(
  db: DbClient,
): Promise<CreatorIntelBackupSnapshot | null> {
  if ((await countCreatorIntelRecords(db)) === 0) return null
  const records: Record<string, unknown[]> = {}
  for (const table of INTEL_TABLES) {
    const rows = await (
      db[table] as unknown as { findMany: () => Promise<unknown[]> }
    ).findMany()
    records[table] = rows.map((row) => {
      const serialized = serializeValue(row)
      if (table !== 'platformConnection' || !serialized || typeof serialized !== 'object') {
        return serialized
      }
      return Object.fromEntries(
        Object.entries(serialized as Record<string, unknown>).map(([key, value]) => [
          key,
          SNAPSHOT_REDACT_KEYS.has(key) ? null : value,
        ]),
      )
    })
  }
  return { records }
}

export async function restoreCreatorIntelRecords(
  db: DbClient,
  snapshot: CreatorIntelBackupSnapshot,
): Promise<void> {
  await deleteCreatorIntelRecords(db)
  for (const table of INTEL_TABLES) {
    const rows = snapshot.records[table] ?? []
    for (const row of rows) {
      await (
        db[table] as unknown as {
          create: (args: { data: Record<string, unknown> }) => Promise<unknown>
        }
      ).create({ data: reviveRow(row as Record<string, unknown>) })
    }
  }
}

export type { IntelTable }
