import { useEffect, useMemo, useRef, useState } from 'react'
import { Classifier, given, KINDS, type Kind, type Model } from './engine/classify'
import { day, iso } from './engine/deadline'
import { make } from './engine/items'
import { parseTranscript, sentences, type Sentence } from './engine/transcript'
import { csv, ics, markdown, type Minutes, type Task } from './export'
import { texts, type Lang, type T } from './i18n'
import model from './model.json'
import sample from './sample.txt?raw'
import { canListen, listen } from './speech'

const classifier = new Classifier(model as Model)
/** Below this probability a sentence is marked as worth checking. Chosen on the training sentences. */
const UNSURE = 0.6

interface Line extends Sentence { /** What was said just before, kept when the task alone does not say what it is about. */ after: string; id: number; kind: Kind; sure: number; task: (Task & { heard: string }) | null; edited: boolean; ok: boolean }
let next = 1
const taskOf = (s: Sentence, kind: Kind, people: string[], date: string): Line['task'] => {
  const item = make(kind, s, people, date)
  return item?.kind === 'task' ? { text: item.text, owner: item.owner ?? '', date: item.due?.date ?? '', time: item.due?.time ?? '', heard: item.due?.text ?? '' } : null
}
const VAGUE = /việc (?:này|đó)|(?:^|\s)(?:làm|đặt|gửi|xem|kiểm tra|cố gắng|xử lý|liên hệ)(?:\s+(?:luôn|ngay|cho|thử))?[\s,.!]*$/iu
const toLines = (list: Sentence[], people: string[], date: string, before = ''): Line[] => list.map((s, i) => {
  const { kind, sure } = classifier.kind(s.text, people)
  const task = taskOf(s, kind, people, date), previous = list[i - 1]?.text ?? before
  return { ...s, id: next++, kind, sure, task, after: task && (VAGUE.test(task.text) || task.text.split(' ').length < 5) ? previous : '', edited: false, ok: false }
})
const speakers = (list: Sentence[]) => [...new Set(list.map((s) => s.speaker).filter(Boolean))]
const firstLang = (): Lang => ((new URLSearchParams(location.search).get('lang') ?? navigator.language).startsWith('en') ? 'en' : 'vi')

