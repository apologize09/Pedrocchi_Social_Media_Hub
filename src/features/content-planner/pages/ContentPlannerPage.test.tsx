import { cleanup, render, screen } from '@testing-library/react'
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

    expect(await screen.findByRole('dialog', { name: '内容详情' })).toBeInTheDocument()
    expect(screen.getAllByText('未命名内容').length).toBeGreaterThan(0)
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
