import type { MetricKey } from '@/domain/enums'

export type InsightCategory =
  | 'executive_summary'
  | 'what_worked'
  | 'underperformed'
  | 'platform'
  | 'creator'
  | 'recommendation'
  | 'experiment'
  | 'data_limitation'

export type InsightConfidence = 'high' | 'medium' | 'low'

export interface InsightEvidence {
  label: string
  value: string | number
  metricKey?: MetricKey
  period?: string
  sourcePostIds?: string[]
}

export interface Insight {
  id: string
  category: InsightCategory
  title: string
  claim: string
  evidence: InsightEvidence[]
  confidence: InsightConfidence
  sampleSize: number
  period: { start: string; end: string }
  caveat?: string
}

export interface InsightThresholds {
  /** Minimum published/planned content ratio before cadence warning. */
  publishingPlanRatioMin: number
  /** Views must exceed platform median × this factor to count as high performing. */
  highPerformerMultiplier: number
  /** Engagement rate below platform median × this factor with enough sample → underperformed. */
  lowEngagementRatio: number
  /** Target achievement percent below this → target risk. */
  targetAchievementMin: number
  /** Views coverage percent below this → data limitation. */
  coverageMinPct: number
  /** Minimum published posts required for rate-based claims. */
  minSampleSize: number
}

export const DEFAULT_INSIGHT_THRESHOLDS: InsightThresholds = {
  publishingPlanRatioMin: 0.8,
  highPerformerMultiplier: 1.5,
  lowEngagementRatio: 0.7,
  targetAchievementMin: 70,
  coverageMinPct: 50,
  minSampleSize: 3,
}

export type ReportKind = 'weekly' | 'monthly' | 'custom'

export interface ReportSection {
  id: string
  title: string
  body?: string
  bullets?: string[]
  table?: {
    headers: string[]
    rows: Array<Array<string | number>>
  }
  insightIds?: string[]
}

export interface ReportDocument {
  kind: ReportKind
  title: string
  brandName: string
  workspaceName: string
  generatedAt: string
  period: { start: string; end: string; label: string }
  filtersSummary: string
  coverageNote: string
  insights: Insight[]
  sections: ReportSection[]
}
