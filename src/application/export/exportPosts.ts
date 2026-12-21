import Papa from 'papaparse'
import * as XLSX from 'xlsx'

import type { Campaign, Creator, MetricSnapshot, Post } from '@/domain/entities'
import type { MetricKey, Platform } from '@/domain/enums'
import {
  sanitizeSpreadsheetCell,
  sanitizeSpreadsheetRecord,
} from '@/domain/export/spreadsheetSafety'
import { nowIso } from '@/domain/ids'
import { serializeTargetMetrics } from '@/domain/import/normalize'
import { latestMetricValue } from '@/domain/metrics/progress'

const EXPORT_METRIC_KEYS = [
  'views',
  'reach',
  'impressions',
  'likes',
  'comments',
  'shares',
  'engagements',
] as const satisfies readonly MetricKey[]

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
  impressions: string
  likes: string
  comments: string
  shares: string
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

function siblingPlatforms(post: Post, posts: Post[]): string {
  if (!post.contentGroupId) return post.platform
  const platforms = [
    ...new Set(
      posts
        .filter((item) => item.contentGroupId === post.contentGroupId)
        .map((item) => item.platform),
    ),
  ] as Platform[]
  return platforms.join(',')
}

function metricCell(
  snapshotsByPost: Map<string, MetricSnapshot[]>,
  postId: string,
  metricKey: MetricKey,
): string {
  const value = latestMetricValue(snapshotsByPost.get(postId) ?? [], metricKey)
  return value === null ? '' : String(value)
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

  return posts.map((post) => {
    const targetMetrics =
      post.targetMetrics && post.targetMetrics.length > 0
        ? post.targetMetrics
        : post.targetMetricKey && post.targetMetricValue !== undefined
          ? [{ metricKey: post.targetMetricKey, metricValue: post.targetMetricValue }]
          : undefined
    const metrics = Object.fromEntries(
      EXPORT_METRIC_KEYS.map((metricKey) => [
        metricKey,
        metricCell(snapshotsByPost, post.id, metricKey),
      ]),
    ) as Record<(typeof EXPORT_METRIC_KEYS)[number], string>

    return sanitizeSpreadsheetRecord({
      id: post.id,
      contentGroupId: post.contentGroupId ?? '',
      title: post.title,
      platform: post.platform,
      platforms: siblingPlatforms(post, posts),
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
      ...metrics,
    })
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
  forceWorksheetText(dataSheet)
  forceWorksheetText(worksheet)
  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook, dataSheet, 'posts')
  XLSX.utils.book_append_sheet(workbook, worksheet, 'meta')
  return XLSX.write(workbook, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer
}

function forceWorksheetText(sheet: XLSX.WorkSheet) {
  for (const address of Object.keys(sheet)) {
    if (address.startsWith('!')) continue
    const cell = sheet[address]
    if (!cell) continue
    const text = sanitizeSpreadsheetCell(String(cell.v ?? ''))
    cell.t = 's'
    cell.v = text
    delete cell.f
    delete cell.w
  }
}

export function downloadBlob(filename: string, blob: Blob) {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.click()
  URL.revokeObjectURL(url)
}
