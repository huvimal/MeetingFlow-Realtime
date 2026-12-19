/** Finds a deadline in a Vietnamese sentence and turns it into a date. All dates are local and written YYYY-MM-DD. */
export interface Deadline { date: string; time: string | null; start: number; end: number; text: string }

const DAYS: Record<string, number> = { 'chủ nhật': 0, 'thứ hai': 1, 'thứ ba': 2, 'thứ tư': 3, 'thứ năm': 4, 'thứ sáu': 5, 'thứ bảy': 6, 'thứ 2': 1, 'thứ 3': 2, 'thứ 4': 3, 'thứ 5': 4, 'thứ 6': 5, 'thứ 7': 6, 't2': 1, 't3': 2, 't4': 3, 't5': 4, 't6': 5, 't7': 6, 'cn': 0 }
const NUMBERS: Record<string, number> = { 'một': 1, 'hai': 2, 'ba': 3, 'bốn': 4, 'năm': 5, 'sáu': 6, 'bảy': 7, 'tám': 8, 'chín': 9, 'mười': 10 }
const L = '(?<![\\p{L}\\p{N}])', R = '(?![\\p{L}\\p{N}])'
const PART = '(?:(?:sáng|trưa|chiều|tối)\\s+)?'
const count = (s: string) => NUMBERS[s.toLowerCase()] ?? Number(s)
const weekday = `(?:${Object.keys(DAYS).sort((a, b) => b.length - a.length).join('|')})`

export const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export const day = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y!, m! - 1, d!) }
const plus = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)
/** Monday of the week that holds the date. */
const monday = (d: Date) => plus(d, -((d.getDay() + 6) % 7))
/** "By the end of the week" means Friday at work. On a Saturday or Sunday it means that day. */
const weekEnd = (d: Date) => { const friday = plus(monday(d), 4); return friday < d ? d : friday }

function dated(today: Date, d: number, m: number, y?: number): Date | null {
  const year = y === undefined ? today.getFullYear() : y < 100 ? 2000 + y : y
  const real = (at: number) => { const made = new Date(at, m - 1, d); return made.getMonth() === m - 1 && made.getDate() === d ? made : null }
  const made = real(year)
  // A day that passed more than a month ago without a year means next year: "15/1" said in December.
  return made && y === undefined && made < plus(today, -31) ? real(year + 1) : made
}

