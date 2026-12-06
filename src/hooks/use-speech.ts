import { useCallback, useMemo, useRef, useState } from "react"

export type Recognition = {
  lang: string; continuous: boolean; interimResults: boolean
  onresult: (e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void
  onend: () => void; onerror: (e: { error: string }) => void
  start: () => void; stop: () => void
}
const Speech = (globalThis as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition })
export const RecognitionCtor = typeof window === "undefined" ? undefined : Speech.SpeechRecognition ?? Speech.webkitSpeechRecognition

const MESSAGES: Record<string, string> = {
  "not-allowed": "Allow the microphone to speak your notes. Tap the lock next to the web address, then Microphone.",
  "service-not-allowed": "Allow the microphone to speak your notes. Tap the lock next to the web address, then Microphone.",
  "audio-capture": "No microphone found. Check that no other app is using it.",
  "network": "Speaking needs the internet on this phone. Type for now.",
  "no-speech": "Didn't hear anything. Tap and speak again.",
  "language-not-supported": "This phone can't listen in that language. Try English.",
}

/**
 * The phone's own speech-to-text.
 * `listen(key, lang, onText)` fills one answer box with each finished phrase; `interim` holds the words
 * still being heard, so the nurse sees them as she speaks. Tap again or call `stop()` to end.
 * The returned object only changes when its state does, so it is safe in effect dependencies.
 */
export function useSpeech() {
  const [active, setActive] = useState("")
  const [interim, setInterim] = useState("")
  const [error, setError] = useState("")
  const rec = useRef<Recognition | null>(null)

  const stop = useCallback(() => { rec.current?.stop() }, [])

  const listen = useCallback((key: string, lang: string, onText: (t: string) => void) => {
    if (!RecognitionCtor) return
    if (rec.current) { rec.current.stop(); return }
    const r = new RecognitionCtor()
    r.lang = lang
    r.continuous = true
    r.interimResults = true
    r.onresult = (e) => {
      let heard = ""
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const t = e.results[i][0].transcript
        if (e.results[i].isFinal) onText(t)
        else heard += t
      }
      setInterim(heard.trim())
    }
    r.onerror = (e) => { if (e.error !== "aborted") setError(MESSAGES[e.error] ?? "Didn't catch that. Try again or type.") }
    r.onend = () => { rec.current = null; setActive(""); setInterim("") }
    setError("")
    setInterim("")
    rec.current = r
    setActive(key)
    try { r.start() } catch { rec.current = null; setActive(""); setError("The microphone is busy. Wait a second and tap again.") }
  }, [])

  return useMemo(() => ({ supported: Boolean(RecognitionCtor), active, interim, error, listen, stop }), [active, interim, error, listen, stop])
}
