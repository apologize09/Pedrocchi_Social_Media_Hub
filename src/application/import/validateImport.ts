import type { ColumnMapping } from '@/application/import/mapColumns'
import { applyMapping } from '@/application/import/mapColumns'
import type { ImportIssue, NormalizedImportRow } from '@/application/import/types'
import type { MetricKey, Platform } from '@/domain/enums'
import {
  normalizeContentType,
  normalizeDate,
  normalizeHashtags,
  normalizeHttpUrl,
  normalizeMetricKey,
  normalizeNumber,
  normalizePlatformList,
  normalizeStatus,
  parseTargetMetrics,
} from '@/domain/import/normalize'

function pushIssue(
  issues: ImportIssue[],
  level: ImportIssue['level'],
  message: string,
  field?: ImportIssue['field'],
) {
  issues.push({ level, message, field })
}

function resolvePlatforms(
  source: Partial<Record<string, string>>,
  issues: ImportIssue[],
): Platform[] {
  const fromPlatform = normalizePlatformList(source.platform)
  const fromPlatforms = normalizePlatformList(source.platforms)
  for (const error of [...fromPlatform.errors, ...fromPlatforms.errors]) {
    pushIssue(issues, 'error', error, 'platform')
  }

  // Prefer the platform column. A single value means one post row (platforms is informational,
  // e.g. re-import of exported sibling rows). Multi-value platform=ig,tt expands into a group.
  if (fromPlatform.platforms.length > 0) {
    return fromPlatform.platforms
  }
  if (fromPlatforms.platforms.length > 0) {
    return fromPlatforms.platforms
  }

  if (!source.platform?.trim() && !source.platforms?.trim()) {
    pushIssue(issues, 'error', 'Missing platform', 'platform')
  }

  return []
}

export function normalizeImportRows(
  rows: Record<string, string>[],
  mapping: ColumnMapping,
  timeZone = 'UTC',
): NormalizedImportRow[] {
  return rows.map((row, index) => {
    const source = applyMapping(row, mapping)
    const issues: ImportIssue[] = []
    const normalized: NormalizedImportRow = {
      rowNumber: index + 2, // header is row 1
      source,
      hashtags: [],
      platforms: [],
      metrics: {},
      issues,
    }

    const title = source.title?.trim()
    if (!title) {
      pushIssue(issues, 'error', 'Missing title', 'title')
    } else {
      normalized.title = title
    }

    if (source.contentGroupId?.trim()) {
      normalized.contentGroupId = source.contentGroupId.trim()
    }

    const platforms = resolvePlatforms(source, issues)
    normalized.platforms = platforms
    normalized.platform = platforms[0]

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
      const parsed = normalizeDate(source[field], timeZone)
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

    const parsedTargets = parseTargetMetrics(source.targetMetrics)
    for (const error of parsedTargets.errors) {
      pushIssue(issues, 'error', error, 'targetMetrics')
    }
    for (const warning of parsedTargets.warnings) {
      pushIssue(issues, 'warning', warning, 'targetMetrics')
    }
    if (parsedTargets.items.length > 0) {
      normalized.targetMetrics = parsedTargets.items
      if (!normalized.targetMetricKey) {
        normalized.targetMetricKey = parsedTargets.items[0]!.metricKey
        normalized.targetMetricValue = parsedTargets.items[0]!.metricValue
      }
    } else if (normalized.targetMetricKey && normalized.targetMetricValue !== undefined) {
      normalized.targetMetrics = [
        {
          metricKey: normalized.targetMetricKey,
          metricValue: normalized.targetMetricValue,
        },
      ]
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

/**
 * Expand one spreadsheet row with multiple platforms into sibling rows
 * that share a provisional group key (aligned with the planner content group).
 */
export function expandMultiPlatformImportRows(
  rows: NormalizedImportRow[],
): NormalizedImportRow[] {
  const expanded: NormalizedImportRow[] = []
  for (const row of rows) {
    const platforms =
      row.platforms.length > 0 ? row.platforms : row.platform ? [row.platform] : []
    if (platforms.length <= 1) {
      expanded.push({
        ...row,
        platforms,
        platform: platforms[0],
      })
      continue
    }

    const provisionalGroupKey =
      row.contentGroupId ?? row.provisionalGroupKey ?? `row-${row.rowNumber}`
    for (const platform of platforms) {
      expanded.push({
        ...row,
        platform,
        platforms,
        contentGroupId: row.contentGroupId,
        provisionalGroupKey,
      })
    }
  }
  return expanded
}
