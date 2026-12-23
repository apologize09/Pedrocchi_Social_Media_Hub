import { cleanup, render, screen } from '@testing-library/react'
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
})
