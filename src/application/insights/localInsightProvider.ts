import { generateLocalRuleInsights } from '@/domain/insights/localRuleInsights'
import type { InsightProvider } from '@/application/insights/InsightProvider'

export function createLocalInsightProvider(): InsightProvider {
  return {
    id: 'local-rules-v1',
    async generate(input, thresholds) {
      return generateLocalRuleInsights({
        ...input,
        thresholds,
      })
    },
  }
}
