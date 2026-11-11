import { describe, expect, it } from 'vitest'

import type { Post } from '@/domain/entities'
import {
  expandContentGroups,
  groupPlannerRows,
} from '@/features/content-planner/lib/groupPlannerRows'

function post(partial: Partial<Post> & Pick<Post, 'id' | 'platform'>): Post {
  return {
    workspaceId: 'ws',
    brandId: 'brand',
    title: 'Title',
    contentType: 'reel',
    status: 'draft',
    hashtags: [],
    assetIds: [],
    assetLinks: [],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...partial,
  }
}

describe('groupPlannerRows', () => {
  it('keeps ungrouped posts as single rows', () => {
    const rows = groupPlannerRows([
      post({ id: 'a', platform: 'instagram' }),
      post({ id: 'b', platform: 'youtube' }),
    ])
    expect(rows).toHaveLength(2)
    expect(rows[0]?.posts).toHaveLength(1)
    expect(rows[1]?.posts).toHaveLength(1)
  })

  it('collapses the same contentGroupId into one row with ordered platforms', () => {
    const rows = groupPlannerRows([
      post({ id: 'ig', platform: 'instagram', contentGroupId: 'g1', title: 'Launch' }),
      post({ id: 'yt', platform: 'youtube', contentGroupId: 'g1', title: 'Launch' }),
      post({ id: 'solo', platform: 'tiktok', title: 'Solo' }),
    ])
    expect(rows).toHaveLength(2)
    expect(rows[0]?.id).toBe('g1')
    expect(rows[0]?.posts.map((item) => item.platform)).toEqual(['youtube', 'instagram'])
    expect(rows[1]?.id).toBe('solo')
  })

  it('expands filtered hits to include sibling platforms', () => {
    const all = [
      post({ id: 'ig', platform: 'instagram', contentGroupId: 'g1' }),
      post({ id: 'yt', platform: 'youtube', contentGroupId: 'g1' }),
      post({ id: 'fb', platform: 'facebook' }),
    ]
    const filtered = [all[0]!]
    const expanded = expandContentGroups(filtered, all)
    expect(expanded.map((item) => item.id).sort()).toEqual(['ig', 'yt'])
  })
})
