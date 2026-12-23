import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'

import App from '@/App'
import { getLocalRepositories } from '@/app/services'
import { bootstrapLocalWorkspace } from '@/application/workspace/bootstrapLocalWorkspace'
import { LocaleProvider } from '@/i18n/LocaleProvider'

describe('Reports page', () => {
  afterEach(() => {
    cleanup()
    localStorage.clear()
  })

  it('renders insights preview and export control', async () => {
    const user = userEvent.setup()
    const repos = getLocalRepositories()
    const boot = await bootstrapLocalWorkspace(repos)
    const now = new Date().toISOString()
    const post = await repos.posts.create({
      workspaceId: boot.workspace.id,
      brandId: boot.brand.id,
      title: '报告样例',
      platform: 'instagram',
      contentType: 'reel',
      status: 'published',
      publishedAt: now,
      hashtags: [],
      assetIds: [],
      assetLinks: [],
      targetMetricKey: 'views',
      targetMetricValue: 100,
    })
    await repos.metricSnapshots.create({
      id: `${post.id}-views`,
      workspaceId: boot.workspace.id,
      brandId: boot.brand.id,
      postId: post.id,
      platform: 'instagram',
      metricKey: 'views',
      metricValue: 120,
      capturedAt: now,
      source: 'manual',
      createdAt: now,
    })
    await repos.metricSnapshots.create({
      id: `${post.id}-impressions`,
      workspaceId: boot.workspace.id,
      brandId: boot.brand.id,
      postId: post.id,
      platform: 'instagram',
      metricKey: 'impressions',
      metricValue: 240,
      capturedAt: now,
      source: 'manual',
      createdAt: now,
    })

    render(
      <LocaleProvider>
        <MemoryRouter initialEntries={['/reports']}>
          <App />
        </MemoryRouter>
      </LocaleProvider>,
    )

    expect(await screen.findByRole('heading', { name: '报告' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '导出 PDF' })).toBeInTheDocument()
    expect(screen.getByText('规则洞察')).toBeInTheDocument()
    expect(screen.getByText('报告预览')).toBeInTheDocument()
    expect(screen.getByText(/本地规则 v1/)).toBeInTheDocument()
    expect(await screen.findByText('周度表现报告')).toBeInTheDocument()
    expect(screen.getAllByText('执行摘要').length).toBeGreaterThan(0)
    expect(screen.getAllByText(/在 .*，发布内容/).length).toBeGreaterThan(0)
    expect(screen.getAllByText('曝光').length).toBeGreaterThan(0)
    expect(screen.getAllByText('240').length).toBeGreaterThan(0)

    await user.selectOptions(screen.getByDisplayValue('周报'), 'monthly')
    expect(screen.getByDisplayValue('月报')).toBeInTheDocument()
    expect(await screen.findByText('月度表现报告')).toBeInTheDocument()
  })
})
