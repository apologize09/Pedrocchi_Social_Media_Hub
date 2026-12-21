import { addDays, formatISO, startOfDay } from 'date-fns'

import type { AppRepositories } from '@/application/ports'
import { listAllPosts } from '@/application/posts/listAllPosts'
import type { Campaign, Creator, MetricSnapshot } from '@/domain/entities'
import type { ContentType, MetricKey, Platform, PostStatus } from '@/domain/enums'
import { createId, nowIso } from '@/domain/ids'

export const DEMO_MARKER = '[demo]'
export const DEMO_SEED_VERSION = 2

export interface DemoSeedResult {
  creators: number
  campaigns: number
  posts: number
  metricSnapshots: number
  skipped: boolean
  reason?: string
}

interface SeedPostSpec {
  title: string
  platform: Platform
  contentType: ContentType
  status: PostStatus
  daysAgoPublished?: number
  daysAheadScheduled?: number
  creatorKey?: string
  campaignKey?: string
  caption: string
  hashtags: string[]
  postUrl?: string
  targetMetricKey?: MetricKey
  targetMetricValue?: number
  metrics?: Partial<Record<MetricKey, number | null>>
  needsAttentionNotes?: string
}

function dayIso(reference: Date, offsetDays: number, hour = 12): string {
  const base = addDays(startOfDay(reference), offsetDays)
  base.setHours(hour, 0, 0, 0)
  return formatISO(base)
}

