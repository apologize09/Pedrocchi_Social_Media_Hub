import { copyFile, mkdir, unlink } from 'node:fs/promises'
import path from 'node:path'

import type { PrismaClient } from '@prisma/client'

import {
  computeBackupChecksum,
  countBackupRecords,
  countsMatch,
} from '../src/domain/backup/integrity.ts'
import { createId, nowIso } from '../src/domain/ids.ts'
import {
  parseWorkspaceBackup,
  type AnyWorkspaceBackup,
  type BackupCounts,
  type BackupRecords,
} from '../src/domain/schemas/entities.ts'
import { ApiError } from './http.ts'
import { sqliteFilePath, sqliteSidecarPaths } from './env.ts'
import { createPrismaRepositories } from './repositories.ts'

export interface MigrationStatus {
  migrated: boolean
  lastRun: {
    id: string
    sourceChecksum: string
    status: string
    startedAt: string
    finishedAt: string | null
    counts: BackupCounts | null
    errorMessage: string | null
  } | null
  sqliteCounts: BackupCounts & { workspaces: number }
}

export interface MigrationResult {
  idempotent: boolean
  runId: string
  sourceChecksum: string
  counts: BackupCounts
  backupPath: string | null
}

function recordsOf(backup: AnyWorkspaceBackup): BackupRecords {
  return {
    workspace: backup.workspace,
    brands: backup.brands,
    posts: backup.posts,
    metricSnapshots: backup.metricSnapshots,
    creators: backup.creators,
    campaigns: backup.campaigns,
    assets: backup.assets,
    tags: backup.tags,
  }
}

async function sqliteCounts(prisma: PrismaClient): Promise<BackupCounts & { workspaces: number }> {
  const [workspaces, brands, posts, metricSnapshots, creators, campaigns, assets, tags] =
    await Promise.all([
      prisma.workspace.count(),
      prisma.brand.count(),
      prisma.post.count(),
      prisma.metricSnapshot.count(),
      prisma.creator.count(),
      prisma.campaign.count(),
      prisma.asset.count(),
      prisma.tag.count(),
    ])
  return { workspaces, brands, posts, metricSnapshots, creators, campaigns, assets, tags }
}

function assertIntegrity(records: BackupRecords) {
  const brandIds = new Set(records.brands.map((item) => item.id))
  const postIds = new Set(records.posts.map((item) => item.id))
  const creatorIds = new Set(records.creators.map((item) => item.id))
  const campaignIds = new Set(records.campaigns.map((item) => item.id))

  if (!records.workspace.id) {
    throw new ApiError(400, 'INTEGRITY_ERROR', 'Backup workspace is missing')
  }
  for (const brand of records.brands) {
    if (brand.workspaceId !== records.workspace.id) {
      throw new ApiError(400, 'INTEGRITY_ERROR', `Brand ${brand.id} is outside the workspace`)
    }
  }
  for (const post of records.posts) {
    if (post.workspaceId !== records.workspace.id || !brandIds.has(post.brandId)) {
      throw new ApiError(400, 'INTEGRITY_ERROR', `Post ${post.id} has an invalid workspace or brand`)
    }
    if (post.creatorId && !creatorIds.has(post.creatorId)) {
      throw new ApiError(400, 'INTEGRITY_ERROR', `Post ${post.id} references a missing creator`)
    }
    if (post.campaignId && !campaignIds.has(post.campaignId)) {
      throw new ApiError(400, 'INTEGRITY_ERROR', `Post ${post.id} references a missing campaign`)
    }
  }
  for (const snapshot of records.metricSnapshots) {
    if (!postIds.has(snapshot.postId)) {
      throw new ApiError(400, 'INTEGRITY_ERROR', `Snapshot ${snapshot.id} references a missing post`)
    }
    const post = records.posts.find((item) => item.id === snapshot.postId)
    if (post && post.platform !== snapshot.platform) {
      throw new ApiError(
        400,
        'INTEGRITY_ERROR',
        `Snapshot ${snapshot.id} platform does not match post ${post.id}`,
      )
    }
  }
}

export async function getMigrationStatus(prisma: PrismaClient): Promise<MigrationStatus> {
  const last = await prisma.migrationRun.findFirst({ orderBy: { startedAt: 'desc' } })
  return {
    migrated: last?.status === 'succeeded',
    lastRun: last
      ? {
          id: last.id,
          sourceChecksum: last.sourceChecksum,
          status: last.status,
          startedAt: last.startedAt.toISOString(),
          finishedAt: last.finishedAt?.toISOString() ?? null,
          counts: (last.countsJson as BackupCounts | null) ?? null,
          errorMessage: last.errorMessage,
        }
      : null,
    sqliteCounts: await sqliteCounts(prisma),
  }
}

