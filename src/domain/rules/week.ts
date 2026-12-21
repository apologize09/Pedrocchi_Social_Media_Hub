import { addDays, parseISO } from 'date-fns'

import type { WeekStartDay } from '@/domain/enums'
import {
  addZonedCalendarDays,
  endOfZonedDay,
  resolveTimeZone,
  startOfZonedWeek,
} from '@/domain/time/zoned'

export function getWeekInterval(
  reference: Date,
  weekStartDay: WeekStartDay,
  timeZone = 'UTC',
) {
  const zone = resolveTimeZone(timeZone)
  const weekStartsOn = weekStartDay === 0 ? 0 : 1
  const start = startOfZonedWeek(reference, zone, weekStartsOn)
  return {
    start,
    end: endOfZonedDay(addZonedCalendarDays(start, 6, zone), zone),
  }
}

export function isInCurrentWeek(
  iso: string | undefined,
  reference: Date,
  weekStartDay: WeekStartDay,
  timeZone = 'UTC',
): boolean {
  if (!iso) return false
  try {
    const date = parseISO(iso)
    const interval = getWeekInterval(reference, weekStartDay, timeZone)
    return date.getTime() >= interval.start.getTime() && date.getTime() <= interval.end.getTime()
  } catch {
    return false
  }
}

export function needsAttention(post: {
  status: string
  scheduledAt?: string
  publishedAt?: string
  postUrl?: string
  updatedAt: string
}): boolean {
  if (post.status === 'failed') return true
  if (post.status === 'planned' && !post.scheduledAt) return true
  if (post.status === 'published' && !post.postUrl) return true
  if (post.status === 'draft') {
    const updated = parseISO(post.updatedAt)
    return updated < addDays(new Date(), -3)
  }
  return false
}
