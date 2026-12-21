import type { AppRepositories } from '@/application/ports'
import {
  parseWorkspaceBackup,
  type WorkspaceBackup,
} from '@/domain/schemas/entities'

export interface BackupPreview {
  schemaVersion: number
  exportedAt: string
  workspaceName: string
  counts: {
    brands: number
    posts: number
    metricSnapshots: number
    creators: number
    campaigns: number
    assets: number
    tags: number
  }
}

export async function exportWorkspaceBackupJson(repos: AppRepositories): Promise<string> {
  const backup = await repos.backup.exportBackup()
  return `${JSON.stringify(backup, null, 2)}\n`
}

export function validateBackupPayload(input: unknown):
  | { ok: true; backup: WorkspaceBackup; preview: BackupPreview }
  | { ok: false; error: string } {
  const parsed = parseWorkspaceBackup(input)
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues.map((issue) => issue.message).join('; ') || 'Invalid backup',
    }
  }

  const backup = parsed.data
  return {
    ok: true,
    backup,
    preview: {
      schemaVersion: backup.schemaVersion,
      exportedAt: backup.exportedAt,
      workspaceName: backup.workspace.name,
      counts: {
        brands: backup.brands.length,
        posts: backup.posts.length,
        metricSnapshots: backup.metricSnapshots.length,
        creators: backup.creators.length,
        campaigns: backup.campaigns.length,
        assets: backup.assets.length,
        tags: backup.tags.length,
      },
    },
  }
}

export async function restoreWorkspaceBackup(
  repos: AppRepositories,
  backup: WorkspaceBackup,
  confirmed: boolean,
): Promise<BackupPreview> {
  if (!confirmed) {
    throw new Error('Restore requires explicit confirmation')
  }

  const validated = validateBackupPayload(backup)
  if (!validated.ok) {
    throw new Error(validated.error)
  }

  await repos.backup.restoreBackup(validated.backup)
  return validated.preview
}
