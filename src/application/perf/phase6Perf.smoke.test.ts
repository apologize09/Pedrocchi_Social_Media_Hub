import { afterEach, describe, expect, it } from 'vitest'

import { autoMapColumns } from '@/application/import/mapColumns'
import {
  expandMultiPlatformImportRows,
  normalizeImportRows,
} from '@/application/import/validateImport'
import { bootstrapLocalWorkspace } from '@/application/workspace/bootstrapLocalWorkspace'
import { nowIso } from '@/domain/ids'
import { groupPlannerRows } from '@/features/content-planner/lib/groupPlannerRows'
import { DB_NAME, resetDatabaseForTests } from '@/infrastructure/database/db'
import { parseCsvText } from '@/infrastructure/importers/parseTabular'
import { createLocalRepositories } from '@/infrastructure/repositories/createLocalRepositories'

const PERF_DB = `${DB_NAME}-phase6-perf`

describe('Phase 6 performance smoke', () => {
  afterEach(async () => {
    await resetDatabaseForTests(PERF_DB)
  })

  it('lists and groups 1,000 posts without timing out', async () => {
    const db = await resetDatabaseForTests(PERF_DB)
    const repos = createLocalRepositories(db)
    const boot = await bootstrapLocalWorkspace(repos)
    const stamp = nowIso()

    const records = Array.from({ length: 1000 }, (_, index) => ({
      id: `perf-${index}`,
      workspaceId: boot.workspace.id,
      brandId: boot.brand.id,
      title: `Perf post ${index}`,
      platform: index % 2 === 0 ? ('instagram' as const) : ('youtube' as const),
      contentType: 'reel' as const,
      status: index % 3 === 0 ? ('published' as const) : ('planned' as const),
      scheduledAt: new Date(Date.now() + index * 60_000).toISOString(),
      hashtags: [] as string[],
      assetIds: [] as string[],
      assetLinks: [] as string[],
      createdAt: stamp,
      updatedAt: stamp,
    }))

    const startedSeed = performance.now()
    await db.posts.bulkAdd(records)
    const seedMs = performance.now() - startedSeed

    const startedList = performance.now()
    const collected = []
    let page = 1
    for (;;) {
      const listed = await repos.posts.list({
        workspaceId: boot.workspace.id,
        brandId: boot.brand.id,
        page,
        pageSize: 200,
      })
      collected.push(...listed.items)
      if (collected.length >= listed.total || listed.items.length === 0) break
      page += 1
    }
    const rows = groupPlannerRows(collected)
    const listMs = performance.now() - startedList

    expect(collected.length).toBe(1000)
    expect(rows.length).toBe(1000)
    expect(seedMs).toBeLessThan(10_000)
    expect(listMs).toBeLessThan(5_000)
  }, 30_000)

  it('parses and normalizes a 5,000-row CSV under a soft budget', () => {
    const header = 'title,platform,status,contentType'
    const body = Array.from(
      { length: 5000 },
      (_, index) => `Import ${index},instagram,planned,reel`,
    ).join('\n')
    const csv = `${header}\n${body}`

    const started = performance.now()
    const workbook = parseCsvText(csv)
    const sheet = workbook.sheets[0]!
    const mapping = autoMapColumns(sheet.headers)
    const rows = expandMultiPlatformImportRows(normalizeImportRows(sheet.rows, mapping))
    const elapsed = performance.now() - started

    expect(rows).toHaveLength(5000)
    expect(elapsed).toBeLessThan(15_000)
  }, 30_000)
})
