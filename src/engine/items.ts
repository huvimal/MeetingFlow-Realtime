import { addressee, Classifier, type Kind } from './classify'
import { findDeadline, type Deadline } from './deadline'
import type { Sentence } from './transcript'

export interface Item { kind: 'task' | 'decision' | 'question'; text: string; owner: string | null; due: Deadline | null; /** The model's own probability. Low values are shown as unsure. */ sure: number }

const upper = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
/** Shortens a sentence to the work itself: no greeting, no deadline, no closing particles. */
export function title(text: string, due: Deadline | null, owner: string | null): string {
  let out = due ? `${text.slice(0, due.start)}${text.slice(due.end)}` : text
  const call = owner?.split(/\s+/).at(-1)
  if (call) out = out.replace(new RegExp(`^(?:(?:dạ|vâng|ok|được rồi),?\\s+)?(?:(?:nhờ|phiền|giao(?:\\s+cho)?)\\s+)?(?:(?:anh|chị|em|bạn)\\s+)?${call.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:\\s+(?:ơi|à))?\\s*,?\\s+`, 'iu'), '')
  out = out
    .replace(/^(?:(?:dạ|vâng|ok|okay|được rồi|thế thì|vậy thì|vậy)(?=[\s,]),?\s*)+/iu, '')
    .replace(/^(?:để\s+(?:em|mình|tôi|anh|chị)\s+(?:(?:sẽ|xin nhận|nhận|xin|lo)\s+)?|(?:em|mình|tôi|anh|chị)\s+(?:sẽ|xin nhận|nhận|xin|lo)\s+)(?:việc\s+)?/iu, '')
    .replace(/^(?:(?:em|anh|chị|bạn)\s+)?(?:nhớ|hãy|giúp|phụ trách(?:\s+việc)?|lo(?:\s+việc)?|nhận(?:\s+việc)?)\s+(?:(?:anh|chị|em|mình|tôi)\s+)?/iu, '')
    .replace(/(?:[\s,]+(?:nhé|nha|nhá|ạ|nghen|giúp\s+(?:anh|chị|em|mình)|với))+(?=\s*[.!?…]*$)/iu, '')
    .replace(/\s+([,.!?])/g, '$1').replace(/[,\s]*([.!?…]*)$/u, '').replace(/,\s*,/g, ',').replace(/\s+/g, ' ').trim()
  return upper(out.length >= 6 ? out : text.trim())
}

/** Reads one sentence of a meeting. Returns nothing when it holds no task, decision or open question. */
export function read(s: Sentence, people: string[], meeting: string, model: Classifier): Item | null {
  const { kind, sure } = model.kind(s.text, people)
  return make(kind, s, people, meeting, sure)
}

export function make(kind: Kind, s: Sentence, people: string[], meeting: string, sure = 1): Item | null {
  if (kind === 'other') return null
  if (kind === 'decision' || kind === 'question') return { kind, text: s.text, owner: null, due: null, sure }
  const due = findDeadline(s.text, meeting)
  const owner = (kind === 'assign' ? addressee(s.text, s.speaker, people) : s.speaker) || null
  return { kind: 'task', text: title(s.text, due, owner), owner, due, sure }
}
