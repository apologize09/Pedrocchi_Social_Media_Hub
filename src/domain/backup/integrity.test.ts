import { describe, expect, it } from 'vitest'

import {
  assertPlannerOnlyBackup,
  canonicalBackupJson,
  computeBackupChecksum,
  countsMatch,
  countBackupRecords,
  CREATOR_INTEL_BACKUP_UNSUPPORTED,
} from '@/domain/backup/integrity'
import { nowIso } from '@/domain/ids'
import type { WorkspaceBackup } from '@/domain/schemas/entities'

function unsignedBackup(): Omit<WorkspaceBackup, 'checksum'> {
  const exportedAt = nowIso()
  return {
    schemaVersion: 2,
    appVersion: '0.0.0',
    exportedAt,
    counts: {
      brands: 1,
      posts: 0,
      metricSnapshots: 0,
      creators: 0,
      campaigns: 0,
      assets: 0,
      tags: 0,
    },
    workspace: {
      id: 'w1',
      name: 'Pedrocchi Local Workspace',
      timezone: 'UTC',
      weekStartDay: 1,
      createdAt: exportedAt,
      updatedAt: exportedAt,
    },
    brands: [
      {
        id: 'b1',
        workspaceId: 'w1',
        name: 'Pedrocchi',
        createdAt: exportedAt,
        updatedAt: exportedAt,
      },
    ],
    posts: [],
    metricSnapshots: [],
    creators: [],
    campaigns: [],
    assets: [],
    tags: [],
  }
}

describe('backup integrity', () => {
  it('counts records and compares manifests', () => {
    const backup = unsignedBackup()
    expect(countBackupRecords(backup)).toEqual(backup.counts)
    expect(countsMatch(backup.counts, { ...backup.counts, posts: 1 })).toBe(false)
  })

  it('produces a stable SHA-256 checksum over canonical JSON', async () => {
    const backup = unsignedBackup()
    const first = await computeBackupChecksum(backup)
    const second = await computeBackupChecksum({
      ...backup,
      tags: [...backup.tags],
    })

    expect(first).toMatch(/^[a-f0-9]{64}$/)
    expect(second).toBe(first)
    expect(canonicalBackupJson(backup)).toContain('"schemaVersion":2')
  })

  it('rejects backup payloads that include Creator Intelligence tables', () => {
    expect(() =>
      assertPlannerOnlyBackup({
        ...unsignedBackup(),
        checksum: 'a'.repeat(64),
        creatorPlatformAccounts: [],
      }),
    ).toThrow(CREATOR_INTEL_BACKUP_UNSUPPORTED)
  })
})
