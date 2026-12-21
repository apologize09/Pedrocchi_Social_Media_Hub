import { useCallback, useEffect, useMemo, useState } from 'react'

import { getLocalRepositories } from '@/app/services'
import { listAllPosts } from '@/application/posts/listAllPosts'
import type { Campaign, Creator, MetricSnapshot, Post, Tag } from '@/domain/entities'
import { resolveTimeZone } from '@/domain/time/zoned'
import { useWorkspaceBootstrap } from '@/hooks/useWorkspaceBootstrap'

interface ContentPlannerData {
  status: 'loading' | 'ready' | 'error'
  error: string | null
  posts: Post[]
  creators: Creator[]
  campaigns: Campaign[]
  tags: Tag[]
  snapshots: MetricSnapshot[]
  weekStartDay: 0 | 1
  timezone: string
  workspaceId: string | null
  brandId: string | null
  refresh: () => Promise<void>
}

export function useContentPlannerData(): ContentPlannerData {
  const bootstrap = useWorkspaceBootstrap()
  const [posts, setPosts] = useState<Post[]>([])
  const [creators, setCreators] = useState<Creator[]>([])
  const [campaigns, setCampaigns] = useState<Campaign[]>([])
  const [tags, setTags] = useState<Tag[]>([])
  const [snapshots, setSnapshots] = useState<MetricSnapshot[]>([])
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadedKey, setLoadedKey] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    if (bootstrap.status !== 'ready' || !bootstrap.data) return
    setLoading(true)
    setError(null)
    try {
      const repos = getLocalRepositories()
      const { workspace, brand } = bootstrap.data
      const [postItems, creatorList, campaignList, tagList, snapshotList] = await Promise.all([
        listAllPosts(repos.posts, {
          workspaceId: workspace.id,
          brandId: brand.id,
        }),
        repos.creators.listByBrand(brand.id),
        repos.campaigns.listByBrand(brand.id),
        repos.tags.listByBrand(brand.id),
        repos.metricSnapshots.listByBrand(brand.id),
      ])
      setPosts(postItems)
      setCreators(creatorList)
      setCampaigns(campaignList)
      setTags(tagList)
      setSnapshots(snapshotList)
      setLoadedKey(`${workspace.id}:${brand.id}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load planner data')
    } finally {
      setLoading(false)
    }
  }, [bootstrap.data, bootstrap.status])

  const bootstrapKey =
    bootstrap.status === 'ready' && bootstrap.data
      ? `${bootstrap.data.workspace.id}:${bootstrap.data.brand.id}`
      : bootstrap.status

  useEffect(() => {
    if (bootstrap.status !== 'ready' || loadedKey === bootstrapKey) return
    // Bootstrap-driven IndexedDB load; setState happens asynchronously inside refresh.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional data bootstrap
    void refresh()
  }, [bootstrap.status, bootstrapKey, loadedKey, refresh])

  useEffect(() => {
    if (bootstrap.status === 'error') {
      queueMicrotask(() => {
        setLoading(false)
        setError(bootstrap.error)
      })
    }
  }, [bootstrap.error, bootstrap.status])

  return useMemo(
    () => ({
      status: loading || bootstrap.status === 'loading' ? 'loading' : error ? 'error' : 'ready',
      error,
      posts,
      creators,
      campaigns,
      tags,
      snapshots,
      weekStartDay: bootstrap.data?.workspace.weekStartDay ?? 1,
      timezone: resolveTimeZone(bootstrap.data?.workspace.timezone),
      workspaceId: bootstrap.data?.workspace.id ?? null,
      brandId: bootstrap.data?.brand.id ?? null,
      refresh,
    }),
    [
      bootstrap.data?.brand.id,
      bootstrap.data?.workspace.id,
      bootstrap.data?.workspace.timezone,
      bootstrap.data?.workspace.weekStartDay,
      bootstrap.status,
      campaigns,
      creators,
      error,
      loading,
      posts,
      refresh,
      snapshots,
      tags,
    ],
  )
}
