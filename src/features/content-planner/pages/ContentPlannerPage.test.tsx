import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'

import App from '@/App'
import { getLocalRepositories } from '@/app/services'
import { bootstrapLocalWorkspace } from '@/application/workspace/bootstrapLocalWorkspace'
import { LocaleProvider } from '@/i18n/LocaleProvider'

describe('Content Planner interactions', () => {
  afterEach(() => {
    cleanup()
    localStorage.clear()
  })

  it('creates a post from the planner and shows it in the table', async () => {
    const user = userEvent.setup()
    await bootstrapLocalWorkspace(getLocalRepositories())

    render(
      <LocaleProvider>
        <MemoryRouter initialEntries={['/content-planner']}>
          <App />
        </MemoryRouter>
      </LocaleProvider>,
    )

    expect(await screen.findByRole('heading', { name: '内容规划' })).toBeInTheDocument()
    await user.click(await screen.findByRole('button', { name: '新增内容' }))

    expect(await screen.findByRole('dialog', { name: '新增内容' })).toBeInTheDocument()
    expect(screen.queryByText('未命名内容')).not.toBeInTheDocument()
    expect(screen.getByPlaceholderText('请输入内容标题')).toBeInTheDocument()
    expect(screen.getByText('发布平台（可多选）')).toBeInTheDocument()
    expect(screen.getByText('各平台目标与完成数')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '创建内容' })).toBeDisabled()

    // Opening the create drawer must not write a row yet.
    const before = await getLocalRepositories().posts.list({
      workspaceId: (await getLocalRepositories().workspaces.getPrimary())!.id,
      pageSize: 50,
    })
    expect(before.total).toBe(0)

    await user.type(screen.getByPlaceholderText('请输入内容标题'), '春季 Reel')
    expect(screen.getByRole('button', { name: '创建内容' })).toBeEnabled()
    await user.click(screen.getByRole('button', { name: '创建内容' }))

    expect(await screen.findByText('春季 Reel')).toBeInTheDocument()
    const after = await getLocalRepositories().posts.list({
      workspaceId: (await getLocalRepositories().workspaces.getPrimary())!.id,
      pageSize: 50,
    })
    expect(after.total).toBeGreaterThan(0)
  })

  it('shows multi-select platforms when editing post details', async () => {
    const user = userEvent.setup()
    const repos = getLocalRepositories()
    const boot = await bootstrapLocalWorkspace(repos)
    await repos.posts.create({
      workspaceId: boot.workspace.id,
      brandId: boot.brand.id,
      title: '可编辑内容',
      platform: 'instagram',
      contentType: 'reel',
      status: 'planned',
      hashtags: [],
      assetIds: [],
      assetLinks: [],
    })

    render(
      <LocaleProvider>
        <MemoryRouter initialEntries={['/content-planner']}>
          <App />
        </MemoryRouter>
      </LocaleProvider>,
    )

    expect(await screen.findByText('可编辑内容')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '详情' }))

    expect(await screen.findByRole('dialog', { name: '内容详情' })).toBeInTheDocument()
    expect(screen.getByText('发布平台（可多选）')).toBeInTheDocument()

    const youtube = screen.getByRole('checkbox', { name: 'YouTube' })
    expect(youtube).not.toBeChecked()
    await user.click(youtube)
    expect(youtube).toBeChecked()
    await user.click(screen.getByRole('button', { name: '保存详情' }))

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: '内容详情' })).not.toBeInTheDocument()
    })
    const after = await repos.posts.list({
      workspaceId: boot.workspace.id,
      brandId: boot.brand.id,
      pageSize: 50,
    })
    expect(after.items.map((item) => item.platform).sort()).toEqual(['instagram', 'youtube'])
    expect(new Set(after.items.map((item) => item.contentGroupId)).size).toBe(1)

    // Grouped list row shows both platforms once (not two title rows).
    const titleButtons = await screen.findAllByRole('button', { name: '可编辑内容' })
    expect(titleButtons).toHaveLength(1)
    const listRow = titleButtons[0]!.closest('tr')
    expect(listRow).not.toBeNull()
    expect(within(listRow!).getAllByText('YouTube').length).toBeGreaterThan(0)
    expect(within(listRow!).getAllByText('Instagram').length).toBeGreaterThan(0)
    // Grouped row collapses empty targets into a single "无目标" cell.
    expect(within(listRow!).getByText('无目标')).toBeInTheDocument()
  })

  it('keeps per-platform status and URL when saving content details', async () => {
    const user = userEvent.setup()
    const repos = getLocalRepositories()
    const boot = await bootstrapLocalWorkspace(repos)
    const contentGroupId = 'group-cross-save'
    await repos.posts.create({
      workspaceId: boot.workspace.id,
      brandId: boot.brand.id,
      contentGroupId,
      title: '分平台保存',
      platform: 'instagram',
      contentType: 'reel',
      status: 'published',
      publishedAt: '2026-12-20T06:00:00.000Z',
      postUrl: 'https://example.com/ig-original',
      hashtags: [],
      assetIds: [],
      assetLinks: [],
    })
    await repos.posts.create({
      workspaceId: boot.workspace.id,
      brandId: boot.brand.id,
      contentGroupId,
      title: '分平台保存',
      platform: 'youtube',
      contentType: 'reel',
      status: 'planned',
      scheduledAt: '2026-12-22T06:00:00.000Z',
      postUrl: 'https://example.com/yt-original',
      hashtags: [],
      assetIds: [],
      assetLinks: [],
    })

    render(
      <LocaleProvider>
        <MemoryRouter initialEntries={['/content-planner']}>
          <App />
        </MemoryRouter>
      </LocaleProvider>,
    )

    expect(await screen.findByText('分平台保存')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '详情' }))
    expect(await screen.findByRole('dialog', { name: '内容详情' })).toBeInTheDocument()
    expect(screen.getByText('各平台发布信息')).toBeInTheDocument()

    const instagramUrl = screen.getByRole('textbox', { name: 'Instagram 帖子链接' })
    const youtubeUrl = screen.getByRole('textbox', { name: 'YouTube 帖子链接' })
    expect(instagramUrl).toHaveValue('https://example.com/ig-original')
    expect(youtubeUrl).toHaveValue('https://example.com/yt-original')
    expect(screen.getByRole('combobox', { name: 'Instagram 状态' })).toHaveValue('published')
    expect(screen.getByRole('combobox', { name: 'YouTube 状态' })).toHaveValue('planned')

    await user.clear(instagramUrl)
    await user.type(instagramUrl, 'https://example.com/ig-updated')
    await user.selectOptions(screen.getByRole('combobox', { name: 'Instagram 状态' }), 'scheduled')
    await user.click(screen.getByRole('button', { name: '保存详情' }))

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: '内容详情' })).not.toBeInTheDocument()
    })

    const after = await repos.posts.list({
      workspaceId: boot.workspace.id,
      brandId: boot.brand.id,
      pageSize: 50,
    })
    const instagram = after.items.find(
      (item) => item.title === '分平台保存' && item.platform === 'instagram',
    )
    const youtube = after.items.find(
      (item) => item.title === '分平台保存' && item.platform === 'youtube',
    )
    expect(instagram?.postUrl).toBe('https://example.com/ig-updated')
    expect(instagram?.status).toBe('scheduled')
    expect(instagram?.publishedAt).toBe('2026-12-20T06:00:00.000Z')
    expect(youtube?.postUrl).toBe('https://example.com/yt-original')
    expect(youtube?.status).toBe('planned')
    expect(youtube?.scheduledAt).toBe('2026-12-22T06:00:00.000Z')
  })

  it('shows all same-platform target metrics with localized labels in the list', async () => {
    const repos = getLocalRepositories()
    const boot = await bootstrapLocalWorkspace(repos)
    const now = new Date().toISOString()
    const post = await repos.posts.create({
      workspaceId: boot.workspace.id,
      brandId: boot.brand.id,
      title: '多指标进度',
      platform: 'instagram',
      contentType: 'reel',
      status: 'published',
      publishedAt: now,
      hashtags: [],
      assetIds: [],
      assetLinks: [],
      targetMetricKey: 'views',
      targetMetricValue: 1000,
      targetMetrics: [
        { metricKey: 'views', metricValue: 1000 },
        { metricKey: 'reach', metricValue: 500 },
      ],
    })
    await repos.metricSnapshots.create({
      id: `${post.id}-views`,
      workspaceId: boot.workspace.id,
      brandId: boot.brand.id,
      postId: post.id,
      platform: 'instagram',
      metricKey: 'views',
      metricValue: 800,
      capturedAt: now,
      source: 'manual',
      createdAt: now,
    })
    await repos.metricSnapshots.create({
      id: `${post.id}-reach`,
      workspaceId: boot.workspace.id,
      brandId: boot.brand.id,
      postId: post.id,
      platform: 'instagram',
      metricKey: 'reach',
      metricValue: 250,
      capturedAt: now,
      source: 'manual',
      createdAt: now,
    })

    render(
      <LocaleProvider>
        <MemoryRouter initialEntries={['/content-planner']}>
          <App />
        </MemoryRouter>
      </LocaleProvider>,
    )

    const user = userEvent.setup()
    const title = await screen.findByText('多指标进度')
    const row = title.closest('tr')
    expect(row).toBeTruthy()
    // Collapsed summary uses localized metric labels; raw keys stay hidden.
    expect(within(row as HTMLElement).getByText(/观看 80%/)).toBeInTheDocument()
    expect(within(row as HTMLElement).getByText(/触达 50%/)).toBeInTheDocument()
    expect(within(row as HTMLElement).queryByText('800 / 1000')).not.toBeInTheDocument()
    expect(within(row as HTMLElement).queryByText('views')).not.toBeInTheDocument()

    await user.click(within(row as HTMLElement).getByRole('button', { name: '展开' }))
    const panel = await screen.findByRole('dialog', { name: '目标进度' })
    expect(panel).toHaveTextContent('800 / 1000')
    expect(panel).toHaveTextContent('250 / 500')
  })

  it('saves manually entered actual metric values from the details drawer', async () => {
    const user = userEvent.setup()
    const repos = getLocalRepositories()
    const boot = await bootstrapLocalWorkspace(repos)
    await repos.posts.create({
      workspaceId: boot.workspace.id,
      brandId: boot.brand.id,
      title: '录入完成数',
      platform: 'instagram',
      contentType: 'reel',
      status: 'published',
      publishedAt: new Date().toISOString(),
      hashtags: [],
      assetIds: [],
      assetLinks: [],
      targetMetricKey: 'views',
      targetMetricValue: 1000,
      targetMetrics: [{ metricKey: 'views', metricValue: 1000 }],
    })

    render(
      <LocaleProvider>
        <MemoryRouter initialEntries={['/content-planner']}>
          <App />
        </MemoryRouter>
      </LocaleProvider>,
    )

    expect(await screen.findByText('录入完成数')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '详情' }))
    expect(await screen.findByRole('dialog', { name: '内容详情' })).toBeInTheDocument()
    expect(screen.getByText('各平台目标与完成数')).toBeInTheDocument()

    const actualInput = screen.getByRole('spinbutton', {
      name: 'Instagram 观看 完成数',
    })
    await user.clear(actualInput)
    await user.type(actualInput, '850')
    await user.click(screen.getByRole('button', { name: '保存详情' }))

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: '内容详情' })).not.toBeInTheDocument()
    })

    const posts = await repos.posts.list({
      workspaceId: boot.workspace.id,
      brandId: boot.brand.id,
      pageSize: 20,
    })
    const post = posts.items.find((item) => item.title === '录入完成数')
    expect(post).toBeTruthy()
    const snaps = await repos.metricSnapshots.listByPost(post!.id)
    expect(snaps.some((snap) => snap.metricKey === 'views' && snap.metricValue === 850)).toBe(
      true,
    )
  })

  it('edits platforms from the list via double-click multi-select', async () => {
    const user = userEvent.setup()
    const repos = getLocalRepositories()
    const boot = await bootstrapLocalWorkspace(repos)
    await repos.posts.create({
      workspaceId: boot.workspace.id,
      brandId: boot.brand.id,
      title: '双击改平台',
      platform: 'instagram',
      contentType: 'reel',
      status: 'planned',
      hashtags: [],
      assetIds: [],
      assetLinks: [],
    })

    render(
      <LocaleProvider>
        <MemoryRouter initialEntries={['/content-planner']}>
          <App />
        </MemoryRouter>
      </LocaleProvider>,
    )

    const title = await screen.findByText('双击改平台')
    const row = title.closest('tr')
    expect(row).toBeTruthy()
    const platformButton = within(row as HTMLElement).getByRole('button', {
      name: /双击编辑平台/,
    })
    await user.dblClick(platformButton)
    await user.click(within(row as HTMLElement).getByRole('checkbox', { name: 'YouTube' }))
    await user.click(within(row as HTMLElement).getByRole('button', { name: '完成' }))

    await waitFor(async () => {
      const after = await repos.posts.list({
        workspaceId: boot.workspace.id,
        brandId: boot.brand.id,
        pageSize: 20,
      })
      const siblings = after.items.filter((item) => item.title === '双击改平台')
      expect(siblings.map((item) => item.platform).sort()).toEqual(['instagram', 'youtube'])
      expect(new Set(siblings.map((item) => item.contentGroupId)).size).toBe(1)
      expect(siblings[0]!.contentGroupId).toBeTruthy()
    })
  })

  it('opens the import/export dialog from the planner', async () => {
    const user = userEvent.setup()
    await bootstrapLocalWorkspace(getLocalRepositories())

    render(
      <LocaleProvider>
        <MemoryRouter initialEntries={['/content-planner']}>
          <App />
        </MemoryRouter>
      </LocaleProvider>,
    )

    await user.click(await screen.findByRole('button', { name: '导入 / 导出' }))
    expect(await screen.findByRole('dialog', { name: '导入 / 导出' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '导出 CSV' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '导出 XLSX' })).toBeInTheDocument()
  })
})
