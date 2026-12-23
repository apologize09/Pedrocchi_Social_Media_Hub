import type { AppRepositories } from '@/application/ports'
import {
  APP_VERSION,
  CREATOR_INTEL_BACKUP_UNSUPPORTED,
  computeBackupChecksum,
  countBackupRecords,
  countsMatch,
  isLegacyBackup,
} from '@/domain/backup/integrity'
import { nowIso } from '@/domain/ids'
import {
  BACKUP_SCHEMA_VERSION,
  backupPayloadHasCreatorIntel,
  parseWorkspaceBackup,
  type AnyWorkspaceBackup,
  type BackupCounts,
  type BackupRecords,
  type WorkspaceBackup,
} from '@/domain/schemas/entities'


export interface BackupPreview {
  schemaVersion: number
  appVersion: string | null
  exportedAt: string
  workspaceName: string
  checksumVerified: boolean
  legacy: boolean
  counts: BackupCounts
}

function recordsOf(backup: AnyWorkspaceBackup | BackupRecords): BackupRecords {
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

export async function buildWorkspaceBackup(repos: AppRepositories): Promise<WorkspaceBackup> {
  const current = await repos.backup.exportBackup()
  const unsigned: Omit<WorkspaceBackup, 'checksum'> = {
    schemaVersion: BACKUP_SCHEMA_VERSION,
    appVersion: APP_VERSION,
    exportedAt: nowIso(),
    counts: countBackupRecords(current),
    ...recordsOf(current),
  }
  return {
    ...unsigned,
    checksum: await computeBackupChecksum(unsigned),
  }
}

export async function exportWorkspaceBackupJson(repos: AppRepositories): Promise<string> {
  const backup = await buildWorkspaceBackup(repos)
  return `${JSON.stringify(backup, null, 2)}\n`
}

function previewFromBackup(
  backup: AnyWorkspaceBackup,
  checksumVerified: boolean,
): BackupPreview {
  return {
    schemaVersion: backup.schemaVersion,
    appVersion: isLegacyBackup(backup) ? null : backup.appVersion,
    exportedAt: backup.exportedAt,
    workspaceName: backup.workspace.name,
    checksumVerified,
    legacy: isLegacyBackup(backup),
    counts: countBackupRecords(backup),
  }
}

export async function validateBackupPayload(input: unknown): Promise<
  | { ok: true; backup: AnyWorkspaceBackup; preview: BackupPreview }
  | { ok: false; error: string }
> {
  if (backupPayloadHasCreatorIntel(input)) {
    return { ok: false, error: CREATOR_INTEL_BACKUP_UNSUPPORTED }
  }

  const parsed = parseWorkspaceBackup(input)
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues.map((issue) => issue.message).join('; ') || 'Invalid backup',
    }
  }

  const backup = parsed.data
  const actualCounts = countBackupRecords(backup)

  if (isLegacyBackup(backup)) {
    return {
      ok: true,
      backup,
      preview: previewFromBackup(backup, false),
    }
  }

  if (!countsMatch(backup.counts, actualCounts)) {
    return { ok: false, error: 'Backup record counts do not match payload contents' }
  }

  const { checksum, ...unsigned } = backup
  const expected = await computeBackupChecksum(unsigned)
  if (expected !== checksum) {
    return { ok: false, error: 'Backup checksum mismatch' }
  }

  return {
    ok: true,
    backup,
    preview: previewFromBackup(backup, true),
  }
}

export async function restoreWorkspaceBackup(
  repos: AppRepositories,
  backup: AnyWorkspaceBackup,
  confirmed: boolean,
): Promise<{ preview: BackupPreview; preRestoreJson: string }> {
  if (!confirmed) {
    throw new Error('Restore requires explicit confirmation')
  }

  const validated = await validateBackupPayload(backup)
  if (!validated.ok) {
    throw new Error(validated.error)
  }

  const preRestore = await buildWorkspaceBackup(repos)
  const preRestoreJson = `${JSON.stringify(preRestore, null, 2)}\n`
  const previousRecords = recordsOf(preRestore)
  const intelSnapshot = (await repos.backup.snapshotCreatorIntel?.()) ?? null

  try {
    await repos.backup.restoreBackup(recordsOf(validated.backup))
    const restored = await repos.backup.exportBackup()
    const actualCounts = countBackupRecords(restored)
    if (!countsMatch(validated.preview.counts, actualCounts)) {
      throw new Error('Restored record counts do not match the backup preview')
    }
    if (restored.workspace.id !== validated.backup.workspace.id) {
      throw new Error('Restored workspace does not match the backup')
    }
  } catch (error) {
    await repos.backup.restoreBackup(previousRecords)
    if (intelSnapshot) {
      await repos.backup.restoreCreatorIntelSnapshot?.(intelSnapshot)
    }
    throw error instanceof Error ? error : new Error('Restore failed and was rolled back')
  }

  return { preview: validated.preview, preRestoreJson }
}
