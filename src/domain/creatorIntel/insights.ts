export type IntelInsightCategory =
  | 'executive_summary'
  | 'what_worked'
  | 'creator'
  | 'data_limitation'

export type IntelInsightCode =
  | 'no_authorization'
  | 'no_authorized_content'
  | 'missing_views'
  | 'top_content'
  | 'top_creator'
  | 'follower_snapshot'
  | 'small_sample'
  | 'authorized_summary'

export interface IntelInsightEvidence {
  label: string
  value: string
  source: string
  capturedAt: string | null
}

export interface IntelInsight {
  id: string
  category: IntelInsightCategory
  code: IntelInsightCode
  params: Record<string, string>
  evidence: IntelInsightEvidence[]
  confidence: 'high' | 'medium' | 'low'
  sampleSize: number
  source: string
  capturedAt: string | null
}

export interface IntelInsightContentInput {
  id: string
  title: string | null
  creatorId: string
  creatorName: string
  platform: string
  views: string | null
  likes: string | null
  source: string
  capturedAt: string | null
}

export interface IntelInsightFollowerInput {
  accountId: string
  displayName: string
  followerCount: string | null
  source: string
  capturedAt: string | null
}

export interface IntelInsightInput {
  generatedAt: string
  authorizedAccountCount: number
  unauthorizedAccountCount: number
  contents: IntelInsightContentInput[]
  followers: IntelInsightFollowerInput[]
}

const SOURCE = 'authorized_intel_snapshots'

function latestCapturedAt(values: Array<string | null>): string | null {
  const stamps = values.filter((value): value is string => Boolean(value)).sort()
  return stamps.at(-1) ?? null
}

function compareDesc(left: string, right: string): number {
  const delta = BigInt(right) - BigInt(left)
  if (delta === 0n) return 0
  return delta > 0n ? 1 : -1
}

export function generateCreatorIntelInsights(input: IntelInsightInput): IntelInsight[] {
  const insights: IntelInsight[] = []
  const capturedAt = latestCapturedAt([
    ...input.contents.map((item) => item.capturedAt),
    ...input.followers.map((item) => item.capturedAt),
  ])

  if (input.authorizedAccountCount === 0) {
    insights.push({
      id: 'no-authorization',
      category: 'data_limitation',
      code: 'no_authorization',
      params: {
        unauthorizedAccountCount: String(input.unauthorizedAccountCount),
      },
      evidence: [
        {
          label: 'authorizedAccountCount',
          value: '0',
          source: SOURCE,
          capturedAt: null,
        },
      ],
      confidence: 'high',
      sampleSize: 0,
      source: SOURCE,
      capturedAt: null,
    })
    return insights
  }

  if (input.contents.length === 0) {
    insights.push({
      id: 'no-authorized-content',
      category: 'data_limitation',
      code: 'no_authorized_content',
      params: {
        authorizedAccountCount: String(input.authorizedAccountCount),
      },
      evidence: [
        {
          label: 'authorizedAccountCount',
          value: String(input.authorizedAccountCount),
          source: SOURCE,
          capturedAt,
        },
      ],
      confidence: 'high',
      sampleSize: 0,
      source: SOURCE,
      capturedAt,
    })
    return insights
  }

  const knownViews = input.contents.filter((item) => item.views !== null)
  const missingViews = input.contents.length - knownViews.length

  insights.push({
    id: 'authorized-summary',
    category: 'executive_summary',
    code: knownViews.length < 3 ? 'small_sample' : 'authorized_summary',
    params: {
      contentCount: String(input.contents.length),
      knownViewCount: String(knownViews.length),
      authorizedAccountCount: String(input.authorizedAccountCount),
    },
    evidence: [
      {
        label: 'contentCount',
        value: String(input.contents.length),
        source: SOURCE,
        capturedAt,
      },
      {
        label: 'knownViewCount',
        value: String(knownViews.length),
        source: SOURCE,
        capturedAt,
      },
    ],
    confidence: knownViews.length < 3 ? 'low' : 'medium',
    sampleSize: input.contents.length,
    source: SOURCE,
    capturedAt,
  })

  if (missingViews > 0) {
    insights.push({
      id: 'missing-views',
      category: 'data_limitation',
      code: 'missing_views',
      params: {
        missingViews: String(missingViews),
        contentCount: String(input.contents.length),
      },
      evidence: [
        {
          label: 'missingViews',
          value: String(missingViews),
          source: SOURCE,
          capturedAt,
        },
      ],
      confidence: 'high',
      sampleSize: input.contents.length,
      source: SOURCE,
      capturedAt,
    })
  }

  const topContent = [...knownViews].sort((left, right) =>
    compareDesc(left.views as string, right.views as string),
  )[0]
  if (topContent?.views) {
    insights.push({
      id: `top-content-${topContent.id}`,
      category: 'what_worked',
      code: 'top_content',
      params: {
        title: topContent.title ?? topContent.id,
        views: topContent.views,
        platform: topContent.platform,
      },
      evidence: [
        {
          label: 'views',
          value: topContent.views,
          source: topContent.source,
          capturedAt: topContent.capturedAt,
        },
      ],
      confidence: knownViews.length < 3 ? 'low' : 'medium',
      sampleSize: knownViews.length,
      source: topContent.source,
      capturedAt: topContent.capturedAt,
    })
  }

  const viewsByCreator = new Map<string, { name: string; views: string; capturedAt: string | null }>()
  for (const content of knownViews) {
    const current = viewsByCreator.get(content.creatorId)
    const nextViews =
      current === undefined
        ? (content.views as string)
        : (BigInt(current.views) + BigInt(content.views as string)).toString()
    viewsByCreator.set(content.creatorId, {
      name: content.creatorName,
      views: nextViews,
      capturedAt: latestCapturedAt([current?.capturedAt ?? null, content.capturedAt]),
    })
  }
  const topCreator = [...viewsByCreator.entries()].sort((left, right) =>
    compareDesc(left[1].views, right[1].views),
  )[0]
  if (topCreator) {
    insights.push({
      id: `top-creator-${topCreator[0]}`,
      category: 'creator',
      code: 'top_creator',
      params: {
        creatorName: topCreator[1].name,
        views: topCreator[1].views,
      },
      evidence: [
        {
          label: 'views',
          value: topCreator[1].views,
          source: SOURCE,
          capturedAt: topCreator[1].capturedAt,
        },
      ],
      confidence: knownViews.length < 3 ? 'low' : 'medium',
      sampleSize: knownViews.length,
      source: SOURCE,
      capturedAt: topCreator[1].capturedAt,
    })
  }

  const knownFollowers = input.followers.filter((item) => item.followerCount !== null)
  const topFollowers = [...knownFollowers].sort((left, right) =>
    compareDesc(left.followerCount as string, right.followerCount as string),
  )[0]
  if (topFollowers?.followerCount) {
    insights.push({
      id: `followers-${topFollowers.accountId}`,
      category: 'executive_summary',
      code: 'follower_snapshot',
      params: {
        displayName: topFollowers.displayName,
        followerCount: topFollowers.followerCount,
      },
      evidence: [
        {
          label: 'followerCount',
          value: topFollowers.followerCount,
          source: topFollowers.source,
          capturedAt: topFollowers.capturedAt,
        },
      ],
      confidence: 'medium',
      sampleSize: knownFollowers.length,
      source: topFollowers.source,
      capturedAt: topFollowers.capturedAt,
    })
  }

  return insights
}
