import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { PlatformMultiSelectCell } from '@/features/content-planner/components/PlatformMultiSelectCell'
import { LocaleProvider } from '@/i18n/LocaleProvider'

describe('PlatformMultiSelectCell', () => {
  afterEach(() => {
    cleanup()
    localStorage.clear()
  })

  it('opens multi-select on double-click and commits added platforms', async () => {
    const user = userEvent.setup()
    const onCommit = vi.fn()

    render(
      <LocaleProvider>
        <PlatformMultiSelectCell platforms={['instagram']} onCommit={onCommit} />
      </LocaleProvider>,
    )

    expect(screen.queryByRole('checkbox', { name: 'YouTube' })).not.toBeInTheDocument()
    await user.dblClick(screen.getByRole('button'))

    expect(screen.getByText('发布平台（可多选）')).toBeInTheDocument()
    await user.click(screen.getByRole('checkbox', { name: 'YouTube' }))
    await user.click(screen.getByRole('button', { name: '完成' }))

    expect(onCommit).toHaveBeenCalledWith(['youtube', 'instagram'])
  })

  it('does not allow clearing the last platform', async () => {
    const user = userEvent.setup()
    render(
      <LocaleProvider>
        <PlatformMultiSelectCell platforms={['tiktok']} onCommit={vi.fn()} />
      </LocaleProvider>,
    )

    await user.dblClick(screen.getByRole('button'))
    const tiktok = screen.getByRole('checkbox', { name: 'TikTok' })
    expect(tiktok).toBeChecked()
    await user.click(tiktok)
    expect(tiktok).toBeChecked()
  })
})
