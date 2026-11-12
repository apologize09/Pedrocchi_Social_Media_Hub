import { parse, parseISO, isValid } from 'date-fns'

import {
  CONTENT_TYPES,
  METRIC_KEYS,
  POST_STATUSES,
  type ContentType,
  type MetricKey,
  type Platform,
  type PostStatus,
} from '@/domain/enums'

function normalizeToken(value: string): string {
  return value.trim().toLowerCase().replace(/[\s_-]+/g, '')
}

const PLATFORM_ALIASES: Record<string, Platform> = {
  youtube: 'youtube',
  yt: 'youtube',
  instagram: 'instagram',
  ig: 'instagram',
  facebook: 'facebook',
  fb: 'facebook',
  tiktok: 'tiktok',
  tt: 'tiktok',
}

const STATUS_ALIASES: Record<string, PostStatus> = Object.fromEntries(
  POST_STATUSES.map((status) => [normalizeToken(status), status]),
) as Record<string, PostStatus>

const CONTENT_TYPE_ALIASES: Record<string, ContentType> = {
  ...Object.fromEntries(CONTENT_TYPES.map((type) => [normalizeToken(type), type])),
  short: 'short_video',
  shortvideo: 'short_video',
  long: 'long_video',
  longvideo: 'long_video',
  text: 'text_post',
  textpost: 'text_post',
}

export function normalizePlatform(raw: string | undefined): Platform | null {
  if (!raw?.trim()) return null
  return PLATFORM_ALIASES[normalizeToken(raw)] ?? null
}

/** Split comma / Chinese comma / slash / pipe lists into platforms. */
export function normalizePlatformList(raw: string | undefined): {
  platforms: Platform[]
  errors: string[]
} {
  if (!raw?.trim()) return { platforms: [], errors: [] }
  const parts = raw
    .split(/[,，;/|]+/)
    .map((part) => part.trim())
    .filter(Boolean)
  const platforms: Platform[] = []
  const errors: string[] = []
  for (const part of parts) {
    const platform = normalizePlatform(part)
    if (!platform) {
      errors.push(`Unknown platform "${part}"`)
      continue
    }
    if (!platforms.includes(platform)) platforms.push(platform)
  }
  return { platforms, errors }
}

/** Serialize/parse `views:1000;reach:500` target lists used by import/export. */
export function serializeTargetMetrics(
  items: Array<{ metricKey: MetricKey; metricValue: number }> | undefined,
): string {
  if (!items || items.length === 0) return ''
  return items.map((item) => `${item.metricKey}:${item.metricValue}`).join(';')
}

export function parseTargetMetrics(raw: string | undefined): {
  items: Array<{ metricKey: MetricKey; metricValue: number }>
  errors: string[]
  warnings: string[]
} {
  if (!raw?.trim()) return { items: [], errors: [], warnings: [] }
  const items: Array<{ metricKey: MetricKey; metricValue: number }> = []
  const errors: string[] = []
  const warnings: string[] = []
  const parts = raw
    .split(/[;|]+/)
    .map((part) => part.trim())
    .filter(Boolean)
  for (const part of parts) {
    const [keyRaw, valueRaw] = part.split(':').map((token) => token.trim())
    const metricKey = normalizeMetricKey(keyRaw)
    const parsed = normalizeNumber(valueRaw)
    if (!metricKey) {
      errors.push(`Unknown target metric "${keyRaw ?? ''}"`)
      continue
    }
    if ('error' in parsed) {
      errors.push(parsed.error)
      continue
    }
    if (parsed.value === null) {
      warnings.push(`Incomplete target metric "${part}"`)
      continue
    }
    items.push({ metricKey, metricValue: parsed.value })
  }
  return { items, errors, warnings }
}

export function normalizeStatus(raw: string | undefined): PostStatus | null {
  if (!raw?.trim()) return null
  return STATUS_ALIASES[normalizeToken(raw)] ?? null
}

export function normalizeContentType(
  raw: string | undefined,
): { value: ContentType; warning?: string } | null {
  if (!raw?.trim()) return null
  const mapped = CONTENT_TYPE_ALIASES[normalizeToken(raw)]
  if (mapped) return { value: mapped }
  return { value: 'other', warning: `Unknown content type "${raw}" mapped to other` }
}

export function normalizeMetricKey(raw: string | undefined): MetricKey | null {
  if (!raw?.trim()) return null
  const token = normalizeToken(raw)
  return METRIC_KEYS.find((key) => normalizeToken(key) === token) ?? null
}

export function normalizeDate(
  raw: string | undefined,
): { value: string; warning?: string } | { error: string } | null {
  if (!raw?.trim()) return null
  const text = raw.trim()

  const iso = parseISO(text)
  if (isValid(iso)) {
    return { value: iso.toISOString() }
  }

  const formats = [
    'yyyy-MM-dd HH:mm:ss',
    'yyyy-MM-dd HH:mm',
    'yyyy/MM/dd HH:mm',
    'yyyy-MM-dd',
    'MM/dd/yyyy',
    'dd/MM/yyyy',
  ]

  for (const pattern of formats) {
    const parsed = parse(text, pattern, new Date())
    if (isValid(parsed)) {
      return {
        value: parsed.toISOString(),
        warning: `Date "${text}" parsed with fallback format ${pattern}`,
      }
    }
  }

  return { error: `Invalid date: ${text}` }
}

export function normalizeNumber(
  raw: string | undefined,
): { value: number } | { error: string } | { value: null } {
  if (raw === undefined || raw === null || String(raw).trim() === '') {
    return { value: null }
  }
  const cleaned = String(raw).replace(/,/g, '').trim()
  const num = Number(cleaned)
  if (!Number.isFinite(num) || num < 0) {
    return { error: `Invalid non-negative number: ${raw}` }
  }
  return { value: num }
}

export function normalizeHashtags(raw: string | undefined): string[] {
  if (!raw?.trim()) return []
  return raw
    .split(/[,#\s]+/)
    .map((tag) => tag.trim())
    .filter(Boolean)
}

export function normalizeHttpUrl(
  raw: string | undefined,
): { value: string } | { error: string } | null {
  if (!raw?.trim()) return null
  try {
    const url = new URL(raw.trim())
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      return { error: `URL must use http/https: ${raw}` }
    }
    return { value: url.toString() }
  } catch {
    return { error: `Invalid URL: ${raw}` }
  }
}
