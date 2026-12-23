import { Navigate, type RouteObject } from 'react-router-dom'

import { AppShell } from '@/components/layout/AppShell'
import { AnalyticsPage } from '@/features/analytics/pages/AnalyticsPage'
import { ContentPlannerPage } from '@/features/content-planner/pages/ContentPlannerPage'
import { CreatorAnalyticsPage } from '@/features/creator-analytics/pages/CreatorAnalyticsPage'
import { CreatorInsightsPage } from '@/features/creator-insights/pages/CreatorInsightsPage'
import { CreatorsPage } from '@/features/creators/pages/CreatorsPage'
import { OverviewPage } from '@/features/overview/pages/OverviewPage'
import { ReportsPage } from '@/features/reports/pages/ReportsPage'
import { SettingsPage } from '@/features/settings/pages/SettingsPage'

export const appRoutes: RouteObject[] = [
  {
    path: '/',
    element: <AppShell />,
    children: [
      { index: true, element: <Navigate to="/overview" replace /> },
      { path: 'overview', element: <OverviewPage /> },
      { path: 'content-planner', element: <ContentPlannerPage /> },
      { path: 'analytics', element: <AnalyticsPage /> },
      { path: 'creator-analytics', element: <CreatorAnalyticsPage /> },
      { path: 'creator-insights', element: <CreatorInsightsPage /> },
      { path: 'creators', element: <CreatorsPage /> },
      { path: 'reports', element: <ReportsPage /> },
      { path: 'settings', element: <SettingsPage /> },
      { path: '*', element: <Navigate to="/overview" replace /> },
    ],
  },
]