export default function App() {
  const [lang, setLang] = useState(firstLang)
  const t = texts[lang]
  const [date, setDate] = useState(() => iso(new Date()))
  const [start] = useState(() => parseTranscript(sample))
  const [title, setTitle] = useState(t.sampleTitle)
  const [people, setPeople] = useState<string[]>(() => speakers(start))
  const [lines, setLines] = useState<Line[]>(() => toLines(start, speakers(start), date))
  const [speaker, setSpeaker] = useState('')
  const [panel, setPanel] = useState<'paste' | null>(null), [draft, setDraft] = useState(''), [typed, setTyped] = useState(''), [newName, setNewName] = useState<string | null>(null)
  const [interim, setInterim] = useState(''), [problem, setProblem] = useState<'micDenied' | 'micFailed' | 'badFile' | null>(null), [live, setLive] = useState(false)
  const stop = useRef<(() => void) | null>(null), file = useRef<HTMLInputElement>(null), list = useRef<HTMLOListElement>(null)
  const now = useRef({ speaker, people, date })
  now.current = { speaker, people, date }

  useEffect(() => { document.documentElement.lang = lang; document.title = `MeetingFlow: ${title || t.unnamed}` }, [lang, title, t])
  useEffect(() => () => stop.current?.(), [])

  const load = (text: string, name: string) => {
    const read = parseTranscript(text), who = speakers(read)
    setPeople(who); setLines(toLines(read, who, date)); setTitle(name); setPanel(null); setDraft(''); setSpeaker('')
  }
  const say = (text: string) => {
    const { speaker, people, date } = now.current
    setLines((old) => [...old, ...toLines(sentences(text).map((s) => ({ speaker, text: s.charAt(0).toUpperCase() + s.slice(1) })), people, date, old.at(-1)?.text)])
    requestAnimationFrame(() => list.current?.lastElementChild?.scrollIntoView({ block: 'nearest' }))
  }
  const changeDate = (value: string) => {
    if (!value) return
    setDate(value)
    setLines((old) => old.map((l) => l.task && !l.edited ? { ...l, task: taskOf(l, l.kind, people, value) } : l))
  }
  const patch = (id: number, change: Partial<Task>) => setLines((old) => old.map((l) => l.id === id && l.task ? { ...l, edited: true, task: { ...l.task, ...change } } : l))
  const setKind = (id: number, kind: Kind) => setLines((old) => old.map((l) => l.id === id ? { ...l, kind, sure: 1, ok: false, task: taskOf(l, kind, people, date) } : l))
  const toggle = () => {
    if (live) { stop.current?.(); return }
    setProblem(null); setLive(true)
    stop.current = listen({ text: say, interim: setInterim, stop: (p) => { setLive(false); setProblem(p); stop.current = null } })
  }
  const open = async (f: File) => {
    try {
      if (!/\.(?:txt|vtt|srt|md)$/i.test(f.name) || f.size > 5e6) throw new Error()
      const text = new TextDecoder('utf-8', { fatal: true }).decode(await f.arrayBuffer())
      if (!parseTranscript(text).length) throw new Error()
      load(text, f.name.replace(/\.[^.]+$/, '')); setProblem(null)
    } catch { setProblem('badFile') }
  }

  const tasks = lines.filter((l) => l.task)
  const minutes: Minutes = { title: title || t.unnamed, date, tasks: tasks.map((l) => l.task!), decisions: lines.filter((l) => l.kind === 'decision').map((l) => l.text), questions: lines.filter((l) => l.kind === 'question').map((l) => l.text) }
  const save = (text: string, type: string, end: string) => {
    const url = URL.createObjectURL(new Blob([text], { type })), a = document.createElement('a')
    a.href = url; a.download = `${(title || 'meeting').replace(/[\\/:*?"<>|]+/g, ' ').trim()}.${end}`; a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  return (
    <div className="app">
      <header>
        <div className="names">
          <input className="title" aria-label={t.name} value={title} placeholder={t.unnamed} onChange={(e) => setTitle(e.target.value)} />
          <input type="date" aria-label={t.date} value={date} onChange={(e) => changeDate(e.target.value)} />
        </div>
        <button className="link" lang={t.switchTo} onClick={() => setLang(t.switchTo)}>{t.switch}</button>
        <div className="start">
          <button className={live ? 'main live' : 'main'} disabled={!canListen()} onClick={toggle}>{live ? t.stop : t.listen}</button>
          <button onClick={() => setPanel(panel ? null : 'paste')}>{t.paste}</button>
          <button onClick={() => file.current!.click()}>{t.file}</button>
          {lines.length ? <button className="link" onClick={() => { setLines([]); setPeople([]); setTitle(''); setSpeaker('') }}>{t.clear}</button> : <button className="link" onClick={() => load(sample, t.sampleTitle)}>{t.sample}</button>}
          <input ref={file} data-testid="file" type="file" hidden accept=".txt,.vtt,.srt,.md" onChange={(e) => { const f = e.target.files![0]; if (f) void open(f); e.target.value = '' }} />
          <p className="note">{canListen() ? t.micNote : t.noMic}</p>
        </div>
        {problem && <p role="alert" className="problem">{t[problem]}</p>}
        {panel === 'paste' && <div className="paste"><label htmlFor="paste">{t.pasteHint}</label><textarea id="paste" rows={7} value={draft} onChange={(e) => setDraft(e.target.value)} /><button className="main" disabled={!/\p{L}/u.test(draft)} onClick={() => load(draft, '')}>{t.use}</button> <button className="link" onClick={() => setPanel(null)}>{t.cancel}</button></div>}
      </header>

      <Rail t={t} date={date} lines={tasks} />

      <main>
        <section className="said" aria-label={t.said}>
          <h2>{t.said}</h2>
          {!lines.length && !interim && <p className="quiet">{t.empty}</p>}
          <ol ref={list} lang="vi">
            {lines.map((l, i) => (
              <li key={l.id} id={`l${l.id}`} className={`line ${l.kind}`}>
                {l.speaker && l.speaker !== lines[i - 1]?.speaker && <b>{l.speaker}</b>}
                <p>{l.text}</p>
                <select aria-label={`${t.change}: ${l.text}`} lang={lang} value={l.kind} onChange={(e) => setKind(l.id, e.target.value as Kind)}>{KINDS.map((k) => <option key={k} value={k}>{t.kinds[k]}</option>)}</select>
              </li>
            ))}
            {interim && <li className="line interim"><p>{interim}</p></li>}
          </ol>
          <div className="now">
            <div className="who" role="group" aria-label={t.who}>
              <span>{t.who}</span>
              {people.map((p) => <button key={p} aria-pressed={speaker === p} onClick={() => setSpeaker(speaker === p ? '' : p)}>{p}</button>)}
              {newName === null ? <button className="link" onClick={() => setNewName('')}>{t.addPerson}</button>
                : <form onSubmit={(e) => { e.preventDefault(); const n = newName.trim(); if (n) { setPeople([...new Set([...people, n])]); setSpeaker(n) } setNewName(null) }}><input autoFocus aria-label={t.personName} placeholder={t.personName} value={newName} onChange={(e) => setNewName(e.target.value)} /><button>{t.add}</button></form>}
            </div>
            <form onSubmit={(e) => { e.preventDefault(); if (typed.trim()) say(typed); setTyped('') }}><input lang="vi" aria-label={t.line} placeholder={t.line} value={typed} onChange={(e) => setTyped(e.target.value)} /><button>{t.send}</button></form>
          </div>
        </section>

        <section className="out">
          <div className="head"><h2>{t.tasks(tasks.length)}</h2><Copy t={t} text={markdown(minutes, t)} /><button className="link" onClick={() => save(csv(minutes, t), 'text/csv', 'csv')}>{t.csv}</button><button className="link" title={t.icsHint} disabled={!tasks.some((l) => l.task!.date)} onClick={() => save(ics(minutes), 'text/calendar', 'ics')}>{t.ics}</button></div>
          {!tasks.length && <p className="quiet">{t.noTasks}</p>}
          <ul className="tasks">{tasks.map((l) => <TaskRow key={l.id} t={t} line={l} people={people} onChange={(c) => patch(l.id, c)} onOk={() => setLines((old) => old.map((x) => x.id === l.id ? { ...x, ok: !x.ok } : x))} onRemove={() => setKind(l.id, 'other')} />)}</ul>
          {(['decision', 'question'] as const).map((kind) => {
            const some = lines.filter((l) => l.kind === kind)
            return some.length > 0 && <div key={kind} className={`notes ${kind}`}><h2>{kind === 'decision' ? t.decisions : t.questions}</h2><ul lang="vi">{some.map((l) => <li key={l.id}>{l.text}{l.sure < UNSURE && <em lang={lang}>{t.unsure}</em>}</li>)}</ul></div>
          })}
          <footer><p>{t.private}</p><a href="https://github.com/huvimal/MeetingFlow-Realtime">{t.code}</a></footer>
        </section>
      </main>
    </div>
  )
}

/** The days after the meeting, with every task under the day it is due. */
function Rail({ t, date, lines }: { t: T; date: string; lines: Line[] }) {
  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => { const d = day(date); d.setDate(d.getDate() + i); return d }), [date])
  const last = iso(days.at(-1)!), weekday = new Intl.DateTimeFormat(t.locale, { weekday: 'long' }), short = new Intl.DateTimeFormat(t.locale, { day: 'numeric', month: 'numeric' })
  const groups = [...days.map((d) => ({ key: iso(d), name: weekday.format(d), sub: short.format(d), has: (x: Task) => x.date === iso(d) })),
    { key: 'later', name: t.later, sub: '', has: (x: Task) => x.date > last }, { key: 'none', name: t.noDate, sub: '', has: (x: Task) => !x.date }]
  return (
    <section className="rail" tabIndex={0} aria-label={t.due}>
      {groups.map((g) => {
        const here = lines.filter((l) => g.has(l.task!)).sort((a, b) => a.task!.time.localeCompare(b.task!.time))
        return (
          <div key={g.key} className={here.length ? 'day' : 'day free'}>
            <p className="label"><b>{g.name}</b> {g.sub}</p>
            {here.map((l) => <a key={l.id} href={`#t${l.id}`} className={l.ok ? 'ticket ok' : 'ticket'}><b>{l.task!.owner ? given(l.task!.owner) : t.nobody}</b>{l.task!.time && <span>{l.task!.time}</span>}{g.key === 'later' && <span>{short.format(day(l.task!.date))}</span>}<span className="what" lang="vi">{l.task!.text}</span></a>)}
          </div>
        )
      })}
    </section>
  )
}

