import { cleanup, render, screen, within } from '@testing-library/react'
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

describe('Creators page edit/delete', () => {
  afterEach(() => {
    cleanup()
    localStorage.clear()
    resetLocalRepositories()
    setCreatorIntelAvailableForTests(false)
    vi.unstubAllGlobals()
  })

  it('adds, edits, and soft-deletes a creator from the directory', async () => {
    const user = userEvent.setup()
    await bootstrapLocalWorkspace(getLocalRepositories())

    render(
      <LocaleProvider>
        <MemoryRouter initialEntries={['/creators']}>
          <App />
        </MemoryRouter>
      </LocaleProvider>,
    )

    expect(await screen.findByRole('heading', { name: '新增创作者' })).toBeInTheDocument()
    expect(
      screen.getByText('创作者情报需要本地 SQLite API。当前 Dexie 模式只能管理目录。'),
    ).toBeInTheDocument()

    await user.type(screen.getByPlaceholderText('姓名'), 'Editable Creator')
    await user.type(screen.getByPlaceholderText('角色（可选）'), 'freelancer')
    await user.click(screen.getByRole('button', { name: '添加' }))

    expect(await screen.findByText('已添加创作者')).toBeInTheDocument()

    const directoryHeading = screen.getByRole('heading', { name: '创作者目录' })
    const directory = directoryHeading.closest('section') as HTMLElement
    expect(await within(directory).findByText('Editable Creator')).toBeInTheDocument()

    const row = within(directory)
      .getByText('Editable Creator')
      .closest('tr') as HTMLElement
    expect(within(row).getByRole('button', { name: '编辑' })).toBeInTheDocument()
    expect(within(row).getByRole('button', { name: '删除' })).toBeInTheDocument()

    await user.click(within(row).getByRole('button', { name: '编辑' }))
    expect(screen.getByRole('heading', { name: '编辑创作者' })).toBeInTheDocument()

    const nameInput = screen.getByPlaceholderText('姓名')
    await user.clear(nameInput)
    await user.type(nameInput, 'Renamed Creator')
    await user.click(screen.getByRole('button', { name: '保存' }))

    expect(await screen.findByText('已更新创作者')).toBeInTheDocument()
    expect(await within(directory).findByText('Renamed Creator')).toBeInTheDocument()

    const updatedRow = within(directory)
      .getByText('Renamed Creator')
      .closest('tr') as HTMLElement
    window.confirm = () => true
    await user.click(within(updatedRow).getByRole('button', { name: '删除' }))
    expect(await screen.findByText('已删除创作者')).toBeInTheDocument()
    expect(within(directory).queryByText('Renamed Creator')).not.toBeInTheDocument()
  })

  it('imports a URL candidate and keeps planner posts unchanged when the local API is active', async () => {
    const user = userEvent.setup()
    const boot = await bootstrapLocalWorkspace(getLocalRepositories())
    const creator = {
      id: 'creator-intel-ui',
      workspaceId: boot.workspace.id,
      brandId: boot.brand.id,
      name: 'Intel Creator',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }
    await getLocalRepositories().creators.upsert(creator)
    const postsBefore = await getLocalRepositories().posts.list({
      workspaceId: boot.workspace.id,
      brandId: boot.brand.id,
    })

    const candidates: Array<Record<string, unknown>> = []
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      if (url.startsWith('/api/creator-intel/capabilities')) {
        return jsonOk({
          backend: 'sqlite',
          brandId: boot.brand.id,
          workspaceId: boot.workspace.id,
          youtubeApiKeyConfigured: false,
          oauthConfigured: { google: false, meta: false, tiktok: false },
          platforms: ['youtube', 'instagram', 'facebook', 'tiktok'].map((platform) => ({
            platform,
            publicAccountDiscovery: false,
            urlImport: true,
            fetchAccountProfile: false,
            fetchContentList: false,
            fetchContentMetrics: false,
            fetchAccountMetrics: false,
            supportsIncrementalSync: false,
            supportsBatchMetrics: false,
            requiresOauth: true,
            requiresPlatformReview: true,
            notes: [],
          })),
        })
      }
      if (
        url.startsWith('/api/creator-discovery/candidates') &&
        (!init || init.method === undefined)
      ) {
        return jsonOk({
          items: candidates,
          total: candidates.length,
          page: 1,
          pageSize: 50,
        })
      }
      if (url === '/api/creator-discovery/import-url') {
        const candidate = {
          id: 'cand-1',
          workspaceId: boot.workspace.id,
          brandId: boot.brand.id,
          platform: 'youtube',
          platformUserId: 'demohandle',
          dedupeKey: 'uid:demohandle',
          handle: 'demohandle',
          displayName: 'demohandle',
          profileUrl: 'https://youtube.com/@demohandle',
          source: 'manual_url',
          query: 'https://www.youtube.com/@demohandle',
          status: 'pending',
          matchedCreatorId: null,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          decidedAt: null,
        }
        candidates.splice(0, candidates.length, candidate)
        return jsonOk(candidate)
      }
      if (url.includes('/accounts')) {
        return jsonOk([])
      }
      if (url.startsWith('/api/platform-authorizations')) {
        return jsonOk([])
      }
      if (url.includes('/contents')) {
        return jsonOk([])
      }
      if (url.startsWith('/api/creator-sync/jobs')) {
        return jsonOk([])
      }
      throw new Error(`Unexpected fetch ${url}`)
    })
    vi.stubGlobal('fetch', fetchMock)
    setCreatorIntelAvailableForTests(true)

    render(
      <LocaleProvider>
        <MemoryRouter initialEntries={['/creators']}>
          <App />
        </MemoryRouter>
      </LocaleProvider>,
    )

    expect(
      await screen.findByRole('heading', { name: '发现与平台账号' }),
    ).toBeInTheDocument()
    await user.type(
      screen.getByPlaceholderText('https:// 平台主页或作品链接'),
      'https://www.youtube.com/@demohandle',
    )
    await user.click(screen.getByRole('button', { name: '导入为候选' }))
    expect(await screen.findByText('已导入候选')).toBeInTheDocument()
    expect(await screen.findByText('demohandle')).toBeInTheDocument()

    const postsAfter = await getLocalRepositories().posts.list({
      workspaceId: boot.workspace.id,
      brandId: boot.brand.id,
    })
    expect(postsAfter.total).toBe(postsBefore.total)
  })

  it('previews platform profile URLs and binds only after confirmation', async () => {
    const user = userEvent.setup()
    const boot = await bootstrapLocalWorkspace(getLocalRepositories())
    const creator = {
      id: 'creator-url-bind',
      workspaceId: boot.workspace.id,
      brandId: boot.brand.id,
      name: 'URL Bind Creator',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }
    await getLocalRepositories().creators.upsert(creator)
    const postsBefore = await getLocalRepositories().posts.list({
      workspaceId: boot.workspace.id,
      brandId: boot.brand.id,
    })

    const accounts: Array<Record<string, unknown>> = []
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      if (url.startsWith('/api/creator-intel/capabilities')) {
        return jsonOk({
          backend: 'sqlite',
          brandId: boot.brand.id,
          workspaceId: boot.workspace.id,
          youtubeApiKeyConfigured: false,
          oauthConfigured: { google: false, meta: false, tiktok: false },
          platforms: ['youtube', 'instagram', 'facebook', 'tiktok'].map((platform) => ({
            platform,
            publicAccountDiscovery: false,
            urlImport: true,
            fetchAccountProfile: false,
            fetchContentList: false,
            fetchContentMetrics: false,
            fetchAccountMetrics: false,
            supportsIncrementalSync: false,
            supportsBatchMetrics: false,
            requiresOauth: true,
            requiresPlatformReview: true,
            notes: [],
          })),
        })
      }
      if (
        url.startsWith('/api/creator-discovery/candidates') &&
        (!init || init.method === undefined)
      ) {
        return jsonOk({ items: [], total: 0, page: 1, pageSize: 50 })
      }
      if (url.startsWith('/api/creator-discovery/profile-preview') && init?.method === 'POST') {
        return jsonOk({
          parsed: {
            platform: 'youtube',
            kind: 'account',
            handle: 'confirmhandle',
            platformUserId: 'confirmhandle',
            profileUrl: 'https://youtube.com/@confirmhandle',
          },
          profile: {
            platform: 'youtube',
            profileUrl: 'https://youtube.com/@confirmhandle',
            handle: 'confirmhandle',
            platformUserId: 'confirmhandle',
            displayName: 'Confirm Channel',
            avatarUrl: 'https://example.com/avatar.png',
            bio: 'Public channel bio',
            followerCount: 1200,
            followingCount: null,
            contentCount: null,
            verified: null,
            profilePublic: true,
            fetchStatus: 'partial',
            missingFields: ['followingCount', 'contentCount'],
            fetchedAt: '2026-12-24T07:00:00.000Z',
            source: 'public_page',
            failureReason: null,
          },
        })
      }
      if (url.includes('/accounts') && init?.method === 'POST') {
        const account = {
          id: 'acct-yt',
          creatorId: creator.id,
          platform: 'youtube',
          platformUserId: 'confirmhandle',
          handle: 'confirmhandle',
          displayName: 'Confirm Channel',
          profileUrl: 'https://youtube.com/@confirmhandle',
          avatarUrl: 'https://example.com/avatar.png',
          bio: 'Public channel bio',
          followerCount: 1200,
          followingCount: null,
          contentCount: null,
          verified: null,
          profilePublic: true,
          profileFetchedAt: '2026-12-24T07:00:00.000Z',
          profileSource: 'public_page',
          profileFetchStatus: 'partial',
          profileMissingFields: ['followingCount', 'contentCount'],
          profileFailureReason: null,
          status: 'unlinked',
        }
        accounts.splice(0, accounts.length, account)
        return jsonOk(account)
      }
      if (url.includes('/accounts')) {
        return jsonOk(accounts)
      }
      if (url.startsWith('/api/platform-authorizations')) {
        return jsonOk([])
      }
      if (url.includes('/contents')) {
        return jsonOk([])
      }
      if (url.startsWith('/api/creator-sync/jobs')) {
        return jsonOk([])
      }
      throw new Error(`Unexpected fetch ${url}`)
    })
    vi.stubGlobal('fetch', fetchMock)
    setCreatorIntelAvailableForTests(true)

    render(
      <LocaleProvider>
        <MemoryRouter initialEntries={['/creators']}>
          <App />
        </MemoryRouter>
      </LocaleProvider>,
    )

    expect(
      await screen.findByRole('heading', { name: '发现与平台账号' }),
    ).toBeInTheDocument()
    const directory = screen
      .getByRole('heading', { name: '创作者目录' })
      .closest('section') as HTMLElement
    const row = within(directory)
      .getByText('URL Bind Creator')
      .closest('tr') as HTMLElement
    await user.click(within(row).getByRole('button', { name: '查看账号' }))

    await user.type(
      screen.getByPlaceholderText('https://www.youtube.com/@handle 或 /channel/...'),
      'https://www.youtube.com/@confirmhandle',
    )
    expect(screen.getByRole('button', { name: '确认绑定' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: '读取公开主页' }))
    expect(
      (await screen.findAllByText('请确认以下公开主页资料后再绑定。')).length,
    ).toBeGreaterThan(0)
    expect(screen.getByText('Confirm Channel')).toBeInTheDocument()
    expect(screen.getByText('Public channel bio')).toBeInTheDocument()
    expect(screen.getByText(/粉丝: 1200/)).toBeInTheDocument()
    expect(accounts).toHaveLength(0)

    await user.click(screen.getByRole('button', { name: '确认绑定' }))
    expect(await screen.findByText('已绑定平台账号')).toBeInTheDocument()
    expect(accounts).toHaveLength(1)
    expect(screen.getAllByText('Confirm Channel').length).toBeGreaterThan(0)

    const postsAfter = await getLocalRepositories().posts.list({
      workspaceId: boot.workspace.id,
      brandId: boot.brand.id,
    })
    expect(postsAfter.total).toBe(postsBefore.total)
  })

  it('shows visible feedback when viewing accounts and syncing', async () => {
    const user = userEvent.setup()
    const boot = await bootstrapLocalWorkspace(getLocalRepositories())
    const creator = {
      id: 'creator-action-feedback',
      workspaceId: boot.workspace.id,
      brandId: boot.brand.id,
      name: 'Feedback Creator',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }
    await getLocalRepositories().creators.upsert(creator)

    const accounts = [
      {
        id: 'acct-feedback',
        creatorId: creator.id,
        platform: 'youtube',
        platformUserId: 'feedbackhandle',
        handle: 'feedbackhandle',
        displayName: 'feedbackhandle',
        profileUrl: 'https://youtube.com/@feedbackhandle',
        status: 'unlinked',
      },
    ]
    const jobs: Array<Record<string, unknown>> = []
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      if (url.startsWith('/api/creator-intel/capabilities')) {
        return jsonOk({
          backend: 'sqlite',
          brandId: boot.brand.id,
          workspaceId: boot.workspace.id,
          youtubeApiKeyConfigured: false,
          oauthConfigured: { google: false, meta: false, tiktok: false },
          platforms: ['youtube', 'instagram', 'facebook', 'tiktok'].map((platform) => ({
            platform,
            publicAccountDiscovery: false,
            urlImport: true,
            fetchAccountProfile: false,
            fetchContentList: false,
            fetchContentMetrics: false,
            fetchAccountMetrics: false,
            supportsIncrementalSync: false,
            supportsBatchMetrics: false,
            requiresOauth: true,
            requiresPlatformReview: true,
            notes: [],
          })),
        })
      }
      if (
        url.startsWith('/api/creator-discovery/candidates') &&
        (!init || init.method === undefined)
      ) {
        return jsonOk({ items: [], total: 0, page: 1, pageSize: 50 })
      }
      if (url.includes('/accounts')) {
        return jsonOk(accounts)
      }
      if (url.startsWith('/api/platform-authorizations')) {
        return jsonOk([])
      }
      if (url.includes('/contents')) {
        return jsonOk([])
      }
      if (url === '/api/creator-sync/jobs' && init?.method === 'POST') {
        const job = {
          id: 'job-feedback',
          brandId: boot.brand.id,
          creatorId: creator.id,
          platformAccountId: 'acct-feedback',
          platform: 'youtube',
          status: 'blocked',
          errorCode: 'UNAUTHORIZED',
          errorMessage: 'Authorized collection requires an active connection',
          createdAt: new Date().toISOString(),
        }
        jobs.splice(0, jobs.length, job)
        return jsonOk(job)
      }
      if (url.startsWith('/api/creator-sync/jobs')) {
        return jsonOk(jobs)
      }
      throw new Error(`Unexpected fetch ${url}`)
    })
    vi.stubGlobal('fetch', fetchMock)
    setCreatorIntelAvailableForTests(true)

    render(
      <LocaleProvider>
        <MemoryRouter initialEntries={['/creators']}>
          <App />
        </MemoryRouter>
      </LocaleProvider>,
    )

    expect(
      await screen.findByRole('heading', { name: '发现与平台账号' }),
    ).toBeInTheDocument()
    const directory = screen
      .getByRole('heading', { name: '创作者目录' })
      .closest('section') as HTMLElement
    const row = within(directory)
      .getByText('Feedback Creator')
      .closest('tr') as HTMLElement
    await user.click(within(row).getByRole('button', { name: '查看账号' }))

    expect(within(row).getByRole('button', { name: '正在查看' })).toBeInTheDocument()
    expect(
      await screen.findAllByText('正在查看 Feedback Creator 的平台账号'),
    ).toHaveLength(2)
    expect((await screen.findAllByText('未授权')).length).toBeGreaterThan(0)
    expect(
      screen.getByText('正在查看 Feedback Creator 的平台授权状态'),
    ).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: '同步' }))
    expect(await screen.findByText('未授权，同步任务已阻止')).toBeInTheDocument()
    expect(await screen.findByText('已阻止')).toBeInTheDocument()
  })

  it('shows authorization status for the viewed creator platform accounts', async () => {
    const user = userEvent.setup()
    const boot = await bootstrapLocalWorkspace(getLocalRepositories())
    const creator = {
      id: 'creator-auth-status',
      workspaceId: boot.workspace.id,
      brandId: boot.brand.id,
      name: 'Auth Status Creator',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }
    await getLocalRepositories().creators.upsert(creator)

    const accounts = [
      {
        id: 'acct-authorized',
        creatorId: creator.id,
        platform: 'youtube',
        platformUserId: 'authorized-handle',
        handle: 'authorized-handle',
        displayName: 'Authorized Channel',
        profileUrl: 'https://youtube.com/@authorized-handle',
        status: 'linked',
        connectionId: 'conn-active',
      },
      {
        id: 'acct-expired',
        creatorId: creator.id,
        platform: 'youtube',
        platformUserId: 'expired-handle',
        handle: 'expired-handle',
        displayName: 'Expired Channel',
        profileUrl: 'https://youtube.com/@expired-handle',
        status: 'linked',
        connectionId: 'conn-expired',
      },
      {
        id: 'acct-revoked',
        creatorId: creator.id,
        platform: 'instagram',
        platformUserId: 'revoked-handle',
        handle: 'revoked-handle',
        displayName: 'Revoked Channel',
        profileUrl: 'https://instagram.com/revoked-handle',
        status: 'linked',
        connectionId: 'conn-revoked',
      },
      {
        id: 'acct-unauthorized',
        creatorId: creator.id,
        platform: 'tiktok',
        platformUserId: 'plain-handle',
        handle: 'plain-handle',
        displayName: 'Plain Channel',
        profileUrl: 'https://tiktok.com/@plain-handle',
        status: 'unlinked',
        connectionId: null,
      },
    ]
    const connections = [
      {
        id: 'conn-active',
        provider: 'google',
        status: 'active',
        externalSubjectId: 'google-subject',
        expiresAt: '2099-01-01T00:00:00.000Z',
      },
      {
        id: 'conn-expired',
        provider: 'google',
        status: 'active',
        externalSubjectId: 'google-expired',
        expiresAt: '2020-01-01T00:00:00.000Z',
      },
      {
        id: 'conn-revoked',
        provider: 'meta',
        status: 'revoked',
        externalSubjectId: 'meta-subject',
        expiresAt: null,
      },
    ]
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      if (url.startsWith('/api/creator-intel/capabilities')) {
        return jsonOk({
          backend: 'sqlite',
          brandId: boot.brand.id,
          workspaceId: boot.workspace.id,
          youtubeApiKeyConfigured: false,
          oauthConfigured: { google: true, meta: true, tiktok: false },
          platforms: ['youtube', 'instagram', 'facebook', 'tiktok'].map((platform) => ({
            platform,
            publicAccountDiscovery: false,
            urlImport: true,
            fetchAccountProfile: false,
            fetchContentList: false,
            fetchContentMetrics: false,
            fetchAccountMetrics: false,
            supportsIncrementalSync: false,
            supportsBatchMetrics: false,
            requiresOauth: true,
            requiresPlatformReview: true,
            notes: [],
          })),
        })
      }
      if (
        url.startsWith('/api/creator-discovery/candidates') &&
        (!init || init.method === undefined)
      ) {
        return jsonOk({ items: [], total: 0, page: 1, pageSize: 50 })
      }
      if (url.includes('/accounts')) {
        return jsonOk(accounts)
      }
      if (url.startsWith('/api/platform-authorizations')) {
        return jsonOk(connections)
      }
      if (url.includes('/contents')) {
        return jsonOk([])
      }
      if (url.startsWith('/api/creator-sync/jobs')) {
        return jsonOk([])
      }
      throw new Error(`Unexpected fetch ${url}`)
    })
    vi.stubGlobal('fetch', fetchMock)
    setCreatorIntelAvailableForTests(true)

    render(
      <LocaleProvider>
        <MemoryRouter initialEntries={['/creators']}>
          <App />
        </MemoryRouter>
      </LocaleProvider>,
    )

    expect(
      await screen.findByText(
        '点击「查看账号」后，这里显示该创作者各平台账号的授权状态。',
      ),
    ).toBeInTheDocument()

    const directory = screen
      .getByRole('heading', { name: '创作者目录' })
      .closest('section') as HTMLElement
    const row = within(directory)
      .getByText('Auth Status Creator')
      .closest('tr') as HTMLElement
    await user.click(within(row).getByRole('button', { name: '查看账号' }))

    const authSection = (
      await screen.findByRole('heading', { name: '平台授权' })
    ).closest('section') as HTMLElement
    expect(
      await within(authSection).findByText('正在查看 Auth Status Creator 的平台授权状态'),
    ).toBeInTheDocument()

    const authorizedRow = within(authSection)
      .getByText('Authorized Channel')
      .closest('li') as HTMLElement
    expect(within(authorizedRow).getByText('已授权')).toBeInTheDocument()

    const expiredRow = within(authSection)
      .getByText('Expired Channel')
      .closest('li') as HTMLElement
    expect(within(expiredRow).getByText('已失效')).toBeInTheDocument()

    const revokedRow = within(authSection)
      .getByText('Revoked Channel')
      .closest('li') as HTMLElement
    expect(within(revokedRow).getByText('已撤销')).toBeInTheDocument()

    const unauthorizedRow = within(authSection)
      .getByText('Plain Channel')
      .closest('li') as HTMLElement
    expect(within(unauthorizedRow).getByText('未授权')).toBeInTheDocument()
  })

  it('shows bound candidates only for the viewed creator and can delete them', async () => {
    const user = userEvent.setup()
    const boot = await bootstrapLocalWorkspace(getLocalRepositories())
    const creatorA = {
      id: 'creator-candidate-a',
      workspaceId: boot.workspace.id,
      brandId: boot.brand.id,
      name: 'Candidate Creator A',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }
    const creatorB = {
      id: 'creator-candidate-b',
      workspaceId: boot.workspace.id,
      brandId: boot.brand.id,
      name: 'Candidate Creator B',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }
    await getLocalRepositories().creators.upsert(creatorA)
    await getLocalRepositories().creators.upsert(creatorB)

    const candidates = [
      {
        id: 'cand-pending',
        platform: 'youtube',
        platformUserId: 'pending-handle',
        handle: 'pending-handle',
        displayName: 'pending-handle',
        profileUrl: 'https://youtube.com/@pending-handle',
        status: 'pending',
        matchedCreatorId: null,
      },
      {
        id: 'cand-rejected',
        platform: 'youtube',
        platformUserId: 'rejected-handle',
        handle: 'rejected-handle',
        displayName: 'rejected-handle',
        profileUrl: 'https://youtube.com/@rejected-handle',
        status: 'rejected',
        matchedCreatorId: null,
      },
      {
        id: 'cand-bound-a',
        platform: 'youtube',
        platformUserId: 'bound-a',
        handle: 'bound-a',
        displayName: 'bound-a',
        profileUrl: 'https://youtube.com/@bound-a',
        status: 'accepted',
        matchedCreatorId: creatorA.id,
      },
      {
        id: 'cand-bound-b',
        platform: 'youtube',
        platformUserId: 'bound-b',
        handle: 'bound-b',
        displayName: 'bound-b',
        profileUrl: 'https://youtube.com/@bound-b',
        status: 'accepted',
        matchedCreatorId: creatorB.id,
      },
    ]
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      if (url.startsWith('/api/creator-intel/capabilities')) {
        return jsonOk({
          backend: 'sqlite',
          brandId: boot.brand.id,
          workspaceId: boot.workspace.id,
          youtubeApiKeyConfigured: false,
          oauthConfigured: { google: false, meta: false, tiktok: false },
          platforms: ['youtube', 'instagram', 'facebook', 'tiktok'].map((platform) => ({
            platform,
            publicAccountDiscovery: false,
            urlImport: true,
            fetchAccountProfile: false,
            fetchContentList: false,
            fetchContentMetrics: false,
            fetchAccountMetrics: false,
            supportsIncrementalSync: false,
            supportsBatchMetrics: false,
            requiresOauth: true,
            requiresPlatformReview: true,
            notes: [],
          })),
        })
      }
      if (
        url.startsWith('/api/creator-discovery/candidates') &&
        (!init || init.method === undefined)
      ) {
        return jsonOk({
          items: candidates,
          total: candidates.length,
          page: 1,
          pageSize: 50,
        })
      }
      if (url.endsWith('/delete') && init?.method === 'POST') {
        const id = url.split('/').at(-2)
        const index = candidates.findIndex((item) => item.id === id)
        if (index >= 0) candidates.splice(index, 1)
        return jsonOk({ id })
      }
      if (url.includes('/accounts')) {
        return jsonOk([])
      }
      if (url.startsWith('/api/platform-authorizations')) {
        return jsonOk([])
      }
      if (url.includes('/contents')) {
        return jsonOk([])
      }
      if (url.startsWith('/api/creator-sync/jobs')) {
        return jsonOk([])
      }
      throw new Error(`Unexpected fetch ${url}`)
    })
    vi.stubGlobal('fetch', fetchMock)
    setCreatorIntelAvailableForTests(true)
    window.confirm = () => true

    render(
      <LocaleProvider>
        <MemoryRouter initialEntries={['/creators']}>
          <App />
        </MemoryRouter>
      </LocaleProvider>,
    )

    const candidateSection = (
      await screen.findByRole('heading', { name: '发现候选' })
    ).closest('section') as HTMLElement
    expect(
      await within(candidateSection).findByText('pending-handle'),
    ).toBeInTheDocument()
    expect(within(candidateSection).getByText('rejected-handle')).toBeInTheDocument()
    expect(within(candidateSection).queryByText('bound-a')).not.toBeInTheDocument()
    expect(within(candidateSection).queryByText('bound-b')).not.toBeInTheDocument()

    const directory = screen
      .getByRole('heading', { name: '创作者目录' })
      .closest('section') as HTMLElement
    const rowA = within(directory)
      .getByText('Candidate Creator A')
      .closest('tr') as HTMLElement
    await user.click(within(rowA).getByRole('button', { name: '查看账号' }))

    const boundARow = (await within(candidateSection).findByText('bound-a')).closest(
      'tr',
    ) as HTMLElement
    expect(within(boundARow).getByText('Candidate Creator A')).toBeInTheDocument()
    expect(within(candidateSection).queryByText('bound-b')).not.toBeInTheDocument()

    const rejectedRow = within(candidateSection)
      .getByText('rejected-handle')
      .closest('tr') as HTMLElement
    await user.click(within(rejectedRow).getByRole('button', { name: '删除' }))
    expect(await screen.findByText('已删除候选')).toBeInTheDocument()
    expect(
      within(candidateSection).queryByText('rejected-handle'),
    ).not.toBeInTheDocument()
  })
})

function jsonOk(data: unknown) {
  return new Response(JSON.stringify({ ok: true, data }), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  })
}
