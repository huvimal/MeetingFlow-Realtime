/** Trains the sentence classifier on data/train.jsonl and writes src/model.json. Settings are compared by cross-validation on the training sentences only. */
import { writeFileSync } from 'node:fs'
import { Classifier, features, KINDS, softmax, vector, type Model } from '../src/engine/classify'
import { label, people, rows, shortRows, type Row } from './rows'

type Example = { list: string[]; y: number }
const all = [...rows('train'), ...shortRows()], names = people(all)
const examples: Example[] = all.map((r) => ({ list: features(r.text, names), y: KINDS.indexOf(label(r)) }))

function train(set: Example[], decay: number, least: number, epochs = 300): Model {
  const df = new Map<string, number>()
  for (const { list } of set) for (const f of new Set(list)) df.set(f, (df.get(f) ?? 0) + 1)
  const names = [...df].filter(([, n]) => n >= least).map(([f]) => f).sort(), at = new Map(names.map((f, i) => [f, i])), idf = names.map((f) => Math.log((1 + set.length) / (1 + df.get(f)!)) + 1)
  const x = set.map((e) => vector(e.list, at, idf)), K = KINDS.length, size = names.length * K
  // Full-batch gradient descent with Adam: the same data always gives the same model.
  const w = new Float64Array(size + K), m = new Float64Array(size + K), v = new Float64Array(size + K)
  for (let step = 1; step <= epochs; step++) {
    const g = new Float64Array(size + K)
    set.forEach(({ y }, n) => {
      const p = softmax(Array.from({ length: K }, (_, k) => x[n]!.reduce((s, [i, value]) => s + w[i * K + k]! * value, w[size + k]!)))
      p.forEach((q, k) => { const e = (q - (k === y ? 1 : 0)) / set.length; g[size + k]! += e; for (const [i, value] of x[n]!) g[i * K + k]! += e * value })
    })
    for (let i = 0; i < w.length; i++) {
      const gi = g[i]! + (i < size ? decay * w[i]! : 0)
      m[i] = 0.9 * m[i]! + 0.1 * gi; v[i] = 0.999 * v[i]! + 0.001 * gi * gi
      w[i]! -= (0.1 * (m[i]! / (1 - 0.9 ** step))) / (Math.sqrt(v[i]! / (1 - 0.999 ** step)) + 1e-8)
    }
  }
  const round = (n: number) => Math.round(n * 100) / 100
  return { bias: Array.from(w.slice(size), round), idf: idf.map(round), weights: names.map((_, i) => Array.from(w.slice(i * K, i * K + K), round)), features: names }
}

/** Folds keep sentences about the same task or topic together, so a fold is judged on subjects it has not seen. */
const groups = all.map((r: Row & { task?: string }, i) => r.task ?? `${r.kind}-${i % 25}`), unique = [...new Set(groups)].sort()
const fold = groups.map((g) => unique.indexOf(g) % 5)
let best = { score: 0, decay: 0, least: 0 }
for (const decay of [1e-4, 3e-4, 1e-3]) for (const least of [2, 3]) {
  let right = 0
  const bySure: [number, boolean][] = []
  for (let f = 0; f < 5; f++) {
    const model = new Classifier(train(examples.filter((_, i) => fold[i] !== f), decay, least, 120))
    all.forEach((r, i) => { if (fold[i] === f) { const { kind, sure } = model.kind(r.text, names); const ok = kind === label(r); right += +ok; bySure.push([sure, ok]) } })
  }
  const score = right / all.length, low = bySure.filter(([s]) => s < 0.6)
  console.log(`decay ${decay}, words seen ${least}+ times: ${(100 * score).toFixed(1)}%. Under 0.6 sure: ${low.length}, of which wrong ${low.filter(([, ok]) => !ok).length}; wrong above: ${bySure.filter(([s, ok]) => s >= 0.6 && !ok).length}`)
  if (score > best.score) best = { score, decay, least }
}
const model = train(examples, best.decay, best.least)
writeFileSync(new URL('../src/model.json', import.meta.url), JSON.stringify(model))
console.log(`Wrote src/model.json: ${model.features.length} features, decay ${best.decay}`)
