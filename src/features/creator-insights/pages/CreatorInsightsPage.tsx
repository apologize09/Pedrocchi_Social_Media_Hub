import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'

import { isCreatorIntelAvailable } from '@/app/services'
import { useWorkspaceBootstrap } from '@/hooks/useWorkspaceBootstrap'
import { useLocale } from '@/i18n/useLocale'
import {
  fetchCreatorIntelInsights,
  type CreatorIntelInsight,
  type CreatorIntelInsightsResponse,
} from '@/infrastructure/repositories/createHttpRepositories'

function fill(template: string, params: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => params[key] ?? '')
}

function insightTitle(
  t: ReturnType<typeof useLocale>['t'],
  insight: CreatorIntelInsight,
): string {
  return t.creatorInsights.codes[insight.code].title
}

function insightClaim(
  t: ReturnType<typeof useLocale>['t'],
  insight: CreatorIntelInsight,
): string {
  return fill(t.creatorInsights.codes[insight.code].claim, insight.params)
}

export function CreatorInsightsPage() {
  const { t } = useLocale()
  const bootstrap = useWorkspaceBootstrap()
  const intelAvailable = isCreatorIntelAvailable()
  const [data, setData] = useState<CreatorIntelInsightsResponse | null>(null)
  const [error, setError] = useState<string | null>(null)
  const brandId = bootstrap.data?.brand.id ?? null

  useEffect(() => {
    if (!brandId || !intelAvailable) return
    let cancelled = false
    void fetchCreatorIntelInsights(brandId)
      .then((payload) => {
        if (!cancelled) {
          setData(payload)
          setError(null)
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : t.creatorInsights.loadFailed)
      })
    return () => {
      cancelled = true
    }
  }, [brandId, intelAvailable, t.creatorInsights.loadFailed])

  if (bootstrap.status === 'loading') {
    return <p className="text-sm text-muted-foreground">{t.loadingWorkspace}</p>
  }
  if (bootstrap.status === 'error') {
    return <p className="text-sm text-danger">{bootstrap.error}</p>
  }

  return (
    <section className="space-y-5">
      <header>
        <h2 className="text-2xl font-semibold tracking-tight text-foreground">
          {t.pages.creatorInsights.title}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">{t.pages.creatorInsights.description}</p>
      </header>

      {!intelAvailable ? (
        <p className="rounded-[var(--radius)] border border-border bg-surface px-3 py-2 text-sm text-muted-foreground">
          {t.creatorInsights.dexieNotice}
        </p>
      ) : null}

      <p className="text-sm text-muted-foreground">
        <Link className="text-brand underline-offset-2 hover:underline" to="/creator-analytics">
          {t.creatorInsights.backToAnalytics}
        </Link>
      </p>

      {error ? <p className="text-sm text-danger">{error}</p> : null}
      {intelAvailable && !data && !error ? (
        <p className="text-sm text-muted-foreground">{t.creatorInsights.loading}</p>
      ) : null}

      {intelAvailable && data ? (
        <>
          <p className="text-sm text-muted-foreground">
            {t.creatorInsights.meta
              .replace('{provider}', data.provider)
              .replace('{generatedAt}', data.generatedAt)
              .replace('{source}', data.source)}
          </p>
          <div className="space-y-3">
            {data.insights.map((insight) => (
              <article
                key={insight.id}
                className="rounded-[var(--radius)] border border-border bg-surface p-4"
              >
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                  <span>{t.creatorInsights.categories[insight.category]}</span>
                  <span>
                    {t.creatorInsights.source}: {insight.source}
                  </span>
                  <span>
                    {t.creatorInsights.capturedAt}: {insight.capturedAt ?? '—'}
                  </span>
                  <span>
                    {t.creatorInsights.sampleSize}: {insight.sampleSize}
                  </span>
                </div>
                <h3 className="mt-2 text-base font-semibold text-foreground">
                  {insightTitle(t, insight)}
                </h3>
                <p className="mt-1 text-sm text-foreground/90">{insightClaim(t, insight)}</p>
                {insight.evidence.length > 0 ? (
                  <dl className="mt-3 grid gap-1 text-xs sm:grid-cols-2">
                    {insight.evidence.map((item) => (
                      <div key={`${insight.id}-${item.label}`} className="flex justify-between gap-2">
                        <dt className="text-muted-foreground">{item.label}</dt>
                        <dd className="tabular-nums text-foreground">
                          {item.value} · {item.source} · {item.capturedAt ?? '—'}
                        </dd>
                      </div>
                    ))}
                  </dl>
                ) : null}
              </article>
            ))}
          </div>
        </>
      ) : null}
    </section>
  )
}
