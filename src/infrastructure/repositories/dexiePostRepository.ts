import type {
  CreatePostInput,
  PaginatedResult,
  PostListQuery,
  PostRepository,
} from '@/application/ports'
import type { Post } from '@/domain/entities'
import { createId, nowIso } from '@/domain/ids'
import { postSchema } from '@/domain/schemas/entities'
import type { PedrocchiDatabase } from '@/infrastructure/database/db'

function normalizePost(
  input: CreatePostInput,
  timestamps?: { createdAt: string; updatedAt: string },
): Post {
  const now = nowIso()
  const post: Post = {
    ...input,
    id: input.id ?? createId(),
    hashtags: input.hashtags ?? [],
    assetIds: input.assetIds ?? [],
    assetLinks: input.assetLinks ?? [],
    createdAt: timestamps?.createdAt ?? now,
    updatedAt: timestamps?.updatedAt ?? now,
  }
  return postSchema.parse(post)
}

export function createDexiePostRepository(db: PedrocchiDatabase): PostRepository {
  return {
    async list(query: PostListQuery): Promise<PaginatedResult<Post>> {
      const page = Math.max(1, query.page ?? 1)
      const pageSize = Math.min(10_000, Math.max(1, query.pageSize ?? 50))
      const collection = db.posts.where('workspaceId').equals(query.workspaceId)

      let items = await collection.toArray()
      if (query.brandId) {
        items = items.filter((post) => post.brandId === query.brandId)
      }
      if (!query.includeDeleted) {
        items = items.filter((post) => !post.deletedAt)
      }
      if (query.status) {
        items = items.filter((post) => post.status === query.status)
      }
      if (query.platform) {
        items = items.filter((post) => post.platform === query.platform)
      }
      if (query.search?.trim()) {
        const needle = query.search.trim().toLowerCase()
        items = items.filter((post) => {
          const haystack = [post.title, post.caption ?? '', post.notes ?? '', ...post.hashtags]
            .join(' ')
            .toLowerCase()
          return haystack.includes(needle)
        })
      }

      items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      const total = items.length
      const start = (page - 1) * pageSize
      return {
        items: items.slice(start, start + pageSize),
        total,
        page,
        pageSize,
      }
    },

    async getById(id) {
      return (await db.posts.get(id)) ?? null
    },

    async create(input) {
      const post = normalizePost(input)
      await db.posts.add(post)
      return post
    },

    async update(id, input) {
      const existing = await db.posts.get(id)
      if (!existing) {
        throw new Error(`Post not found: ${id}`)
      }
      const next = postSchema.parse({
        ...existing,
        ...input,
        id: existing.id,
        workspaceId: existing.workspaceId,
        brandId: existing.brandId,
        createdAt: existing.createdAt,
        updatedAt: nowIso(),
      })
      await db.posts.put(next)
      return next
    },

    async softDelete(ids) {
      const deletedAt = nowIso()
      await db.transaction('rw', db.posts, async () => {
        for (const id of ids) {
          const existing = await db.posts.get(id)
          if (!existing || existing.deletedAt) continue
          await db.posts.put({ ...existing, deletedAt, updatedAt: deletedAt })
        }
      })
    },

    async restore(ids) {
      const updatedAt = nowIso()
      await db.transaction('rw', db.posts, async () => {
        for (const id of ids) {
          const existing = await db.posts.get(id)
          if (!existing?.deletedAt) continue
          await db.posts.put({
            ...existing,
            deletedAt: undefined,
            updatedAt,
          })
        }
      })
    },

    async duplicate(id) {
      const existing = await db.posts.get(id)
      if (!existing) {
        throw new Error(`Post not found: ${id}`)
      }
      const now = nowIso()
      const { id: _id, deletedAt: _deleted, publishedAt: _published, postUrl: _url, ...rest } =
        existing
      void _id
      void _deleted
      void _published
      void _url
      const duplicate = normalizePost(
        {
          ...rest,
          title: `${existing.title} (copy)`,
          status: existing.status === 'published' ? 'draft' : existing.status,
          publishedAt: undefined,
          postUrl: undefined,
        },
        { createdAt: now, updatedAt: now },
      )
      await db.posts.add(duplicate)
      return duplicate
    },

    async bulkUpdate(ids, patch) {
      await db.transaction('rw', db.posts, async () => {
        for (const id of ids) {
          const existing = await db.posts.get(id)
          if (!existing) continue
          const next = postSchema.parse({
            ...existing,
            ...patch,
            id: existing.id,
            workspaceId: existing.workspaceId,
            brandId: existing.brandId,
            createdAt: existing.createdAt,
            updatedAt: nowIso(),
          })
          await db.posts.put(next)
        }
      })
    },
  }
}
