import { readFileSync } from 'node:fs'
import type { Kind } from '../src/engine/classify'

export interface Row { kind: string; speaker: string; text: string; owner?: string; deadline?: string }
export const rows = (name: string): Row[] => readFileSync(new URL(`../data/${name}.jsonl`, import.meta.url), 'utf8').trim().split('\n').map((l) => JSON.parse(l) as Row)
/** Reports, ideas and facts all become "other": nothing to write down. */
export const label = (row: Row): Kind => (['past', 'idea', 'info'].includes(row.kind) ? 'other' : (row.kind as Kind))
/** The people of a set, as the app would know them from the transcript. */
export const people = (list: Row[]) => [...new Set(list.flatMap((r) => [r.speaker, r.owner ?? r.speaker]))].filter(Boolean)
/** Short replies written by hand, "kind | sentence" a line: meetings are full of them and the generated sentences are not. */
export const shortRows = (): Row[] => readFileSync(new URL('../data/short.txt', import.meta.url), 'utf8').trim().split('\n').map((l) => { const [kind, text] = l.split(' | '); return { kind: kind!, speaker: '', text: text! } })
