import { useEffect, useState } from 'react'

import { getLocalRepositories } from '@/app/services'
import {
  bootstrapLocalWorkspace,
  type BootstrappedWorkspace,
} from '@/application/workspace/bootstrapLocalWorkspace'

interface BootstrapState {
  status: 'loading' | 'ready' | 'error'
  data: BootstrappedWorkspace | null
  error: string | null
}

export function useWorkspaceBootstrap(): BootstrapState {
  const [state, setState] = useState<BootstrapState>({
    status: 'loading',
    data: null,
    error: null,
  })

  useEffect(() => {
    let cancelled = false

    void bootstrapLocalWorkspace(getLocalRepositories())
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
