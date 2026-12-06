import { useEffect, useRef, useState, type FormEvent } from "react"
import { ArrowLeft, ArrowUp, Check, Mic, Pause, Volume2 } from "lucide-react"
import { toast } from "sonner"
import { KardexError, QUESTIONS, localNow, noteRow } from "@/lib/kardex"
import { add } from "@/lib/store"
import { begin, noteBody, question, reply, type Lang, type TalkState, type Turn } from "@/lib/talk"
import { hush, jarvisStatus, listen, phoneCanListen, releaseMic, speak, type Jarvis, type Listening } from "@/lib/voice"
import { href, useApp } from "@/lib/app"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { Allergies } from "@/components/kardex"

type Status = "ready" | "speaking" | "listening" | "writing" | "paused" | "saving" | "done"
type Line = { who: "kardex" | "you"; text: string }
type Engine = { ears: Jarvis | null; voice: Jarvis | null; note: string }

const LABEL: Record<Status, Record<Lang, string>> = {
  ready: { en: "Tap to start", sw: "Gusa kuanza" },
  speaking: { en: "KARDEX is speaking. Tap to answer now", sw: "KARDEX inaongea. Gusa kujibu sasa" },
  listening: { en: "Listening. Just talk, then pause", sw: "Nakusikiliza. Ongea, kisha nyamaza" },
  writing: { en: "Writing it down…", sw: "Naandika…" },
  paused: { en: "Tap the microphone to answer", sw: "Gusa kipaza sauti kujibu" },
  saving: { en: "Saving…", sw: "Inahifadhi…" },
  done: { en: "Done", sw: "Imekwisha" },
}

