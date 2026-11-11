/** Locale-agnostic copy bag for deterministic insight text. */
export interface InsightCopy {
  executiveTitle: string
  executiveClaim: string
  executiveCaveat: string
  coverageTitle: string
  coverageClaim: string
  coverageCaveat: string
  cadenceTitle: string
  cadenceClaim: string
  cadenceCaveat: string
  targetTitle: string
  targetClaim: string
  targetCaveat: string
  highViewsTitle: string
  highViewsClaim: string
  highViewsCaveat: string
  lowEngagementTitle: string
  lowEngagementClaim: string
  lowEngagementCaveat: string
  platformTitle: string
  platformClaim: string
  platformCaveat: string
  creatorTitle: string
  creatorClaim: string
  evidence: {
    contentCount: string
    publishedCount: string
    views: string
    reach: string
    targetAchievement: string
    eligiblePublished: string
    withViews: string
    pctViews: string
    thresholdPct: string
    publishedContentCount: string
    plannedContentCount: string
    ratio: string
    threshold: string
    medianEngagementRate: string
    creator: string
    weightedEngagementRateByReach: string
  }
}

export const DEFAULT_INSIGHT_COPY: InsightCopy = {
  executiveTitle: 'Executive summary',
  executiveClaim:
    'In {period}, {contentCount} content unit(s) published across {publishedCount} platform post(s); views sum {views}, reach sum {reach}.',
  executiveCaveat: 'Totals are sums of platform-reported values, not unique audience.',
  coverageTitle: 'Low views coverage',
  coverageClaim:
    'Only {pctViews} of eligible published posts have views in this period (threshold {threshold}%).',
  coverageCaveat: 'Missing values are treated as missing, not zero.',
  cadenceTitle: 'Publishing behind plan',
  cadenceClaim:
    'Published content units ({publishedContent}) are below {thresholdPct}% of planned content units ({plannedContent}) for the period.',
  cadenceCaveat: 'Recommendation draft only — confirm before changing schedules.',
  targetTitle: 'Target achievement below threshold',
  targetClaim:
    'Weighted target achievement is {achievement}% (threshold {threshold}%).',
  targetCaveat: 'Only posts with both target and actual values are included.',
  highViewsTitle: 'Above-median view performers',
  highViewsClaim:
    '{count} post(s) exceeded platform-period median views by ≥{multiplier}× (observation, not causal).',
  highViewsCaveat:
    'Compared within platform only; definitions of views differ by platform.',
  lowEngagementTitle: 'Below-median engagement rate',
  lowEngagementClaim:
    '{count} post(s) have engagement/reach below {thresholdPct}% of the period median ({median}%).',
  lowEngagementCaveat:
    'Observation only — review creative/CTA before changing records.',
  platformTitle: 'Leading platform by views sum',
  platformClaim:
    '{platform} leads this period with views sum {views} across {posts} platform post(s).',
  platformCaveat: 'Cross-platform view sums are not comparable audience counts.',
  creatorTitle: 'Top-ranked creator in current sort',
  creatorClaim:
    '{creator} ranks first with {contentCount} content unit(s) and views sum {views}.',
  evidence: {
    contentCount: 'contentCount',
    publishedCount: 'publishedCount',
    views: 'views',
    reach: 'reach',
    targetAchievement: 'targetAchievement%',
    eligiblePublished: 'eligiblePublished',
    withViews: 'withViews',
    pctViews: 'pctViews',
    thresholdPct: 'thresholdPct',
    publishedContentCount: 'publishedContentCount',
    plannedContentCount: 'plannedContentCount',
    ratio: 'ratio',
    threshold: 'threshold',
    medianEngagementRate: 'medianEngagementRate%',
    creator: 'creator',
    weightedEngagementRateByReach: 'weightedEngagementRateByReach%',
  },
}

export function fillTemplate(
  template: string,
  vars: Record<string, string | number | null | undefined>,
): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => {
    const value = vars[key]
    return value === null || value === undefined ? '—' : String(value)
  })
}