function buildPostSpecs(): SeedPostSpec[] {
  return [
    {
      title: `${DEMO_MARKER} Espresso Reel — IG`,
      platform: 'instagram',
      contentType: 'reel',
      status: 'published',
      daysAgoPublished: 1,
      creatorKey: 'giulia',
      campaignKey: 'spring',
      caption: 'Behind the bar: espresso extraction tips.',
      hashtags: ['pedrocchi', 'espresso', 'demo'],
      postUrl: 'https://example.com/demo/ig-reel-1',
      targetMetricKey: 'views',
      targetMetricValue: 8000,
      metrics: {
        views: 9200,
        reach: 6100,
        impressions: 11200,
        likes: 540,
        comments: 38,
        shares: 22,
        saves: 61,
        engagements: 661,
      },
    },
    {
      title: `${DEMO_MARKER} Pastry Carousel`,
      platform: 'instagram',
      contentType: 'carousel',
      status: 'published',
      daysAgoPublished: 3,
      creatorKey: 'giulia',
      campaignKey: 'spring',
      caption: 'Weekend pastry lineup.',
      hashtags: ['pastry', 'demo'],
      postUrl: 'https://example.com/demo/ig-carousel-1',
      targetMetricKey: 'reach',
      targetMetricValue: 4000,
      metrics: {
        views: 4100,
        reach: 3600,
        impressions: 5200,
        likes: 210,
        comments: 14,
        shares: 9,
        saves: 33,
        engagements: 266,
      },
    },
    {
      title: `${DEMO_MARKER} TikTok Latte Art`,
      platform: 'tiktok',
      contentType: 'short_video',
      status: 'published',
      daysAgoPublished: 2,
      creatorKey: 'marco',
      campaignKey: 'spring',
      caption: 'Latte art in 15 seconds.',
      hashtags: ['latteart', 'tiktok', 'demo'],
      postUrl: 'https://example.com/demo/tt-1',
      targetMetricKey: 'views',
      targetMetricValue: 20000,
      metrics: {
        views: 27500,
        reach: 19000,
        impressions: 31000,
        likes: 1800,
        comments: 120,
        shares: 340,
        saves: 90,
        engagements: 2350,
      },
    },
    {
      title: `${DEMO_MARKER} TikTok Quiet Morning`,
      platform: 'tiktok',
      contentType: 'short_video',
      status: 'published',
      daysAgoPublished: 6,
      creatorKey: 'marco',
      campaignKey: 'evergreen',
      caption: 'Soft morning ambience — lower engagement sample.',
      hashtags: ['cafe', 'demo'],
      postUrl: 'https://example.com/demo/tt-2',
      targetMetricKey: 'views',
      targetMetricValue: 15000,
      metrics: {
        views: 4200,
        reach: 3100,
        impressions: 5000,
        likes: 90,
        comments: 4,
        shares: 6,
        // saves intentionally missing → partial engagement coverage
        engagements: null,
      },
    },
    {
      title: `${DEMO_MARKER} YouTube Origin Story`,
      platform: 'youtube',
      contentType: 'long_video',
      status: 'published',
      daysAgoPublished: 8,
      creatorKey: 'elena',
      campaignKey: 'evergreen',
      caption: 'How Pedrocchi started — demo long-form.',
      hashtags: ['youtube', 'story', 'demo'],
      postUrl: 'https://example.com/demo/yt-1',
      targetMetricKey: 'views',
      targetMetricValue: 3000,
      metrics: {
        views: 2450,
        reach: null,
        impressions: 4100,
        likes: 180,
        comments: 27,
        shares: 15,
        engagements: 222,
      },
    },
    {
      title: `${DEMO_MARKER} YouTube Short — Pour`,
      platform: 'youtube',
      contentType: 'short_video',
      status: 'published',
      daysAgoPublished: 4,
      creatorKey: 'elena',
      campaignKey: 'spring',
      caption: 'Pour-over short.',
      hashtags: ['coffee', 'demo'],
      postUrl: 'https://example.com/demo/yt-short-1',
      targetMetricKey: 'views',
      targetMetricValue: 5000,
      metrics: {
        views: 6800,
        reach: null,
        impressions: 7500,
        likes: 410,
        comments: 33,
        shares: 48,
        engagements: 491,
      },
    },
    {
      title: `${DEMO_MARKER} Facebook Event Reminder`,
      platform: 'facebook',
      contentType: 'image',
      status: 'published',
      daysAgoPublished: 5,
      creatorKey: 'giulia',
      campaignKey: 'spring',
      caption: 'Weekend tasting room hours.',
      hashtags: ['event', 'demo'],
      postUrl: 'https://example.com/demo/fb-1',
      targetMetricKey: 'reach',
      targetMetricValue: 2500,
      metrics: {
        views: 1800,
        reach: 2200,
        impressions: 2900,
        likes: 95,
        comments: 11,
        shares: 18,
        engagements: 124,
      },
    },
    {
      title: `${DEMO_MARKER} Facebook Unassigned Draft`,
      platform: 'facebook',
      contentType: 'text_post',
      status: 'draft',
      caption: 'Needs owner assignment.',
      hashtags: ['demo'],
      needsAttentionNotes: 'Unassigned draft left stale on purpose.',
    },
    {
      title: `${DEMO_MARKER} Planned Story — Tomorrow`,
      platform: 'instagram',
      contentType: 'story',
      status: 'planned',
      daysAheadScheduled: 1,
      creatorKey: 'marco',
      campaignKey: 'spring',
      caption: 'Story frame for tomorrow.',
      hashtags: ['story', 'demo'],
    },
    {
      title: `${DEMO_MARKER} Scheduled Reel — +3d`,
      platform: 'instagram',
      contentType: 'reel',
      status: 'scheduled',
      daysAheadScheduled: 3,
      creatorKey: 'elena',
      campaignKey: 'spring',
      caption: 'Scheduled spring campaign reel.',
      hashtags: ['scheduled', 'demo'],
    },
    {
      title: `${DEMO_MARKER} Failed Publish`,
      platform: 'tiktok',
      contentType: 'short_video',
      status: 'failed',
      daysAgoPublished: 0,
      creatorKey: 'marco',
      caption: 'Failed publish example for Needs Attention.',
      hashtags: ['demo', 'failed'],
      needsAttentionNotes: 'Simulated publish failure.',
    },
    {
      title: `${DEMO_MARKER} Published Missing URL`,
      platform: 'instagram',
      contentType: 'image',
      status: 'published',
      daysAgoPublished: 0,
      creatorKey: 'giulia',
      campaignKey: 'evergreen',
      caption: 'Published without URL — attention sample.',
      hashtags: ['demo'],
      metrics: {
        views: 300,
        reach: 250,
        likes: 12,
        comments: 1,
      },
    },
  ]
}