export async function migrateBackupToSqlite(
  prisma: PrismaClient,
  payload: unknown,
  options?: { failAfterWrite?: boolean },
): Promise<MigrationResult> {
  const parsed = parseWorkspaceBackup(payload)
  if (!parsed.success) {
    throw new ApiError(400, 'INVALID_BACKUP', parsed.error.issues.map((issue) => issue.message).join('; '))
  }

  const backup = parsed.data
  const records = recordsOf(backup)
  const counts = countBackupRecords(records)
  const sourceChecksum =
    'checksum' in backup && backup.checksum
      ? backup.checksum
      : await computeBackupChecksum({
          schemaVersion: 2,
          appVersion: 'migration',
          exportedAt: backup.exportedAt,
          counts,
          ...records,
        })

  const existing = await prisma.migrationRun.findUnique({ where: { sourceChecksum } })
  if (existing?.status === 'succeeded') {
    return {
      idempotent: true,
      runId: existing.id,
      sourceChecksum,
      counts: (existing.countsJson as BackupCounts) ?? counts,
      backupPath: null,
    }
  }

  assertIntegrity(records)

  const current = await sqliteCounts(prisma)
  if (current.workspaces > 0 && existing?.status !== 'failed') {
    throw new ApiError(
      409,
      'SQLITE_NOT_EMPTY',
      'SQLite already contains workspace data. Export a backup before importing again.',
    )
  }

  const dbPath = sqliteFilePath()
  const backupDir = path.join(path.dirname(dbPath), '..', 'backups')
  await mkdir(backupDir, { recursive: true })
  const backupPath = path.join(backupDir, `pre-migrate-${Date.now()}.db`)
  try {
    await prisma.$queryRawUnsafe('PRAGMA wal_checkpoint(TRUNCATE);')
    await copyFile(dbPath, backupPath)
  } catch {
    // Empty first-run databases may not exist until Prisma opens them.
  }

  const runId = existing?.id ?? createId()
  const startedAt = new Date()
  if (existing) {
    await prisma.migrationRun.update({
      where: { id: existing.id },
      data: { status: 'running', errorMessage: null, startedAt, finishedAt: null },
    })
  } else {
    await prisma.migrationRun.create({
      data: {
        id: runId,
        sourceChecksum,
        status: 'running',
        startedAt,
      },
    })
  }

  const repos = createPrismaRepositories(prisma)
  try {
    await repos.backup.restoreBackup(records)
    if (options?.failAfterWrite) {
      throw new Error('Forced migration failure after write')
    }
    const actual = countBackupRecords(await repos.backup.exportBackup())
    if (!countsMatch(counts, actual)) {
      throw new Error('Migrated record counts do not match the source backup')
    }
    await prisma.migrationRun.update({
      where: { id: runId },
      data: {
        workspaceId: records.workspace.id,
        status: 'succeeded',
        countsJson: actual,
        finishedAt: new Date(),
      },
    })
    return {
      idempotent: false,
      runId,
      sourceChecksum,
      counts: actual,
      backupPath,
    }
  } catch (error) {
    try {
      await prisma.$disconnect()
      for (const sidecar of sqliteSidecarPaths(dbPath)) {
        await unlink(sidecar).catch(() => undefined)
      }
      await copyFile(backupPath, dbPath)
    } catch {
      // Keep the current SQLite file if the pre-migrate copy is missing.
    }
    await prisma.$connect()
    await prisma.migrationRun.upsert({
      where: { sourceChecksum },
      create: {
        id: runId,
        sourceChecksum,
        status: 'failed',
        errorMessage: error instanceof Error ? error.message : 'Migration failed',
        startedAt,
        finishedAt: new Date(),
      },
      update: {
        status: 'failed',
        errorMessage: error instanceof Error ? error.message : 'Migration failed',
        finishedAt: new Date(),
      },
    })
    throw error instanceof ApiError
      ? error
      : new ApiError(
          500,
          'MIGRATION_FAILED',
          error instanceof Error ? error.message : 'Migration failed and SQLite was rolled back',
        )
  }
}

export function migrationLogLine(result: MigrationResult): string {
  return `[migration] ${result.idempotent ? 'idempotent' : 'completed'} run=${result.runId} checksum=${result.sourceChecksum} posts=${result.counts.posts} at=${nowIso()}`
}
