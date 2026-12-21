import { describe, expect, it } from 'vitest'

import type { Post } from '@/domain/entities'
import { applySavedView } from '@/features/content-planner/lib/savedViews'

function makePost(partial: Partial<Post> & Pick<Post, 'id' | 'title' | 'status'>): Post {
  return {
    workspaceId: 'w1',
    brandId: 'b1',
    platform: 'youtube',
    contentType: 'long_video',
    hashtags: [],
    assetIds: [],
    assetLinks: [],
    createdAt: '2026-11-10T00:00:00.000Z',
    updatedAt: '2026-11-10T00:00:00.000Z',
    ...partial,
  }
}

describe('applySavedView', () => {
  it('filters published and needs attention views', () => {
    const posts = [
      makePost({ id: '1', title: 'A', status: 'published', postUrl: 'https://example.com/a' }),
      makePost({ id: '2', title: 'B', status: 'failed' }),
      makePost({ id: '3', title: 'C', status: 'planned' }),
    ]

    expect(applySavedView(posts, 'published', 1).map((post) => post.id)).toEqual(['1'])
    expect(applySavedView(posts, 'needs_attention', 1).map((post) => post.id)).toEqual([
      '2',
      '3',
    ])
  })
})
