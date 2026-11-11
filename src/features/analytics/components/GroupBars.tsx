import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

import type { GroupMetricRow } from '@/domain/metrics/aggregate'
import { useLocale } from '@/i18n/useLocale'

export function GroupBars({
  data,
  title,
}: {
  data: GroupMetricRow[]
  title: string
}) {
  const { t } = useLocale()
  const chartData = data.map((row) => ({
    label: row.label,
    views: row.views ?? undefined,
    reach: row.reach ?? undefined,
    impressions: row.impressions ?? undefined,
  }))

  return (
    <section className="rounded-[var(--radius)] border border-border bg-surface p-4">
      <h3 className="text-sm font-semibold text-foreground">{title}</h3>
      <p className="mt-1 text-[11px] text-muted-foreground">{t.analytics.charts.platformSumNote}</p>
      {chartData.length === 0 ? (
        <p className="mt-4 text-sm text-muted-foreground">{t.analytics.empty}</p>
      ) : (
        <div className="mt-3 h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E5E7E0" />
              <XAxis dataKey="label" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
              <Tooltip />
              <Legend />
              <Bar dataKey="views" name={t.analytics.metrics.views} fill="#244B3B" />
              <Bar dataKey="reach" name={t.analytics.metrics.reach} fill="#B58A52" />
              <Bar
                dataKey="impressions"
                name={t.analytics.metrics.impressions}
                fill="#737A70"
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  )
}
