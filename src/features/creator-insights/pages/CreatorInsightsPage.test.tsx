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

describe('Creator insights page', () => {
  afterEach(() => {
    cleanup()
    localStorage.clear()
    resetLocalRepositories()
    setCreatorIntelAvailableForTests(false)
    vi.unstubAllGlobals()
  })

  it('asks for the local API in Dexie mode', async () => {
    await bootstrapLocalWorkspace(getLocalRepositories())

    render(
      <LocaleProvider>
        <MemoryRouter initialEntries={['/creator-insights']}>
          <App />
        </MemoryRouter>
      </LocaleProvider>,
    )

    expect(await screen.findByRole('heading', { name: '情报洞察' })).toBeInTheDocument()
    expect(
      screen.getByText('情报洞察需要本地 SQLite API。当前 Dexie 模式不会读取已授权采集数据。'),
    ).toBeInTheDocument()
  })

  it('shows authorized insight source and capture time', async () => {
    const boot = await bootstrapLocalWorkspace(getLocalRepositories())
    setCreatorIntelAvailableForTests(true)
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input)
        if (url.startsWith('/api/creator-intel/insights')) {
          return {
            ok: true,
            json: async () => ({
              ok: true,
              data: {
                brandId: boot.brand.id,
                generatedAt: '2026-12-23T06:00:00.000Z',
                provider: 'local-intel-rules-v1',
                source: 'authorized_intel_snapshots',
                authorizedAccountCount: 1,
                unauthorizedAccountCount: 1,
                contentCount: 1,
                insights: [
                  {
                    id: 'top-content-known',
                    category: 'what_worked',
                    code: 'top_content',
                    params: { title: 'Authorized views', views: '10', platform: 'youtube' },
                    evidence: [
                      {
                        label: 'views',
                        value: '10',
                        source: 'authorized_api',
                        capturedAt: '2026-12-23T02:00:00.000Z',
                      },
                    ],
                    confidence: 'low',
                    sampleSize: 1,
                    source: 'authorized_api',
                    capturedAt: '2026-12-23T02:00:00.000Z',
                  },
                ],
              },
            }),
          }
        }
        return { ok: false, json: async () => ({ ok: false, error: { message: url } }) }
      }),
    )

    render(
      <LocaleProvider>
        <MemoryRouter initialEntries={['/creator-insights']}>
          <App />
        </MemoryRouter>
      </LocaleProvider>,
    )

    expect(await screen.findByText('Authorized views 的观看为 10。')).toBeInTheDocument()
    expect(screen.getAllByText(/authorized_api/).length).toBeGreaterThan(0)
    expect(screen.getAllByText(/2026-12-23T02:00:00.000Z/).length).toBeGreaterThan(0)
    expect(screen.queryByText('Unauthorized views')).not.toBeInTheDocument()
  })
})
