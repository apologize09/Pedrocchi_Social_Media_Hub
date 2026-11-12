import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'

import { AppShell } from '@/components/layout/AppShell'
import { LocaleProvider } from '@/i18n/LocaleProvider'

describe('AppShell accessibility', () => {
  afterEach(() => {
    cleanup()
    localStorage.clear()
  })

  it('exposes a skip link to main content', async () => {
    render(
      <LocaleProvider>
        <MemoryRouter>
          <AppShell />
        </MemoryRouter>
      </LocaleProvider>,
    )

    const skip = await screen.findByRole('link', { name: '跳到主要内容' })
    expect(skip).toHaveAttribute('href', '#main-content')
    expect(document.getElementById('main-content')).toBeTruthy()
  })
})
