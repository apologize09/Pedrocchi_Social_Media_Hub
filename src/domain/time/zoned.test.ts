import { describe, expect, it } from 'vitest'

import {
  datetimeLocalToIso,
  endOfZonedDay,
  formatZoned,
  isoToDatetimeLocal,
  parseDateOnlyInZone,
  startOfZonedDay,
  startOfZonedWeek,
  zonedDayKey,
} from '@/domain/time/zoned'

describe('zoned calendar helpers', () => {
  it('keeps date-only midnights on the workspace calendar day', () => {
    expect(parseDateOnlyInZone('2026-12-21', 'UTC')?.toISOString()).toBe(
      '2026-12-21T00:00:00.000Z',
    )
    expect(parseDateOnlyInZone('2026-12-21', 'Asia/Shanghai')?.toISOString()).toBe(
      '2026-12-20T16:00:00.000Z',
    )
    expect(zonedDayKey('2026-12-20T16:00:00.000Z', 'Asia/Shanghai')).toBe('2026-12-21')
    expect(zonedDayKey('2026-12-20T16:00:00.000Z', 'UTC')).toBe('2026-12-20')
  })

  it('uses workspace day boundaries instead of the runtime timezone', () => {
    const reference = new Date('2026-12-21T16:30:00.000Z')
    expect(startOfZonedDay(reference, 'UTC').toISOString()).toBe('2026-12-21T00:00:00.000Z')
    expect(endOfZonedDay(reference, 'UTC').toISOString()).toBe('2026-12-21T23:59:59.999Z')
    expect(startOfZonedDay(reference, 'Asia/Shanghai').toISOString()).toBe(
      '2026-12-21T16:00:00.000Z',
    )
    expect(endOfZonedDay(reference, 'Asia/Shanghai').toISOString()).toBe(
      '2026-12-22T15:59:59.999Z',
    )
  })

  it('starts weeks on the workspace weekday', () => {
    const shanghaiTuesday = new Date('2026-12-21T16:30:00.000Z')
    expect(startOfZonedWeek(shanghaiTuesday, 'Asia/Shanghai', 1).toISOString()).toBe(
      '2026-12-20T16:00:00.000Z',
    )
    expect(startOfZonedWeek(shanghaiTuesday, 'UTC', 1).toISOString()).toBe(
      '2026-12-21T00:00:00.000Z',
    )
  })

  it('round-trips datetime-local values in the workspace timezone', () => {
    const iso = datetimeLocalToIso('2026-12-21T09:30', 'Asia/Shanghai')
    expect(iso).toBe('2026-12-21T01:30:00.000Z')
    expect(isoToDatetimeLocal(iso, 'Asia/Shanghai')).toBe('2026-12-21T09:30')
    expect(formatZoned(iso, 'Asia/Shanghai', 'yyyy-MM-dd')).toBe('2026-12-21')
  })

  it('respects daylight-saving offsets', () => {
    expect(parseDateOnlyInZone('2026-01-15', 'America/New_York')?.toISOString()).toBe(
      '2026-01-15T05:00:00.000Z',
    )
    expect(parseDateOnlyInZone('2026-07-15', 'America/New_York')?.toISOString()).toBe(
      '2026-07-15T04:00:00.000Z',
    )
  })
})
