import { findDeadline } from './deadline'

export const KINDS = ['assign', 'commit', 'decision', 'question', 'other'] as const
export type Kind = (typeof KINDS)[number]
/** Logistic regression on word and word-pair features. One row of weights for each feature, in the order of KINDS. */
export interface Model { bias: number[]; idf: number[]; weights: number[][]; features: string[] }

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
export const nameAt = (name: string) => new RegExp(`(?<![\\p{L}\\p{N}])${escape(name)}(?![\\p{L}\\p{N}])`, 'giu')
/** Last word of a full name, which is what people call each other by in Vietnam. */
export const given = (name: string) => name.replace(/\s*\(.*\)/, '').trim().split(/\s+/).at(-1) ?? ''

/** Who the speaker is talking to. Uses the people in the meeting, then names after a form of address. */
export function addressee(text: string, speaker: string, people: string[]): string | null {
  const own = given(speaker).toLowerCase(), found: { name: string; at: number; score: number }[] = []
  for (const person of people) {
    const call = given(person)
    if (!call || call.toLowerCase() === own) continue
    for (const m of text.matchAll(nameAt(call))) {
      if (!/^\p{Lu}/u.test(m[0])) continue
      const before = text.slice(0, m.index), after = text.slice(m.index + m[0].length)
      const called = /^\s*(?:ơi|à|nhé|nha)|^\s*,/u.test(after) || /(?:nhờ|giao(?:\s+cho)?|phiền|cho)\s+(?:(?:anh|chị|em|bạn|cô|chú)\s+)?$/iu.test(before)
      const doing = /^\s+(?:giúp|phụ trách|làm|lo|nhớ|phải|cần|sẽ|hãy|chịu|gửi|kiểm|chuẩn|liên|soạn|viết)/u.test(after)
      found.push({ name: person, at: m.index, score: (called ? 2 : 0) + (doing ? 2 : 0) + (before.trim() === '' ? 1 : 0) })
    }
  }
  found.sort((a, b) => b.score - a.score || a.at - b.at)
  if (found[0]) return found[0].name
  const called = /(?:nhờ|giao(?:\s+cho)?|phiền)\s+(?:(?:anh|chị|em|bạn|cô|chú)\s+)?(\p{Lu}\p{Ll}*)|^(?:(?:anh|chị|em|bạn)\s+)?(\p{Lu}\p{Ll}*)\s+ơi/iu.exec(text)
  const name = called?.[1] ?? called?.[2]
  return name && /^\p{Lu}/u.test(name) && !/^(?:anh|chị|em|bạn|cả|mọi|các)$/iu.test(name) ? name : null
}

const PRONOUN = '(?:em|mình|tôi|tớ|anh|chị)'
/** Patterns that carry over to any topic. The model learns how much each one counts. */
const SIGNS: [string, RegExp][] = [
  ['#hello', /^(?:(?:ừ|dạ|vâng|ok)[, ]+)?(?:khỏe, )?(?:xin )?(?:chào|hẹn gặp|tạm biệt|cảm ơn|cám ơn)(?!\p{L})/iu],
  ['#agree', /^(?:(?:ừ|ờ|dạ|vâng|ok|được|rồi|đúng|em|mình|anh|chị|tôi|cũng)[,\s]+)*(?:đồng ý|nhất trí|cũng nghĩ vậy|vâng|ok|được|đúng vậy|đúng rồi)(?:\s(?:ạ|nhé|nha|chị|anh|em|luôn))*[.!]*$/iu],
  ['#will', new RegExp(`(?<!\\p{L})${PRONOUN} (?:sẽ|xin|cũng sẽ|tự)(?!\\p{L})`, 'iu')],
  ['#let me', new RegExp(`(?<!\\p{L})để ${PRONOUN}(?!\\p{L})`, 'iu')],
  ['#maybe', /(?<!\p{L})(?:có lẽ|có thể|nên|thử|cân nhắc|hay là|chắc)(?!\p{L})/iu],
  ['#done', /(?<!\p{L})(?:đã|vừa|xong rồi|hoàn tất|hoàn thành rồi)(?!\p{L})/iu],
  ['#doing', /(?<!\p{L})(?:đang|chưa|vẫn)(?!\p{L})/iu],
  ['#ask someone', /(?<!\p{L})(?:nhờ|giúp|giùm|giao cho|nhớ|phụ trách)(?!\p{L})/iu],
  ['#settled', /(?<!\p{L})(?:chốt|thống nhất|quyết định|nhất trí)(?!\p{L})/iu],
  ['#not settled', /(?<!\p{L})(?:cần|chưa|phải|chờ|đợi|trước khi)(?!\p{L}).{0,25}(?:chốt|thống nhất|quyết định)/iu],
  ['#due', /DDUE/], ['#name first', /^(?:(?:anh|chị|em|bạn|vậy|nhờ|còn)\s)*NNAME/i], ['#?', /\?/], ['#who', /(?:^|\s)ai(?!\p{L})/iu],
]

