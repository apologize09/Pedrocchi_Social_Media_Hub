import { z } from 'zod'

import {
  ASSET_SOURCES,
  ASSET_TYPES,
  CAMPAIGN_STATUSES,
  CONTENT_TYPES,
  METRIC_KEYS,
  METRIC_SOURCES,
  PLATFORMS,
  POST_STATUSES,
  WEEK_START_DAYS,
} from '@/domain/enums'

export const isoDateTimeSchema = z.string().datetime({ offset: true })

export const httpUrlSchema = z
  .string()
  .url()
  .refine((value) => {
    try {
      const protocol = new URL(value).protocol
      return protocol === 'http:' || protocol === 'https:'
    } catch {
      return false
    }
  }, 'URL must use http or https')

export const platformSchema = z.enum(PLATFORMS)
export const postStatusSchema = z.enum(POST_STATUSES)
export const contentTypeSchema = z.enum(CONTENT_TYPES)
export const metricKeySchema = z.enum(METRIC_KEYS)
export const metricSourceSchema = z.enum(METRIC_SOURCES)
export const campaignStatusSchema = z.enum(CAMPAIGN_STATUSES)
export const assetTypeSchema = z.enum(ASSET_TYPES)
export const assetSourceSchema = z.enum(ASSET_SOURCES)
export const weekStartDaySchema = z.union([
  z.literal(WEEK_START_DAYS[0]),
  z.literal(WEEK_START_DAYS[1]),
])

export const nonNegativeFiniteNumberSchema = z
  .number()
  .finite()
  .nonnegative()
