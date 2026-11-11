import { Menu, Search } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { useLocale } from '@/i18n/useLocale'
import { cn } from '@/lib/utils'

interface TopbarProps {
  onMenuClick: () => void
  workspaceName?: string
  brandName?: string
  bootstrapStatus?: 'loading' | 'ready' | 'error'
}

export function Topbar({
  onMenuClick,
  workspaceName,
  brandName,
  bootstrapStatus = 'loading',
}: TopbarProps) {
  const { locale, setLocale, t } = useLocale()

  const title =
    bootstrapStatus === 'ready' && workspaceName ? workspaceName : t.workspaceName
  const subtitle =
    bootstrapStatus === 'ready' && brandName
      ? `${brandName} · ${t.workspaceHint}`
      : bootstrapStatus === 'loading'
        ? t.loadingWorkspace
        : t.workspaceHint

  return (
    <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-border bg-surface/95 px-4 backdrop-blur supports-[backdrop-filter]:bg-surface/80">
      <Button
        variant="ghost"
        size="icon"
        className="lg:hidden"
        onClick={onMenuClick}
        aria-label={t.openNav}
      >
        <Menu className="h-4 w-4" />
      </Button>

      <div className="min-w-0">
        <p className="truncate text-sm font-medium text-foreground">{title}</p>
        <p className="truncate text-xs text-muted-foreground">{subtitle}</p>
      </div>

      <div className="ml-auto flex items-center gap-2">
        <label className="hidden items-center gap-2 rounded-[var(--radius)] border border-border bg-background px-2.5 py-1.5 text-sm text-muted-foreground sm:flex">
          <span className="sr-only">{t.dateRange}</span>
          <input
            type="text"
            readOnly
            value={t.last7Days}
            className="w-28 bg-transparent text-foreground outline-none"
            aria-label={t.dateRange}
          />
        </label>

        <label className="hidden items-center gap-2 rounded-[var(--radius)] border border-border bg-background px-2.5 py-1.5 md:flex">
          <Search className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
          <input
            type="search"
            placeholder={t.search}
            disabled
            className="w-36 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed"
            aria-label={t.search}
          />
        </label>

        <div
          className="flex items-center rounded-[var(--radius)] border border-border bg-background p-0.5"
          role="group"
          aria-label={t.language}
        >
          <button
            type="button"
            className={cn(
              'rounded-[calc(var(--radius)-2px)] px-2 py-1 text-xs font-medium transition-colors',
              locale === 'zh'
                ? 'bg-brand text-white'
                : 'text-muted-foreground hover:text-foreground',
            )}
            onClick={() => setLocale('zh')}
            aria-pressed={locale === 'zh'}
          >
            {t.chinese}
          </button>
          <button
            type="button"
            className={cn(
              'rounded-[calc(var(--radius)-2px)] px-2 py-1 text-xs font-medium transition-colors',
              locale === 'en'
                ? 'bg-brand text-white'
                : 'text-muted-foreground hover:text-foreground',
            )}
            onClick={() => setLocale('en')}
            aria-pressed={locale === 'en'}
          >
            {t.english}
          </button>
        </div>

        <span className="rounded-full border border-border bg-surface-muted px-2.5 py-1 text-xs font-medium text-muted-foreground">
          {t.localFirst}
        </span>
      </div>
    </header>
  )
}
