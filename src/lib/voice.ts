// KARDEX's ears and voice.
// With OpenJarvis running on the ward laptop (`jarvis serve`), KARDEX records the nurse and OpenJarvis turns it into
// text with Whisper, on that laptop, so her voice never leaves the hospital. OpenJarvis can also speak the questions.
// With no OpenJarvis, KARDEX uses the phone's own speech recognition and voice, and the conversation is the same.

export type Lang = "en" | "sw"
export type Jarvis = { url: string; key: string }
export type JarvisStatus = { ears: boolean; voice: boolean; reason?: string }

// Words Whisper often mishears on a Kenyan ward. OpenJarvis passes them on when its backend supports hotwords.
const HOTWORDS = "kardex, BP, SpO2, fetal heart, paracetamol, nifedipine, oxytocin, ceftriaxone, magnesium sulphate, insulin, kitanda, wodi"

const auth = (j: Jarvis): HeadersInit => (j.key ? { Authorization: `Bearer ${j.key}` } : {})
const base = (j: Jarvis) => j.url.trim().replace(/\/+$/, "")

/** Is OpenJarvis there, and can it hear (speech-to-text) and speak (text-to-speech)? */
export async function jarvisStatus(j: Jarvis): Promise<JarvisStatus> {
  if (!j.url.trim()) return { ears: false, voice: false, reason: "Not set up" }
  const get = async (path: string) => {
    const r = await fetch(base(j) + path, { headers: auth(j), signal: AbortSignal.timeout(8000) })
    if (r.status === 401) throw new Error("OpenJarvis wants an API key. Add it below.")
    return (await r.json()) as { available?: boolean; reason?: string }
  }
  try {
    const [stt, tts] = await Promise.all([get("/v1/speech/health"), get("/v1/speech/tts/health").catch(() => ({ available: false }))])
    return { ears: Boolean(stt.available), voice: Boolean(tts.available), reason: stt.available ? undefined : stt.reason || "Speech isn't switched on in OpenJarvis" }
  } catch (x) {
    const msg = (x as Error).message
    return { ears: false, voice: false, reason: msg.includes("API key") ? msg : "Can't reach OpenJarvis. Is `jarvis serve` running, and is this site allowed? See the setup steps." }
  }
}

// ---------- speaking ----------

let player: HTMLAudioElement | null = null
export function hush() {
  window.speechSynthesis?.cancel()
  player?.pause()
}

/** The phone's best voice for a language: "Natural", "Enhanced", "Premium" and Google voices sound least robotic. */
export function bestVoice(lang: Lang): SpeechSynthesisVoice | undefined {
  const all = window.speechSynthesis?.getVoices() ?? []
  const want = lang === "sw" ? ["sw-KE", "sw-TZ", "sw"] : ["en-KE", "en-GB", "en-US", "en"]
  const score = (v: SpeechSynthesisVoice) => {
    const i = want.findIndex((w) => v.lang.replace("_", "-").startsWith(w))
    if (i < 0) return -1
    return 100 - i * 10 + (/natural|enhanced|premium|neural/i.test(v.name) ? 50 : 0) + (/google/i.test(v.name) ? 20 : 0)
  }
  return all.filter((v) => score(v) >= 0).sort((a, b) => score(b) - score(a))[0]
}

function phoneSpeak(text: string, lang: Lang): Promise<void> {
  return new Promise((resolve) => {
    const synth = window.speechSynthesis
    if (!synth) return resolve()
    const u = new SpeechSynthesisUtterance(text)
    const v = bestVoice(lang)
    if (v) u.voice = v
    u.lang = v?.lang ?? (lang === "sw" ? "sw-KE" : "en-KE")
    u.rate = 1
    // Chrome sometimes never fires onend: give up after a generous guess at the length
    const t = setTimeout(resolve, 2500 + text.length * 90)
    u.onend = u.onerror = () => { clearTimeout(t); resolve() }
    synth.cancel()
    synth.speak(u)
  })
}

async function jarvisSpeak(text: string, j: Jarvis): Promise<boolean> {
  try {
    const r = await fetch(base(j) + "/v1/speech/synthesize", {
      method: "POST", headers: { "Content-Type": "application/json", ...auth(j) }, body: JSON.stringify({ text }), signal: AbortSignal.timeout(30000),
    })
    if (!r.ok) return false
    const url = URL.createObjectURL(await r.blob())
    const a = (player ??= new Audio())
    a.src = url
    await new Promise<void>((resolve) => {
      a.onended = a.onerror = a.onpause = () => resolve()
      a.play().catch(() => resolve())
    })
    URL.revokeObjectURL(url)
    return true
  } catch {
    return false
  }
}

/** Say it out loud. OpenJarvis's voice for English when it has one (its voices don't speak Kiswahili), else the phone's. */
export async function speak(text: string, lang: Lang, j: Jarvis | null) {
  if (j && lang === "en" && (await jarvisSpeak(text, j))) return
  await phoneSpeak(text, lang)
}

