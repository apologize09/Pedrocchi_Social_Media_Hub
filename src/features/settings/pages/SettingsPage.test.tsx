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

describe('Settings platform authorization', () => {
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
        <MemoryRouter initialEntries={['/settings']}>
          <App />
        </MemoryRouter>
      </LocaleProvider>,
    )

    expect(await screen.findByRole('heading', { name: '平台授权配置' })).toBeInTheDocument()
    expect(
      screen.getByText('平台授权配置需要本地 SQLite API。当前 Dexie 模式不能写入服务器密钥。'),
    ).toBeInTheDocument()
  })

  it('saves OAuth client IDs without showing stored secrets', async () => {
    const user = userEvent.setup()
    await bootstrapLocalWorkspace(getLocalRepositories())
    setCreatorIntelAvailableForTests(true)

    const status = {
      vaultConfigured: false,
      vaultKeyId: null,
      youtubeApiKeyConfigured: false,
      google: { clientId: null, secretConfigured: false, configured: false },
      meta: { clientId: null, secretConfigured: false, configured: false },
      tiktok: { clientId: null, secretConfigured: false, configured: false },
      oauthRedirectUri: 'http://127.0.0.1:8787/api/platform-authorizations/callback',
      oauthSuccessRedirect: 'http://127.0.0.1:5173/creators',
    }

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input)
        if (url === '/api/platform-oauth/settings' && (!init || init.method === undefined || init.method === 'GET')) {
          return new Response(JSON.stringify({ ok: true, data: status }), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          })
        }
        if (url === '/api/platform-oauth/settings' && init?.method === 'PUT') {
          const body = JSON.parse(String(init.body)) as { googleClientSecret?: string }
          expect(body.googleClientSecret).toBe('google-secret-value')
          return new Response(
            JSON.stringify({
              ok: true,
              data: {
                ...status,
                vaultConfigured: true,
                vaultKeyId: 'k1',
                google: { clientId: 'google-client', secretConfigured: true, configured: true },
              },
            }),
            { status: 200, headers: { 'content-type': 'application/json' } },
          )
        }
        return new Response(JSON.stringify({ ok: false, error: { message: url } }), { status: 404 })
      }),
    )

    render(
      <LocaleProvider>
        <MemoryRouter initialEntries={['/settings']}>
          <App />
        </MemoryRouter>
      </LocaleProvider>,
    )

    expect(
      await screen.findByDisplayValue('http://127.0.0.1:8787/api/platform-authorizations/callback'),
    ).toBeInTheDocument()

    await user.type(screen.getAllByLabelText('客户端 ID')[0], 'google-client')
    await user.type(screen.getAllByLabelText('客户端密钥')[0], 'google-secret-value')
    await user.click(screen.getByRole('button', { name: '保存平台授权配置' }))

    expect(await screen.findByText('平台授权配置已保存')).toBeInTheDocument()
    expect(screen.queryByDisplayValue('google-secret-value')).not.toBeInTheDocument()
    expect(screen.getByDisplayValue('google-client')).toBeInTheDocument()
    expect(screen.getAllByText('已配置').length).toBeGreaterThan(0)
  })
})
