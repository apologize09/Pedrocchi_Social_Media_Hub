import {
  backupPayloadHasCreatorIntel,
  type AnyWorkspaceBackup,
  type BackupCounts,
  type WorkspaceBackup,
} from '@/domain/schemas/entities'

/** Keep in sync with package.json version until the app has a release version source. */
export const APP_VERSION = '0.0.0'

export function countBackupRecords(backup: {
  brands: unknown[]
  posts: unknown[]
  metricSnapshots: unknown[]
  creators: unknown[]
  campaigns: unknown[]
  assets: unknown[]
  tags: unknown[]
}): BackupCounts {
  return {
    brands: backup.brands.length,
    posts: backup.posts.length,
    metricSnapshots: backup.metricSnapshots.length,
    creators: backup.creators.length,
    campaigns: backup.campaigns.length,
    assets: backup.assets.length,
    tags: backup.tags.length,
  }
}

export function countsMatch(expected: BackupCounts, actual: BackupCounts): boolean {
  return (
    expected.brands === actual.brands &&
    expected.posts === actual.posts &&
    expected.metricSnapshots === actual.metricSnapshots &&
    expected.creators === actual.creators &&
    expected.campaigns === actual.campaigns &&
    expected.assets === actual.assets &&
    expected.tags === actual.tags
  )
}

function sortValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => sortValue(item))
  }
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>).sort(([left], [right]) =>
      left.localeCompare(right),
    )
    const sorted: Record<string, unknown> = {}
    for (const [key, nested] of entries) {
      if (nested !== undefined) sorted[key] = sortValue(nested)
    }
    return sorted
  }
  return value
}

export function canonicalBackupJson(backup: Omit<WorkspaceBackup, 'checksum'>): string {
  return JSON.stringify(sortValue(backup))
}

export async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}

export async function computeBackupChecksum(
  backup: Omit<WorkspaceBackup, 'checksum'>,
): Promise<string> {
  return sha256Hex(canonicalBackupJson(backup))
}

export function isLegacyBackup(
  backup: AnyWorkspaceBackup,
): backup is Extract<AnyWorkspaceBackup, { schemaVersion: 1 }> {
  return backup.schemaVersion === 1
}

export const CREATOR_INTEL_BACKUP_UNSUPPORTED =
  'JSON backup v2 cannot restore Creator Intelligence tables or tokens'

export function assertPlannerOnlyBackup(input: unknown): void {
  if (backupPayloadHasCreatorIntel(input)) {
    throw new Error(CREATOR_INTEL_BACKUP_UNSUPPORTED)
  }
}
