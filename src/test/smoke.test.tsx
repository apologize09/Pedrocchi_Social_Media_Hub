import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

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

describe('Phase 0 app shell', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  afterEach(() => {
    cleanup()
  })

  it('defaults to Chinese UI copy', () => {
    renderApp()

    expect(screen.getByRole('heading', { name: '社交媒体中枢' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '总览' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '内容规划' })).toBeInTheDocument()
  })

  it('switches to English when requested', async () => {
    const user = userEvent.setup()
    renderApp()

    const languageGroup = screen.getByRole('group', { name: '语言' })
    await user.click(within(languageGroup).getByRole('button', { name: 'English' }))

    expect(screen.getByRole('heading', { name: 'Social Media Hub' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Overview' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Content Planner' })).toBeInTheDocument()
  })
})
