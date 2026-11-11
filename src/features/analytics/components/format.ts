export function formatMetric(value: number | null | undefined, digits = 0): string {
  if (value === null || value === undefined) return '—'
  return value.toLocaleString(undefined, {
    maximumFractionDigits: digits,
    minimumFractionDigits: digits,
  })
}

export function formatPercent(value: number | null | undefined, digits = 1): string {
  if (value === null || value === undefined) return '—'
  return `${value.toFixed(digits)}%`
}

export function formatDelta(deltaPercent: number | null | undefined): string {
  if (deltaPercent === null || deltaPercent === undefined) return 'N/A'
  const sign = deltaPercent > 0 ? '+' : ''
  return `${sign}${deltaPercent.toFixed(1)}%`
}
