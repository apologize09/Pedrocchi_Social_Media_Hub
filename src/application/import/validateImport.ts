import type { ColumnMapping } from '@/application/import/mapColumns'
import { applyMapping } from '@/application/import/mapColumns'
import type { ImportIssue, NormalizedImportRow } from '@/application/import/types'
import type { MetricKey } from '@/domain/enums'
import {
  normalizeContentType,
  normalizeDate,
  normalizeHashtags,
  normalizeHttpUrl,
  normalizeMetricKey,
  normalizeNumber,
  normalizePlatform,
  normalizeStatus,
} from '@/domain/import/normalize'

function pushIssue(issues: ImportIssue[], level: ImportIssue['level'], message: string, field?: ImportIssue['field']) {
  issues.push({ level, message, field })
}

export function normalizeImportRows(
  rows: Record<string, string>[],
  mapping: ColumnMapping,
): NormalizedImportRow[] {
  return rows.map((row, index) => {
    const source = applyMapping(row, mapping)
    const issues: ImportIssue[] = []
    const normalized: NormalizedImportRow = {
      rowNumber: index + 2, // header is row 1
      source,
      hashtags: [],
      metrics: {},
      issues,
    }

    const title = source.title?.trim()
    if (!title) {
      pushIssue(issues, 'error', 'Missing title', 'title')
    } else {
      normalized.title = title
    }

    const platform = normalizePlatform(source.platform)
    if (!source.platform?.trim()) {
      pushIssue(issues, 'error', 'Missing platform', 'platform')
    } else if (!platform) {
      pushIssue(issues, 'error', `Unknown platform "${source.platform}"`, 'platform')
    } else {
      normalized.platform = platform
    }

    const contentType = normalizeContentType(source.contentType)
    if (contentType) {
      normalized.contentType = contentType.value
      if (contentType.warning) {
        pushIssue(issues, 'warning', contentType.warning, 'contentType')
      }
    } else {
      normalized.contentType = 'other'
    }

    const status = normalizeStatus(source.status)
    normalized.status = status ?? 'draft'
    if (source.status?.trim() && !status) {
      pushIssue(issues, 'error', `Unknown status "${source.status}"`, 'status')
    }

    for (const field of ['scheduledAt', 'publishedAt'] as const) {
      const parsed = normalizeDate(source[field])
      if (!parsed) continue
      if ('error' in parsed) {
        pushIssue(issues, 'error', parsed.error, field)
      } else {
        normalized[field] = parsed.value
        if (parsed.warning) pushIssue(issues, 'warning', parsed.warning, field)
      }
    }

    if (source.caption?.trim()) normalized.caption = source.caption.trim()
    if (source.notes?.trim()) normalized.notes = source.notes.trim()
    if (source.creatorName?.trim()) {
      normalized.creatorName = source.creatorName.trim()
    } else if (source.creatorName !== undefined) {
      pushIssue(issues, 'warning', 'Missing creator', 'creatorName')
    }
    if (source.campaignName?.trim()) {
      normalized.campaignName = source.campaignName.trim()
    } else if (source.campaignName !== undefined) {
      pushIssue(issues, 'warning', 'Missing campaign', 'campaignName')
    }
    if (source.externalId?.trim()) normalized.externalId = source.externalId.trim()
    if (source.importKey?.trim()) normalized.importKey = source.importKey.trim()

    normalized.hashtags = normalizeHashtags(source.hashtags)

    const url = normalizeHttpUrl(source.postUrl)
    if (url && 'error' in url) {
      pushIssue(issues, 'error', url.error, 'postUrl')
    } else if (url) {
      normalized.postUrl = url.value
    }

    if (normalized.status === 'published' && !normalized.postUrl) {
      pushIssue(issues, 'warning', 'Published record missing URL', 'postUrl')
    }

    const targetKey = normalizeMetricKey(source.targetMetricKey)
    const targetValue = normalizeNumber(source.targetMetricValue)
    if ('error' in targetValue) {
      pushIssue(issues, 'error', targetValue.error, 'targetMetricValue')
    } else if (targetKey || targetValue.value !== null) {
      if (!targetKey || targetValue.value === null) {
        pushIssue(issues, 'warning', 'Target metric key/value incomplete', 'targetMetricKey')
      } else {
        normalized.targetMetricKey = targetKey
        normalized.targetMetricValue = targetValue.value
      }
    }

    const metricFields: Array<[keyof typeof source, MetricKey]> = [
      ['metricViews', 'views'],
      ['metricReach', 'reach'],
      ['metricImpressions', 'impressions'],
      ['metricLikes', 'likes'],
      ['metricComments', 'comments'],
      ['metricShares', 'shares'],
      ['metricEngagements', 'engagements'],
    ]

    for (const [field, metricKey] of metricFields) {
      const parsed = normalizeNumber(source[field])
      if ('error' in parsed) {
        pushIssue(issues, 'error', parsed.error, field)
      } else if (parsed.value === null) {
        if (source[field] !== undefined && String(source[field]).trim() !== '') {
          pushIssue(issues, 'warning', `Missing metric field ${metricKey}`, field)
        }
      } else {
        normalized.metrics[metricKey] = parsed.value
      }
    }

    return normalized
  })
}