/** Talk to KARDEX: the shift note as a conversation, hands-free. Tap or type at any point instead. */
export function TalkScreen({ id }: { id?: string }) {
  const { data, settings, setSettings, me, go, reload } = useApp()
  const [lang, setLang] = useState<Lang>(settings.lang === "sw-KE" ? "sw" : "en")
  const [talk, setTalk] = useState<TalkState | null>(null)
  const [log, setLog] = useState<Line[]>([])
  const [status, setStatus] = useState<Status>("ready")
  const [level, setLevel] = useState(0)
  const [partial, setPartial] = useState("")
  const [typed, setTyped] = useState("")
  const [engine, setEngine] = useState<Engine | null>(null)

  const state = useRef<TalkState | null>(null)
  const run = useRef(0)                       // goes up whenever she interrupts: older loops then stop
  const ear = useRef<Listening | null>(null)
  const alive = useRef(true)
  const end = useRef<HTMLDivElement>(null)
  const patients = data.patients
  const p = patients.find((x) => x["Patient ID"] === (talk?.patientId || id))
  const canHear = Boolean(engine?.ears) || phoneCanListen()

  // which ears and voice to use: OpenJarvis if it answers, else the phone
  useEffect(() => {
    alive.current = true
    const j = settings.jarvis ? { url: settings.jarvis, key: settings.jarvisKey } : null
    if (!j) { setEngine({ ears: null, voice: null, note: "This phone's voice" }); return }
    void jarvisStatus(j).then((s) => {
      if (!alive.current) return
      setEngine({ ears: s.ears ? j : null, voice: s.voice ? j : null,
        note: s.ears ? `OpenJarvis${s.voice ? " (hears and speaks)" : " (hears)"}` : "This phone's voice: OpenJarvis isn't answering" })
    })
    return () => { alive.current = false; run.current++; ear.current?.cancel(); hush(); releaseMic() }
  }, [settings.jarvis, settings.jarvisKey])

  useEffect(() => { end.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }) }, [log, partial])

  // start by itself when she came here with a tap (browsers only allow sound after one)
  const started = useRef(false)
  useEffect(() => {
    const ua = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation
    if (engine && !started.current && (ua?.hasBeenActive ?? false)) { started.current = true; void startTalk() }
  })

  const say = async (text: string, my: number, l: Lang) => {
    setLog((x) => [...x, { who: "kardex", text }])
    if (!settings.speakAloud) return
    setStatus("speaking")
    await speak(text, l, engine?.voice ?? null)
    if (my !== run.current) hush()
  }

  async function step(t: Turn, my: number) {
    state.current = t.state
    setTalk(t.state)
    if (t.state.lang !== lang) setLang(t.state.lang)
    await say(t.say, my, t.state.lang)
    if (!alive.current || my !== run.current) return
    if (t.save) return save(t.state)
    if (t.state.step === "cancelled") { setStatus("done"); setTimeout(() => go(id ? href("p", id) : href()), 900); return }
    if (canHear) await hearAndAnswer(my)
    else setStatus("paused")
  }

  async function hearAndAnswer(my: number) {
    setPartial(""); setStatus("listening")
    const l = state.current?.lang ?? lang
    const e = listen(l, engine?.ears ?? null, setLevel, setPartial)
    ear.current = e
    let text: string
    try {
      text = await e.result
      if (engine?.ears && my === run.current) setStatus("writing")
    } catch (x) {
      if (my === run.current) { setStatus("paused"); toast.error((x as Error).message) }
      return
    } finally { ear.current = null; setLevel(0) }
    if (!alive.current || my !== run.current) return
    setPartial("")
    if (!text) { setStatus("paused"); return }     // silence: wait for a tap rather than asking forever
    await answer(text, my)
  }

  async function answer(text: string, my: number) {
    if (!state.current) return
    setLog((x) => [...x, { who: "you", text }])
    setStatus("writing")
    await step(reply(state.current, text, patients), my)
  }

  async function save(s: TalkState) {
    setStatus("saving")
    try {
      const row = noteRow(noteBody(s), me.name, localNow(), patients, data.notes)
      const { queued } = await add("notes", row)
      await reload()
      toast.success("Note saved and signed", { description: queued ? "Saved on this phone. It goes to the sheet when you're back online." : `${row["Note ID"]} · ${me.name}` })
      setStatus("done")
      setTimeout(() => go(href("p", s.patientId)), 700)
    } catch (x) {
      setStatus("paused")
      toast.error(x instanceof KardexError ? x.message : "Couldn't save the note. Say save again, or tap Save note.")
    }
  }

  // ---- what her taps do ----
  function interrupt() { const my = ++run.current; ear.current?.cancel(); hush(); return my }

  async function startTalk() {
    const my = interrupt()
    setLog([])
    await step(begin(patients, lang, id), my)
  }

  async function tapMic() {
    if (status === "ready") return startTalk()
    if (status === "listening") { ear.current?.stop(); return }          // she's finished: write it down now
    if (status === "writing" || status === "saving" || status === "done") return
    const my = interrupt()                                                 // speaking or paused: listen now
    if (!state.current) return startTalk()
    if (canHear) await hearAndAnswer(my)
  }

  function pause() { interrupt(); setStatus("paused"); setPartial("") }

  async function sendTyped(e: FormEvent) {
    e.preventDefault()
    const t = typed.trim()
    if (!t) return
    setTyped("")
    const my = interrupt()
    if (!state.current) {
      // she typed before talking: start the conversation quietly and take what she typed as her first answer
      const b = begin(patients, lang, id)
      state.current = b.state
      setTalk(b.state)
      setLog([{ who: "kardex", text: b.say }])
    }
    await answer(t, my)
  }

  const tapSave = () => { const my = interrupt(); void answer(lang === "sw" ? "hifadhi" : "save", my) }
  const tapChange = (n: number) => { const my = interrupt(); void answer(lang === "sw" ? `badilisha ${["moja", "mbili", "tatu"][n - 1]}` : `change ${n}`, my) }
  const switchLang = (l: Lang) => {
    setLang(l)
    setSettings({ ...settings, lang: l === "sw" ? "sw-KE" : "en-KE" })
    if (state.current) { state.current = { ...state.current, lang: l }; setTalk(state.current) }
  }

  const heading = !talk ? (lang === "sw" ? "Ongea na KARDEX" : "Talk to KARDEX")
    : talk.step === "patient" ? (lang === "sw" ? "Ni kitanda gani?" : "Which bed?")
    : talk.step === "review" ? (lang === "sw" ? "Sikiliza, kisha hifadhi" : "Check, then save")
    : question(talk)
  const qNum = talk && ["found", "did", "next"].indexOf(talk.step)
  const busy = status === "writing" || status === "saving"

  return (
    <div className="grid min-h-[calc(100dvh-2.5rem)] grid-rows-[auto_auto_1fr_auto] gap-4">
      <div className="flex items-center justify-between gap-2">
        <a href={id ? href("p", id) : href()} onClick={() => interrupt()} className="flex min-h-11 items-center gap-1 text-sm font-medium text-primary">
          <ArrowLeft className="size-4" aria-hidden /> {id ? "Patient" : "Ward"}
        </a>
        <div className="flex gap-1 rounded-full bg-muted p-1 text-sm" role="radiogroup" aria-label="Language">
          {([["en", "English"], ["sw", "Kiswahili"]] as const).map(([v, l]) => (
            <button key={v} type="button" role="radio" aria-checked={lang === v} onClick={() => switchLang(v)}
              className={cn("min-h-9 rounded-full px-3 font-semibold", lang === v ? "bg-background shadow-sm" : "text-muted-foreground")}>{l}</button>
          ))}
        </div>
      </div>

      {p ? (
        <div className="flex items-center gap-3 rounded-2xl bg-card p-3 ring-1 ring-border">
          <span className="bed-num grid size-12 shrink-0 place-items-center rounded-xl bg-primary text-xl font-extrabold text-primary-foreground" aria-label={`Bed ${p.Bed}`}>{p.Bed}</span>
          <div className="min-w-0">
            <p className="truncate font-bold">{p["Patient name"]}</p>
            <Allergies p={p} className="text-xs" />
          </div>
        </div>
      ) : <div />}

      <section aria-labelledby="talk-h" className="grid content-start gap-5">
        <div className="grid gap-1 text-center">
          {qNum !== null && qNum >= 0 && <p className="text-sm font-semibold text-muted-foreground">{lang === "sw" ? `Swali ${qNum + 1} kati ya 3` : `Question ${qNum + 1} of 3`}</p>}
          <h1 id="talk-h" className="text-[1.75rem] leading-tight font-extrabold tracking-tight text-balance">{heading}</h1>
        </div>

        {talk?.step === "review" ? (
          <div className="grid gap-3">
            <dl className="grid gap-3 rounded-2xl bg-card p-4 ring-1 ring-border">
              {QUESTIONS.map((q, i) => (
                <div key={q.k} className="grid gap-0.5">
                  <dt className="flex items-center justify-between gap-2 text-xs font-semibold text-primary">
                    {i + 1}. {q.q}
                    <button type="button" className="min-h-9 px-2 underline" onClick={() => tapChange(i + 1)} disabled={busy}>Change</button>
                  </dt>
                  <dd>{talk.answers[q.k]}</dd>
                </div>
              ))}
            </dl>
            <Button onClick={tapSave} disabled={busy} className="h-14 text-lg"><Check className="size-5" aria-hidden /> Save note</Button>
            <div className="flex items-center justify-center gap-3">
              <button type="button" onClick={() => void tapMic()} disabled={busy} aria-label={status === "listening" ? "I've finished" : "Answer by voice"}
                className={cn("grid size-12 place-items-center rounded-full", status === "listening" ? "bg-destructive text-white" : "bg-primary/10 text-primary")}>
                {busy ? <Spinner /> : status === "speaking" ? <Volume2 className="size-5" /> : <Mic className="size-5" />}
              </button>
              <p className="text-sm text-muted-foreground" role="status">{status === "listening" ? LABEL.listening[lang] : `Signed as ${me.name}. Or just say "${lang === "sw" ? "hifadhi" : "save"}".`}</p>
            </div>
          </div>
        ) : (
          <div className="grid justify-items-center gap-3">
            <button type="button" onClick={() => void tapMic()} disabled={!engine || busy}
              aria-label={status === "listening" ? "I've finished answering" : status === "ready" ? "Start talking" : "Answer now"}
              className={cn("relative grid size-40 place-items-center rounded-full transition-colors",
                status === "listening" ? "bg-destructive text-white" : status === "speaking" ? "bg-primary/15 text-primary" : "bg-primary text-primary-foreground")}>
              {status === "listening" && (
                <span aria-hidden className="absolute inset-0 rounded-full bg-destructive/30 transition-transform duration-75" style={{ transform: `scale(${1 + level * 0.45})` }} />
              )}
              <span className="relative">
                {busy || !engine ? <Spinner className="size-10" /> : status === "speaking" ? <Volume2 className="size-14" /> : <Mic className="size-14" />}
              </span>
            </button>
            <p className="min-h-6 text-center font-semibold" role="status" aria-live="polite">{LABEL[status][lang]}</p>
            {(status === "listening" || status === "speaking") && (
              <Button variant="ghost" onClick={pause} className="h-10"><Pause className="size-4" aria-hidden /> Pause</Button>
            )}
            {!canHear && engine && <p className="text-center text-sm text-muted-foreground">This browser can't listen. Type your answers below, or connect OpenJarvis in Me.</p>}
          </div>
        )}

        {(log.length > 0 || partial) && (
          <div className="grid max-h-64 gap-2 overflow-y-auto rounded-2xl bg-muted/50 p-3" aria-label="What was said">
            {log.map((l, i) => (
              <p key={i} className={cn("max-w-[88%] rounded-2xl px-3.5 py-2 text-sm",
                l.who === "you" ? "justify-self-end rounded-br-sm bg-primary text-primary-foreground" : "justify-self-start rounded-bl-sm bg-background ring-1 ring-border")}>{l.text}</p>
            ))}
            {partial && <p className="justify-self-end text-sm text-muted-foreground italic">{partial}…</p>}
            <div ref={end} />
          </div>
        )}
      </section>

      <div className="grid gap-2">
        <form onSubmit={sendTyped} className="flex items-center gap-2">
          <Input value={typed} onChange={(e) => setTyped(e.target.value)} disabled={busy || status === "done"} className="h-12"
            placeholder={talk ? (lang === "sw" ? "Au andika jibu" : "Or type the answer") : (lang === "sw" ? "Au andika namba ya kitanda" : "Or type the bed number")} aria-label="Type your answer" />
          <Button type="submit" size="icon" className="size-12 shrink-0" disabled={busy || !typed.trim()} aria-label="Send"><ArrowUp /></Button>
        </form>
        <p className="text-center text-xs text-muted-foreground">
          {engine?.note ?? "…"} · Say <b>repeat</b>, <b>go back</b> or <b>cancel</b> any time
        </p>
      </div>
    </div>
  )
}
