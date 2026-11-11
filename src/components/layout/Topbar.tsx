import { Menu, Search } from 'lucide-react'

import { Button } from '@/components/ui/button'

interface TopbarProps {
  onMenuClick: () => void
}

export function Topbar({ onMenuClick }: TopbarProps) {
  return (
    <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-border bg-surface/95 px-4 backdrop-blur supports-[backdrop-filter]:bg-surface/80">
      <Button
        variant="ghost"
        size="icon"
        className="lg:hidden"
        onClick={onMenuClick}
        aria-label="Open navigation"
      >
        <Menu className="h-4 w-4" />
      </Button>

      <div className="min-w-0">
        <p className="truncate text-sm font-medium text-foreground">Pedrocchi workspace</p>
        <p className="truncate text-xs text-muted-foreground">
          Provisional local brand context · timezone TBD
        </p>
      </div>

      <div className="ml-auto flex items-center gap-2">
        <label className="hidden items-center gap-2 rounded-[var(--radius)] border border-border bg-background px-2.5 py-1.5 text-sm text-muted-foreground sm:flex">
          <span className="sr-only">Date range</span>
          <input
            type="text"
            readOnly
            value="Last 7 days"
            className="w-28 bg-transparent text-foreground outline-none"
            aria-label="Date range placeholder"
          />
        </label>

        <label className="hidden items-center gap-2 rounded-[var(--radius)] border border-border bg-background px-2.5 py-1.5 md:flex">
          <Search className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
          <input
            type="search"
            placeholder="Search"
            disabled
            className="w-36 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed"
            aria-label="Search placeholder"
          />
        </label>

        <span className="rounded-full border border-border bg-surface-muted px-2.5 py-1 text-xs font-medium text-muted-foreground">
          Local-first
        </span>
      </div>
    </header>
  )
}
