import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'

import App from '@/App'
import { getLocalRepositories } from '@/app/services'
import { bootstrapLocalWorkspace } from '@/application/workspace/bootstrapLocalWorkspace'
import { LocaleProvider } from '@/i18n/LocaleProvider'

describe('Creators page edit/delete', () => {
  afterEach(() => {
    cleanup()
    localStorage.clear()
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

    await user.type(screen.getByPlaceholderText('姓名'), 'Editable Creator')
    await user.type(screen.getByPlaceholderText('角色（可选）'), 'freelancer')
    await user.click(screen.getByRole('button', { name: '添加' }))

    expect(await screen.findByText('已添加创作者')).toBeInTheDocument()

    const directoryHeading = screen.getByRole('heading', { name: '创作者目录' })
    const directory = directoryHeading.closest('section') as HTMLElement
    expect(await within(directory).findByText('Editable Creator')).toBeInTheDocument()

    const row = within(directory).getByText('Editable Creator').closest('tr') as HTMLElement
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

    const updatedRow = within(directory).getByText('Renamed Creator').closest('tr') as HTMLElement
    window.confirm = () => true
    await user.click(within(updatedRow).getByRole('button', { name: '删除' }))
    expect(await screen.findByText('已删除创作者')).toBeInTheDocument()
    expect(within(directory).queryByText('Renamed Creator')).not.toBeInTheDocument()
  })
})
