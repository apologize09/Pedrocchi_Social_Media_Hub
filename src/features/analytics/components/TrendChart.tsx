import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

import type { TrendPoint } from '@/domain/metrics/aggregate'
import { useLocale } from '@/i18n/useLocale'

export function TrendChart({ data }: { data: TrendPoint[] }) {
  const { t } = useLocale()
  const chartData = data.map((point) => ({
    ...point,
    views: point.views ?? undefined,
    reach: point.reach ?? undefined,
    engagements: point.engagements ?? undefined,
  }))

  if (data.length === 0) {
    return <p className="p-4 text-sm text-muted-foreground">{t.analytics.empty}</p>
  }

  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={chartData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#E5E7E0" />
          <XAxis dataKey="label" tick={{ fontSize: 11 }} />
          <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
          <Tooltip />
          <Legend />
          <Line
            type="monotone"
            dataKey="views"
            name={t.analytics.metrics.views}
            stroke="#244B3B"
            strokeWidth={2}
            dot={false}
            connectNulls={false}
          />
          <Line
            type="monotone"
            dataKey="reach"
            name={t.analytics.metrics.reach}
            stroke="#B58A52"
            strokeWidth={2}
            dot={false}
            connectNulls={false}
          />
          <Line
            type="monotone"
            dataKey="engagements"
            name={t.analytics.metrics.engagements}
            stroke="#3F8060"
            strokeWidth={2}
            dot={false}
            connectNulls={false}
          />
        </LineChart>
      </ResponsiveContainer>
      <p className="mt-1 text-[11px] text-muted-foreground">{t.analytics.charts.separateAxesNote}</p>
    </div>
  )
}
