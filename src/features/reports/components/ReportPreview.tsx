import type { Insight, ReportDocument } from '@/domain/insights/types'
import { useLocale } from '@/i18n/useLocale'

export function ReportPreview({
  report,
  insights,
}: {
  report: ReportDocument
  insights: Insight[]
}) {
  const { t } = useLocale()
  const insightById = new Map(insights.map((item) => [item.id, item] as const))

  return (
    <article
      id="report-print-root"
      className="report-print-root space-y-6 rounded-[var(--radius)] border border-border bg-surface p-5 text-sm text-foreground"
    >
      <header className="space-y-1 border-b border-border pb-4">
        <p className="text-xs uppercase tracking-wide text-muted-foreground">{report.brandName}</p>
        <h3 className="text-xl font-semibold">{report.title}</h3>
        <p className="text-xs text-muted-foreground">
          {t.reports.generatedAt}: {report.generatedAt}
        </p>
        <p className="text-xs text-muted-foreground">
          {t.reports.filters}: {report.filtersSummary}
        </p>
        <p className="text-xs text-muted-foreground">
          {t.reports.coverage}: {report.coverageNote}
        </p>
      </header>

      {report.sections.map((section) => (
        <section key={section.id} className="report-section break-inside-avoid space-y-2">
          <h4 className="text-sm font-semibold text-foreground">{section.title}</h4>
          {section.body ? <p className="text-sm text-foreground/90">{section.body}</p> : null}
          {section.bullets && section.bullets.length > 0 ? (
            <ul className="list-disc space-y-1 pl-5 text-sm text-foreground/90">
              {section.bullets.map((bullet) => (
                <li key={bullet}>{bullet}</li>
              ))}
            </ul>
          ) : null}
          {section.table && section.table.rows.length > 0 ? (
            <div className="overflow-auto">
              <table className="min-w-full border-collapse text-xs">
                <thead>
                  <tr className="border-b border-border text-left text-muted-foreground">
                    {section.table.headers.map((header) => (
                      <th key={header} className="px-2 py-1 font-medium">
                        {header}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {section.table.rows.map((row, index) => (
                    <tr key={`${section.id}-${index}`} className="border-b border-border/60">
                      {row.map((cell, cellIndex) => (
                        <td key={`${section.id}-${index}-${cellIndex}`} className="px-2 py-1">
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
          {section.insightIds && section.insightIds.length > 0 ? (
            <div className="space-y-2">
              {section.insightIds.map((id) => {
                const insight = insightById.get(id)
                if (!insight) return null
                return <InsightCard key={id} insight={insight} />
              })}
            </div>
          ) : null}
        </section>
      ))}
    </article>
  )
}

export function InsightCard({ insight }: { insight: Insight }) {
  const { t } = useLocale()
  return (
    <div className="rounded border border-border/80 bg-background p-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded bg-surface-muted px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-muted-foreground">
          {t.reports.categories[insight.category]}
        </span>
        <span className="text-[10px] text-muted-foreground">
          {t.reports.confidence}: {insight.confidence}
        </span>
        <span className="text-[10px] text-muted-foreground">
          {t.reports.sampleSize}: {insight.sampleSize}
        </span>
      </div>
      <h5 className="mt-1 text-sm font-medium text-foreground">{insight.title}</h5>
      <p className="mt-1 text-sm text-foreground/90">{insight.claim}</p>
      {insight.caveat ? (
        <p className="mt-1 text-xs text-muted-foreground">
          {t.reports.caveat}: {insight.caveat}
        </p>
      ) : null}
      {insight.evidence.length > 0 ? (
        <dl className="mt-2 grid gap-1 text-xs sm:grid-cols-2">
          {insight.evidence.map((item) => (
            <div key={`${insight.id}-${item.label}`} className="flex justify-between gap-2">
              <dt className="text-muted-foreground">{item.label}</dt>
              <dd className="tabular-nums text-foreground">{item.value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
    </div>
  )
}
