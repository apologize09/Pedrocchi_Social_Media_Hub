export const CREATOR_ACCOUNT_AUTH_STATUSES = [
  'authorized',
  'expired',
  'revoked',
  'unauthorized',
  'pending',
] as const

export type CreatorAccountAuthStatus = (typeof CREATOR_ACCOUNT_AUTH_STATUSES)[number]

export interface CreatorAccountAuthConnection {
  id: string
  status: string
  expiresAt: string | null
}

export function resolveConnectionAuthStatus(
  connection:
    Pick<CreatorAccountAuthConnection, 'status' | 'expiresAt'> | null | undefined,
  now = Date.now(),
): CreatorAccountAuthStatus {
  if (!connection) return 'unauthorized'
  if (connection.status === 'revoked') return 'revoked'
  if (connection.status === 'expired') return 'expired'
  if (connection.status === 'pending') return 'pending'
  if (connection.status === 'active') {
    if (connection.expiresAt) {
      const expiresAt = Date.parse(connection.expiresAt)
      if (Number.isFinite(expiresAt) && expiresAt <= now) return 'expired'
    }
    return 'authorized'
  }
  return 'unauthorized'
}

export function resolveCreatorAccountAuthStatus(
  account: { connectionId: string | null },
  connections: CreatorAccountAuthConnection[],
  now = Date.now(),
): CreatorAccountAuthStatus {
  if (!account.connectionId) return 'unauthorized'
  const connection = connections.find((item) => item.id === account.connectionId)
  return resolveConnectionAuthStatus(connection, now)
}
