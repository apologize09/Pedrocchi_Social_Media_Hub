import { describe, expect, it } from 'vitest'

import { nowIso } from '@/domain/ids'
import { parseWorkspaceBackup, postSchema } from '@/domain/schemas/entities'

describe('domain schemas', () => {
  it('rejects blank metric values coerced as zero input shape', () => {
    const result = postSchema.safeParse({
      id: 'p1',
      workspaceId: 'w1',
      brandId: 'b1',
      title: 'Launch',
      platform: 'youtube',
      contentType: 'long_video',
      status: 'draft',
      hashtags: [],
      assetIds: [],
      assetLinks: [],
      targetMetricKey: 'views',
      // missing targetMetricValue intentionally
      createdAt: nowIso(),
      updatedAt: nowIso(),
    })

    expect(result.success).toBe(false)
  })

  it('rejects non-http post URLs', () => {
    const result = postSchema.safeParse({
      id: 'p1',
      workspaceId: 'w1',
      brandId: 'b1',
      title: 'Launch',
      platform: 'instagram',
      contentType: 'reel',
      status: 'planned',
      hashtags: [],
      assetIds: [],
      assetLinks: [],
      postUrl: 'javascript:alert(1)',
      createdAt: nowIso(),
      updatedAt: nowIso(),
    })

    expect(result.success).toBe(false)
  })

  it('parses a valid backup payload', () => {
    const exportedAt = nowIso()
    const result = parseWorkspaceBackup({
      schemaVersion: 1,
      exportedAt,
      workspace: {
        id: 'w1',
        name: 'Pedrocchi Local Workspace',
        timezone: 'UTC',
        weekStartDay: 1,
        createdAt: exportedAt,
        updatedAt: exportedAt,
      },
      brands: [
        {
          id: 'b1',
          workspaceId: 'w1',
          name: 'Pedrocchi',
          createdAt: exportedAt,
          updatedAt: exportedAt,
        },
      ],
      posts: [],
      metricSnapshots: [],
      creators: [],
      campaigns: [],
      assets: [],
      tags: [],
    })

    expect(result.success).toBe(true)
  })

  it('parses a schemaVersion 2 backup payload', () => {
    const exportedAt = nowIso()
    const result = parseWorkspaceBackup({
      schemaVersion: 2,
      appVersion: '0.0.0',
      checksum: 'a'.repeat(64),
      counts: {
        brands: 1,
        posts: 0,
        metricSnapshots: 0,
        creators: 0,
        campaigns: 0,
        assets: 0,
        tags: 0,
      },
      exportedAt,
      workspace: {
        id: 'w1',
        name: 'Pedrocchi Local Workspace',
        timezone: 'UTC',
        weekStartDay: 1,
        createdAt: exportedAt,
        updatedAt: exportedAt,
      },
      brands: [
        {
          id: 'b1',
          workspaceId: 'w1',
          name: 'Pedrocchi',
          createdAt: exportedAt,
          updatedAt: exportedAt,
        },
      ],
      posts: [],
      metricSnapshots: [],
      creators: [],
      campaigns: [],
      assets: [],
      tags: [],
    })

    expect(result.success).toBe(true)
  })
})
