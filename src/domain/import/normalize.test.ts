import { describe, expect, it } from 'vitest'

import {
  normalizeContentType,
  normalizeDate,
  normalizeNumber,
  normalizePlatform,
} from '@/domain/import/normalize'

describe('import normalize helpers', () => {
  it('maps platform aliases and rejects unknowns', () => {
    expect(normalizePlatform('IG')).toBe('instagram')
    expect(normalizePlatform('myspace')).toBeNull()
  })

  it('maps unknown content types to other with warning', () => {
    const result = normalizeContentType('carousel-xyz')
    expect(result?.value).toBe('other')
    expect(result?.warning).toMatch(/mapped to other/i)
  })

  it('parses fallback dates and invalid dates', () => {
    const ok = normalizeDate('2026/11/10 12:30')
    expect(ok && 'value' in ok).toBe(true)
    if (ok && 'value' in ok) {
      expect(ok.value).toBe('2026-11-10T12:30:00.000Z')
      expect(ok.warning).toMatch(/fallback/i)
    }

    const bad = normalizeDate('not-a-date')
    expect(bad && 'error' in bad).toBe(true)
  })

  it('parses date-only values in the workspace timezone', () => {
    expect(normalizeDate('2026-12-21', 'UTC')).toEqual({
      value: '2026-12-21T00:00:00.000Z',
    })
    expect(normalizeDate('2026-12-21', 'Asia/Shanghai')).toEqual({
      value: '2026-12-20T16:00:00.000Z',
    })
    expect(normalizeDate('2026-12-21T08:00:00.000Z', 'Asia/Shanghai')).toEqual({
      value: '2026-12-21T08:00:00.000Z',
    })
    expect(normalizeDate('2026-12-21T09:30', 'Asia/Shanghai')).toEqual({
      value: '2026-12-21T01:30:00.000Z',
    })
  })

  it('keeps empty numeric cells as null and rejects negatives', () => {
    expect(normalizeNumber('')).toEqual({ value: null })
    expect(normalizeNumber('1,200')).toEqual({ value: 1200 })
    expect(normalizeNumber('-1')).toMatchObject({ error: expect.stringMatching(/Invalid/i) })
  })
})
