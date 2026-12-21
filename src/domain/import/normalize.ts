import {
  CONTENT_TYPES,
  METRIC_KEYS,
  POST_STATUSES,
  type ContentType,
  type MetricKey,
  type Platform,
  type PostStatus,
} from '@/domain/enums'
import { resolveTimeZone, zonedWallTimeToUtc } from '@/domain/time/zoned'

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

function isRealCalendarDate(year: number, month: number, day: number): boolean {
  const probe = new Date(Date.UTC(year, month - 1, day))
  return (
    probe.getUTCFullYear() === year &&
    probe.getUTCMonth() === month - 1 &&
    probe.getUTCDate() === day
  )
}

function wallTimeIso(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  second: number,
  timeZone: string,
): string | null {
  if (!isRealCalendarDate(year, month, day)) return null
  if (hour > 23 || minute > 59 || second > 59) return null
  return zonedWallTimeToUtc(
    { year, month, day, hour, minute, second },
    timeZone,
  ).toISOString()
}

export function normalizeDate(
  raw: string | undefined,
  timeZone = 'UTC',
): { value: string; warning?: string } | { error: string } | null {
  if (!raw?.trim()) return null
  const text = raw.trim()
  const zone = resolveTimeZone(timeZone)

  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text)
  if (dateOnly) {
    const value = wallTimeIso(
      Number(dateOnly[1]),
      Number(dateOnly[2]),
      Number(dateOnly[3]),
      0,
      0,
      0,
      zone,
    )
    return value ? { value } : { error: `Invalid date: ${text}` }
  }

  const isoMatch =
    /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?(Z|[+-]\d{2}:?\d{2})?$/.exec(
      text,
    )
  if (isoMatch) {
    if (isoMatch[8]) {
      const parsed = new Date(text)
      if (!Number.isNaN(parsed.getTime())) {
        return { value: parsed.toISOString() }
      }
      return { error: `Invalid date: ${text}` }
    }
    const value = wallTimeIso(
      Number(isoMatch[1]),
      Number(isoMatch[2]),
      Number(isoMatch[3]),
      Number(isoMatch[4]),
      Number(isoMatch[5]),
      Number(isoMatch[6] ?? '0'),
      zone,
    )
    return value ? { value } : { error: `Invalid date: ${text}` }
  }

  const fallbacks: Array<{
    pattern: string
    match: RegExpExecArray | null
    parts: (match: RegExpExecArray) => [number, number, number, number, number, number]
  }> = [
    {
      pattern: 'yyyy-MM-dd HH:mm:ss',
      match: /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}):(\d{2})$/.exec(text),
      parts: (match) => [
        Number(match[1]),
        Number(match[2]),
        Number(match[3]),
        Number(match[4]),
        Number(match[5]),
        Number(match[6]),
      ],
    },
    {
      pattern: 'yyyy-MM-dd HH:mm',
      match: /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})$/.exec(text),
      parts: (match) => [
        Number(match[1]),
        Number(match[2]),
        Number(match[3]),
        Number(match[4]),
        Number(match[5]),
        0,
      ],
    },
    {
      pattern: 'yyyy/MM/dd HH:mm',
      match: /^(\d{4})\/(\d{2})\/(\d{2}) (\d{2}):(\d{2})$/.exec(text),
      parts: (match) => [
        Number(match[1]),
        Number(match[2]),
        Number(match[3]),
        Number(match[4]),
        Number(match[5]),
        0,
      ],
    },
    {
      pattern: 'yyyy/MM/dd',
      match: /^(\d{4})\/(\d{2})\/(\d{2})$/.exec(text),
      parts: (match) => [Number(match[1]), Number(match[2]), Number(match[3]), 0, 0, 0],
    },
    {
      pattern: 'MM/dd/yyyy',
      match: /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text),
      parts: (match) => [Number(match[3]), Number(match[1]), Number(match[2]), 0, 0, 0],
    },
    {
      pattern: 'dd/MM/yyyy',
      match: /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text),
      parts: (match) => [Number(match[3]), Number(match[2]), Number(match[1]), 0, 0, 0],
    },
  ]

  for (const fallback of fallbacks) {
    if (!fallback.match) continue
    const [year, month, day, hour, minute, second] = fallback.parts(fallback.match)
    const value = wallTimeIso(year, month, day, hour, minute, second, zone)
    if (!value) continue
    return {
      value,
      warning: `Date "${text}" parsed with fallback format ${fallback.pattern}`,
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
