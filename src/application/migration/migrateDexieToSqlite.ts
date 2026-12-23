import { exportWorkspaceBackupJson } from '@/application/backup/workspaceBackup'
import { downloadBlob } from '@/application/export/exportPosts'
import {
  fetchMigrationStatus,
  importBackupToSqlite,
} from '@/infrastructure/repositories/createHttpRepositories'
import { createLocalRepositories } from '@/infrastructure/repositories/createLocalRepositories'
import { getDatabase } from '@/infrastructure/database/db'

export interface DexieMigrationOutcome {
  skipped: boolean
  reason?: string
  posts?: number
}

/** Copy browser IndexedDB data into SQLite. Never deletes the original Dexie database. */
export async function migrateDexieToSqliteIfNeeded(): Promise<DexieMigrationOutcome> {
  const status = await fetchMigrationStatus()
  if (status.migrated) {
    return { skipped: true, reason: 'already-migrated' }
  }

  const dexieRepos = createLocalRepositories(getDatabase())
  const workspace = await dexieRepos.workspaces.getPrimary()
  if (!workspace) {
    return { skipped: true, reason: 'no-dexie-workspace' }
  }

  const json = await exportWorkspaceBackupJson(dexieRepos)
  downloadBlob('pedrocchi-pre-sqlite-migration.json', new Blob([json], { type: 'application/json' }))
  try {
    const result = await importBackupToSqlite(JSON.parse(json) as unknown)
    return { skipped: false, posts: result.counts.posts }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Migration failed'
    if (/already contains workspace data|SQLITE_NOT_EMPTY/i.test(message)) {
      return { skipped: true, reason: 'sqlite-not-empty' }
    }
    throw error
  }
}
