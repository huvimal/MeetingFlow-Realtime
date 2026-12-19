/** Live Vietnamese speech to text with the recogniser built into Chrome and Edge. */
interface Recognition { lang: string; continuous: boolean; interimResults: boolean; start(): void; stop(): void; abort(): void; onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null; onerror: ((e: { error: string }) => void) | null; onend: (() => void) | null }
type Maker = new () => Recognition
const maker = () => (window as unknown as { SpeechRecognition?: Maker; webkitSpeechRecognition?: Maker }).SpeechRecognition ?? (window as unknown as { webkitSpeechRecognition?: Maker }).webkitSpeechRecognition

export const canListen = () => !!maker()

export function listen(on: { text: (final: string) => void; interim: (text: string) => void; stop: (problem: 'micDenied' | 'micFailed' | null) => void }): () => void {
  const r = new (maker()!)()
  let wanted = true, problem: 'micDenied' | 'micFailed' | null = null
  r.lang = 'vi-VN'; r.continuous = true; r.interimResults = true
  r.onresult = (e) => {
    let interim = ''
    for (let i = e.resultIndex; i < e.results.length; i++) { const part = e.results[i]!; if (part.isFinal) on.text(part[0]!.transcript); else interim += part[0]!.transcript }
    on.interim(interim)
  }
  r.onerror = (e) => {
    if (e.error === 'not-allowed' || e.error === 'service-not-allowed' || e.error === 'audio-capture') { problem = 'micDenied'; wanted = false }
    else if (e.error !== 'no-speech' && e.error !== 'aborted') { problem = 'micFailed'; wanted = false }
  }
  // Browsers end a session after a silence. Start again until the person stops it.
  r.onend = () => { on.interim(''); if (wanted) r.start(); else on.stop(problem) }
  r.start()
  return () => { wanted = false; r.stop() }
}
