import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'

import App from '@/App'
import { getLocalRepositories } from '@/app/services'
import { bootstrapLocalWorkspace } from '@/application/workspace/bootstrapLocalWorkspace'
import { createId, nowIso } from '@/domain/ids'
import { LocaleProvider } from '@/i18n/LocaleProvider'

describe('Overview analytics page', () => {
  afterEach(() => {
    cleanup()
    localStorage.clear()
  })

  it('renders KPI cards after seeding a published post with metrics', async () => {
    const repos = getLocalRepositories()
    const { workspace, brand } = await bootstrapLocalWorkspace(repos)
    const now = nowIso()
    const created = await repos.posts.create({
      workspaceId: workspace.id,
      brandId: brand.id,
      title: 'Overview seed',
      platform: 'instagram',
      contentType: 'reel',
      status: 'published',
      hashtags: [],
      assetIds: [],
      assetLinks: [],
      publishedAt: now,
    })
    await repos.metricSnapshots.create({
      id: createId(),
      workspaceId: workspace.id,
      brandId: brand.id,
      postId: created.id,
      platform: 'instagram',
      metricKey: 'views',
      metricValue: 42,
      capturedAt: now,
      source: 'manual',
      createdAt: now,
    })
    await repos.metricSnapshots.create({
      id: createId(),
      workspaceId: workspace.id,
      brandId: brand.id,
      postId: created.id,
      platform: 'instagram',
      metricKey: 'impressions',
      metricValue: 84,
      capturedAt: now,
      source: 'manual',
      createdAt: now,
    })

    render(
      <LocaleProvider>
        <MemoryRouter initialEntries={['/overview']}>
          <App />
        </MemoryRouter>
      </LocaleProvider>,
    )

    expect(await screen.findByRole('heading', { name: '总览' })).toBeInTheDocument()
    expect(await screen.findByText('内容数')).toBeInTheDocument()
    expect(screen.getByText('观看合计')).toBeInTheDocument()
    expect(screen.getByText('触达合计')).toBeInTheDocument()
    expect(screen.getByText('曝光合计')).toBeInTheDocument()
    expect(screen.getByText('84')).toBeInTheDocument()
    expect(screen.getByText('数据覆盖')).toBeInTheDocument()
  })
})
