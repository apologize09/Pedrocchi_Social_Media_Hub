export const INTEL_CONTENT_METRIC_KEYS = [
  'views',
  'reach',
  'impressions',
  'likes',
  'comments',
  'shares',
  'saves',
] as const

export type IntelContentMetricKey = (typeof INTEL_CONTENT_METRIC_KEYS)[number]

export type IntelMetricMap = Record<IntelContentMetricKey, string | null>

export interface IntelContentSnapshotInput {
  capturedAt: string
  captureBucket: string
  views: string | null
  reach: string | null
  impressions: string | null
  likes: string | null
  comments: string | null
  shares: string | null
  saves: string | null
}

export interface IntelMetricCoverage {
  knownCount: number
  missingCount: number
}

export function emptyIntelMetricMap(): IntelMetricMap {
  return {
    views: null,
    reach: null,
    impressions: null,
    likes: null,
    comments: null,
    shares: null,
    saves: null,
  }
}

function sortNewestFirst<T extends { capturedAt: string }>(rows: T[]): T[] {
  return [...rows].sort((left, right) => right.capturedAt.localeCompare(left.capturedAt))
}

/** Latest non-null value per metric. A later null does not erase an earlier reading. */
export function latestNonNullContentMetrics(
  snapshots: IntelContentSnapshotInput[],
): IntelMetricMap {
  const latest = emptyIntelMetricMap()
  for (const snapshot of sortNewestFirst(snapshots)) {
    for (const key of INTEL_CONTENT_METRIC_KEYS) {
      if (latest[key] === null && snapshot[key] !== null) {
        latest[key] = snapshot[key]
      }
    }
  }
  return latest
}

export function addMetricValues(left: string | null, right: string | null): string | null {
  if (left === null) return right
  if (right === null) return left
  return (BigInt(left) + BigInt(right)).toString()
}

export function sumKnownContentMetrics(rows: IntelMetricMap[]): {
  totals: IntelMetricMap
  coverage: Record<IntelContentMetricKey, IntelMetricCoverage>
} {
  const totals = emptyIntelMetricMap()
  const coverage = Object.fromEntries(
    INTEL_CONTENT_METRIC_KEYS.map((key) => [key, { knownCount: 0, missingCount: 0 }]),
  ) as Record<IntelContentMetricKey, IntelMetricCoverage>

  for (const row of rows) {
    for (const key of INTEL_CONTENT_METRIC_KEYS) {
      if (row[key] === null) {
        coverage[key].missingCount += 1
      } else {
        coverage[key].knownCount += 1
        totals[key] = addMetricValues(totals[key], row[key])
      }
    }
  }

  return { totals, coverage }
}

export function compareNullableMetricDesc(left: string | null, right: string | null): number {
  if (left === null && right === null) return 0
  if (left === null) return 1
  if (right === null) return -1
  const delta = BigInt(right) - BigInt(left)
  if (delta === 0n) return 0
  return delta > 0n ? 1 : -1
}
