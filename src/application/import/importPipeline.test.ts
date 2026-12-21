import { describe, expect, it } from 'vitest'

import { exportPostsToCsv } from '@/application/export/exportPosts'
import { commitImport } from '@/application/import/commitImport'
import { detectDuplicates } from '@/application/import/detectDuplicates'
import { autoMapColumns } from '@/application/import/mapColumns'
import { normalizeImportRows } from '@/application/import/validateImport'
import { bootstrapLocalWorkspace } from '@/application/workspace/bootstrapLocalWorkspace'
import { parseCsvText } from '@/infrastructure/importers/parseTabular'
import { resetDatabaseForTests } from '@/infrastructure/database/db'
import { createLocalRepositories } from '@/infrastructure/repositories/createLocalRepositories'

describe('import/export pipeline', () => {
  it('parses quoted CSV newlines and keeps empty metrics as null', () => {
    const csv = [
      'title,platform,caption,views,reach',
      '"Hello, world","instagram","Line 1\nLine 2",,',
      'Missing platform,,ok,10,',
    ].join('\n')

    const workbook = parseCsvText(csv)
    const mapping = autoMapColumns(workbook.sheets[0].headers)
    const rows = normalizeImportRows(workbook.sheets[0].rows, mapping)

    expect(rows[0]?.title).toBe('Hello, world')
    expect(rows[0]?.platform).toBe('instagram')
    expect(rows[0]?.caption).toContain('Line 1')
    expect(rows[0]?.metrics.views).toBeUndefined()
    expect(rows[0]?.metrics.reach).toBeUndefined()
    expect(rows[1]?.issues.some((issue) => issue.message.includes('Missing platform'))).toBe(true)
  })

  it('detects duplicates and respects skip/update/create strategies', async () => {
    const db = await resetDatabaseForTests()
    const repos = createLocalRepositories(db)
    const { workspace, brand } = await bootstrapLocalWorkspace(repos)

    const existing = await repos.posts.create({
      workspaceId: workspace.id,
      brandId: brand.id,
      title: 'Launch Reel',
      platform: 'instagram',
      contentType: 'reel',
      status: 'planned',
      hashtags: [],
      assetIds: [],
      assetLinks: [],
      postUrl: 'https://example.com/p/1',
      notes: '[externalId:ext-1]',
      scheduledAt: '2026-11-10T10:00:00.000Z',
    })

    const csv = [
      'title,platform,scheduledAt,externalId,postUrl,views',
      'Launch Reel,instagram,2026-11-10T10:00:00.000Z,ext-1,https://example.com/p/1,55',
    ].join('\n')
    const workbook = parseCsvText(csv)
    const mapping = autoMapColumns(workbook.sheets[0].headers)
    const normalized = normalizeImportRows(workbook.sheets[0].rows, mapping)
    const withDupes = detectDuplicates(normalized, [existing])
    expect(withDupes[0]?.match?.reason).toBe('externalId')

    const skipped = await commitImport({
      repos,
      workspaceId: workspace.id,
      brandId: brand.id,
      rows: withDupes,
      strategy: 'skip',
      confirmed: true,
    })
    expect(skipped.skipped).toBe(1)

    const updated = await commitImport({
      repos,
      workspaceId: workspace.id,
      brandId: brand.id,
      rows: withDupes,
      strategy: 'update',
      confirmed: true,
    })
    expect(updated.updated).toBe(1)

    const created = await commitImport({
      repos,
      workspaceId: workspace.id,
      brandId: brand.id,
      rows: withDupes,
      strategy: 'create',
      confirmed: true,
    })
    expect(created.created).toBe(1)

    const list = await repos.posts.list({ workspaceId: workspace.id })
    expect(list.total).toBe(2)
  })

  it('rejects invalid rows for download and round-trips export without unintended duplicates', async () => {
    const db = await resetDatabaseForTests()
    const repos = createLocalRepositories(db)
    const { workspace, brand } = await bootstrapLocalWorkspace(repos)

    await repos.posts.create({
      workspaceId: workspace.id,
      brandId: brand.id,
      title: 'Keep Me',
      platform: 'tiktok',
      contentType: 'short_video',
      status: 'draft',
      hashtags: ['a'],
      assetIds: [],
      assetLinks: [],
      notes: '[importKey:keep-1]',
    })

    const invalidCsv = [
      'title,platform,views',
      ',instagram,10',
      'Bad Platform,myspace,5',
      'Good Post,tiktok,-3',
      'Good Post,tiktok,12',
    ].join('\n')
    const workbook = parseCsvText(invalidCsv)
    const mapping = autoMapColumns(workbook.sheets[0].headers)
    const normalized = normalizeImportRows(workbook.sheets[0].rows, mapping)
    const posts = (await repos.posts.list({ workspaceId: workspace.id })).items
    const withDupes = detectDuplicates(normalized, posts)

    const result = await commitImport({
      repos,
      workspaceId: workspace.id,
      brandId: brand.id,
      rows: withDupes,
      strategy: 'skip',
      confirmed: true,
    })

    expect(result.created).toBe(1)
    expect(result.rejected).toBe(3)
    expect(result.rejectedCsv).toContain('Missing title')
    expect(result.rejectedCsv).toContain('Unknown platform')

    const afterImport = await repos.posts.list({ workspaceId: workspace.id })
    const creators = await repos.creators.listByBrand(brand.id)
    const campaigns = await repos.campaigns.listByBrand(brand.id)
    const snapshots = await repos.metricSnapshots.listByBrand(brand.id)
    const exported = exportPostsToCsv(afterImport.items, creators, campaigns, snapshots)

    const reimportBook = parseCsvText(exported)
    const reMap = autoMapColumns(reimportBook.sheets[0].headers)
    const reNorm = normalizeImportRows(reimportBook.sheets[0].rows, reMap)
    const reDupes = detectDuplicates(reNorm, afterImport.items)
    const reResult = await commitImport({
      repos,
      workspaceId: workspace.id,
      brandId: brand.id,
      rows: reDupes,
      strategy: 'skip',
      confirmed: true,
    })

    expect(reResult.skipped).toBeGreaterThan(0)
    expect(reResult.created).toBe(0)
    const finalList = await repos.posts.list({ workspaceId: workspace.id })
    expect(finalList.total).toBe(afterImport.total)
  })

  it('update strategy keeps omitted optional fields on the matched post', async () => {
    const db = await resetDatabaseForTests()
    const repos = createLocalRepositories(db)
    const { workspace, brand } = await bootstrapLocalWorkspace(repos)

    const existing = await repos.posts.create({
      workspaceId: workspace.id,
      brandId: brand.id,
      title: 'Keep Caption',
      platform: 'instagram',
      contentType: 'reel',
      status: 'published',
      caption: 'Original caption',
      hashtags: ['keep'],
      assetIds: [],
      assetLinks: [],
      postUrl: 'https://example.com/keep',
      publishedAt: '2026-11-10T10:00:00.000Z',
      notes: '[externalId:keep-caption]',
    })

    const csv = [
      'title,platform,externalId,views',
      'Keep Caption Updated,instagram,keep-caption,80',
    ].join('\n')
    const workbook = parseCsvText(csv)
    const mapping = autoMapColumns(workbook.sheets[0].headers)
    const normalized = normalizeImportRows(workbook.sheets[0].rows, mapping)
    const withDupes = detectDuplicates(normalized, [existing])

    const result = await commitImport({
      repos,
      workspaceId: workspace.id,
      brandId: brand.id,
      rows: withDupes,
      strategy: 'update',
      confirmed: true,
    })
    expect(result.updated).toBe(1)

    const saved = await repos.posts.getById(existing.id)
    expect(saved?.title).toBe('Keep Caption Updated')
    expect(saved?.caption).toBe('Original caption')
    expect(saved?.hashtags).toEqual(['keep'])
    expect(saved?.postUrl).toBe('https://example.com/keep')
    expect(saved?.publishedAt).toBe('2026-11-10T10:00:00.000Z')
    expect(saved?.status).toBe('published')
    expect(saved?.contentType).toBe('reel')
  })

  it('update strategy does not clear hashtags when the mapped cell is blank', async () => {
    const db = await resetDatabaseForTests()
    const repos = createLocalRepositories(db)
    const { workspace, brand } = await bootstrapLocalWorkspace(repos)

    const existing = await repos.posts.create({
      workspaceId: workspace.id,
      brandId: brand.id,
      title: 'Keep Hashtags',
      platform: 'instagram',
      contentType: 'reel',
      status: 'published',
      hashtags: ['keep'],
      assetIds: [],
      assetLinks: [],
      postUrl: 'https://example.com/keep-tags',
      publishedAt: '2026-11-10T10:00:00.000Z',
      notes: '[externalId:keep-tags]',
    })

    const csv = [
      'title,platform,externalId,hashtags,status,contentType',
      'Keep Hashtags,instagram,keep-tags,,,',
    ].join('\n')
    const workbook = parseCsvText(csv)
    const mapping = autoMapColumns(workbook.sheets[0].headers)
    const normalized = normalizeImportRows(workbook.sheets[0].rows, mapping)
    const withDupes = detectDuplicates(normalized, [existing])

    await commitImport({
      repos,
      workspaceId: workspace.id,
      brandId: brand.id,
      rows: withDupes,
      strategy: 'update',
      confirmed: true,
    })

    const saved = await repos.posts.getById(existing.id)
    expect(saved?.hashtags).toEqual(['keep'])
    expect(saved?.status).toBe('published')
    expect(saved?.contentType).toBe('reel')
  })

  it('requires explicit confirmation before writing', async () => {
    const db = await resetDatabaseForTests()
    const repos = createLocalRepositories(db)
    const { workspace, brand } = await bootstrapLocalWorkspace(repos)

    await expect(
      commitImport({
        repos,
        workspaceId: workspace.id,
        brandId: brand.id,
        rows: [],
        strategy: 'skip',
        confirmed: false,
      }),
    ).rejects.toThrow(/confirmation/i)
  })

  it('imports multi-platform rows as one content group matching the planner list', async () => {
    const db = await resetDatabaseForTests()
    const repos = createLocalRepositories(db)
    const { workspace, brand } = await bootstrapLocalWorkspace(repos)

    const csv = [
      'title,platform,contentType,status,targetMetrics,views',
      'Cross Post,"instagram,tiktok",reel,planned,views:1000;reach:500,42',
    ].join('\n')
    const workbook = parseCsvText(csv)
    const mapping = autoMapColumns(workbook.sheets[0].headers)
    const { expandMultiPlatformImportRows, normalizeImportRows } = await import(
      '@/application/import/validateImport'
    )
    const rows = expandMultiPlatformImportRows(normalizeImportRows(workbook.sheets[0].rows, mapping))
    expect(rows).toHaveLength(2)
    expect(rows.map((row) => row.platform).sort()).toEqual(['instagram', 'tiktok'])

    await commitImport({
      repos,
      workspaceId: workspace.id,
      brandId: brand.id,
      rows,
      strategy: 'skip',
      confirmed: true,
    })

    const posts = (await repos.posts.list({ workspaceId: workspace.id })).items
    expect(posts).toHaveLength(2)
    expect(posts[0]?.contentGroupId).toBeTruthy()
    expect(posts[0]?.contentGroupId).toBe(posts[1]?.contentGroupId)
    expect(posts[0]?.targetMetrics?.map((item) => item.metricKey).sort()).toEqual([
      'reach',
      'views',
    ])

    const creators = await repos.creators.listByBrand(brand.id)
    const campaigns = await repos.campaigns.listByBrand(brand.id)
    const snapshots = await repos.metricSnapshots.listByBrand(brand.id)
    const exported = exportPostsToCsv(posts, creators, campaigns, snapshots)
    expect(exported).toContain('contentGroupId')
    expect(exported).toContain('platforms')
    expect(exported).not.toMatch(/(^|,)platform(,|\r|\n)/)
    expect(exported).toContain('targetMetrics')
    expect(exported).toContain('views:1000;reach:500')
    // One content-group row, not one row per platform post.
    expect(exported.trim().split(/\r?\n/)).toHaveLength(2)
    expect(exported).toMatch(/instagram,tiktok|tiktok,instagram/)
  })

  it('stores metric snapshots from import without treating empty as zero', async () => {
    const db = await resetDatabaseForTests()
    const repos = createLocalRepositories(db)
    const { workspace, brand } = await bootstrapLocalWorkspace(repos)

    const csv = 'title,platform,views,reach\nMetric Post,youtube,100,\n'
    const workbook = parseCsvText(csv)
    const mapping = autoMapColumns(workbook.sheets[0].headers)
    const rows = normalizeImportRows(workbook.sheets[0].rows, mapping)

    expect(rows[0]?.metrics.views).toBe(100)
    expect(rows[0]?.metrics.reach).toBeUndefined()

    await commitImport({
      repos,
      workspaceId: workspace.id,
      brandId: brand.id,
      rows,
      strategy: 'skip',
      confirmed: true,
    })

    const posts = await repos.posts.list({ workspaceId: workspace.id })
    const snapshots = await repos.metricSnapshots.listByBrand(brand.id)
    expect(posts.total).toBe(1)
    expect(snapshots.filter((item) => item.metricKey === 'views')).toHaveLength(1)
    expect(snapshots.filter((item) => item.metricKey === 'reach')).toHaveLength(0)
  })
})
