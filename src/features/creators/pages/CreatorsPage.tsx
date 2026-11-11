import { PagePlaceholder } from '@/components/feedback/PagePlaceholder'
import { useLocale } from '@/i18n/useLocale'

export function CreatorsPage() {
  const { t } = useLocale()
  const page = t.pages.creators

  return (
    <PagePlaceholder title={page.title} description={page.description} phaseHint={page.hint} />
  )
}
