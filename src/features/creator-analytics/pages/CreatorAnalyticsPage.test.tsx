import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

import App from '@/App'
import {
  getLocalRepositories,
  resetLocalRepositories,
  setCreatorIntelAvailableForTests,
} from '@/app/services'
import { bootstrapLocalWorkspace } from '@/application/workspace/bootstrapLocalWorkspace'
import { LocaleProvider } from '@/i18n/LocaleProvider'

describe('Creator analytics page', () => {
  afterEach(() => {
    cleanup()
    localStorage.clear()
    resetLocalRepositories()
    setCreatorIntelAvailableForTests(false)
    vi.unstubAllGlobals()
  })

  it('asks for the local API in Dexie mode and does not change existing analytics copy', async () => {
    await bootstrapLocalWorkspace(getLocalRepositories())

    render(
      <LocaleProvider>
        <MemoryRouter initialEntries={['/creator-analytics']}>
          <App />
        </MemoryRouter>
      </LocaleProvider>,
    )

    expect(await screen.findByRole('heading', { name: '情报分析' })).toBeInTheDocument()
    expect(
      screen.getByText('情报分析需要本地 SQLite API。当前 Dexie 模式不会读取采集快照。'),
    ).toBeInTheDocument()
  })

  it('renders snapshot totals and keeps missing metrics as an em dash', async () => {
    const boot = await bootstrapLocalWorkspace(getLocalRepositories())
    setCreatorIntelAvailableForTests(true)
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input)
        if (url.startsWith('/api/creator-intel/analytics')) {
          return {
            ok: true,
            json: async () => ({
              ok: true,
              data: {
                brandId: boot.brand.id,
                contentCount: 2,
                accountCount: 1,
                totals: {
                  views: '10',
                  reach: null,
                  impressions: null,
                  likes: '3',
                  comments: null,
                  shares: null,
                  saves: null,
                },
                coverage: {},
                followerCount: '120',
                followerCoverage: { knownCount: 1, missingCount: 0 },
                byPlatform: [
                  { platform: 'youtube', contentCount: 2, views: '10', likes: '3', comments: null },
                ],
                byCreator: [
                  {
                    creatorId: 'c1',
                    creatorName: 'Intel Analyst',
                    contentCount: 2,
                    views: '10',
                    likes: '3',
                    comments: null,
                  },
                ],
                topContents: [
                  {
                    id: 'known',
                    creatorName: 'Intel Analyst',
                    platform: 'youtube',
                    title: 'Known views',
                    views: '10',
                    likes: '3',
                    comments: null,
                    reach: null,
                    impressions: null,
                  },
                  {
                    id: 'missing',
                    creatorName: 'Intel Analyst',
                    platform: 'youtube',
                    title: 'Missing views',
                    views: null,
                    likes: null,
                    comments: null,
                    reach: null,
                    impressions: null,
                  },
                ],
                trend: [{ captureBucket: '2026-12-23T02', views: '10', likes: '3' }],
              },
            }),
          }
        }
        return { ok: false, json: async () => ({ ok: false, error: { message: url } }) }
      }),
    )

    render(
      <LocaleProvider>
        <MemoryRouter initialEntries={['/creator-analytics']}>
          <App />
        </MemoryRouter>
      </LocaleProvider>,
    )

    expect(await screen.findByText('Known views')).toBeInTheDocument()
    expect(screen.getByText('Missing views')).toBeInTheDocument()
    expect(screen.getAllByText('—').length).toBeGreaterThan(0)
    expect(screen.queryByRole('heading', { name: '数据分析' })).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '情报分析' })).toBeInTheDocument()
  })

  it('shows a deleted creator name and rebinds the leftover account', async () => {
    const user = userEvent.setup()
    const boot = await bootstrapLocalWorkspace(getLocalRepositories())
    const now = new Date().toISOString()
    await getLocalRepositories().creators.upsert({
      id: 'creator-live',
      workspaceId: boot.workspace.id,
      brandId: boot.brand.id,
      name: 'Replacement Creator',
      createdAt: now,
      updatedAt: now,
    })
    setCreatorIntelAvailableForTests(true)

    let analyticsCalls = 0
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input)
        if (url.startsWith('/api/creator-intel/analytics')) {
          analyticsCalls += 1
          const rebound = analyticsCalls > 1
          return {
            ok: true,
            json: async () => ({
              ok: true,
              data: {
                brandId: boot.brand.id,
                contentCount: 1,
                accountCount: 1,
                totals: {
                  views: '10',
                  reach: null,
                  impressions: null,
                  likes: '3',
                  comments: null,
                  shares: null,
                  saves: null,
                },
                coverage: {},
                followerCount: null,
                followerCoverage: { knownCount: 0, missingCount: 1 },
                byPlatform: [
                  { platform: 'youtube', contentCount: 1, views: '10', likes: '3', comments: null },
                ],
                byCreator: [
                  {
                    creatorId: rebound ? 'creator-live' : 'creator-deleted',
                    creatorName: rebound ? 'Replacement Creator' : 'Original Creator',
                    creatorDeleted: !rebound,
                    contentCount: 1,
                    views: '10',
                    likes: '3',
                    comments: null,
                  },
                ],
                topContents: [
                  {
                    id: 'work-1',
                    creatorName: rebound ? 'Replacement Creator' : 'Original Creator',
                    creatorDeleted: !rebound,
                    platform: 'youtube',
                    title: 'Orphaned work',
                    views: '10',
                    likes: '3',
                    comments: null,
                    reach: null,
                    impressions: null,
                  },
                ],
                orphanedAccounts: rebound
                  ? []
                  : [
                      {
                        id: 'account-1',
                        creatorId: 'creator-deleted',
                        creatorName: 'Original Creator',
                        platform: 'youtube',
                        handle: 'haihuachen-g1g',
                        displayName: 'haihua chen',
                        profileUrl: 'https://www.youtube.com/@haihuachen-g1g',
                        contentCount: 1,
                      },
                    ],
                trend: [],
              },
            }),
          }
        }
        if (url === '/api/creator-accounts/account-1/rebind' && init?.method === 'POST') {
          return {
            ok: true,
            json: async () => ({
              ok: true,
              data: { id: 'account-1', creatorId: 'creator-live' },
            }),
          }
        }
        return { ok: false, json: async () => ({ ok: false, error: { message: url } }) }
      }),
    )

    render(
      <LocaleProvider>
        <MemoryRouter initialEntries={['/creator-analytics']}>
          <App />
        </MemoryRouter>
      </LocaleProvider>,
    )

    expect(await screen.findByText('Orphaned work')).toBeInTheDocument()
    expect(screen.getAllByText('Original Creator（已删除）').length).toBeGreaterThan(0)
    expect(screen.getByRole('heading', { name: '待重新绑定的账号' })).toBeInTheDocument()
    expect(screen.queryByText('creator-deleted')).not.toBeInTheDocument()

    await user.selectOptions(screen.getByLabelText('选择创作者'), 'creator-live')
    await user.click(screen.getByRole('button', { name: '重新绑定' }))

    expect(await screen.findByText('已重新绑定创作者')).toBeInTheDocument()
    expect(await screen.findAllByText('Replacement Creator')).not.toHaveLength(0)
    expect(screen.queryByRole('heading', { name: '待重新绑定的账号' })).not.toBeInTheDocument()
  })
})
