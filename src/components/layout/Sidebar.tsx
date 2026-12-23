import {
  BarChart3,
  CalendarRange,
  FileText,
  LayoutDashboard,
  LineChart,
  Lightbulb,
  Settings,
  Users,
} from 'lucide-react'
import { NavLink } from 'react-router-dom'

import { useLocale } from '@/i18n/useLocale'
import { cn } from '@/lib/utils'

const navItems = [
  { to: '/overview', key: 'overview', icon: LayoutDashboard },
  { to: '/content-planner', key: 'contentPlanner', icon: CalendarRange },
  { to: '/analytics', key: 'analytics', icon: BarChart3 },
  { to: '/creator-analytics', key: 'creatorAnalytics', icon: LineChart },
  { to: '/creator-insights', key: 'creatorInsights', icon: Lightbulb },
  { to: '/creators', key: 'creators', icon: Users },
  { to: '/reports', key: 'reports', icon: FileText },
  { to: '/settings', key: 'settings', icon: Settings },
] as const

interface SidebarProps {
  open: boolean
  onNavigate?: () => void
}

export function Sidebar({ open, onNavigate }: SidebarProps) {
  const { t } = useLocale()

  return (
    <aside
      className={cn(
        'fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-border bg-surface transition-transform duration-200 print:hidden lg:static lg:translate-x-0',
        open ? 'translate-x-0' : '-translate-x-full',
      )}
      aria-label={t.primaryAria}
    >
      <div className="border-b border-border px-5 py-4">
        <p className="text-xs font-medium tracking-[0.08em] text-muted-foreground uppercase">
          {t.brandName}
        </p>
        <h1 className="mt-1 text-lg font-semibold text-foreground">{t.appName}</h1>
      </div>

      <nav className="flex flex-1 flex-col gap-1 p-3" aria-label={t.navAria}>
        {navItems.map(({ to, key, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            onClick={onNavigate}
            className={({ isActive }) =>
              cn(
                'flex items-center gap-2.5 rounded-[var(--radius)] px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-surface-muted hover:text-foreground',
                isActive && 'bg-surface-muted text-brand',
              )
            }
          >
            <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
            {t.nav[key]}
          </NavLink>
        ))}
      </nav>

      <div className="border-t border-border px-4 py-3 text-xs text-muted-foreground">
        {t.sidebarFooter}
      </div>
    </aside>
  )
}
