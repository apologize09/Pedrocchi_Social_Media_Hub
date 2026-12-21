import { useState } from 'react'
import { Outlet } from 'react-router-dom'

import { Sidebar } from '@/components/layout/Sidebar'
import { Topbar } from '@/components/layout/Topbar'
import { useWorkspaceBootstrap } from '@/hooks/useWorkspaceBootstrap'
import { useLocale } from '@/i18n/useLocale'
import { cn } from '@/lib/utils'

export function AppShell() {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const bootstrap = useWorkspaceBootstrap()
  const { t } = useLocale()

  return (
    <div className="min-h-screen bg-background text-foreground lg:flex">
      <a
        href="#main-content"
        className="sr-only"
      >
        {t.skipToContent}
      </a>
      <div
        className={cn(
          'fixed inset-0 z-30 bg-foreground/20 transition-opacity lg:hidden',
          sidebarOpen ? 'opacity-100' : 'pointer-events-none opacity-0',
        )}
        onClick={() => setSidebarOpen(false)}
        aria-hidden="true"
      />

      <Sidebar open={sidebarOpen} onNavigate={() => setSidebarOpen(false)} />

      <div className="flex min-h-screen min-w-0 flex-1 flex-col">
        <Topbar
          onMenuClick={() => setSidebarOpen((open) => !open)}
          workspaceName={bootstrap.data?.workspace.name}
          brandName={bootstrap.data?.brand.name}
          bootstrapStatus={bootstrap.status}
        />
        <main id="main-content" tabIndex={-1} className="flex-1 px-4 py-6 sm:px-6 outline-none">
          {bootstrap.status === 'error' && (
            <p className="mb-4 text-sm text-danger">
              {t.bootstrapError}: {bootstrap.error}
            </p>
          )}
          {bootstrap.status === 'ready' && bootstrap.data?.hasDemoData ? (
            <p
              role="status"
              className="mb-4 rounded-[var(--radius)] border border-border bg-surface px-3 py-2 text-sm text-muted-foreground"
            >
              {t.demoBanner}
            </p>
          ) : null}
          <Outlet />
        </main>
      </div>
    </div>
  )
}