async function alreadySeeded(
  repos: AppRepositories,
  workspaceId: string,
  brandId: string,
): Promise<boolean> {
  const posts = await listAllPosts(repos.posts, {
    workspaceId,
    brandId,
    includeDeleted: true,
  })
  return posts.some(
    (post) => post.notes?.includes(DEMO_MARKER) || post.title.includes(DEMO_MARKER),
  )
}

export async function workspaceHasPosts(
  repos: AppRepositories,
  workspaceId: string,
  brandId: string,
): Promise<boolean> {
  const posts = await repos.posts.list({
    workspaceId,
    brandId,
    page: 1,
    pageSize: 1,
  })
  return posts.total > 0
}

export async function workspaceHasDemoData(
  repos: AppRepositories,
  workspaceId: string,
  brandId: string,
): Promise<boolean> {
  return alreadySeeded(repos, workspaceId, brandId)
}

/** Seed labeled demo records only when the brand has no posts. */
export async function seedDemoIfWorkspaceEmpty(
  repos: AppRepositories,
  options: {
    workspaceId: string
    brandId: string
    referenceDate?: Date
  },
): Promise<DemoSeedResult | null> {
  if (await workspaceHasPosts(repos, options.workspaceId, options.brandId)) {
    return null
  }
  return seedDemoData(repos, {
    workspaceId: options.workspaceId,
    brandId: options.brandId,
    confirmed: true,
    referenceDate: options.referenceDate,
  })
}

