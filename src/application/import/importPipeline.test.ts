import { describe, expect, it } from 'vitest'

import { exportPostsToCsv } from '@/application/export/exportPosts'
import { commitImport } from '@/application/import/commitImport'
import { detectDuplicates } from '@/application/import/detectDuplicates'
import { autoMapColumns } from '@/application/import/mapColumns'
import { normalizeImportRows } from '@/application/import/validateImport'
import { bootstrapLocalWorkspace } from '@/application/workspace/bootstrapLocalWorkspace'
import { createId } from '@/domain/ids'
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
    expect(exported).toContain('platform')
    expect(exported).toContain('platforms')
    expect(exported).toContain('targetMetrics')
    expect(exported).toContain('views:1000;reach:500')
    // One row per platform post, still grouped by contentGroupId.
    expect(exported.trim().split(/\r?\n/)).toHaveLength(3)
    expect(exported).toMatch(/instagram/)
    expect(exported).toMatch(/tiktok/)
  })

  it('round-trips multi-platform posts without collapsing URLs or metrics', async () => {
    const db = await resetDatabaseForTests()
    const repos = createLocalRepositories(db)
    const { workspace, brand } = await bootstrapLocalWorkspace(repos)
    const groupId = 'group-cross-1'

    const instagram = await repos.posts.create({
      workspaceId: workspace.id,
      brandId: brand.id,
      contentGroupId: groupId,
      title: 'Cross Launch',
      platform: 'instagram',
      contentType: 'reel',
      status: 'published',
      publishedAt: '2026-12-19T14:00:00.000Z',
      hashtags: ['cross'],
      assetIds: [],
      assetLinks: [],
      postUrl: 'https://example.com/cross-instagram',
      notes: '[importKey:cross-ig]',
      targetMetricKey: 'views',
      targetMetricValue: 5000,
      targetMetrics: [
        { metricKey: 'views', metricValue: 5000 },
        { metricKey: 'reach', metricValue: 3500 },
      ],
    })
    const youtube = await repos.posts.create({
      workspaceId: workspace.id,
      brandId: brand.id,
      contentGroupId: groupId,
      title: 'Cross Launch',
      platform: 'youtube',
      contentType: 'reel',
      status: 'published',
      publishedAt: '2026-12-19T15:00:00.000Z',
      hashtags: ['cross'],
      assetIds: [],
      assetLinks: [],
      postUrl: 'https://example.com/cross-youtube',
      notes: '[importKey:cross-yt]',
      targetMetricKey: 'views',
      targetMetricValue: 10000,
      targetMetrics: [{ metricKey: 'views', metricValue: 10000 }],
    })

    const now = '2026-12-19T16:00:00.000Z'
    await repos.metricSnapshots.create({
      id: createId(),
      workspaceId: workspace.id,
      brandId: brand.id,
      postId: instagram.id,
      platform: 'instagram',
      metricKey: 'views',
      metricValue: 6400,
      capturedAt: now,
      source: 'manual',
      createdAt: now,
    })
    await repos.metricSnapshots.create({
      id: createId(),
      workspaceId: workspace.id,
      brandId: brand.id,
      postId: instagram.id,
      platform: 'instagram',
      metricKey: 'impressions',
      metricValue: 7100,
      capturedAt: now,
      source: 'manual',
      createdAt: now,
    })
    await repos.metricSnapshots.create({
      id: createId(),
      workspaceId: workspace.id,
      brandId: brand.id,
      postId: youtube.id,
      platform: 'youtube',
      metricKey: 'views',
      metricValue: 11200,
      capturedAt: now,
      source: 'manual',
      createdAt: now,
    })

    const creators = await repos.creators.listByBrand(brand.id)
    const campaigns = await repos.campaigns.listByBrand(brand.id)
    const snapshots = await repos.metricSnapshots.listByBrand(brand.id)
    const exported = exportPostsToCsv(
      [instagram, youtube],
      creators,
      campaigns,
      snapshots,
    )
    const lines = exported.trim().split(/\r?\n/)
    expect(lines).toHaveLength(3)
    expect(exported).toContain('https://example.com/cross-instagram')
    expect(exported).toContain('https://example.com/cross-youtube')
    expect(exported).toContain('6400')
    expect(exported).toContain('11200')
    expect(exported).toContain('7100')
    expect(exported).not.toContain('17600')

    const reimportBook = parseCsvText(exported)
    const reMap = autoMapColumns(reimportBook.sheets[0]!.headers)
    const { expandMultiPlatformImportRows } = await import('@/application/import/validateImport')
    const reRows = expandMultiPlatformImportRows(
      normalizeImportRows(reimportBook.sheets[0]!.rows, reMap),
    )
    expect(reRows).toHaveLength(2)

    const skipDupes = detectDuplicates(
      reRows,
      (await repos.posts.list({ workspaceId: workspace.id })).items,
    )
    const skipped = await commitImport({
      repos,
      workspaceId: workspace.id,
      brandId: brand.id,
      rows: skipDupes,
      strategy: 'skip',
      confirmed: true,
    })
    expect(skipped.skipped).toBe(2)
    expect(skipped.created).toBe(0)

    const freshDb = await resetDatabaseForTests()
    const freshRepos = createLocalRepositories(freshDb)
    const fresh = await bootstrapLocalWorkspace(freshRepos)
    const created = await commitImport({
      repos: freshRepos,
      workspaceId: fresh.workspace.id,
      brandId: fresh.brand.id,
      rows: reRows,
      strategy: 'skip',
      confirmed: true,
    })
    expect(created.created).toBe(2)

    const restored = (await freshRepos.posts.list({ workspaceId: fresh.workspace.id })).items
    expect(restored).toHaveLength(2)
    expect(new Set(restored.map((post) => post.contentGroupId))).toEqual(new Set([groupId]))
    const restoredIg = restored.find((post) => post.platform === 'instagram')
    const restoredYt = restored.find((post) => post.platform === 'youtube')
    expect(restoredIg?.postUrl).toBe('https://example.com/cross-instagram')
    expect(restoredYt?.postUrl).toBe('https://example.com/cross-youtube')
    expect(restoredIg?.publishedAt).toBe('2026-12-19T14:00:00.000Z')
    expect(restoredYt?.publishedAt).toBe('2026-12-19T15:00:00.000Z')
    expect(restoredIg?.targetMetrics?.map((item) => item.metricKey).sort()).toEqual([
      'reach',
      'views',
    ])
    expect(restoredYt?.targetMetrics).toEqual([{ metricKey: 'views', metricValue: 10000 }])

    const restoredSnaps = await freshRepos.metricSnapshots.listByBrand(fresh.brand.id)
    expect(
      restoredSnaps.find(
        (snap) => snap.postId === restoredIg?.id && snap.metricKey === 'views',
      )?.metricValue,
    ).toBe(6400)
    expect(
      restoredSnaps.find(
        (snap) => snap.postId === restoredIg?.id && snap.metricKey === 'impressions',
      )?.metricValue,
    ).toBe(7100)
    expect(
      restoredSnaps.find(
        (snap) => snap.postId === restoredYt?.id && snap.metricKey === 'views',
      )?.metricValue,
    ).toBe(11200)
    expect(
      restoredSnaps.some(
        (snap) => snap.postId === restoredYt?.id && snap.metricKey === 'impressions',
      ),
    ).toBe(false)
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

  it('stores date-only imports as midnight in the workspace timezone', () => {
    const csv = 'title,platform,scheduledAt\nDate Only,instagram,2026-12-21\n'
    const workbook = parseCsvText(csv)
    const mapping = autoMapColumns(workbook.sheets[0].headers)

    const utcRows = normalizeImportRows(workbook.sheets[0].rows, mapping, 'UTC')
    expect(utcRows[0]?.scheduledAt).toBe('2026-12-21T00:00:00.000Z')

    const shanghaiRows = normalizeImportRows(workbook.sheets[0].rows, mapping, 'Asia/Shanghai')
    expect(shanghaiRows[0]?.scheduledAt).toBe('2026-12-20T16:00:00.000Z')
  })

  it('matches duplicate dates on the workspace calendar day', async () => {
    const db = await resetDatabaseForTests()
    const repos = createLocalRepositories(db)
    const { workspace, brand } = await bootstrapLocalWorkspace(repos)
    const existing = await repos.posts.create({
      workspaceId: workspace.id,
      brandId: brand.id,
      title: 'Shanghai Day',
      platform: 'instagram',
      contentType: 'reel',
      status: 'planned',
      hashtags: [],
      assetIds: [],
      assetLinks: [],
      scheduledAt: '2026-12-20T16:00:00.000Z',
    })

    const csv = 'title,platform,scheduledAt\nShanghai Day,instagram,2026-12-21\n'
    const workbook = parseCsvText(csv)
    const mapping = autoMapColumns(workbook.sheets[0].headers)
    const shanghaiRows = detectDuplicates(
      normalizeImportRows(workbook.sheets[0].rows, mapping, 'Asia/Shanghai'),
      [existing],
      'Asia/Shanghai',
    )
    expect(shanghaiRows[0]?.match?.reason).toBe('title+platform+date')

    const utcRows = detectDuplicates(
      normalizeImportRows(workbook.sheets[0].rows, mapping, 'UTC'),
      [existing],
      'UTC',
    )
    expect(utcRows[0]?.match).toBeUndefined()
  })
})
