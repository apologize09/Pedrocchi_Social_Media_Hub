import { describe, expect, it } from 'vitest'

import { assertOfficialApiUrl } from './officialFetch.ts'

describe('official API fetch allow-list', () => {
  it('accepts official https API hosts and rejects user or local URLs', () => {
    expect(assertOfficialApiUrl('https://www.googleapis.com/youtube/v3/channels').hostname).toBe(
      'www.googleapis.com',
    )
    expect(() => assertOfficialApiUrl('https://www.youtube.com/@demo')).toThrow(/allow-listed/)
    expect(() => assertOfficialApiUrl('http://www.googleapis.com/youtube/v3/channels')).toThrow(/https/)
    expect(() => assertOfficialApiUrl('https://127.0.0.1/latest')).toThrow(/allow-listed/)
  })
})
