import type { NormalizedImportRow } from '@/application/import/types'
import type { Post } from '@/domain/entities'
import { resolveTimeZone, zonedDayKey } from '@/domain/time/zoned'

function dayKey(iso: string | undefined, timeZone: string): string | null {
  return zonedDayKey(iso, timeZone)
}

export function detectDuplicates(
  rows: NormalizedImportRow[],
  existingPosts: Post[],
  timeZone = 'UTC',
): NormalizedImportRow[] {
  const zone = resolveTimeZone(timeZone)
  return rows.map((row) => {
    if (row.issues.some((issue) => issue.level === 'error')) return row

    let match: NormalizedImportRow['match']

    if (row.externalId) {
      const found = existingPosts.find(
        (post) => post.notes?.includes(`[externalId:${row.externalId}]`),
      )
      if (found) {
        match = {
          postId: found.id,
          reason: 'externalId',
          existingTitle: found.title,
        }
      }
    }

    if (!match && row.postUrl) {
      const found = existingPosts.find(
        (post) =>
          post.postUrl === row.postUrl && (!row.platform || post.platform === row.platform),
      )
      if (found) {
        match = {
          postId: found.id,
          reason: 'postUrl',
          existingTitle: found.title,
        }
      }
    }

    if (!match && row.importKey) {
      const found = existingPosts.find(
        (post) => post.notes?.includes(`[importKey:${row.importKey}]`),
      )
      if (found) {
        match = {
          postId: found.id,
          reason: 'importKey',
          existingTitle: found.title,
        }
      }
    }

    if (!match && row.title && row.platform) {
      const scheduledDay = dayKey(row.scheduledAt, zone)
      const publishedDay = dayKey(row.publishedAt, zone)
      const found = existingPosts.find((post) => {
        if (post.title.trim().toLowerCase() !== row.title!.trim().toLowerCase()) return false
        if (post.platform !== row.platform) return false
        const postScheduled = dayKey(post.scheduledAt, zone)
        const postPublished = dayKey(post.publishedAt, zone)
        return (
          (scheduledDay && scheduledDay === postScheduled) ||
          (publishedDay && publishedDay === postPublished) ||
          (!scheduledDay && !publishedDay && !postScheduled && !postPublished)
        )
      })
      if (found) {
        match = {
          postId: found.id,
          reason: 'title+platform+date',
          existingTitle: found.title,
        }
        row.issues.push({
          level: 'warning',
          message: `Duplicate candidate matched by title/platform/date (${found.title})`,
        })
      }
    }

    return match ? { ...row, match } : row
  })
}