// ---------- listening ----------

export type Listening = { result: Promise<string>; stop: () => void; cancel: () => void }
type Recognition = {
  lang: string; continuous: boolean; interimResults: boolean
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
  onend: (() => void) | null; onerror: ((e: { error: string }) => void) | null
  start: () => void; stop: () => void; abort: () => void
}
const Recognizer = () => {
  const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition
}
export const phoneCanListen = () => typeof window !== "undefined" && Boolean(Recognizer())

/** One answer from the phone's own speech recognition. Ends by itself when she stops talking. */
function phoneListen(lang: Lang, onWords: (t: string) => void): Listening {
  const Ctor = Recognizer()
  let r: Recognition | null = null
  const result = new Promise<string>((resolve, reject) => {
    if (!Ctor) return reject(new Error("This browser can't listen. Use Chrome, or connect OpenJarvis."))
    r = new Ctor()
    r.lang = lang === "sw" ? "sw-KE" : "en-KE"
    r.continuous = false
    r.interimResults = true
    let text = ""
    r.onresult = (e) => { text = Array.from(e.results).map((x) => x[0].transcript).join(" ").trim(); onWords(text) }
    r.onerror = (e) => { if (e.error === "not-allowed") reject(new Error("Allow the microphone to talk to KARDEX.")) }
    r.onend = () => resolve(text)
    r.start()
  })
  return { result, stop: () => r?.stop(), cancel: () => r?.abort() }
}

let stream: MediaStream | null = null
/** Let go of the microphone (when she leaves the talk screen). */
export function releaseMic() {
  stream?.getTracks().forEach((t) => t.stop())
  stream = null
}

/**
 * One answer through OpenJarvis: record until she has been quiet for a moment, then Whisper writes it down.
 * onLevel gets the loudness (0 to 1) for the on-screen rings.
 */
function jarvisListen(lang: Lang, j: Jarvis, onLevel: (l: number) => void): Listening {
  let finish: () => void = () => undefined
  let cancelled = false
  const result = (async () => {
    if (!stream || !stream.active) {
      try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }) }
      catch { throw new Error("Allow the microphone to talk to KARDEX.") }
    }
    const rec = new MediaRecorder(stream)
    const chunks: Blob[] = []
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data)
    const ctx = new AudioContext()
    const analyser = ctx.createAnalyser()
    analyser.fftSize = 1024
    ctx.createMediaStreamSource(stream).connect(analyser)
    const buf = new Uint8Array(analyser.fftSize)

    const done = new Promise<void>((resolve) => {
      rec.onstop = () => resolve()
      finish = () => { if (rec.state === "recording") rec.stop() }
    })
    rec.start(250)

    // voice detection: wait for speech, then stop after 1.5 s of quiet. Give up after 10 s of nothing; 2 minutes at most.
    const started = performance.now()
    let heardAt = 0, quietSince = 0, frame = 0
    const loudEnough = 0.06
    const tick = () => {
      analyser.getByteTimeDomainData(buf)
      let sum = 0
      for (const v of buf) sum += ((v - 128) / 128) ** 2
      const level = Math.min(1, Math.sqrt(sum / buf.length) * 5)
      onLevel(level)
      const t = performance.now()
      if (level > loudEnough) { heardAt ||= t; quietSince = 0 } else if (heardAt && !quietSince) quietSince = t
      if ((heardAt && quietSince && t - quietSince > 1500) || (!heardAt && t - started > 10000) || t - started > 120000) finish()
      else frame = requestAnimationFrame(tick)
    }
    tick()
    await done
    cancelAnimationFrame(frame)
    onLevel(0)
    void ctx.close()
    if (cancelled || !heardAt) return ""

    const form = new FormData()
    const type = rec.mimeType || "audio/webm"
    form.append("file", new Blob(chunks, { type }), type.includes("mp4") ? "answer.mp4" : type.includes("ogg") ? "answer.ogg" : "answer.webm")
    form.append("language", lang)
    form.append("hotwords", HOTWORDS)
    const r = await fetch(base(j) + "/v1/speech/transcribe", { method: "POST", body: form, headers: auth(j), signal: AbortSignal.timeout(120000) })
    if (!r.ok) throw new Error("OpenJarvis couldn't write that down. Try again.")
    const out = (await r.json()) as { text?: string }
    return String(out.text ?? "").trim()
  })()
  return { result, stop: () => finish(), cancel: () => { cancelled = true; finish() } }
}

/** Listen for one answer: through OpenJarvis when it can hear, otherwise the phone's own speech recognition. */
export function listen(lang: Lang, j: Jarvis | null, onLevel: (l: number) => void, onWords: (t: string) => void): Listening {
  return j ? jarvisListen(lang, j, onLevel) : phoneListen(lang, onWords)
}
