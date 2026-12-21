/** Provisional default until OQ-02 is confirmed. */
export const DEFAULT_TIMEZONE = 'UTC'

const WEEKDAY_INDEX: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
}

export interface ZonedParts {
  year: number
  month: number
  day: number
  hour: number
  minute: number
  second: number
  weekday: number
}

export function isValidTimeZone(timeZone: string): boolean {
  if (!timeZone.trim()) return false
  try {
    Intl.DateTimeFormat('en-US', { timeZone }).format(new Date())
    return true
  } catch {
    return false
  }
}

export function resolveTimeZone(timeZone?: string | null): string {
  return timeZone && isValidTimeZone(timeZone) ? timeZone : DEFAULT_TIMEZONE
}

export function listSupportedTimeZones(): string[] {
  const supported =
    typeof Intl !== 'undefined' && 'supportedValuesOf' in Intl
      ? Intl.supportedValuesOf('timeZone')
      : [
          'UTC',
          'Asia/Shanghai',
          'Asia/Hong_Kong',
          'Asia/Tokyo',
          'Asia/Singapore',
          'Europe/London',
          'Europe/Paris',
          'America/New_York',
          'America/Los_Angeles',
          'Australia/Sydney',
        ]
  return ['UTC', ...supported.filter((zone) => zone !== 'UTC')]
}

function pad(value: number, size = 2): string {
  return String(value).padStart(size, '0')
}

export function getZonedParts(instant: Date, timeZone: string): ZonedParts {
  const zone = resolveTimeZone(timeZone)
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: zone,
    weekday: 'short',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(instant)

  const read = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? ''

  const hourRaw = Number(read('hour'))
  return {
    year: Number(read('year')),
    month: Number(read('month')),
    day: Number(read('day')),
    hour: hourRaw === 24 ? 0 : hourRaw,
    minute: Number(read('minute')),
    second: Number(read('second')),
    weekday: WEEKDAY_INDEX[read('weekday')] ?? 0,
  }
}

function getTimeZoneOffsetMs(instant: Date, timeZone: string): number {
  const parts = getZonedParts(instant, timeZone)
  const asUtc = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second,
  )
  return asUtc - (instant.getTime() - instant.getMilliseconds())
}

export function zonedWallTimeToUtc(
  parts: {
    year: number
    month: number
    day: number
    hour?: number
    minute?: number
    second?: number
    millisecond?: number
  },
  timeZone: string,
): Date {
  const zone = resolveTimeZone(timeZone)
  const utcGuess = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour ?? 0,
    parts.minute ?? 0,
    parts.second ?? 0,
    parts.millisecond ?? 0,
  )
  const first = new Date(utcGuess - getTimeZoneOffsetMs(new Date(utcGuess), zone))
  return new Date(utcGuess - getTimeZoneOffsetMs(first, zone))
}

export function startOfZonedDay(instant: Date, timeZone: string): Date {
  const parts = getZonedParts(instant, timeZone)
  return zonedWallTimeToUtc(
    { year: parts.year, month: parts.month, day: parts.day },
    timeZone,
  )
}

export function addZonedCalendarDays(instant: Date, days: number, timeZone: string): Date {
  const parts = getZonedParts(instant, timeZone)
  const shifted = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + days))
  return zonedWallTimeToUtc(
    {
      year: shifted.getUTCFullYear(),
      month: shifted.getUTCMonth() + 1,
      day: shifted.getUTCDate(),
      hour: parts.hour,
      minute: parts.minute,
      second: parts.second,
      millisecond: instant.getMilliseconds(),
    },
    timeZone,
  )
}

export function endOfZonedDay(instant: Date, timeZone: string): Date {
  const nextDay = startOfZonedDay(addZonedCalendarDays(instant, 1, timeZone), timeZone)
  return new Date(nextDay.getTime() - 1)
}

export function startOfZonedWeek(
  instant: Date,
  timeZone: string,
  weekStartsOn: 0 | 1,
): Date {
  const weekday = getZonedParts(instant, timeZone).weekday
  const diff = (weekday - weekStartsOn + 7) % 7
  return startOfZonedDay(addZonedCalendarDays(instant, -diff, timeZone), timeZone)
}

export function startOfZonedMonth(instant: Date, timeZone: string): Date {
  const parts = getZonedParts(instant, timeZone)
  return zonedWallTimeToUtc({ year: parts.year, month: parts.month, day: 1 }, timeZone)
}

