import type { ContentType, MetricKey, Platform, PostStatus } from '@/domain/enums'
import type { ImportPostField } from '@/domain/import/fields'

export type DuplicateStrategy = 'create' | 'update' | 'skip'

export type ImportIssueLevel = 'error' | 'warning'

export interface ImportIssue {
  level: ImportIssueLevel
  message: string
  field?: ImportPostField
}

export interface NormalizedImportRow {
  rowNumber: number
  source: Partial<Record<ImportPostField, string>>
  title?: string
  platform?: Platform
  contentType?: ContentType
  status?: PostStatus
  scheduledAt?: string
  publishedAt?: string
  caption?: string
  hashtags: string[]
  postUrl?: string
  notes?: string
  creatorName?: string
  campaignName?: string
  externalId?: string
  importKey?: string
  targetMetricKey?: MetricKey
  targetMetricValue?: number
  metrics: Partial<Record<MetricKey, number>>
  issues: ImportIssue[]
  match?: {
    postId: string
    reason: string
    existingTitle: string
  }
}

export interface ImportPreview {
  totalRows: number
  validRows: number
  errorRows: number
  warningRows: number
  duplicateRows: number
  rows: NormalizedImportRow[]
}

export interface ImportCommitResult {
  created: number
  updated: number
  skipped: number
  rejected: number
  rejectedCsv: string
}