/** Words of a sentence, with names and dates replaced by marks so that the model learns wording, not people. */
export function features(text: string, people: string[]): string[] {
  let masked = text.normalize('NFC')
  const due = findDeadline(masked, '2026-01-07')
  if (due) masked = `${masked.slice(0, due.start)} DDUE ${masked.slice(due.end)}`
  for (const person of people) { const call = given(person); if (call) masked = masked.replace(nameAt(call), (m) => (/^\p{Lu}/u.test(m) ? 'NNAME' : m)) }
  masked = masked.replace(/(?<=(?:anh|chị|bạn|em|cô|chú)\s)\p{Lu}\p{Ll}+/gu, 'NNAME').replace(/\d+/g, '0')
  const words = ['<s>', ...(masked.toLowerCase().match(/[\p{L}\p{N}_]+|\?/gu) ?? []), '</s>']
  const signs = [`#rule ${byRules(text)}`, ...SIGNS.filter(([, at]) => at.test(masked)).map(([name]) => name), `#length ${Math.min(5, Math.floor(words.length / 4))}`]
  return [...signs, ...signs.slice(1).map((x) => `${signs[0]} ${x}`), ...words.slice(1, -1), ...words.slice(1).map((w, i) => `${words[i]} ${w}`), ...words.slice(2).map((w, i) => `${words[i]} ${words[i + 1]} ${w}`)]
}

/** Sparse TF-IDF vector of unit length. */
export function vector(list: string[], at: Map<string, number>, idf: number[]): [number, number][] {
  const count = new Map<number, number>()
  for (const f of list) { const i = at.get(f); if (i !== undefined) count.set(i, (count.get(i) ?? 0) + 1) }
  const out = [...count].map(([i, n]): [number, number] => [i, (1 + Math.log(n)) * idf[i]!])
  const size = Math.hypot(...out.map((x) => x[1])) || 1
  return out.map(([i, x]) => [i, x / size])
}

export function softmax(scores: number[]): number[] {
  const most = Math.max(...scores), powers = scores.map((s) => Math.exp(s - most)), sum = powers.reduce((a, b) => a + b, 0)
  return powers.map((p) => p / sum)
}

export class Classifier {
  private at: Map<string, number>
  constructor(private model: Model) { this.at = new Map(model.features.map((f, i) => [f, i])) }
  probabilities(text: string, people: string[]): number[] {
    const scores = [...this.model.bias]
    for (const [i, x] of vector(features(text, people), this.at, this.model.idf)) this.model.weights[i]!.forEach((w, k) => { scores[k]! += w * x })
    return softmax(scores)
  }
  kind(text: string, people: string[]): { kind: Kind; sure: number } {
    const p = this.probabilities(text, people), best = p.indexOf(Math.max(...p))
    return { kind: KINDS[best]!, sure: p[best]! }
  }
}

/** Keyword rules, the usual way to do this without a model. Kept as the baseline to beat. */
export function byRules(text: string): Kind {
  const t = text.toLowerCase()
  if (/\?\s*$|(?:không|chưa|gì|nào|sao|bao giờ|bao nhiêu)\s*(?:ạ|nhỉ|vậy|thế)?[.?]*$/u.test(t)) return 'question'
  if (/(?:chốt|thống nhất|quyết định|đồng ý là)/u.test(t)) return 'decision'
  if (/(?:đã|vừa)\s.*(?:xong|rồi)|(?:có thể|hay là|thử)\s.*(?:xem|cân nhắc)/u.test(t)) return 'other'
  if (/(?:^|\s)(?:em|mình|tôi|anh|chị|để em|để mình)\s+(?:sẽ|xin nhận|nhận)\s/u.test(t)) return 'commit'
  if (/(?:nhờ|giúp|giao cho|phụ trách|nhé|nha|nhớ|\sơi)/u.test(t)) return 'assign'
  return 'other'
}
