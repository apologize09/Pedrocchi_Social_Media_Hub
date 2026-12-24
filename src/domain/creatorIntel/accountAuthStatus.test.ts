import { describe, expect, it } from 'vitest'

import {
  resolveConnectionAuthStatus,
  resolveCreatorAccountAuthStatus,
} from './accountAuthStatus'

const now = Date.parse('2026-12-23T09:00:00.000Z')

describe('creator account authorization status', () => {
  it('marks an active connection as authorized until the access token expires', () => {
    expect(
      resolveConnectionAuthStatus(
        { status: 'active', expiresAt: '2026-12-23T10:00:00.000Z' },
        now,
      ),
    ).toBe('authorized')
    expect(
      resolveConnectionAuthStatus(
        { status: 'active', expiresAt: '2026-12-23T08:48:36.802Z' },
        now,
      ),
    ).toBe('expired')
  })

  it('maps revoked, expired, and missing connections', () => {
    expect(resolveConnectionAuthStatus({ status: 'revoked', expiresAt: null }, now)).toBe(
      'revoked',
    )
    expect(resolveConnectionAuthStatus({ status: 'expired', expiresAt: null }, now)).toBe(
      'expired',
    )
    expect(resolveCreatorAccountAuthStatus({ connectionId: null }, [], now)).toBe(
      'unauthorized',
    )
    expect(
      resolveCreatorAccountAuthStatus(
        { connectionId: 'conn-1' },
        [{ id: 'conn-1', status: 'active', expiresAt: null }],
        now,
      ),
    ).toBe('authorized')
  })
})
