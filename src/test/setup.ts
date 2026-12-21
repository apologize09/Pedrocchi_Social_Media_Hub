import '@testing-library/jest-dom/vitest'
import 'fake-indexeddb/auto'

import { resetLocalRepositories } from '@/app/services'
import { resetWorkspaceReadyForTests } from '@/hooks/useWorkspaceBootstrap'
import { resetDatabaseForTests } from '@/infrastructure/database/db'

class ResizeObserverStub {
  private readonly callback: ResizeObserverCallback

  constructor(callback: ResizeObserverCallback) {
    this.callback = callback
  }

  observe(target: Element) {
    this.callback(
      [
        {
          target,
          contentRect: {
            x: 0,
            y: 0,
            width: 800,
            height: 320,
            top: 0,
            left: 0,
            bottom: 320,
            right: 800,
            toJSON() {
              return {}
            },
          },
          borderBoxSize: [],
          contentBoxSize: [],
          devicePixelContentBoxSize: [],
        },
      ],
      this,
    )
  }

  unobserve() {}
  disconnect() {}
}

if (typeof globalThis.ResizeObserver === 'undefined') {
  globalThis.ResizeObserver = ResizeObserverStub as unknown as typeof ResizeObserver
}

beforeEach(async () => {
  resetLocalRepositories()
  resetWorkspaceReadyForTests()
  await resetDatabaseForTests()
})
