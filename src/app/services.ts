import type { AppRepositories } from '@/application/ports'
import { createLocalRepositories } from '@/infrastructure/repositories/createLocalRepositories'
import { getDatabase } from '@/infrastructure/database/db'

let localRepositoriesSingleton: AppRepositories | null = null

/**
 * Composition root for local V1 services.
 * UI/features should depend on application ports/use-cases, never Dexie directly.
 */
export function getLocalRepositories(): AppRepositories {
  if (!localRepositoriesSingleton) {
    localRepositoriesSingleton = createLocalRepositories(getDatabase())
  }
  return localRepositoriesSingleton
}

/** Test helper: drop cached adapters after IndexedDB reset. */
export function resetLocalRepositories(): void {
  localRepositoriesSingleton = null
}

/** @deprecated Prefer getLocalRepositories() for freshness after resets. */
export const localRepositories = new Proxy({} as AppRepositories, {
  get(_target, prop, receiver) {
    return Reflect.get(getLocalRepositories(), prop, receiver)
  },
})
