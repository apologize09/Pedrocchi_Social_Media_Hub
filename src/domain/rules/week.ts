import {
  addDays,
  endOfDay,
  endOfWeek,
  isWithinInterval,
  parseISO,
  startOfDay,
  startOfWeek,
} from 'date-fns'

import type { WeekStartDay } from '@/domain/enums'

export function getWeekInterval(reference: Date, weekStartDay: WeekStartDay) {
  const weekStartsOn = weekStartDay === 0 ? 0 : 1
  return {
    start: startOfDay(startOfWeek(reference, { weekStartsOn })),
    end: endOfDay(endOfWeek(reference, { weekStartsOn })),
  }
}

export function isInCurrentWeek(
  iso: string | undefined,
  reference: Date,
  weekStartDay: WeekStartDay,
): boolean {
  if (!iso) return false
  try {
    const date = parseISO(iso)
    const interval = getWeekInterval(reference, weekStartDay)
    return isWithinInterval(date, interval)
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