export async function seedDemoData(
  repos: AppRepositories,
  options: {
    workspaceId: string
    brandId: string
    confirmed: boolean
    referenceDate?: Date
    force?: boolean
  },
): Promise<DemoSeedResult> {
  if (!options.confirmed) {
    throw new Error('Demo seed requires explicit confirmation')
  }

  if (!options.force && (await alreadySeeded(repos, options.workspaceId, options.brandId))) {
    const upgraded = await ensureCrossPlatformDemoGroup(repos, {
      workspaceId: options.workspaceId,
      brandId: options.brandId,
      referenceDate: options.referenceDate ?? new Date(),
    })
    if (upgraded.posts > 0) {
      return {
        creators: 0,
        campaigns: 0,
        posts: upgraded.posts,
        metricSnapshots: upgraded.metricSnapshots,
        skipped: false,
        reason: 'Upgraded demo content groups',
      }
    }
    return {
      creators: 0,
      campaigns: 0,
      posts: 0,
      metricSnapshots: 0,
      skipped: true,
      reason: 'Demo data already present',
    }
  }

  const reference = options.referenceDate ?? new Date()
  const now = nowIso()

  const creatorDefs: Array<{ key: string; name: string; roleLabel: string }> = [
    { key: 'giulia', name: `${DEMO_MARKER} Giulia Bianchi`, roleLabel: 'internal' },
    { key: 'marco', name: `${DEMO_MARKER} Marco Rossi`, roleLabel: 'freelancer' },
    { key: 'elena', name: `${DEMO_MARKER} Elena Conti`, roleLabel: 'agency' },
  ]
  const campaignDefs: Array<{ key: string; name: string }> = [
    { key: 'spring', name: `${DEMO_MARKER} Spring Cafe Moments` },
    { key: 'evergreen', name: `${DEMO_MARKER} Evergreen Brand` },
  ]

  const creators = new Map<string, Creator>()
  for (const def of creatorDefs) {
    const creator = await repos.creators.upsert({
      id: createId(),
      workspaceId: options.workspaceId,
      brandId: options.brandId,
      name: def.name,
      roleLabel: def.roleLabel,
      notes: `${DEMO_MARKER} seed v${DEMO_SEED_VERSION}`,
      createdAt: now,
      updatedAt: now,
    })
    creators.set(def.key, creator)
  }

  const campaigns = new Map<string, Campaign>()
  for (const def of campaignDefs) {
    const campaign = await repos.campaigns.upsert({
      id: createId(),
      workspaceId: options.workspaceId,
      brandId: options.brandId,
      name: def.name,
      status: 'active',
      objective: `${DEMO_MARKER} seed v${DEMO_SEED_VERSION}`,
      createdAt: now,
      updatedAt: now,
    })
    campaigns.set(def.key, campaign)
  }

  let postCount = 0
  let metricCount = 0

  for (const spec of buildPostSpecs()) {
    const publishedAt =
      spec.daysAgoPublished !== undefined
        ? dayIso(reference, -spec.daysAgoPublished, 11 + (spec.daysAgoPublished % 5))
        : undefined
    const scheduledAt =
      spec.daysAheadScheduled !== undefined
        ? dayIso(reference, spec.daysAheadScheduled, 10)
        : undefined

    const post = await repos.posts.create({
      workspaceId: options.workspaceId,
      brandId: options.brandId,
      title: spec.title,
      platform: spec.platform,
      contentType: spec.contentType,
      status: spec.status,
      scheduledAt,
      publishedAt,
      caption: spec.caption,
      hashtags: spec.hashtags,
      assetIds: [],
      assetLinks: [],
      postUrl: spec.postUrl,
      creatorId: spec.creatorKey ? creators.get(spec.creatorKey)?.id : undefined,
      campaignId: spec.campaignKey ? campaigns.get(spec.campaignKey)?.id : undefined,
      targetMetricKey: spec.targetMetricKey,
      targetMetricValue: spec.targetMetricValue,
      notes: [
        DEMO_MARKER,
        `seed v${DEMO_SEED_VERSION}`,
        spec.needsAttentionNotes,
      ]
        .filter(Boolean)
        .join(' · '),
    })
    postCount += 1

    if (spec.metrics) {
      for (const [metricKey, metricValue] of Object.entries(spec.metrics) as Array<
        [MetricKey, number | null | undefined]
      >) {
        if (metricValue === null || metricValue === undefined) continue
        const capturedAt = publishedAt ?? now
        const snapshot: MetricSnapshot = {
          id: createId(),
          workspaceId: options.workspaceId,
          brandId: options.brandId,
          postId: post.id,
          platform: post.platform,
          metricKey,
          metricValue,
          capturedAt,
          source: 'manual',
          sourceLabel: `${DEMO_MARKER} seed`,
          createdAt: now,
        }
        await repos.metricSnapshots.create(snapshot)
        metricCount += 1
      }
    }
  }

  // Soft-touch one older published day for trend density
  const fillerDays = [9, 11, 13]
  for (const daysAgo of fillerDays) {
    const post = await repos.posts.create({
      workspaceId: options.workspaceId,
      brandId: options.brandId,
      title: `${DEMO_MARKER} Filler Pulse D-${daysAgo}`,
      platform: daysAgo % 2 === 0 ? 'instagram' : 'tiktok',
      contentType: 'image',
      status: 'published',
      publishedAt: dayIso(reference, -daysAgo, 15),
      caption: 'Demo filler for trend chart density.',
      hashtags: ['demo', 'filler'],
      assetIds: [],
      assetLinks: [],
      postUrl: `https://example.com/demo/filler-${daysAgo}`,
      creatorId: creators.get('giulia')?.id,
      campaignId: campaigns.get('evergreen')?.id,
      notes: `${DEMO_MARKER} seed v${DEMO_SEED_VERSION} · filler`,
    })
    postCount += 1
    const views = 800 + daysAgo * 120
    for (const [metricKey, metricValue] of [
      ['views', views],
      ['reach', Math.round(views * 0.7)],
      ['engagements', Math.round(views * 0.05)],
    ] as Array<[MetricKey, number]>) {
      await repos.metricSnapshots.create({
        id: createId(),
        workspaceId: options.workspaceId,
        brandId: options.brandId,
        postId: post.id,
        platform: post.platform,
        metricKey,
        metricValue,
        capturedAt: dayIso(reference, -daysAgo, 18),
        source: 'manual',
        sourceLabel: `${DEMO_MARKER} seed`,
        createdAt: now,
      })
      metricCount += 1
    }
  }

  // Ensure "last 7 days" window always has planned workload by scheduledAt
  await repos.posts.create({
    workspaceId: options.workspaceId,
    brandId: options.brandId,
    title: `${DEMO_MARKER} Planned Without Date`,
    platform: 'youtube',
    contentType: 'long_video',
    status: 'planned',
    caption: 'Planned but missing schedule — attention sample.',
    hashtags: ['demo'],
    assetIds: [],
    assetLinks: [],
    creatorId: creators.get('elena')?.id,
    notes: `${DEMO_MARKER} seed v${DEMO_SEED_VERSION} · missing scheduledAt`,
  })
  postCount += 1

  // Keep a post from ~25 days ago so last30 has prior-period comparison material
  const prior = await repos.posts.create({
    workspaceId: options.workspaceId,
    brandId: options.brandId,
    title: `${DEMO_MARKER} Prior Period Anchor`,
    platform: 'instagram',
    contentType: 'reel',
    status: 'published',
    publishedAt: dayIso(reference, -25, 12),
    caption: 'Prior equivalent period sample.',
    hashtags: ['demo', 'prior'],
    assetIds: [],
    assetLinks: [],
    postUrl: 'https://example.com/demo/prior-1',
    creatorId: creators.get('marco')?.id,
    campaignId: campaigns.get('evergreen')?.id,
    notes: `${DEMO_MARKER} seed v${DEMO_SEED_VERSION} · prior period`,
  })
  postCount += 1
  await repos.metricSnapshots.create({
    id: createId(),
    workspaceId: options.workspaceId,
    brandId: options.brandId,
    postId: prior.id,
    platform: 'instagram',
    metricKey: 'views',
    metricValue: 5100,
    capturedAt: dayIso(reference, -24, 9),
    source: 'manual',
    sourceLabel: `${DEMO_MARKER} seed`,
    createdAt: now,
  })
  await repos.metricSnapshots.create({
    id: createId(),
    workspaceId: options.workspaceId,
    brandId: options.brandId,
    postId: prior.id,
    platform: 'instagram',
    metricKey: 'reach',
    metricValue: 3900,
    capturedAt: dayIso(reference, -24, 9),
    source: 'manual',
    sourceLabel: `${DEMO_MARKER} seed`,
    createdAt: now,
  })
  await repos.metricSnapshots.create({
    id: createId(),
    workspaceId: options.workspaceId,
    brandId: options.brandId,
    postId: prior.id,
    platform: 'instagram',
    metricKey: 'engagements',
    metricValue: 410,
    capturedAt: dayIso(reference, -24, 9),
    source: 'manual',
    sourceLabel: `${DEMO_MARKER} seed`,
    createdAt: now,
  })
  metricCount += 3

  const cross = await ensureCrossPlatformDemoGroup(repos, {
    workspaceId: options.workspaceId,
    brandId: options.brandId,
    referenceDate: reference,
    creatorId: creators.get('giulia')?.id,
    campaignId: campaigns.get('spring')?.id,
  })
  postCount += cross.posts
  metricCount += cross.metricSnapshots

  return {
    creators: creators.size,
    campaigns: campaigns.size,
    posts: postCount,
    metricSnapshots: metricCount,
    skipped: false,
  }
}

