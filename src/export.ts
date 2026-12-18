import type { T } from './i18n'

export interface Task { text: string; owner: string; date: string; time: string }
export interface Minutes { title: string; date: string; tasks: Task[]; decisions: string[]; questions: string[] }

const show = (date: string, time: string) => [date && date.split('-').reverse().join('/'), time].filter(Boolean).join(' ')

export function markdown(m: Minutes, t: T): string {
  const part = (title: string, lines: string[]) => lines.length ? [`## ${title}`, ...lines, ''] : []
  return [`# ${m.title}`, show(m.date, ''), '', ...part(t.tasks(m.tasks.length), m.tasks.map((x) => `- [ ] ${x.text} (${t.md.owner}: ${x.owner || t.md.none}; ${t.md.due}: ${show(x.date, x.time) || t.md.none})`)),
    ...part(t.decisions, m.decisions.map((x) => `- ${x}`)), ...part(t.questions, m.questions.map((x) => `- ${x}`))].join('\n').trim() + '\n'
}

/** Spreadsheets run cells that start with = + - @, so those get a leading apostrophe. */
const cell = (value: string) => `"${(/^[=+\-@\t\r]/.test(value) ? `'${value}` : value).replace(/"/g, '""')}"`
export const csv = (m: Minutes, t: T) => '\ufeff' + [[t.task, t.owner, t.due], ...m.tasks.map((x) => [x.text, x.owner, show(x.date, x.time)])].map((row) => row.map(cell).join(',')).join('\r\n') + '\r\n'

const bytes = new TextEncoder()
/** Calendar lines may hold 75 bytes; longer ones continue on a line that starts with a space. */
function fold(line: string): string {
  let out = '', size = 0
  for (const c of line) { const n = bytes.encode(c).length; if (size + n > 74) { out += '\r\n '; size = 1 } out += c; size += n }
  return out
}
const plain = (s: string) => s.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1')

export function ics(m: Minutes, now = new Date()): string {
  const stamp = now.toISOString().replace(/[-:]|\.\d+/g, '')
  const events = m.tasks.filter((x) => x.date).flatMap((x, i) => {
    const date = x.date.replace(/-/g, ''), next = new Date(`${x.date}T00:00:00Z`)
    next.setUTCDate(next.getUTCDate() + 1)
    const when = x.time ? [`DTSTART:${date}T${x.time.replace(':', '')}00`, 'DURATION:PT30M'] : [`DTSTART;VALUE=DATE:${date}`, `DTEND;VALUE=DATE:${next.toISOString().slice(0, 10).replace(/-/g, '')}`]
    return ['BEGIN:VEVENT', `UID:${stamp}-${i}@meetingflow`, `DTSTAMP:${stamp}`, ...when, `SUMMARY:${plain(x.owner ? `${x.owner}: ${x.text}` : x.text)}`, `DESCRIPTION:${plain(m.title)}`, 'END:VEVENT']
  })
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//MeetingFlow//VI', ...events, 'END:VCALENDAR'].map(fold).join('\r\n') + '\r\n'
}
