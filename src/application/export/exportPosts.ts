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

function groupPosts(posts: Post[]): Post[][] {
  const groups = new Map<string, Post[]>()
  const order: string[] = []
  for (const post of posts) {
    const key = contentGroupKey(post)
    if (!groups.has(key)) {
      groups.set(key, [])
      order.push(key)
    }
    groups.get(key)!.push(post)
  }
  return order.map((key) => groups.get(key)!)
}

function sumMetric(
  posts: Post[],
  snapshotsByPost: Map<string, MetricSnapshot[]>,
  metricKey: 'views' | 'reach' | 'engagements',
): string {
  let sum = 0
  let seen = false
  for (const post of posts) {
    const value = latestMetricValue(snapshotsByPost.get(post.id) ?? [], metricKey)
    if (value === null) continue
    sum += value
    seen = true
  }
  return seen ? String(sum) : ''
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

  return groupPosts(posts).map((group) => {
    const primary = group[0]!
    const platforms = [
      ...new Set(group.map((post) => post.platform)),
    ] as Platform[]
    const targetMetrics =
      primary.targetMetrics && primary.targetMetrics.length > 0
        ? primary.targetMetrics
        : primary.targetMetricKey && primary.targetMetricValue !== undefined
          ? [{ metricKey: primary.targetMetricKey, metricValue: primary.targetMetricValue }]
          : undefined
    return {
      id: primary.id,
      contentGroupId: primary.contentGroupId ?? '',
      title: primary.title,
      platforms: platforms.join(','),
      contentType: primary.contentType,
      status: primary.status,
      scheduledAt: primary.scheduledAt ?? '',
      publishedAt: primary.publishedAt ?? '',
      caption: primary.caption ?? '',
      hashtags: primary.hashtags.join(','),
      postUrl: primary.postUrl ?? '',
      notes: primary.notes ?? '',
      creatorName: primary.creatorId ? (creatorMap.get(primary.creatorId) ?? '') : '',
      campaignName: primary.campaignId ? (campaignMap.get(primary.campaignId) ?? '') : '',
      targetMetricKey: primary.targetMetricKey ?? targetMetrics?.[0]?.metricKey ?? '',
      targetMetricValue:
        primary.targetMetricValue === undefined
          ? targetMetrics?.[0]
            ? String(targetMetrics[0].metricValue)
            : ''
          : String(primary.targetMetricValue),
      targetMetrics: serializeTargetMetrics(targetMetrics),
      views: sumMetric(group, snapshotsByPost, 'views'),
      reach: sumMetric(group, snapshotsByPost, 'reach'),
      engagements: sumMetric(group, snapshotsByPost, 'engagements'),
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
