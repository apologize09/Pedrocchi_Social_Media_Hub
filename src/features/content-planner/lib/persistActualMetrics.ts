import type { AppRepositories } from '@/application/ports'
import type { Platform } from '@/domain/enums'
import { createId, nowIso } from '@/domain/ids'
import type { PlatformTargetDraft } from '@/features/content-planner/lib/targetSync'

/** Write manual actual values as metric snapshots (null actuals are skipped). */
export async function persistActualMetrics(
  repos: AppRepositories,
  options: {
    workspaceId: string
    brandId: string
    postId: string
    platform: Platform
    targets: PlatformTargetDraft[]
  },
): Promise<number> {
  const now = nowIso()
  let written = 0
  for (const target of options.targets) {
    if (target.actualValue === null || Number.isNaN(target.actualValue)) continue
    await repos.metricSnapshots.create({
      id: createId(),
      workspaceId: options.workspaceId,
      brandId: options.brandId,
      postId: options.postId,
      platform: options.platform,
      metricKey: target.metricKey,
      metricValue: target.actualValue,
      capturedAt: now,
      source: 'manual',
      sourceLabel: 'planner',
      createdAt: now,
    })
    written += 1
  }
  return written
}
