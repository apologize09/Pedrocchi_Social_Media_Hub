import Papa from 'papaparse'
import * as XLSX from 'xlsx'

import type { Campaign, Creator, MetricSnapshot, Post } from '@/domain/entities'
import { latestMetricValue } from '@/domain/metrics/progress'
import { nowIso } from '@/domain/ids'

export interface ExportPostRow {
  id: string
  title: string
  platform: string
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
  views: string
  reach: string
  engagements: string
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
    const postSnapshots = snapshotsByPost.get(post.id) ?? []
    return {
      id: post.id,
      title: post.title,
      platform: post.platform,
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
      targetMetricKey: post.targetMetricKey ?? '',
      targetMetricValue:
        post.targetMetricValue === undefined ? '' : String(post.targetMetricValue),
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
  const worksheet = XLSX.utils.json_to_sheet([
    { meta: 'exportedAt', value: nowIso() },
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
