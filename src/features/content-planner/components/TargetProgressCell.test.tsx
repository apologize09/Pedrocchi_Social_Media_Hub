import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { TargetProgressCell } from '@/features/content-planner/components/TargetProgressCell'
import { LocaleProvider } from '@/i18n/LocaleProvider'

describe('TargetProgressCell', () => {
  afterEach(() => {
    cleanup()
    localStorage.clear()
  })

  it('renders every target metric for one platform with localized labels', () => {
    render(
      <LocaleProvider>
        <TargetProgressCell
          platformLabel="Instagram"
          post={{
            targetMetricKey: 'views',
            targetMetricValue: 1000,
            targetMetrics: [
              { metricKey: 'views', metricValue: 1000 },
              { metricKey: 'reach', metricValue: 500 },
              { metricKey: 'engagements', metricValue: 100 },
            ],
          }}
          snapshots={[
            {
              id: '1',
              workspaceId: 'w',
              brandId: 'b',
              postId: 'p',
              platform: 'instagram',
              metricKey: 'views',
              metricValue: 800,
              capturedAt: '2026-11-12T00:00:00.000Z',
              source: 'manual',
              createdAt: '2026-11-12T00:00:00.000Z',
            },
            {
              id: '2',
              workspaceId: 'w',
              brandId: 'b',
              postId: 'p',
              platform: 'instagram',
              metricKey: 'reach',
              metricValue: 400,
              capturedAt: '2026-11-12T00:00:00.000Z',
              source: 'manual',
              createdAt: '2026-11-12T00:00:00.000Z',
            },
            {
              id: '3',
              workspaceId: 'w',
              brandId: 'b',
              postId: 'p',
              platform: 'instagram',
              metricKey: 'engagements',
              metricValue: 50,
              capturedAt: '2026-11-12T00:00:00.000Z',
              source: 'manual',
              createdAt: '2026-11-12T00:00:00.000Z',
            },
          ]}
        />
      </LocaleProvider>,
    )

    expect(screen.getByText('Instagram')).toBeInTheDocument()
    expect(screen.getByText('观看')).toBeInTheDocument()
    expect(screen.getByText('触达')).toBeInTheDocument()
    expect(screen.getByText('互动')).toBeInTheDocument()
    expect(screen.queryByText('views')).not.toBeInTheDocument()
    expect(screen.getByText('800 / 1000')).toBeInTheDocument()
    expect(screen.getByText('400 / 500')).toBeInTheDocument()
    expect(screen.getByText('50 / 100')).toBeInTheDocument()
  })
})
