import { describe, expect, it } from 'vitest'
import { buildReminderIcs, isReminderTime } from './reminder'

const base = { startDate: '2026-12-07', title: 'Practise, today; now', url: 'https://example.test/', stamp: '2026-12-07T10:00:00.000Z' }

describe('buildReminderIcs', () => {
  it('ซ้ำทุกวันตามเวลาที่เลือก และ escape ข้อความ', () => {
    const ics = buildReminderIcs({ ...base, time: '07:30' })
    expect(ics).toContain('DTSTART:20261207T073000')
    expect(ics).toContain('RRULE:FREQ=DAILY')
    expect(ics).toContain('DTSTAMP:20261207T100000Z')
    expect(ics).toContain(String.raw`SUMMARY:Practise\, today\; now`)
    expect(ics.split('\r\n')[0]).toBe('BEGIN:VCALENDAR')
  })

  it('เวลาผิดรูปใช้ 20:00', () => {
    expect(isReminderTime('24:00')).toBe(false)
    expect(buildReminderIcs({ ...base, time: '' })).toContain('DTSTART:20261207T200000')
  })
})