async function ensureCrossPlatformDemoGroup(
  repos: AppRepositories,
  options: {
    workspaceId: string
    brandId: string
    referenceDate: Date
    creatorId?: string
    campaignId?: string
  },
): Promise<{ posts: number; metricSnapshots: number }> {
  const existingItems = await listAllPosts(repos.posts, {
    workspaceId: options.workspaceId,
    brandId: options.brandId,
  })
  const crossTitle = `${DEMO_MARKER} Cross-Platform Launch`
  if (existingItems.some((post) => post.title === crossTitle && !post.deletedAt)) {
    return { posts: 0, metricSnapshots: 0 }
  }

  let creatorId = options.creatorId
  let campaignId = options.campaignId
  if (!creatorId || !campaignId) {
    const [creators, campaigns] = await Promise.all([
      repos.creators.listByBrand(options.brandId),
      repos.campaigns.listByBrand(options.brandId),
    ])
    creatorId =
      creatorId ??
      creators.find((creator) => creator.name.includes('Giulia'))?.id ??
      creators[0]?.id
    campaignId =
      campaignId ??
      campaigns.find((campaign) => campaign.name.includes('Spring'))?.id ??
      campaigns[0]?.id
  }

  const now = nowIso()
  const crossGroupId = createId()
  const crossPublishedAt = dayIso(options.referenceDate, -2, 14)
  let posts = 0
  let metricSnapshots = 0

  for (const spec of [
    {
      platform: 'instagram' as Platform,
      views: 6400,
      reach: 4100,
      engagements: 520,
      targetMetricKey: 'views' as MetricKey,
      targetMetricValue: 5000,
      targetMetrics: [
        { metricKey: 'views' as MetricKey, metricValue: 5000 },
        { metricKey: 'reach' as MetricKey, metricValue: 3500 },
      ],
    },
    {
      platform: 'youtube' as Platform,
      views: 11200,
      reach: 7800,
      engagements: 910,
      targetMetricKey: 'views' as MetricKey,
      targetMetricValue: 10000,
      targetMetrics: [{ metricKey: 'views' as MetricKey, metricValue: 10000 }],
    },
  ]) {
    const crossPost = await repos.posts.create({
      workspaceId: options.workspaceId,
      brandId: options.brandId,
      contentGroupId: crossGroupId,
      title: crossTitle,
      platform: spec.platform,
      contentType: 'reel',
      status: 'published',
      publishedAt: crossPublishedAt,
      caption: 'One content piece published to Instagram + YouTube.',
      hashtags: ['demo', 'crossplatform', 'launch'],
      assetIds: [],
      assetLinks: [],
      postUrl: `https://example.com/demo/cross-${spec.platform}`,
      creatorId,
      campaignId,
      targetMetricKey: spec.targetMetricKey,
      targetMetricValue: spec.targetMetricValue,
      targetMetrics: spec.targetMetrics,
      notes: `${DEMO_MARKER} seed v${DEMO_SEED_VERSION} · content group`,
    })
    posts += 1
    for (const [metricKey, metricValue] of [
      ['views', spec.views],
      ['reach', spec.reach],
      ['engagements', spec.engagements],
    ] as Array<[MetricKey, number]>) {
      await repos.metricSnapshots.create({
        id: createId(),
        workspaceId: options.workspaceId,
        brandId: options.brandId,
        postId: crossPost.id,
        platform: spec.platform,
        metricKey,
        metricValue,
        capturedAt: dayIso(options.referenceDate, -2, 16),
        source: 'manual',
        sourceLabel: `${DEMO_MARKER} seed`,
        createdAt: now,
      })
      metricSnapshots += 1
    }
  }

  return { posts, metricSnapshots }
}
