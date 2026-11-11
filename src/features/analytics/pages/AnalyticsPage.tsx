import { PagePlaceholder } from '@/components/feedback/PagePlaceholder'
import { useLocale } from '@/i18n/useLocale'

export function AnalyticsPage() {
  const { t } = useLocale()
  const page = t.pages.analytics

  return (
    <PagePlaceholder title={page.title} description={page.description} phaseHint={page.hint} />
  )
}