type Rule = [pattern: RegExp, date: (m: RegExpMatchArray, today: Date) => Date | null]
const rule = (source: string, date: Rule[1]): Rule => [new RegExp(`${L}${source}${R}`, 'iu'), date]
const RULES: Rule[] = [
  rule(`${PART}ngày\\s+(\\d{1,2})\\s+tháng\\s+(\\d{1,2})(?:\\s+năm\\s+(\\d{4}))?`, (m, t) => dated(t, +m[1]!, +m[2]!, m[3] ? +m[3] : undefined)),
  rule(`${PART}(?:ngày\\s+)?(\\d{1,2})[/-](\\d{1,2})(?:[/-](\\d{4}|\\d{2}))?(?!\\s+(?:tổng|số|phần|khách|đơn|nhân viên|người))`, (m, t) => dated(t, +m[1]!, +m[2]!, m[3] ? +m[3] : undefined)),
  rule(`${PART}(${weekday})\\s+tuần\\s+(này|sau|tới)`, (m, t) => plus(monday(t), ((DAYS[m[1]!.toLowerCase().replace(/\s+/g, ' ')]! + 6) % 7) + (m[2]!.toLowerCase() === 'này' ? 0 : 7))),
  rule(`đầu\\s+tuần\\s+(?:sau|tới)`, (_, t) => plus(monday(t), 7)),
  rule(`giữa\\s+tuần\\s+(?:sau|tới)`, (_, t) => plus(monday(t), 9)),
  rule(`(?:(?:cuối|trong|hết)\\s+)?tuần\\s+(?:sau|tới)`, (_, t) => plus(monday(t), 11)),
  rule(`(?:(?:cuối|trong|hết)\\s+)tuần(?:\\s+này)?|tuần\\s+này`, (_, t) => weekEnd(t)),
  rule(`(?:trong(?:\\s+vòng)?\\s+)?(\\d{1,2}|${Object.keys(NUMBERS).join('|')})\\s+(ngày|tuần)\\s+(?:nữa|tới)`, (m, t) => plus(t, count(m[1]!) * (m[2]!.toLowerCase() === 'tuần' ? 7 : 1))),
  rule(`(?:trong(?:\\s+vòng)?)\\s+(\\d{1,2}|${Object.keys(NUMBERS).join('|')})\\s+(ngày|tuần)`, (m, t) => plus(t, count(m[1]!) * (m[2]!.toLowerCase() === 'tuần' ? 7 : 1))),
  rule(`(?:cuối|hết|trong)\\s+tháng\\s+(?:sau|tới)`, (_, t) => new Date(t.getFullYear(), t.getMonth() + 2, 0)),
  rule(`(?:cuối|hết|trong)\\s+tháng(?:\\s+này)?`, (_, t) => new Date(t.getFullYear(), t.getMonth() + 1, 0)),
  rule(`(?:(?:sáng|trưa|chiều|tối)\\s+)?(?:ngày\\s+)?(?:mốt|kia)`, (_, t) => plus(t, 2)),
  rule(`(?:sáng|trưa|chiều|tối|đêm|ngày)\\s+mai|mai(?=\\s*(?:$|[.,!?]|là|nhé|nha|nhá|ạ|em|anh|chị|mình|phải|cần))`, (_, t) => plus(t, 1)),
  rule(`(?:sáng|trưa|chiều|tối|đêm|hôm|ngày|trong|hết)\\s+nay|(?:trong|hết)\\s+(?:hôm|ngày)(?:\\s+hôm)?\\s+nay|cuối\\s+(?:ngày|giờ)(?:\\s+(?:hôm\\s+)?nay)?`, (_, t) => t),
  rule(`${PART}(${weekday})`, (m, t) => plus(t, ((DAYS[m[1]!.toLowerCase().replace(/\s+/g, ' ')]! - t.getDay() + 6) % 7) + 1)),
]
const CLOCK = new RegExp(`${L}(\\d{1,2})\\s*(?:giờ|h|:)\\s*(\\d{2}|rưỡi)?(?:\\s+(sáng|trưa|chiều|tối))?`, 'iu')
const LEAD = /(?:(?:chậm\s+nhất(?:\s+là)?|muộn\s+nhất(?:\s+là)?|hạn(?:\s+chót)?(?:\s+là)?|deadline(?:\s+là)?|trước|đến|tới|vào|trong|xong)\s+)+$/iu

function clock(text: string): { time: string; start: number; end: number } | null {
  const m = CLOCK.exec(text)
  if (!m) return null
  let hour = +m[1]!
  const minute = m[2] === undefined ? 0 : /^\d/.test(m[2]) ? +m[2] : 30
  const part = (m[3] ?? /(chiều|tối)\s+(?:nay|mai|thứ|chủ|ngày)/iu.exec(text)?.[1])?.toLowerCase()
  if (hour > 23 || minute > 59) return null
  if (hour < 12 && (part === 'chiều' || part === 'tối')) hour += 12
  return { time: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`, start: m.index, end: m.index + m[0].length }
}

export function findDeadline(text: string, meeting: string): Deadline | null {
  const today = day(meeting)
  let found: { date: Date; start: number; end: number } | null = null
  for (const [pattern, make] of RULES) {
    const m = pattern.exec(text), date = m && make(m, today)
    if (!m || !date) continue
    // "Last Friday" and "this morning's report" look back, not ahead.
    if (date < today || /^\s+(?:tuần\s+)?(?:trước|rồi|vừa\s+rồi|qua)(?!\p{L})/iu.test(text.slice(m.index + m[0].length))) continue
    found = { date, start: m.index, end: m.index + m[0].length }
    break
  }
  const hour = clock(text)
  if (!found && !hour) return null
  let start = Math.min(found?.start ?? Infinity, hour?.start ?? Infinity)
  let end = Math.max(found?.end ?? 0, hour?.end ?? 0)
  // Keep a clock time apart when words stand between it and the day.
  if (found && hour && end - start > found.end - found.start + hour.end - hour.start + 12) { start = found.start; end = found.end }
  const lead = LEAD.exec(text.slice(0, start))
  if (lead) start = lead.index
  return { date: iso(found?.date ?? today), time: hour?.time ?? null, start, end, text: text.slice(start, end) }
}
