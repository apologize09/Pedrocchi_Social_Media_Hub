import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'

import App from '@/App'
import { LocaleProvider } from '@/i18n/LocaleProvider'

function renderApp(path = '/overview') {
  return render(
    <LocaleProvider>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </LocaleProvider>,
  )
}

describe('Phase 0/1 app shell', () => {
  afterEach(() => {
    cleanup()
    localStorage.clear()
  })

  it('defaults to Chinese UI copy', async () => {
    renderApp()

    expect(await screen.findByRole('heading', { name: '社交媒体中枢' })).toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: '总览' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '内容规划' })).toBeInTheDocument()
    expect(await screen.findByText('Pedrocchi Local Workspace')).toBeInTheDocument()
  })

  it('switches to English when requested', async () => {
    const user = userEvent.setup()
    renderApp()

    await screen.findByRole('heading', { name: '社交媒体中枢' })
    const languageGroup = screen.getByRole('group', { name: '语言' })
    await user.click(within(languageGroup).getByRole('button', { name: 'English' }))

    expect(await screen.findByRole('heading', { name: 'Social Media Hub' })).toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: 'Overview' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Content Planner' })).toBeInTheDocument()
  })
})
