import { PagePlaceholder } from '@/components/feedback/PagePlaceholder'
import { useLocale } from '@/i18n/useLocale'

export function OverviewPage() {
  const { t } = useLocale()
  const page = t.pages.overview

  return (
    <PagePlaceholder title={page.title} description={page.description} phaseHint={page.hint} />
  )
}
