import { useEffect, useRef, useState } from "react"
import { Mic, Send, Square, Volume2, X } from "lucide-react"
import { toast } from "sonner"
import { KardexError, NO_ALLERGIES, QUESTIONS, SEXES, handover, localNow, noteRow, notesFor, patientRow, type Field, type Row } from "@/lib/kardex"
import { LEGACY_SETUP } from "@/lib/setup"
import { add } from "@/lib/store"
import {
  HELP, dueSpeech, findPatient, firstName, forSpeech, handoverSpeech, isCancel, narrow, nextOnly, parseCommand, parseConfirm,
  patientSpeech, promptFor, readBackItems, spokenValue, type Match,
} from "@/lib/voice"
import { MicError, canHear, canSpeak, hear, say, stopListening, stopSpeaking } from "@/lib/speech-io"
import { href, useApp } from "@/lib/app"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Allergies, BedNumber, Flags } from "@/components/kardex"

type Phase = "idle" | "listening" | "speaking" | "thinking"
type Line = { who: "you" | "kardex"; text: string }
/** One thing KARDEX asks for. `extra` items are the ward's own columns; the rest are the core. */
type Item = { key: string; label: string; ask: string; field: Field; required: boolean; extra: boolean }
/** A note or a new card being filled in by voice. `save` stores it and returns what to say. */
type Draft = { title: string; items: Item[]; values: Record<string, string>; ready: boolean; save: (v: Record<string, string>) => Promise<string> }

const STATUS: Record<Phase, string> = {
  idle: "Tap the microphone and speak.",
  listening: "Listening. Tap the microphone when you are done.",
  speaking: "Speaking. Tap to skip.",
  thinking: "One moment.",
}

const micMessage = (e: unknown) => {
  const code = e instanceof MicError ? e.code : "other"
  return code === "blocked" ? "The microphone is blocked. Allow it in the browser's site settings, or type instead."
    : code === "no-mic" ? "No microphone found. You can type instead."
    : code === "network" ? "Speech needs the internet: Chrome sends your voice to Google to turn it into words. You can type instead."
    : "The microphone stopped. Tap it to try again."
}

/**
 * Talk to KARDEX: ask for the handover or a patient, or write a shift note by answering the three questions aloud.
 * KARDEX reads the note back and saves it only when the nurse says "save" or taps Save.
 */
