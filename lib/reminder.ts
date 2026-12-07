// เตือนฝึกรายวันผ่านปฏิทินของเครื่อง — สร้างไฟล์ .ics แบบซ้ำทุกวัน ไม่ต้องมีเซิร์ฟเวอร์หรือขอสิทธิ์แจ้งเตือน

export const DEFAULT_REMINDER_TIME = '20:00'

export function isReminderTime(v: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(v)
}

// ข้อความใน ics ต้อง escape ตัวคั่นของฟอร์แมต
const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/[,;]/g, (c) => `\\${c}`)

// เวลาไม่มี Z = เวลาท้องถิ่นของเครื่องที่นำเข้า / UID คงที่ = นำเข้าใหม่แล้วแก้ของเดิม ไม่ซ้อน
export function buildReminderIcs(opts: { time: string; startDate: string; title: string; url: string; stamp: string }): string {
  const time = isReminderTime(opts.time) ? opts.time : DEFAULT_REMINDER_TIME
  const start = `${opts.startDate.replace(/-/g, '')}T${time.replace(':', '')}00`
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//riphsa//daily practice//EN',
    'BEGIN:VEVENT',
    'UID:riphsa-daily-practice',
    `DTSTAMP:${opts.stamp.replace(/[-:]/g, '').replace(/\.\d+/, '')}`,
    `DTSTART:${start}`,
    'DURATION:PT15M',
    'RRULE:FREQ=DAILY',
    `SUMMARY:${esc(opts.title)}`,
    `DESCRIPTION:${esc(opts.url)}`,
    `URL:${opts.url}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${esc(opts.title)}`,
    'TRIGGER:PT0M',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].join('\r\n')
}
