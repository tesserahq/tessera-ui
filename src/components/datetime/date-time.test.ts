import { describe, expect, it } from 'vitest'
import { formatDateTime, getRelativeTime } from './date-time'

const FORMAT = 'yyyy-MM-dd HH:mm:ss'
const utc = (date: string | Date) => formatDateTime(date, FORMAT, 'UTC')

describe('formatDateTime', () => {
  it.each([
    ['Z', '2026-12-26T10:56:56Z'],
    ['a zero offset', '2026-12-26T10:56:56+00:00'],
    ['microseconds and an offset', '2026-12-26T10:56:56.768745+00:00'],
    ['a negative offset', '2026-12-26T07:56:56-03:00'],
    ['a positive offset with minutes', '2026-12-26T16:26:56+05:30'],
    ['an offset without a colon', '2026-12-26T07:56:56-0300'],
    ['an offset with hours only', '2026-12-26 10:56:56+00'],
    ['no timezone, read as UTC', '2026-12-26T10:56:56.768939'],
    ['surrounding spaces', ' 2026-12-26T10:56:56+00:00 '],
  ])('parses a string with %s', (_, date) => {
    expect(utc(date)).toBe('2026-12-26 10:56:56')
  })

  it('reads a date-only string as midnight UTC', () => {
    expect(utc('2026-12-26')).toBe('2026-12-26 00:00:00')
  })

  it('accepts a Date', () => {
    expect(utc(new Date('2026-12-26T10:56:56Z'))).toBe('2026-12-26 10:56:56')
  })
})

describe('getRelativeTime', () => {
  it('accepts a Date', () => {
    expect(getRelativeTime(new Date())).toBe('less than a minute ago')
  })
})