export function Talk() {
  const ctx = useApp()
  const { settings, setSettings } = ctx
  const [phase, setPhase] = useState<Phase>("idle")
  const [log, setLog] = useState<Line[]>([])
  const [live, setLive] = useState("")
  const [draft, setDraft] = useState<Draft | null>(null)
  const [shown, setShown] = useState<Row | null>(null)
  const [error, setError] = useState("")
  const [quiet, setQuiet] = useState(false)
  const [typed, setTyped] = useState("")

  // The conversation runs in async loops, so it reads the newest app data and settings through refs.
  const app = useRef(ctx)
  const mute = useRef(quiet)
  useEffect(() => { app.current = ctx; mute.current = quiet })
  const run = useRef(0) // each conversation has a number; ending or restarting one changes it, so the old loop stops
  const going = useRef(false)
  const waiting = useRef<((s: string) => void) | null>(null)
  const queued = useRef("") // something typed or tapped while KARDEX was speaking
  const inConfirm = useRef(false)
  const draftRef = useRef<Draft | null>(null)

  useEffect(() => () => { run.current++; stopSpeaking(); stopListening() }, [])

  const alive = (t: number) => run.current === t
  const putDraft = (d: Draft | null) => { draftRef.current = d; setDraft(d) }
  const youSaid = (text: string) => setLog((l) => [...l, { who: "you", text }])
  const admitted = () => app.current.data.patients.filter((p) => p.Status === "Admitted")
  const lastNote = (p: Row) => notesFor(p["Patient ID"], app.current.data.notes).find((n) => !n.corrected)
  const ward = () => app.current.settings.setup ?? LEGACY_SETUP

  async function tell(t: number, text: string, shownText?: string) {
    if (!alive(t)) return
    setLog((l) => [...l, { who: "kardex", text: shownText ?? text }])
    if (canSpeak && !mute.current) {
      setPhase("speaking")
      await say(forSpeech(text), app.current.settings.lang)
    }
  }

  /** Wait for the nurse: her voice, or something typed or tapped. "" means she said nothing. */
  function listen(t: number, waitMs = 8000): Promise<string> {
    return new Promise((resolve) => {
      if (!alive(t)) return resolve("")
      if (queued.current) { const q = queued.current; queued.current = ""; return resolve(q) }
      setPhase("listening")
      setLive("")
      let over = false
      const done = (s: string) => {
        if (over) return
        over = true
        waiting.current = null
        stopListening()
        setLive("")
        resolve(s.trim())
      }
      waiting.current = done
      if (canHear) {
        hear({ lang: app.current.settings.lang, waitMs, onText: setLive }).then(done, (e: unknown) => {
          setError(micMessage(e))
          run.current++
          going.current = false
          setPhase("idle")
          done("")
        })
      }
    })
  }

  /** Settle which patient was meant, asking once or twice if it isn't clear. */
  async function pick(t: number, first: Match): Promise<Row | null> {
    let m = first
    for (let tries = 0; tries < 2 && alive(t); tries++) {
      if (m.kind === "one") return m.p
      if (m.kind === "none" && m.bed) { await tell(t, `I can't find bed ${m.bed}.`); return null }
      if (m.kind === "many") await tell(t, `I found ${m.ps.map((p) => `bed ${p.Bed} in ${p.Ward}`).join(", ")}. Which bed?`)
      else await tell(t, "Which bed?")
      const said = await listen(t)
      if (!said || parseCommand(said, []).kind === "stop") break
      youSaid(said)
      if (m.kind === "many") { const p = narrow(said, m.ps); if (p) return p } else m = findPatient(said, admitted())
    }
    if (alive(t)) await tell(t, "Okay, I'll leave it.")
    return null
  }

  const CANCEL = "\u0000cancel"

  /** Ask for one item. Gives the value, "" when skipped, or CANCEL. Required items are asked again. */
  async function askItem(t: number, it: Item, intro = ""): Promise<string> {
    let prompt = intro + it.ask
    for (let tries = 0; tries < 3 && alive(t); tries++) {
      await tell(t, prompt)
      const said = await listen(t, it.required ? 10000 : 8000)
      if (!alive(t)) return CANCEL
      if (!said) {
        if (!it.required) return ""
        prompt = `I didn't hear anything. ${it.ask}`
        continue
      }
      youSaid(said)
      if (isCancel(said)) return CANCEL
      if (!it.extra && it.field.type === "text") return said
      const h = spokenValue(said, it.field)
      if ("value" in h) return h.value
      if ("skip" in h) {
        if (!it.required) return ""
        prompt = `This one is needed. ${it.ask}`
        continue
      }
      prompt = h.again
    }
    return it.required ? CANCEL : ""
  }

  async function saveDraft(t: number | null) {
    const d = draftRef.current
    if (!d) return
    let msg: string
    try {
      msg = await d.save(d.values)
      putDraft(null)
    } catch (x) {
      msg = x instanceof KardexError ? x.message : "I couldn't save it. It is still on screen."
    }
    if (t !== null && alive(t)) await tell(t, msg)
    else setLog((l) => [...l, { who: "kardex", text: msg }])
  }

  /**
   * Fill in a note or a card by voice: ask each item, read it all back, then save, change one, or cancel.
   * Nothing is stored until the nurse says save (or taps Save).
   */
  async function voiceForm(t: number, d: Omit<Draft, "values" | "ready">, intro: string) {
    const values: Record<string, string> = Object.fromEntries(d.items.map((it) => [it.key, ""]))
    const show = (ready = false) => putDraft({ ...d, values: { ...values }, ready })
    const cancel = async () => { putDraft(null); if (alive(t)) await tell(t, "Cancelled. Nothing was saved.") }
    show()
    let hinted = false
    for (let i = 0; i < d.items.length; i++) {
      const it = d.items[i]
      // tell the nurse once that she can skip the ward's own columns
      const pre = (i === 0 ? intro : "") + (it.extra && !hinted ? "Now your ward's columns. Say skip for any you didn't check. " : "")
      if (it.extra) hinted = true
      const v = await askItem(t, it, pre)
      if (v === CANCEL) return cancel()
      values[it.key] = v
      show()
    }
    const n = d.items.length
    const choices = `Say save, change and a number from 1 to ${n}, or cancel.`
    let strikes = 0
    let reread = true
    inConfirm.current = true
    try {
      while (alive(t)) {
        show(true)
        const back = readBackItems(`Here is the ${d.title.toLowerCase().startsWith("new") ? "card" : "note"}.`, d.items.map((it) => ({ label: it.label, value: values[it.key] })))
        await tell(t, reread ? `${back} ${choices}` : choices, reread ? `I read it back. ${choices}` : undefined)
        reread = false
        const said = await listen(t, 12000)
        if (!alive(t)) return
        if (said) youSaid(said)
        const c = parseConfirm(said, n)
        if (c.kind === "save") {
          const before = draftRef.current
          await saveDraft(t)
          if (draftRef.current === before && before) continue // it didn't save: the reason was said; ask again
          return
        }
        if (c.kind === "cancel") return await cancel()
        if (c.kind === "repeat") { reread = true; continue }
        if (c.kind === "change") {
          let k = c.n
          if (!k) {
            await tell(t, `Which one, 1 to ${n}?`)
            const w = await listen(t)
            if (w) youSaid(w)
            const again = parseConfirm(`change ${w}`, n)
            k = again.kind === "change" ? again.n : undefined
          }
          if (k) {
            const v = await askItem(t, d.items[k - 1])
            if (v !== CANCEL) values[d.items[k - 1].key] = v
          }
          reread = true
          continue
        }
        if (++strikes >= 3) { await tell(t, "I'll leave it on screen. Tap Save or Cancel when you're ready."); return }
      }
    } finally {
      inConfirm.current = false
    }
  }

  const extraItems = (fields: Field[]): Item[] => fields.map((f) => ({ key: f.label, label: f.label, ask: promptFor(f), field: f, required: false, extra: true }))
  const split = (items: Item[], v: Record<string, string>) => {
    const body: Record<string, unknown> = {}
    const extra: Record<string, string> = {}
    for (const it of items) if (it.extra) extra[it.key] = v[it.key]; else body[it.key] = v[it.key]
    return { ...body, extra }
  }

  async function writeNote(t: number, p: Row) {
    const items: Item[] = [
      ...QUESTIONS.map((q) => ({ key: q.k, label: q.q, ask: q.q, field: { label: q.col, type: "text" as const }, required: true, extra: false })),
      ...extraItems(ward().note),
    ]
    await voiceForm(t, {
      title: `Note for bed ${p.Bed}, ${p["Patient name"]}`, items,
      save: async (v) => {
        const { settings: s, data, now, reload } = app.current
        const left = handover(data.patients, data.notes, now).filter((c) => !c.doneThisShift && c.patient["Patient ID"] !== p["Patient ID"]).length
        const row = noteRow({ ...split(items, v), patient_id: p["Patient ID"] }, s.nurse, localNow(), data.patients, data.notes, ward().note)
        const { queued: later } = await add("notes", row)
        await reload()
        toast.success("Note saved and signed", { description: later ? "Saved on this phone. It goes to the sheet when you're back online." : `${row["Note ID"]} · ${s.nurse}` })
        return `Saved and signed. ${left ? `${left} ${left === 1 ? "patient still needs" : "patients still need"} a note.` : "Every patient has a note this shift."}`
      },
    }, `Note for bed ${p.Bed}, ${p["Patient name"]}. `)
  }

  async function addPatient(t: number) {
    const w = ward()
    const text = (key: string, label: string, ask: string, required = true): Item => ({ key, label, ask, field: { label, type: "text" }, required, extra: false })
    const items: Item[] = [
      text("name", "Full name", "What is her full name?"),
      text("age", "Age", "Her age?"),
      { key: "sex", label: "Sex", ask: "Female or male?", field: { label: "Sex", type: "choice", options: SEXES }, required: true, extra: false },
      ...(w.ward ? [] : [text("ward", "Ward", "Which ward?")]),
      text("bed", "Bed", "Which bed?", false),
      text("diagnosis", "Diagnosis", "The diagnosis?"),
      text("allergies", "Allergies", "Any allergies? Say none if there are none."),
      ...extraItems(w.patient),
    ]
    await voiceForm(t, {
      title: "New patient", items,
      save: async (v) => {
        const { settings: s, data, reload } = app.current
        const body = split(items, v) as Record<string, unknown>
        if (w.ward) body.ward = w.ward
        body.bed = String(body.bed ?? "").replace(/^bed\s*/i, "")
        if (/^(none|no|nil|nka|no known( allergies)?|no allergies|hakuna)$/i.test(String(body.allergies).trim())) body.allergies = NO_ALLERGIES
        const row = patientRow(body, s.nurse, localNow(), data.patients, w.patient)
        const { queued: later } = await add("patients", row)
        await reload()
        setShown(row)
        toast.success(`Added. Patient ID ${row["Patient ID"]}`, { description: later ? "Saved on this phone. It will go to the sheet when you're back online." : undefined })
        return `Added ${row.Bed ? `bed ${row.Bed}, ` : ""}${row["Patient name"]}. Patient ID ${row["Patient ID"].split("").join(" ")}.`
      },
    }, "Adding a patient. Say cancel at any time. ")
  }

  /** One thing the nurse said, as a command. Returns "stop" when she is finished. */
  async function handle(t: number, heard: string): Promise<"ok" | "stop"> {
    const { data, now } = app.current
    const beds = admitted()
    const cmd = parseCommand(heard, beds)
    setPhase("thinking")
    switch (cmd.kind) {
      case "stop": await tell(t, "Okay."); return "stop"
      case "help": await tell(t, HELP); break
      case "handover": await tell(t, handoverSpeech(handover(data.patients, data.notes, now)), "I read the handover aloud."); break
      case "due": await tell(t, dueSpeech(handover(data.patients, data.notes, now))); break
      case "patient":
      case "next": {
        const p = await pick(t, cmd.match)
        if (p) { setShown(p); await tell(t, cmd.kind === "next" ? nextOnly(p, lastNote(p)) : patientSpeech(p, lastNote(p), ward())) }
        break
      }
      case "add": await addPatient(t); break
      case "note": {
        const p = await pick(t, cmd.match)
        if (p) { setShown(p); await writeNote(t, p) }
        break
      }
      default:
        await tell(t, `Sorry, I didn't catch that. Try: handover, bed ${beds[0]?.Bed ?? "4"}, write a note for bed ${beds[0]?.Bed ?? "4"}, or add a patient.`)
    }
    return "ok"
  }

  async function converse(t: number, first?: string) {
    try {
      if (first === undefined) await tell(t, `Hello ${firstName(app.current.settings.nurse)}. Say handover, a bed number, or write a note for a bed.`)
      let silent = 0
      let heard = first ?? ""
      while (alive(t)) {
        if (!heard) heard = await listen(t)
        if (!alive(t)) return
        if (!heard) {
          if (++silent >= 2) { await tell(t, "I'll stop listening. Tap the microphone when you need me."); break }
          continue
        }
        silent = 0
        youSaid(heard)
        const r = await handle(t, heard)
        heard = ""
        if (r === "stop") break
      }
    } finally {
      if (alive(t)) { going.current = false; setPhase("idle"); setLive("") }
    }
  }

  function start(first?: string) {
    stopSpeaking()
    stopListening()
    waiting.current?.("")
    queued.current = ""
    setError("")
    going.current = true
    void converse(++run.current, first)
  }

  function stop() {
    run.current++
    going.current = false
    queued.current = ""
    stopSpeaking()
    stopListening()
    waiting.current?.("")
    setPhase("idle")
    setLive("")
  }

  /** Something typed or tapped: the same as saying it. */
  function submit(text: string) {
    const s = text.trim()
    if (!s) return
    if (waiting.current) waiting.current(s)
    else if (going.current) { queued.current = s; stopSpeaking() }
    else start(s)
  }

  /** Save and Cancel buttons: through the running conversation if there is one, otherwise straight away. */
  function finishDraft(what: "save" | "cancel") {
    if (going.current && inConfirm.current) return submit(what)
    if (what === "save") void saveDraft(null)
    else { putDraft(null); setLog((l) => [...l, { who: "kardex", text: "Cancelled. Nothing was saved." }]) }
  }

  const orb = () => {
    if (phase === "idle") start()
    else if (phase === "listening") stopListening()
    else if (phase === "speaking") stopSpeaking()
  }

  const bed = admitted()[0]?.Bed ?? "4"
  const chips = ["Handover", "Who needs a note", `Bed ${bed}`, `What must the next nurse do for bed ${bed}`, `Write a note for bed ${bed}`, "Add a patient"]
  const active = phase !== "idle"

  return (
    <div className="grid gap-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Talk to KARDEX</h1>
          <p className="text-sm text-muted-foreground">Ask for the handover or a patient, write a note, or add a patient. KARDEX asks for your ward's columns too.</p>
        </div>
        {active && (
          <button type="button" onClick={stop} className="flex min-h-11 items-center gap-1.5 rounded-lg border px-3 text-sm font-medium">
            <X className="size-4" aria-hidden /> End
          </button>
        )}
      </div>

      {!canHear && (
        <p role="note" className="rounded-lg bg-accent p-3 text-sm text-accent-foreground">
          This browser can't listen. Use Chrome on a phone or computer to talk. You can still type below{canSpeak ? ", and KARDEX will read its answers aloud" : ""}.
        </p>
      )}

      <section aria-label="Microphone" className="grid justify-items-center gap-3">
        <button type="button" onClick={orb}
          aria-label={phase === "idle" ? "Start talking" : phase === "listening" ? "Done talking" : phase === "speaking" ? "Skip what KARDEX is saying" : "Working"}
          className={cn("grid size-32 place-items-center rounded-full shadow-lg transition-colors",
            phase === "listening" ? "bg-destructive text-white motion-safe:animate-pulse" : phase === "speaking" ? "bg-sun text-foreground" : "bg-primary text-primary-foreground")}>
          {phase === "listening" ? <Square className="size-10 fill-current" aria-hidden /> : phase === "speaking" ? <Volume2 className="size-12" aria-hidden /> : <Mic className="size-12" aria-hidden />}
        </button>
        <p role="status" aria-live="polite" className="text-center text-sm font-medium">{STATUS[phase]}</p>
        {live && <p className="max-w-prose text-center text-lg leading-snug text-balance" aria-label="What I hear">“{live}”</p>}
        {error && <p role="alert" className="text-center text-sm font-medium text-destructive">{error}</p>}
      </section>

      {draft && (
        <section aria-labelledby="draft-h" className="grid gap-3 rounded-xl bg-card p-4 ring-1 ring-border">
          <h2 id="draft-h" className="text-sm font-bold text-primary">{draft.title}</h2>
          <ol className="grid gap-2">
            {draft.items.map((it, i) => (
              <li key={it.key} className={cn("grid gap-0.5", it.extra && !draft.values[it.key] && draft.ready && "opacity-60")}>
                <span className="text-xs font-semibold text-muted-foreground">{i + 1}. {it.label}</span>
                <span className={draft.values[it.key] ? "" : "text-muted-foreground"}>{draft.values[it.key] || (draft.ready ? "Skipped" : "…")}</span>
              </li>
            ))}
          </ol>
          {draft.ready && (
            <div className="grid grid-cols-2 gap-2">
              <Button type="button" onClick={() => finishDraft("save")} className="h-12 text-base">Save</Button>
              <Button type="button" variant="outline" onClick={() => finishDraft("cancel")} className="h-12 text-base">Cancel</Button>
            </div>
          )}
        </section>
      )}

      {shown && !draft && (
        <section aria-label="Patient" className="flex items-center gap-3 rounded-xl bg-card p-3 ring-1 ring-border">
          <BedNumber bed={shown.Bed} className="text-3xl text-primary" />
          <div className="grid min-w-0 flex-1 gap-1">
            <p className="truncate font-bold">{shown["Patient name"]}</p>
            <Allergies p={shown} className="text-xs" />
            <Flags p={shown} />
          </div>
          <a href={href("p", shown["Patient ID"])} className="min-h-11 content-center text-sm font-medium text-primary underline">Open card</a>
        </section>
      )}

      {log.length > 0 && (
        <ol aria-label="Conversation" className="grid gap-2">
          {log.slice(-6).map((l, i) => (
            <li key={i} className={cn("max-w-[85%] rounded-2xl px-3 py-2 text-sm", l.who === "you" ? "justify-self-end bg-primary text-primary-foreground" : "justify-self-start bg-muted")}>
              {l.text}
            </li>
          ))}
        </ol>
      )}

      <section aria-label="Try saying" className="grid gap-2">
        <p className="text-sm font-semibold text-muted-foreground">Try saying</p>
        <ul className="flex flex-wrap gap-2">
          {chips.map((c) => (
            <li key={c}>
              <button type="button" onClick={() => submit(c)} className="min-h-10 rounded-full border bg-card px-4 text-sm">{c}</button>
            </li>
          ))}
        </ul>
      </section>

      <form onSubmit={(e) => { e.preventDefault(); submit(typed); setTyped("") }} className="flex gap-2">
        <Input aria-label="Type a command or an answer" placeholder="Or type here" value={typed} onChange={(e) => setTyped(e.target.value)}
          className="h-12" autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="send" />
        <Button type="submit" aria-label="Send" className="h-12 px-4"><Send className="size-5" aria-hidden /></Button>
      </form>

      <div className="grid gap-2 text-sm">
        <div className="flex items-center justify-center gap-2" role="group" aria-label="Speaking language">
          {([["en-KE", "English"], ["sw-KE", "Kiswahili"]] as const).map(([v, l]) => (
            <button key={v} type="button" aria-pressed={settings.lang === v} onClick={() => setSettings({ ...settings, lang: v })}
              className={cn("min-h-10 rounded-full px-3", settings.lang === v ? "bg-secondary font-semibold text-secondary-foreground" : "text-muted-foreground")}>{l}</button>
          ))}
        </div>
        {canSpeak && (
          <label className="flex min-h-11 items-center justify-center gap-3">
            <input type="checkbox" checked={!quiet} onChange={(e) => setQuiet(!e.target.checked)} className="size-5 accent-[var(--primary)]" />
            Read answers aloud
          </label>
        )}
        <p className="text-center text-xs text-muted-foreground">
          Replies name patients and diagnoses, so use earphones on the ward. Chrome usually sends your voice to Google to turn it into words: ask for patients by bed number, and practise with made-up patients until your hospital has agreed to this.
        </p>
      </div>
    </div>
  )
}
