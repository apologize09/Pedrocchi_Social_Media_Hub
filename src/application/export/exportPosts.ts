import Papa from 'papaparse'
import * as XLSX from 'xlsx'

import type { Campaign, Creator, MetricSnapshot, Post } from '@/domain/entities'
import type { Platform } from '@/domain/enums'
import { serializeTargetMetrics } from '@/domain/import/normalize'
import { latestMetricValue } from '@/domain/metrics/progress'
import { nowIso } from '@/domain/ids'

export interface ExportPostRow {
  id: string
  contentGroupId: string
  title: string
  platform: string
  platforms: string
  contentType: string
  status: string
  scheduledAt: string
  publishedAt: string
  caption: string
  hashtags: string
  postUrl: string
  notes: string
  creatorName: string
  campaignName: string
  targetMetricKey: string
  targetMetricValue: string
  targetMetrics: string
  views: string
  reach: string
  engagements: string
}

function contentGroupKey(post: Post): string {
  return post.contentGroupId ?? post.id
}

export function summarizeExportPosts(posts: Post[]): {
  contentCount: number
  platformPostCount: number
} {
  return {
    contentCount: new Set(posts.map(contentGroupKey)).size,
    platformPostCount: posts.length,
  }
}

function platformsByContentGroup(posts: Post[]): Map<string, string> {
  const map = new Map<string, Platform[]>()
  for (const post of posts) {
    const key = contentGroupKey(post)
    const list = map.get(key) ?? []
    if (!list.includes(post.platform)) list.push(post.platform)
    map.set(key, list)
  }
  return new Map([...map.entries()].map(([key, platforms]) => [key, platforms.join(',')]))
}

function toExportRows(
  posts: Post[],
  creators: Creator[],
  campaigns: Campaign[],
  snapshots: MetricSnapshot[],
): ExportPostRow[] {
  const creatorMap = new Map(creators.map((creator) => [creator.id, creator.name]))
  const campaignMap = new Map(campaigns.map((campaign) => [campaign.id, campaign.name]))
  const snapshotsByPost = new Map<string, MetricSnapshot[]>()
  for (const snapshot of snapshots) {
    const list = snapshotsByPost.get(snapshot.postId) ?? []
    list.push(snapshot)
    snapshotsByPost.set(snapshot.postId, list)
  }

  const platformsByGroup = platformsByContentGroup(posts)

  return posts.map((post) => {
    const postSnapshots = snapshotsByPost.get(post.id) ?? []
    const groupKey = contentGroupKey(post)
    const targetMetrics =
      post.targetMetrics && post.targetMetrics.length > 0
        ? post.targetMetrics
        : post.targetMetricKey && post.targetMetricValue !== undefined
          ? [{ metricKey: post.targetMetricKey, metricValue: post.targetMetricValue }]
          : undefined
    return {
      id: post.id,
      contentGroupId: post.contentGroupId ?? '',
      title: post.title,
      platform: post.platform,
      platforms: platformsByGroup.get(groupKey) ?? post.platform,
      contentType: post.contentType,
      status: post.status,
      scheduledAt: post.scheduledAt ?? '',
      publishedAt: post.publishedAt ?? '',
      caption: post.caption ?? '',
      hashtags: post.hashtags.join(','),
      postUrl: post.postUrl ?? '',
      notes: post.notes ?? '',
      creatorName: post.creatorId ? (creatorMap.get(post.creatorId) ?? '') : '',
      campaignName: post.campaignId ? (campaignMap.get(post.campaignId) ?? '') : '',
      targetMetricKey: post.targetMetricKey ?? targetMetrics?.[0]?.metricKey ?? '',
      targetMetricValue:
        post.targetMetricValue === undefined
          ? targetMetrics?.[0]
            ? String(targetMetrics[0].metricValue)
            : ''
          : String(post.targetMetricValue),
      targetMetrics: serializeTargetMetrics(targetMetrics),
      views: String(latestMetricValue(postSnapshots, 'views') ?? ''),
      reach: String(latestMetricValue(postSnapshots, 'reach') ?? ''),
      engagements: String(latestMetricValue(postSnapshots, 'engagements') ?? ''),
    }
  })
}

export function exportPostsToCsv(
  posts: Post[],
  creators: Creator[],
  campaigns: Campaign[],
  snapshots: MetricSnapshot[],
): string {
  const rows = toExportRows(posts, creators, campaigns, snapshots)
  return Papa.unparse(rows)
}

export function exportPostsToXlsx(
  posts: Post[],
  creators: Creator[],
  campaigns: Campaign[],
  snapshots: MetricSnapshot[],
): ArrayBuffer {
  const rows = toExportRows(posts, creators, campaigns, snapshots)
  const summary = summarizeExportPosts(posts)
  const worksheet = XLSX.utils.json_to_sheet([
    { meta: 'exportedAt', value: nowIso() },
    { meta: 'contentCount', value: summary.contentCount },
    { meta: 'platformPostCount', value: summary.platformPostCount },
    { meta: 'count', value: rows.length },
  ])
  const dataSheet = XLSX.utils.json_to_sheet(rows)
  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook, dataSheet, 'posts')
  XLSX.utils.book_append_sheet(workbook, worksheet, 'meta')
  return XLSX.write(workbook, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer
}

export function downloadBlob(filename: string, blob: Blob) {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.click()
  URL.revokeObjectURL(url)
}
