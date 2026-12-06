import { useCallback, useRef, useState } from "react"

type Recognition = {
  lang: string; continuous: boolean; interimResults: boolean
  onresult: (e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void
  onend: () => void; onerror: (e: { error: string }) => void
  start: () => void; stop: () => void
}
const Speech = (globalThis as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition })
const Ctor = typeof window === "undefined" ? undefined : Speech.SpeechRecognition ?? Speech.webkitSpeechRecognition

/** The phone's own speech-to-text. `listen(key, lang, onText)` fills one answer box; call `stop()` or tap again to end. */
export function useSpeech() {
  const [active, setActive] = useState("")
  const [error, setError] = useState("")
  const rec = useRef<Recognition | null>(null)

  const stop = useCallback(() => { rec.current?.stop() }, [])

  const listen = useCallback((key: string, lang: string, onText: (t: string) => void) => {
    if (!Ctor) return
    if (rec.current) { rec.current.stop(); return }
    const r = new Ctor()
    r.lang = lang
    r.continuous = true
    r.interimResults = false
    r.onresult = (e) => {
      for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) onText(e.results[i][0].transcript)
    }
    r.onerror = (e) => setError(e.error === "not-allowed" ? "Allow the microphone to speak your notes." : "Didn't catch that. Try again or type.")
    r.onend = () => { rec.current = null; setActive("") }
    setError("")
    rec.current = r
    setActive(key)
    r.start()
  }, [])

  return { supported: Boolean(Ctor), active, error, listen, stop }
}
