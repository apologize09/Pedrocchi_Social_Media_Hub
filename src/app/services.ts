import type { AppRepositories, CreatorIntelWritePort } from '@/application/ports'
import { createHttpRepositories } from '@/infrastructure/repositories/createHttpRepositories'
import { createLocalRepositories } from '@/infrastructure/repositories/createLocalRepositories'
import {
  CREATOR_INTEL_DEXIE_ERROR,
  createDexieCreatorIntelRepository,
} from '@/infrastructure/repositories/dexieCreatorIntelRepository'
import { getDatabase } from '@/infrastructure/database/db'

export type DataBackend = 'dexie' | 'api'

let localRepositoriesSingleton: AppRepositories | null = null
let dataBackend: DataBackend = 'dexie'
let initPromise: Promise<void> | null = null

async function apiHealthy(): Promise<boolean> {
  try {
    const response = await fetch('/api/health')
    if (!response.ok) return false
    const payload = (await response.json()) as { ok?: boolean }
    return payload.ok === true
  } catch {
    return false
  }
}

/** Choose Dexie or HTTP repositories once per page load. Tests stay on Dexie. */
export async function initRepositories(): Promise<void> {
  if (localRepositoriesSingleton) return
  if (initPromise) return initPromise

  initPromise = (async () => {
    const forceDexie =
      import.meta.env.MODE === 'test' || import.meta.env.VITE_DATA_BACKEND === 'dexie'
    if (!forceDexie && (await apiHealthy())) {
      localRepositoriesSingleton = createHttpRepositories()
      dataBackend = 'api'
      return
    }
    localRepositoriesSingleton = createLocalRepositories(getDatabase())
    dataBackend = 'dexie'
  })()

  try {
    await initPromise
  } finally {
    initPromise = null
  }
}

export function getDataBackend(): DataBackend {
  return dataBackend
}

export function isCreatorIntelAvailable(): boolean {
  return dataBackend === 'api'
}

export function getCreatorIntelWritePort(): CreatorIntelWritePort {
  if (dataBackend !== 'api') {
    return createDexieCreatorIntelRepository()
  }
  return {
    async createPlatformAccount() {
      throw new Error('Creator intelligence account writes land in a later phase.')
    },
  }
}

export function assertCreatorIntelWritable(): void {
  if (dataBackend !== 'api') {
    throw new Error(CREATOR_INTEL_DEXIE_ERROR)
  }
}

/**
 * Composition root for local V1 services.
 * UI/features should depend on application ports/use-cases, never Dexie directly.
 */
export function getLocalRepositories(): AppRepositories {
  if (!localRepositoriesSingleton) {
    localRepositoriesSingleton = createLocalRepositories(getDatabase())
    dataBackend = 'dexie'
  }
  return localRepositoriesSingleton
}

/** Keep the original IndexedDB adapters when SQLite migration cannot finish. */
export function activateDexieRepositories(): void {
  localRepositoriesSingleton = createLocalRepositories(getDatabase())
  dataBackend = 'dexie'
}

/** Test helper: drop cached adapters after IndexedDB reset. */
export function resetLocalRepositories(): void {
  localRepositoriesSingleton = null
  dataBackend = 'dexie'
}

/** Test helper: mark intelligence APIs available without replacing Dexie adapters. */
export function setCreatorIntelAvailableForTests(available: boolean): void {
  dataBackend = available ? 'api' : 'dexie'
}

/** @deprecated Prefer getLocalRepositories() for freshness after resets. */
export const localRepositories = new Proxy({} as AppRepositories, {
  get(_target, prop, receiver) {
    return Reflect.get(getLocalRepositories(), prop, receiver)
  },
})