function TaskRow({ t, line, people, onChange, onOk, onRemove }: { t: T; line: Line; people: string[]; onChange: (c: Partial<Task>) => void; onOk: () => void; onRemove: () => void }) {
  const task = line.task!
  return (
    <li id={`t${line.id}`} className={line.ok ? 'task ok' : 'task'}>
      <textarea lang="vi" rows={1} aria-label={t.task} value={task.text} onChange={(e) => onChange({ text: e.target.value.replace(/\n/g, ' ') })} />
      <div className="fields">
        <label>{t.owner}<input list="people" value={task.owner} placeholder={t.nobody} onChange={(e) => onChange({ owner: e.target.value })} /></label>
        <label>{t.due}<input type="date" value={task.date} onChange={(e) => onChange({ date: e.target.value, ...(e.target.value ? {} : { time: '' }) })} /></label>
        {task.date && <input type="time" aria-label={`${t.due} (giờ)`} value={task.time} onChange={(e) => onChange({ time: e.target.value })} />}
      </div>
      {line.after && <p className="heard">{t.after(line.after)}</p>}
      {task.heard && <p className="heard">{t.heard(task.heard)}</p>}
      <div className="actions"><button className="check" aria-pressed={line.ok} onClick={onOk}>{line.ok ? t.approved : t.approve}</button><button className="link" onClick={onRemove}>{t.remove}</button>{!line.ok && (line.sure < UNSURE || !task.owner) && <em>{task.owner ? t.unsure : t.nobody}</em>}</div>
      <datalist id="people">{people.map((p) => <option key={p} value={p} />)}</datalist>
    </li>
  )
}

function Copy({ t, text }: { t: T; text: string }) {
  const [done, setDone] = useState(false)
  useEffect(() => { if (!done) return; const id = setTimeout(() => setDone(false), 2000); return () => clearTimeout(id) }, [done])
  return <button className="main small" onClick={() => void navigator.clipboard.writeText(text).then(() => setDone(true), () => undefined)}>{done ? t.copied : t.copy}</button>
}
