export interface Sentence { speaker: string; text: string }

const TIME = String.raw`(?:\[?\(?\d{1,2}:\d{2}(?::\d{2})?(?:[.,]\d+)?\)?\]?\s*[-–]?\s*)?`
const SPOKEN = new RegExp(String.raw`^${TIME}([\p{Lu}][\p{L}\p{N}.]*(?:\s+[\p{L}\p{N}.()]+){0,4})\s*(?:\[?\(?\d{1,2}:\d{2}(?::\d{2})?\)?\]?)?\s*:(?:\s+(.*))?$`, 'u')
const CUE = /^\s*(?:\d+|WEBVTT.*|NOTE.*|(?:\d{1,2}:)?\d{1,2}:\d{2}[.,]\d{3}\s+-->.*)\s*$/

export const sentences = (text: string) => (text.normalize('NFC').replace(/\s+/g, ' ').trim().match(/(?:[^.!?…]|[.](?=[\p{L}\p{N}]))+[.!?…]*/gu) ?? []).map((s) => s.trim()).filter((s) => /\p{L}/u.test(s))

/** Reads "Lan: ...", "[09:05] Lan: ..." and subtitle files (.vtt, .srt). Lines without a name belong to the last speaker. */
export function parseTranscript(text: string): Sentence[] {
  const blocks: { speaker: string; text: string }[] = []
  for (const raw of text.normalize('NFC').split(/\r?\n/)) {
    if (!raw.trim() || CUE.test(raw)) continue
    const line = raw.trim().replace(/^<v\s+([^>]+)>/, '$1: ').replace(/<\/?(?:v|c|i|b|u|lang|ruby|rt)(?:[ .][^>]*)?>/gi, ''), m = SPOKEN.exec(line), last = blocks.at(-1)
    if (m) blocks.push({ speaker: m[1]!, text: m[2] ?? '' })
    else if (last) last.text += ` ${line}`
    else blocks.push({ speaker: '', text: line })
  }
  return blocks.flatMap((b) => sentences(b.text).map((s) => ({ speaker: b.speaker, text: s })))
}
