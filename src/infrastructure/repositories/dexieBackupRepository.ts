import type { BackupRepository } from '@/application/ports'
import type { BackupRecords } from '@/domain/schemas/entities'
import type { PedrocchiDatabase } from '@/infrastructure/database/db'

export function createDexieBackupRepository(db: PedrocchiDatabase): BackupRepository {
  return {
    async exportBackup() {
      const workspaces = await db.workspaces.toArray()
      const workspace = workspaces[0]
      if (!workspace) {
        throw new Error('No workspace available to export')
      }

      const records: BackupRecords = {
        workspace,
        brands: await db.brands.toArray(),
        posts: await db.posts.toArray(),
        metricSnapshots: await db.metricSnapshots.toArray(),
        creators: await db.creators.toArray(),
        campaigns: await db.campaigns.toArray(),
        assets: await db.assets.toArray(),
        tags: await db.tags.toArray(),
      }

      return records
    },

    previewBackup(backup) {
      return {
        brands: backup.brands.length,
        posts: backup.posts.length,
        metricSnapshots: backup.metricSnapshots.length,
        creators: backup.creators.length,
        campaigns: backup.campaigns.length,
        assets: backup.assets.length,
        tags: backup.tags.length,
      }
    },

    async restoreBackup(backup) {
      await db.transaction(
        'rw',
        [
          db.workspaces,
          db.brands,
          db.posts,
          db.metricSnapshots,
          db.creators,
          db.campaigns,
          db.assets,
          db.tags,
        ],
        async () => {
          await Promise.all([
            db.workspaces.clear(),
            db.brands.clear(),
            db.posts.clear(),
            db.metricSnapshots.clear(),
            db.creators.clear(),
            db.campaigns.clear(),
            db.assets.clear(),
            db.tags.clear(),
          ])

          await db.workspaces.add(backup.workspace)
          await db.brands.bulkAdd(backup.brands)
          await db.posts.bulkAdd(backup.posts)
          await db.metricSnapshots.bulkAdd(backup.metricSnapshots)
          await db.creators.bulkAdd(backup.creators)
          await db.campaigns.bulkAdd(backup.campaigns)
          await db.assets.bulkAdd(backup.assets)
          await db.tags.bulkAdd(backup.tags)
        },
      )
    },
  }
}