export function endOfZonedMonth(instant: Date, timeZone: string): Date {
  const parts = getZonedParts(instant, timeZone)
  const nextMonth = new Date(Date.UTC(parts.year, parts.month, 1))
  const startNext = zonedWallTimeToUtc(
    {
      year: nextMonth.getUTCFullYear(),
      month: nextMonth.getUTCMonth() + 1,
      day: 1,
    },
    timeZone,
  )
  return new Date(startNext.getTime() - 1)
}

export function zonedDayKey(value: string | Date | undefined, timeZone: string): string | null {
  if (!value) return null
  const instant = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(instant.getTime())) return null
  const parts = getZonedParts(instant, timeZone)
  return `${parts.year}-${pad(parts.month)}-${pad(parts.day)}`
}

export function formatZoned(
  value: string | Date | undefined,
  timeZone: string,
  pattern: 'yyyy-MM-dd' | 'MM-dd' | 'MM-dd HH:mm' | "yyyy-MM-dd'T'HH:mm" | 'yyyy-MM',
): string {
  if (!value) return ''
  const instant = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(instant.getTime())) return ''
  const parts = getZonedParts(instant, timeZone)
  switch (pattern) {
    case 'yyyy-MM-dd':
      return `${parts.year}-${pad(parts.month)}-${pad(parts.day)}`
    case 'MM-dd':
      return `${pad(parts.month)}-${pad(parts.day)}`
    case 'MM-dd HH:mm':
      return `${pad(parts.month)}-${pad(parts.day)} ${pad(parts.hour)}:${pad(parts.minute)}`
    case "yyyy-MM-dd'T'HH:mm":
      return `${parts.year}-${pad(parts.month)}-${pad(parts.day)}T${pad(parts.hour)}:${pad(parts.minute)}`
    case 'yyyy-MM':
      return `${parts.year}-${pad(parts.month)}`
  }
}

export function parseDateOnlyInZone(text: string, timeZone: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text.trim())
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  if (month < 1 || month > 12 || day < 1 || day > 31) return null
  const instant = zonedWallTimeToUtc({ year, month, day }, timeZone)
  const parts = getZonedParts(instant, timeZone)
  if (parts.year !== year || parts.month !== month || parts.day !== day) return null
  return instant
}

export function datetimeLocalToIso(value: string, timeZone: string): string | undefined {
  if (!value) return undefined
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value)
  if (!match) return undefined
  return zonedWallTimeToUtc(
    {
      year: Number(match[1]),
      month: Number(match[2]),
      day: Number(match[3]),
      hour: Number(match[4]),
      minute: Number(match[5]),
    },
    timeZone,
  ).toISOString()
}

export function isoToDatetimeLocal(value: string | undefined, timeZone: string): string {
  if (!value) return ''
  return formatZoned(value, timeZone, "yyyy-MM-dd'T'HH:mm")
}

export function eachZonedDay(start: Date, end: Date, timeZone: string): Date[] {
  const days: Date[] = []
  let cursor = startOfZonedDay(start, timeZone)
  const last = startOfZonedDay(end, timeZone).getTime()
  while (cursor.getTime() <= last) {
    days.push(cursor)
    cursor = startOfZonedDay(addZonedCalendarDays(cursor, 1, timeZone), timeZone)
  }
  return days
}

export function eachZonedWeek(
  start: Date,
  end: Date,
  timeZone: string,
  weekStartsOn: 0 | 1,
): Date[] {
  const weeks: Date[] = []
  let cursor = startOfZonedWeek(start, timeZone, weekStartsOn)
  const last = startOfZonedWeek(end, timeZone, weekStartsOn).getTime()
  while (cursor.getTime() <= last) {
    weeks.push(cursor)
    cursor = startOfZonedWeek(addZonedCalendarDays(cursor, 7, timeZone), timeZone, weekStartsOn)
  }
  return weeks
}

export function eachZonedMonth(start: Date, end: Date, timeZone: string): Date[] {
  const months: Date[] = []
  let cursor = startOfZonedMonth(start, timeZone)
  const last = startOfZonedMonth(end, timeZone).getTime()
  while (cursor.getTime() <= last) {
    months.push(cursor)
    const parts = getZonedParts(cursor, timeZone)
    const next = new Date(Date.UTC(parts.year, parts.month, 1))
    cursor = zonedWallTimeToUtc(
      { year: next.getUTCFullYear(), month: next.getUTCMonth() + 1, day: 1 },
      timeZone,
    )
  }
  return months
}
