import type { AppRepositories } from '@/application/ports'
import type { Brand, Workspace } from '@/domain/entities'
import { createId, nowIso } from '@/domain/ids'
import { DEFAULT_TIMEZONE } from '@/domain/time/zoned'

export const DEFAULT_WORKSPACE_NAME = 'Pedrocchi Local Workspace'
export const DEFAULT_BRAND_NAME = 'Pedrocchi'
/** Provisional default until OQ-02 is confirmed. */
export { DEFAULT_TIMEZONE }
/** Provisional default Monday until OQ-03 is confirmed. */
export const DEFAULT_WEEK_START_DAY = 1 as const

export interface BootstrappedWorkspace {
  workspace: Workspace
  brand: Brand
  created: boolean
}

export async function bootstrapLocalWorkspace(
  repos: AppRepositories,
): Promise<BootstrappedWorkspace> {
  const existingWorkspace = await repos.workspaces.getPrimary()
  if (existingWorkspace) {
    const brands = await repos.brands.listByWorkspace(existingWorkspace.id)
    const brand = brands[0]
    if (brand) {
      return { workspace: existingWorkspace, brand, created: false }
    }
  }

  const now = nowIso()
  const workspaceId = existingWorkspace?.id ?? createId()
  const workspace: Workspace =
    existingWorkspace ??
    ({
      id: workspaceId,
      name: DEFAULT_WORKSPACE_NAME,
      timezone: DEFAULT_TIMEZONE,
      weekStartDay: DEFAULT_WEEK_START_DAY,
      createdAt: now,
      updatedAt: now,
    } satisfies Workspace)

  const brand: Brand = {
    id: createId(),
    workspaceId: workspace.id,
    name: DEFAULT_BRAND_NAME,
    createdAt: now,
    updatedAt: now,
  }

  await repos.workspaces.upsert(workspace)
  await repos.brands.upsert(brand)

  return { workspace, brand, created: true }
}
