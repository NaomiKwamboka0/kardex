import { useEffect, useRef, useState } from "react"
import { ArrowLeft, Check, Mic, Square, X } from "lucide-react"
import { toast } from "sonner"
import { KardexError, QUESTIONS, SHIFTS, localNow, noteRow, shiftAt } from "@/lib/kardex"
import { add } from "@/lib/store"
import { href, useApp } from "@/lib/app"
import { useSpeech } from "@/hooks/use-speech"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { Allergies, BedNumber } from "@/components/kardex"

/**
 * The shift note, one question per screen, then a check before saving.
 * The three questions are a real sequence, so they are numbered.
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
  const speech = useSpeech()
  const box = useRef<HTMLTextAreaElement>(null)
  const status = useRef<HTMLParagraphElement>(null)

  useEffect(() => { if (step < 3) box.current?.focus() }, [step])
  useEffect(() => () => speech.stop(), [speech])

  if (!p) return <a className="text-primary underline" href={href()}>Back to the ward</a>

  const q = QUESTIONS[step]
  const done = (k: string) => answers[k].trim().length > 0
  const back = () => { speech.stop(); if (step === 0) go(href("p", id)); else setStep(step - 1) }
  const next = () => {
    speech.stop()
    if (!done(q.k)) { setMissing(true); box.current?.focus(); return }
    setMissing(false)
    setStep(step + 1)
  }
  const speak = () => speech.listen(q.k, settings.lang, (t) => setAnswers((a) => ({ ...a, [q.k]: (a[q.k] ? a[q.k].trimEnd() + " " : "") + t.trim() })))

  async function save() {
    setSaving(true)
    try {
      const row = noteRow({ ...answers, ...(earlier || old ? when : {}), patient_id: id, corrects }, settings.nurse, localNow(), data.patients, data.notes)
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
          {[0, 1, 2, 3].map((i) => (
            <li key={i} aria-current={i === step ? "step" : undefined}
              className={cn("h-2 rounded-full transition-all", i === step ? "w-8 bg-primary" : i < step ? "w-2 bg-primary/60" : "w-2 bg-muted-foreground/25")}>
              <span className="sr-only">{i < 3 ? `Question ${i + 1}` : "Check and save"}</span>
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
              {speech.error && <p role="status" className="text-center text-sm text-destructive">{speech.error}</p>}
            </div>
          )}

          <Button type="button" onClick={next} className="h-12 text-base">{step < 2 ? "Next question" : "Check the note"}</Button>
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
