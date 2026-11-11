import type { ContentType, MetricKey, Platform, PostStatus } from '@/domain/enums'
import type { Messages } from '@/i18n/messages'

export function labelPlatform(t: Messages, platform: Platform): string {
  return t.enums.platforms[platform]
}

export function labelStatus(t: Messages, status: PostStatus): string {
  return t.enums.statuses[status]
}

export function labelContentType(t: Messages, contentType: ContentType): string {
  return t.enums.contentTypes[contentType]
}

export function labelMetric(t: Messages, metricKey: MetricKey): string {
  return t.enums.metrics[metricKey]
}

export function labelEnumOption(
  t: Messages,
  kind: 'platform' | 'status' | 'contentType',
  value: string,
  allLabel: string,
): string {
  if (value === 'all') return allLabel
  if (kind === 'platform') return labelPlatform(t, value as Platform)
  if (kind === 'status') return labelStatus(t, value as PostStatus)
  return labelContentType(t, value as ContentType)
}
