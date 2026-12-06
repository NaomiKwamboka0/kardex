import { useEffect, useRef, useState } from "react"
import { ArrowLeft, Check, Mic, Square, Table2, X } from "lucide-react"
import { toast } from "sonner"
import { KardexError, QUESTIONS, SHIFTS, cleanValue, localNow, noteRow, notesFor, shiftAt, type Row } from "@/lib/kardex"
import { LEGACY_SETUP } from "@/lib/setup"
import { FieldInput } from "@/components/fields"
import { add } from "@/lib/store"
import { href, useApp } from "@/lib/app"
import { useSpeech } from "@/hooks/use-speech"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { Allergies, BedNumber } from "@/components/kardex"

/**
 * The shift note, one question per screen, then a check before saving.
 * The three questions are a real sequence, so they are numbered. The ward's own note columns
 * (vital signs and the like) come next on one screen, all optional.
 */
export function NoteFlow({ id, corrects }: { id: string; corrects?: string }) {
  const { data, settings, setSettings, now, go, reload } = useApp()
  const p = data.patients.find((x) => x["Patient ID"] === id)
  const old = corrects ? data.notes.find((n) => n["Note ID"] === corrects) : undefined
  const cur = shiftAt(now)
  const [step, setStep] = useState(0)
  const [answers, setAnswers] = useState<Record<string, string>>(() =>
    Object.fromEntries(QUESTIONS.map((q) => [q.k, old?.[q.col] ?? ""])))
  const [when, setWhen] = useState({ shift_date: old?.["Shift date"] ?? cur.date, shift: old?.Shift ?? cur.shift })
  const [earlier, setEarlier] = useState(false)
  const [missing, setMissing] = useState(false)
  const [saving, setSaving] = useState(false)
  const fields = (settings.setup ?? LEGACY_SETUP).note
  const [extra, setExtra] = useState<Record<string, string>>(() => Object.fromEntries(fields.map((f) => [f.label, old?.[f.label] ?? ""])))
  const [extraErr, setExtraErr] = useState<Record<string, string>>({})
  const MORE = fields.length ? 3 : -1 // the screen for the ward's own columns, if it has any
  const CHECK = fields.length ? 4 : 3
  const speech = useSpeech()
  const box = useRef<HTMLTextAreaElement>(null)
  const status = useRef<HTMLParagraphElement>(null)

  useEffect(() => { if (step < 3) box.current?.focus() }, [step])
  // stop the mic only when leaving the note, not on every redraw
  const stopSpeech = speech.stop
  useEffect(() => stopSpeech, [stopSpeech])
  // while she records into the ward sheet, pull it again now and then, so other nurses' notes show up too
  const recording = Boolean(speech.active)
  useEffect(() => {
    if (!recording || settings.mode !== "sheet") return
    const t = setInterval(() => { reload().catch(() => {}) }, 20000)
    return () => clearInterval(t)
  }, [recording, settings.mode, reload])

  if (!p) return <a className="text-primary underline" href={href()}>Back to the ward</a>

  const q = QUESTIONS[Math.min(step, 2)]
  const done = (k: string) => answers[k].trim().length > 0
  const back = () => { speech.stop(); if (step === 0) go(href("p", id)); else setStep(step - 1) }
  const next = () => {
    speech.stop()
    if (step === MORE) {
      const errs: Record<string, string> = {}
      for (const f of fields) { try { cleanValue(extra[f.label], f) } catch (x) { errs[f.label] = (x as Error).message } }
      setExtraErr(errs)
      if (!Object.keys(errs).length) setStep(CHECK)
      return
    }
    if (!done(q.k)) { setMissing(true); box.current?.focus(); return }
    setMissing(false)
    setStep(step + 1)
  }
  const speak = () => speech.listen(q.k, settings.lang, (t) => setAnswers((a) => ({ ...a, [q.k]: (a[q.k] ? a[q.k].trimEnd() + " " : "") + t.trim() })))

  async function save() {
    setSaving(true)
    try {
      const row = noteRow({ ...answers, extra, ...(earlier || old ? when : {}), patient_id: id, corrects }, settings.nurse, localNow(), data.patients, data.notes, fields)
      const { queued } = await add("notes", row)
      await reload()
      toast.success(row["Late entry"] ? "Saved, marked as written late" : "Note saved and signed",
        { description: queued ? "Saved on this phone. It goes to the sheet when you're back online." : `${row["Note ID"]} · ${settings.nurse}` })
      go(href("p", id))
    } catch (x) {
      toast.error(x instanceof KardexError ? x.message : "Couldn't save the note. Try again.")
      setSaving(false)
    }
  }

  return (
    <div className="grid gap-5">
      <div className="flex items-center justify-between">
        <button type="button" onClick={back} className="flex min-h-11 items-center gap-1 text-sm font-medium text-primary">
          <ArrowLeft className="size-4" aria-hidden /> {step === 0 ? "Cancel" : "Back"}
        </button>
        <ol className="flex gap-1.5" aria-label="Progress">
          {Array.from({ length: CHECK + 1 }, (_, i) => i).map((i) => (
            <li key={i} aria-current={i === step ? "step" : undefined}
              className={cn("h-2 rounded-full transition-all", i === step ? "w-8 bg-primary" : i < step ? "w-2 bg-primary/60" : "w-2 bg-muted-foreground/25")}>
              <span className="sr-only">{i < 3 ? `Question ${i + 1}` : i === MORE ? "Ward's own columns" : "Check and save"}</span>
            </li>
          ))}
        </ol>
      </div>

      <div className="flex items-center gap-3 rounded-xl bg-card p-3 ring-1 ring-border">
        <BedNumber bed={p.Bed} className="text-3xl text-primary" />
        <div className="min-w-0">
          <p className="truncate font-bold">{p["Patient name"]}</p>
          <Allergies p={p} className="text-xs" />
        </div>
      </div>

      {old && <p className="rounded-lg bg-accent p-3 text-sm text-accent-foreground">You're correcting note {old["Note ID"]}. The old note stays on her record, marked as corrected.</p>}

      {step < 3 ? (
        <section aria-labelledby="q-h" className="grid gap-4">
          <div>
            <p className="text-sm font-semibold text-muted-foreground">Question {step + 1} of 3</p>
            <h1 id="q-h" className="text-[1.75rem] leading-tight font-extrabold tracking-tight text-balance">{q.q}</h1>
          </div>
          <Textarea ref={box} id={`a-${q.k}`} aria-labelledby="q-h" aria-describedby={`hint-${q.k}${missing ? ` miss-${q.k}` : ""}`}
            aria-invalid={missing || undefined} value={answers[q.k]} rows={5}
            onChange={(e) => { setAnswers({ ...answers, [q.k]: e.target.value }); if (missing) setMissing(false) }}
            className="min-h-40 text-base leading-relaxed" />
          <p id={`hint-${q.k}`} className="-mt-2 text-sm text-muted-foreground">{q.hint}</p>
          {missing && <p id={`miss-${q.k}`} role="alert" className="-mt-2 text-sm font-medium text-destructive">Answer this question to go on.</p>}

          {speech.supported && (
            <div className="grid gap-2">
              <button type="button" onClick={speak} aria-pressed={speech.active === q.k}
                className={cn("flex min-h-16 items-center justify-center gap-3 rounded-2xl text-lg font-bold transition-colors",
                  speech.active === q.k ? "bg-destructive text-white" : "bg-primary/10 text-primary")}>
                {speech.active === q.k ? <><Square className="size-5 fill-current" aria-hidden /> Stop</> : <><Mic className="size-6" aria-hidden /> Speak your answer</>}
              </button>
              <div className="flex items-center justify-center gap-2 text-sm" role="group" aria-label="Speaking language">
                {([["en-KE", "English"], ["sw-KE", "Kiswahili"]] as const).map(([v, l]) => (
                  <button key={v} type="button" aria-pressed={settings.lang === v} onClick={() => setSettings({ ...settings, lang: v })}
                    className={cn("min-h-10 rounded-full px-3", settings.lang === v ? "bg-secondary font-semibold text-secondary-foreground" : "text-muted-foreground")}>{l}</button>
                ))}
              </div>
              {speech.active === q.k && (
                <p aria-live="polite" className="flex items-start gap-2 rounded-xl bg-destructive/10 p-3 text-sm">
                  <span className="mt-1.5 size-2.5 shrink-0 animate-pulse rounded-full bg-destructive" aria-hidden />
                  <span><span className="font-semibold">Listening.</span> {speech.interim || "Speak now…"}</span>
                </p>
              )}
              {speech.error && <p role="status" className="text-center text-sm text-destructive">{speech.error}</p>}
            </div>
          )}

          <SheetLive answers={answers} heard={speech.active ? { k: speech.active, t: speech.interim } : undefined}
            patient={p} nurse={settings.nurse} shift={`${when.shift}, ${when.shift_date}`} toSheet={settings.mode === "sheet"}
            pending={data.pending} recent={notesFor(id, data.notes).slice(0, 2)} />

          <Button type="button" onClick={next} className="h-12 text-base">{step < 2 ? "Next question" : MORE > 0 ? "Next" : "Check the note"}</Button>
        </section>
      ) : step === MORE ? (
        <section aria-labelledby="more-h" className="grid gap-4">
          <div>
            <p className="text-sm font-semibold text-muted-foreground">Your ward also records</p>
            <h1 id="more-h" className="text-[1.75rem] leading-tight font-extrabold tracking-tight">Anything else this shift?</h1>
            <p className="text-sm text-muted-foreground">Fill in what you checked. Leave the rest empty.</p>
          </div>
          {fields.map((f) => (
            <FieldInput key={f.label} f={f} value={extra[f.label] ?? ""} error={extraErr[f.label]}
              onChange={(v) => { setExtra((x) => ({ ...x, [f.label]: v })); setExtraErr(({ [f.label]: _, ...r }) => r) }} />
          ))}
          <Button type="button" onClick={next} className="h-12 text-base">Check the note</Button>
        </section>
      ) : (
        <section aria-labelledby="check-h" className="grid gap-4">
          <h1 id="check-h" className="text-[1.75rem] leading-tight font-extrabold tracking-tight">Check, then save</h1>
          <dl className="grid gap-3 rounded-xl bg-card p-4 ring-1 ring-border">
            {QUESTIONS.map((qq, i) => (
              <div key={qq.k} className="grid gap-0.5">
                <dt className="flex items-center justify-between text-xs font-semibold text-primary">
                  {i + 1}. {qq.q}
                  <button type="button" className="min-h-9 px-2 text-xs underline" onClick={() => setStep(i)}>Change</button>
                </dt>
                <dd>{answers[qq.k]}</dd>
              </div>
            ))}
            {fields.some((f) => extra[f.label]) && (
              <div className="grid gap-0.5">
                <dt className="flex items-center justify-between text-xs font-semibold text-primary">
                  Your ward's columns
                  <button type="button" className="min-h-9 px-2 text-xs underline" onClick={() => setStep(MORE)}>Change</button>
                </dt>
                <dd>{fields.filter((f) => extra[f.label]).map((f) => `${f.label}: ${extra[f.label]}`).join("; ")}</dd>
              </div>
            )}
          </dl>

          {!old && (
            <div className="grid gap-3">
              <label className="flex min-h-11 items-center gap-3 text-sm">
                <input type="checkbox" checked={earlier} onChange={(e) => setEarlier(e.target.checked)} className="size-5 accent-[var(--primary)]" />
                This note is for an earlier shift
              </label>
              {earlier && (
                <div className="grid grid-cols-2 gap-3 rounded-xl bg-muted p-3">
                  <label className="grid gap-1 text-sm font-semibold">Shift date
                    <input type="date" value={when.shift_date} max={cur.date} onChange={(e) => setWhen({ ...when, shift_date: e.target.value })} className="h-11 rounded-md border bg-background px-2 font-normal" />
                  </label>
                  <label className="grid gap-1 text-sm font-semibold">Shift
                    <select value={when.shift} onChange={(e) => setWhen({ ...when, shift: e.target.value })} className="h-11 rounded-md border bg-background px-2 font-normal">
                      {SHIFTS.map((s) => <option key={s}>{s}</option>)}
                    </select>
                  </label>
                  <p className="col-span-2 text-xs text-muted-foreground">It will be marked as written late, with the real time it was saved.</p>
                </div>
              )}
            </div>
          )}

          <p ref={status} className="flex items-center gap-2 text-sm text-muted-foreground">
            <Check className="size-4 text-primary" aria-hidden /> Signed as {settings.nurse}. The time is added when you save.
          </p>
          <Button type="button" onClick={save} disabled={saving} className="h-14 text-lg">{saving ? "Saving…" : "Save note"}</Button>
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><X className="size-3.5" aria-hidden /> Saved notes can't be edited. If something is wrong later, correct it.</p>
        </section>
      )}
    </div>
  )
}

/**
 * The note as it will land in the ward sheet's "Shift notes" tab, filling in live while she speaks,
 * with the last notes already in the sheet for this patient underneath.
 */
function SheetLive({ answers, heard, patient, nurse, shift, toSheet, pending, recent }: {
  answers: Record<string, string>; heard?: { k: string; t: string }; patient: Row; nurse: string; shift: string
  toSheet: boolean; pending: number; recent: Row[]
}) {
  const cell = (k: string) => [answers[k], heard?.k === k ? heard.t : ""].filter(Boolean).join(" ")
  const rows: [string, string, boolean][] = [
    ["Patient", `${patient["Patient name"]} · Bed ${patient.Bed}`, false],
    ["Shift", shift, false],
    ...QUESTIONS.map((q): [string, string, boolean] => [q.col, cell(q.k), heard?.k === q.k]),
    ["Written by", nurse || "Your name (Settings)", false],
  ]
  return (
    <section aria-labelledby="sheet-h" className="grid gap-3 rounded-2xl bg-card p-3 ring-1 ring-border">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="sheet-h" className="flex items-center gap-2 text-sm font-bold">
          <Table2 className="size-4 text-primary" aria-hidden /> {toSheet ? "Going into the ward sheet" : "Going onto this phone (practice)"}
        </h2>
        <span className={cn("rounded-full px-2 py-0.5 text-xs font-semibold", heard ? "bg-destructive text-white" : "bg-muted text-muted-foreground")}>
          {heard ? "● Recording" : "Shift notes tab"}
        </span>
      </div>
      <table className="w-full text-sm">
        <tbody>
          {rows.map(([h, v, live]) => (
            <tr key={h} className="border-t first:border-t-0">
              <th scope="row" className="w-[38%] py-1.5 pr-2 text-left align-top text-xs font-semibold text-muted-foreground">{h}</th>
              <td className={cn("py-1.5 align-top break-words", !v && "text-muted-foreground/60", live && "text-primary")}>
                {v || "—"}{live && <span className="ml-0.5 inline-block h-4 w-0.5 animate-pulse bg-primary align-middle" aria-hidden />}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-xs text-muted-foreground">
        The time and note ID are added when you save.{toSheet && pending > 0 ? ` ${pending} waiting to send.` : ""}
      </p>
      {recent.length > 0 && (
        <details className="text-sm">
          <summary className="min-h-10 cursor-pointer content-center font-semibold text-primary">Already in the sheet for her ({recent.length})</summary>
          <ol className="grid gap-2 pt-1">
            {recent.map((n) => (
              <li key={n["Note ID"]} className="rounded-lg bg-muted p-2">
                <p className="text-xs font-semibold">{n.Shift}, {n["Shift date"]} · {n["Written by"]}</p>
                <p className="line-clamp-2 text-xs">{n["Next nurse"]}</p>
              </li>
            ))}
          </ol>
        </details>
      )}
    </section>
  )
}
