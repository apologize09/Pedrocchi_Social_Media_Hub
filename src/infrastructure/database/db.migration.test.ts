import { afterEach, describe, expect, it } from 'vitest'

import {
  closeDatabaseForTests,
  DB_NAME,
  DB_VERSION,
  getDatabase,
  PedrocchiDatabase,
  resetDatabaseForTests,
} from '@/infrastructure/database/db'

const MIGRATION_DB = `${DB_NAME}-migration-smoke`

describe('IndexedDB schema', () => {
  afterEach(async () => {
    await resetDatabaseForTests(MIGRATION_DB)
  })

  it('opens at schema version 1 with core stores and survives reopen', async () => {
    expect(DB_VERSION).toBe(1)
    const db = await resetDatabaseForTests(MIGRATION_DB)
    expect(db.verno).toBe(1)
    expect(db.tables.map((table) => table.name).sort()).toEqual(
      [
        'assets',
        'brands',
        'campaigns',
        'creators',
        'metricSnapshots',
        'posts',
        'tags',
        'workspaces',
      ].sort(),
    )

    await db.workspaces.put({
      id: 'ws-1',
      name: 'Migration smoke',
      timezone: 'UTC',
      weekStartDay: 1,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    })

    closeDatabaseForTests()
    const reopened = getDatabase(MIGRATION_DB)
    expect(reopened).toBeInstanceOf(PedrocchiDatabase)
    const workspace = await reopened.workspaces.get('ws-1')
    expect(workspace?.name).toBe('Migration smoke')
    expect(reopened.verno).toBe(1)
  })
})
