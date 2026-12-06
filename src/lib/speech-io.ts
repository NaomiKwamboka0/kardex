// The phone's microphone and speaker for the Talk screen.
// `hear()` listens until the nurse stops talking and gives back what she said.
// `say()` reads text aloud and finishes when the voice finishes, so KARDEX never listens to its own voice.
// Both are the browser's own speech tools: nothing to install, no API key.
import { RecognitionCtor, type Recognition } from "@/hooks/use-speech"

const synth = typeof window !== "undefined" && "speechSynthesis" in window ? window.speechSynthesis : undefined

export const canHear = Boolean(RecognitionCtor)
export const canSpeak = Boolean(synth)

const norm = (l: string) => l.toLowerCase().replace("_", "-")

/** A voice for the language: an exact match first (sw-KE), then the same language (en-GB for en-KE). */
function pickVoice(lang: string): SpeechSynthesisVoice | undefined {
  const all = synth?.getVoices() ?? []
  return all.find((v) => norm(v.lang) === norm(lang)) ?? all.find((v) => norm(v.lang).split("-")[0] === norm(lang).split("-")[0])
}

/** Chrome stops a long utterance part-way, so read a sentence or two at a time. */
function pieces(text: string): string[] {
  const out: string[] = []
  let cur = ""
  for (const s of text.replace(/\s+/g, " ").trim().split(/(?<=[.!?])\s+/)) {
    if (cur && cur.length + s.length > 180) { out.push(cur); cur = s } else cur = cur ? `${cur} ${s}` : s
  }
  if (cur) out.push(cur)
  return out
}

let epoch = 0
const pending = new Set<() => void>()

/** Read text aloud. Resolves when the voice has finished, or at once if `stopSpeaking()` is called. */
export function say(text: string, lang: string): Promise<void> {
  if (!synth || !text.trim()) return Promise.resolve()
  const mine = epoch
  return (async () => {
    for (const part of pieces(text)) {
      if (epoch !== mine) return
      await new Promise<void>((resolve) => {
        const u = new SpeechSynthesisUtterance(part)
        u.lang = lang
        u.rate = 0.95
        const v = pickVoice(lang)
        if (v) u.voice = v
        let timer = 0
        const end = () => { clearTimeout(timer); pending.delete(end); resolve() }
        pending.add(end)
        u.onend = end
        u.onerror = end
        // some phones never fire onend: don't wait for ever
        timer = window.setTimeout(end, 4000 + part.length * 90)
        synth.speak(u)
      })
    }
  })()
}

export function stopSpeaking() {
  epoch++
  synth?.cancel()
  for (const end of [...pending]) end()
}

let current: (() => void) | null = null

/** End the current listen early. `hear()` then gives back what it has so far. */
export const stopListening = () => current?.()

export class MicError extends Error {
  code: "blocked" | "no-mic" | "network" | "other"
  constructor(code: MicError["code"]) { super(code); this.code = code }
}

/**
 * Listen to one thing the nurse says. Ends after `silenceMs` of quiet once she has started, or after `waitMs`
 * if she never starts (then gives ""). `onText` shows the words as they are heard.
 * Throws MicError when the microphone is blocked or the speech service can't be reached.
 */
export function hear(o: { lang: string; silenceMs?: number; waitMs?: number; onText?: (t: string) => void }): Promise<string> {
  const Rec = RecognitionCtor
  if (!Rec) return Promise.resolve("")
  stopListening()
  return new Promise((resolve, reject) => {
    const r: Recognition = new Rec()
    r.lang = o.lang
    r.continuous = true
    r.interimResults = true
    let text = ""
    let quiet = 0
    let first = 0
    let over = false
    const end = (err?: MicError) => {
      if (over) return
      over = true
      clearTimeout(quiet)
      clearTimeout(first)
      if (current === end0) current = null
      try { r.stop() } catch { /* already stopped */ }
      if (err) reject(err); else resolve(text.trim())
    }
    const end0 = () => end()
    current = end0
    first = window.setTimeout(end0, o.waitMs ?? 8000)
    r.onresult = (e) => {
      clearTimeout(first)
      let interim = ""
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i]
        if (res.isFinal) text += " " + res[0].transcript
        else interim += " " + res[0].transcript
      }
      o.onText?.((text + interim).trim())
      clearTimeout(quiet)
      quiet = window.setTimeout(end0, o.silenceMs ?? 2000)
    }
    r.onerror = (e) => {
      if (e.error === "not-allowed" || e.error === "service-not-allowed") end(new MicError("blocked"))
      else if (e.error === "audio-capture") end(new MicError("no-mic"))
      else if (e.error === "network") end(new MicError("network"))
      else end0()
    }
    r.onend = end0
    try { r.start() } catch { end(new MicError("other")) }
  })
}
