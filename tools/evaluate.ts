/** Measures the classifier, owners and deadlines on sentences the training never saw, and on whole meetings. */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { byRules, Classifier, KINDS, type Kind, type Model } from '../src/engine/classify'
import { read } from '../src/engine/items'
import model from '../src/model.json'
import { label, people, rows } from './rows'

const classifier = new Classifier(model as Model), MEETING = '2026-12-16'
/** What each deadline phrase means for a meeting on Wednesday 16 December 2026, written by hand. */
const DATES: Record<string, string> = { 'hôm nay': '2026-12-16', 'chiều nay': '2026-12-16', 'trước 5 giờ chiều nay': '2026-12-16', 'ngày mai': '2026-12-17', 'sáng mai': '2026-12-17', 'trước trưa mai': '2026-12-17', 'ngày kia': '2026-12-18', 'thứ Sáu': '2026-12-18', 'trước thứ Tư': '2026-12-23', 'sáng thứ Hai': '2026-12-21', 'cuối tuần này': '2026-12-18', 'thứ Ba tuần sau': '2026-12-22', 'đầu tuần sau': '2026-12-21', 'trong tuần này': '2026-12-18', 'cuối tháng': '2026-12-31', 'ngày 25 tháng 12': '2026-12-25', 'trước ngày 5/1': '2027-01-05', 'trong 3 ngày nữa': '2026-12-19', 'tuần sau': '2026-12-25', '15/1': '2027-01-15' }
const percent = (n: number, all: number) => `${((100 * n) / all).toFixed(1)}%`
const isTask = (k: Kind) => k === 'assign' || k === 'commit'

function table(want: Kind[], got: Record<string, Kind[]>): string {
  const f1 = (g: Kind[], k: (x: Kind) => boolean) => { const hit = g.filter((x, i) => k(x) && k(want[i]!)).length, said = g.filter(k).length, real = want.filter(k).length; return { f: hit ? (2 * hit) / (said + real) : 0, hit, said, real } }
  const lines = Object.entries(got).map(([name, g]) => {
    const t = f1(g, isTask)
    return `| ${name} | ${percent(g.filter((x, i) => x === want[i]).length, want.length)} | ${t.hit} of ${t.real} | ${t.said - t.hit} | ${(['decision', 'question'] as const).map((k) => { const r = f1(g, (x) => x === k); return `${r.hit} of ${r.real}, ${r.said - r.hit} false` }).join(' | ')} |`
  })
  return `| | Right kind | Tasks found | False tasks | Decisions found | Questions found |\n| --- | ---: | ---: | ---: | ---: | ---: |\n${lines.join('\n')}`
}

const test = rows('test'), names = people(test), want = test.map(label)
const got = test.map((r) => classifier.kind(r.text, names).kind)
const tasks = test.filter((r) => isTask(label(r)))
let found = 0, owner = 0, due = 0, all = 0
const wrong: string[] = []
for (const r of tasks) {
  const item = read({ speaker: r.speaker, text: r.text }, names, MEETING, classifier)
  if (item?.kind !== 'task') continue
  found++
  const o = item.owner === r.owner, d = (item.due?.date ?? '') === (r.deadline ? DATES[r.deadline]! : '')
  owner += +o; due += +d; all += +(o && d)
  if (!o || !d) wrong.push(`- ${r.speaker}: ${r.text} Wanted ${r.owner}, ${r.deadline || 'no deadline'}; got ${item.owner ?? 'nobody'}, ${item.due?.date ?? 'no deadline'}.`)
}
const confusion = KINDS.map((k) => `| ${k} | ${KINDS.map((g) => want.filter((w, i) => w === k && got[i] === g).length).join(' | ')} |`).join('\n')

let report = `# Results

## Single sentences

${test.length} sentences written by Gemma 2 9B. The training sentences came from a different model (Qwen 2.5 7B) and use other people, tasks and topics.

${table(want, { 'Keyword rules': test.map((r) => byRules(r.text)), 'MeetingFlow': got })}

Of the ${found} tasks found, the owner is right for ${owner} (${percent(owner, found)}), the date for ${due} (${percent(due, found)}) and both for ${all} (${percent(all, found)}).

Rows are the true kind, columns the kind given:

| | ${KINDS.join(' | ')} |
| --- | ${KINDS.map(() => '---:').join(' | ')} |
${confusion}
`
if (existsSync(new URL('../data/meetings-test.jsonl', import.meta.url))) {
  const list = readFileSync(new URL('../data/meetings-test.jsonl', import.meta.url), 'utf8').trim().split('\n').map((l) => JSON.parse(l) as { meeting: number; speaker: string; text: string; kind: Kind; owner?: string })
  const who = (m: number) => [...new Set(list.filter((x) => x.meeting === m).map((x) => x.speaker))]
  const g = list.map((x) => classifier.kind(x.text, who(x.meeting)).kind), want = list.map((x) => x.kind)
  report += `
## Whole meetings

${new Set(list.map((x) => x.meeting)).size} meetings with ${list.length} sentences, also written by Gemma 2 9B, with greetings, replies and side remarks. Eight other meetings were used during development and are not counted here.

${table(want, { 'Keyword rules': list.map((x) => byRules(x.text)), 'MeetingFlow': g })}

Sentences given the wrong kind:

${list.flatMap((x, i) => (g[i] === x.kind ? [] : [`- ${x.speaker}: ${x.text} (${x.kind}, given ${g[i]})`])).join('\n')}
`
}
report += `\n## Wrong owner or date on single sentences\n\n${wrong.join('\n') || 'None.'}\n\n## Single sentences given the wrong kind\n\n${test.flatMap((r, i) => (got[i] === want[i] ? [] : [`- ${r.text} (${want[i]}, given ${got[i]})`])).join('\n')}\n`
console.log(report)
if (process.argv.includes('--save')) writeFileSync(new URL('../reports/benchmark.md', import.meta.url), report)
