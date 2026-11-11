export const PLATFORMS = ['youtube', 'instagram', 'facebook', 'tiktok'] as const
export type Platform = (typeof PLATFORMS)[number]

export const POST_STATUSES = [
  'draft',
  'planned',
  'scheduled',
  'published',
  'failed',
  'archived',
] as const
export type PostStatus = (typeof POST_STATUSES)[number]

export const CONTENT_TYPES = [
  'short_video',
  'reel',
  'story',
  'carousel',
  'image',
  'long_video',
  'live',
  'text_post',
  'other',
] as const
export type ContentType = (typeof CONTENT_TYPES)[number]

export const METRIC_KEYS = [
  'views',
  'reach',
  'impressions',
  'likes',
  'comments',
  'shares',
  'saves',
  'clicks',
  'followers_gained',
  'engagements',
] as const
export type MetricKey = (typeof METRIC_KEYS)[number]

export const METRIC_SOURCES = [
  'manual',
  'csv_import',
  'xlsx_import',
  'platform_api',
] as const
export type MetricSource = (typeof METRIC_SOURCES)[number]

export const CAMPAIGN_STATUSES = ['draft', 'active', 'completed', 'archived'] as const
export type CampaignStatus = (typeof CAMPAIGN_STATUSES)[number]

export const ASSET_TYPES = ['image', 'video', 'document', 'link', 'other'] as const
export type AssetType = (typeof ASSET_TYPES)[number]

export const ASSET_SOURCES = ['local', 'external'] as const
export type AssetSource = (typeof ASSET_SOURCES)[number]

export const WEEK_START_DAYS = [0, 1] as const
export type WeekStartDay = (typeof WEEK_START_DAYS)[number]
