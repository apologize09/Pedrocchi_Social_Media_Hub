import type { Insight, InsightThresholds } from '@/domain/insights/types'
import type { InsightInput } from '@/domain/insights/localRuleInsights'

/**
 * Port for insight generation.
 * V1: deterministic local rules. Future: server-side model provider.
 * Never ship model API keys to browser code.
 */
export interface InsightProvider {
  readonly id: string
  generate(input: InsightInput, thresholds?: Partial<InsightThresholds>): Promise<Insight[]>
}
