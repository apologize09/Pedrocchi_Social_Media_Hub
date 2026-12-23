import { useEffect, useState } from 'react'

import {
  getDataBackend,
  getLocalRepositories,
  initRepositories,
  activateDexieRepositories,
} from '@/app/services'
import {
  seedDemoIfWorkspaceEmpty,
  workspaceHasDemoData,
} from '@/application/demo/seedDemoData'
import { migrateDexieToSqliteIfNeeded } from '@/application/migration/migrateDexieToSqlite'
import {
  bootstrapLocalWorkspace,
  type BootstrappedWorkspace,
} from '@/application/workspace/bootstrapLocalWorkspace'

export interface BootstrappedPreviewWorkspace extends BootstrappedWorkspace {
  hasDemoData: boolean
}

interface BootstrapState {
  status: 'loading' | 'ready' | 'error'
  data: BootstrappedPreviewWorkspace | null
  error: string | null
}

let workspaceReadyPromise: Promise<BootstrappedPreviewWorkspace> | null = null

async function prepareWorkspace(): Promise<BootstrappedPreviewWorkspace> {
  await initRepositories()
  if (getDataBackend() === 'api' && import.meta.env.MODE !== 'test') {
    try {
      await migrateDexieToSqliteIfNeeded()
    } catch {
      activateDexieRepositories()
    }
  }
  const repos = getLocalRepositories()
  const boot = await bootstrapLocalWorkspace(repos)

  // Seed labeled demo data only when the local workspace is created for the first time.
  // Reloading an emptied workspace must not recreate demo records.
  if (import.meta.env.MODE !== 'test' && boot.created) {
    await seedDemoIfWorkspaceEmpty(repos, {
      workspaceId: boot.workspace.id,
      brandId: boot.brand.id,
    })
  }

  const hasDemoData = await workspaceHasDemoData(repos, boot.workspace.id, boot.brand.id)
  return { ...boot, hasDemoData }
}

function ensureWorkspaceReady(): Promise<BootstrappedPreviewWorkspace> {
  if (!workspaceReadyPromise) {
    workspaceReadyPromise = prepareWorkspace().catch((error: unknown) => {
      workspaceReadyPromise = null
      throw error
    })
  }
  return workspaceReadyPromise
}

export function resetWorkspaceReadyForTests(): void {
  workspaceReadyPromise = null
}

export function invalidateWorkspaceBootstrap(): void {
  workspaceReadyPromise = null
}

export function useWorkspaceBootstrap(): BootstrapState {
  const [state, setState] = useState<BootstrapState>({
    status: 'loading',
    data: null,
    error: null,
  })

  useEffect(() => {
    let cancelled = false

    void ensureWorkspaceReady()
      .then((data) => {
        if (cancelled) return
        setState({ status: 'ready', data, error: null })
      })
      .catch((error: unknown) => {
        if (cancelled) return
        setState({
          status: 'error',
          data: null,
          error: error instanceof Error ? error.message : 'Bootstrap failed',
        })
      })

    return () => {
      cancelled = true
    }
  }, [])

  return state
}
