import { useState, type FormEvent } from "react"
import { Check, Lock, Mic, Plus, Square, X } from "lucide-react"
import type { Field, FieldType } from "@/lib/kardex"
import { applyRequest, describeApplied, labelProblem, library, suggested, type WardKind } from "@/lib/setup"
import { useSpeech } from "@/hooks/use-speech"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

const TYPES: [FieldType, string][] = [["text", "Words"], ["number", "Number"], ["yesno", "Yes or no"], ["choice", "Pick one"]]

const CORE = {
  patient: "Name, age, sex, ward, bed, diagnosis and allergies are on every card.",
  note: "Every note asks the three questions: what you found, what you did and how she responded, and what the next nurse must do.",
}
const EXAMPLE = { patient: "next of kin phone, blood group, NHIF", note: "blood sugar, fluids in and out, pain score" }

/**
 * Choose a ward's columns: tick suggestions for this kind of ward, open the full list,
 * or type or say what else the ward records. Anything not in the list becomes the ward's own column.
 */
export function ColumnPicker({ kind, ward, value, onChange, lang }: {
  kind: "patient" | "note"; ward: WardKind; value: Field[]; onChange: (f: Field[]) => void; lang: string
}) {
  const [text, setText] = useState("")
  const [said, setSaid] = useState("")
  const speech = useSpeech()
  const on = new Set(value.map((f) => f.label))
  const lib = library(kind)
  const sugg = new Set(suggested(kind, ward).map((f) => f.label))
  const top = lib.filter((f) => sugg.has(f.label))
  const more = lib.filter((f) => !sugg.has(f.label))
  const own = value.filter((f) => !lib.some((l) => l.label === f.label))

  const toggle = (f: Field) => onChange(on.has(f.label) ? value.filter((x) => x.label !== f.label) : [...value, (({ say: _s, for: _w, ...x }) => x)(f as Field & { say: string[]; for: string[] })])
  const ask = (words: string) => {
    if (!words.trim()) return
    const { fields, done } = applyRequest(words, kind, value)
    onChange(fields)
    setSaid(describeApplied(done))
  }
  const submit = (e: FormEvent) => { e.preventDefault(); ask(text); setText("") }
  const listenKey = `cols-${kind}`
  const speak = () => speech.listen(listenKey, lang, (t) => { setText(t); ask(t) })
  const update = (label: string, patch: Partial<Field>) => onChange(value.map((f) => (f.label === label ? { ...f, ...patch } : f)))

  // a plain function, not a component, so a chip keeps keyboard focus when it is toggled
  const chip = (f: Field) => (
    <li key={f.label}>
      <button type="button" aria-pressed={on.has(f.label)} onClick={() => toggle(f)}
        className={cn("flex min-h-11 items-center gap-1.5 rounded-full border px-3.5 text-sm transition-colors",
          on.has(f.label) ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:border-primary/50")}>
        {on.has(f.label) ? <Check className="size-4" aria-hidden /> : <Plus className="size-4 opacity-60" aria-hidden />}{f.label}
      </button>
    </li>
  )

  return (
    <div className="grid gap-5">
      <p className="flex items-start gap-2 rounded-xl bg-muted p-3 text-sm text-muted-foreground">
        <Lock className="mt-0.5 size-4 shrink-0" aria-hidden />{CORE[kind]}
      </p>

      <section aria-labelledby={`${kind}-sugg`} className="grid gap-2">
        <h3 id={`${kind}-sugg`} className="font-bold">{ward === "Other" ? "Most wards keep" : `Suggested for ${ward.toLowerCase()} wards`}</h3>
        <ul className="flex flex-wrap gap-2">{top.map(chip)}</ul>
      </section>

      <details className="group grid gap-2">
        <summary className="min-h-11 cursor-pointer content-center text-sm font-semibold text-primary">More columns ({more.length})</summary>
        <ul className="mt-2 flex flex-wrap gap-2">{more.map(chip)}</ul>
      </details>

      <section aria-labelledby={`${kind}-own`} className="grid gap-3 rounded-2xl bg-card p-4 ring-1 ring-border">
        <div>
          <h3 id={`${kind}-own`} className="font-bold">Anything else your ward records?</h3>
          <p className="text-sm text-muted-foreground">Type it or say it, like "{EXAMPLE[kind]}". KARDEX ticks what it knows and adds the rest as your own columns.</p>
        </div>
        <form onSubmit={submit} className="flex gap-2">
          <Input aria-label={`Columns to add to the ${kind === "patient" ? "patient card" : "shift note"}`} value={text} onChange={(e) => setText(e.target.value)}
            placeholder={EXAMPLE[kind]} className="h-12 flex-1" autoComplete="off" enterKeyHint="done" />
          {speech.supported && (
            <Button type="button" variant={speech.active === listenKey ? "destructive" : "outline"} className="h-12 px-3" onClick={speak}
              aria-label={speech.active === listenKey ? "Stop listening" : "Say the columns"} aria-pressed={speech.active === listenKey}>
              {speech.active === listenKey ? <Square className="size-4 fill-current" aria-hidden /> : <Mic className="size-5" aria-hidden />}
            </Button>
          )}
          <Button type="submit" className="h-12">Add</Button>
        </form>
        <p role="status" className={cn("text-sm", said ? "font-medium text-primary" : "sr-only")}>{said}</p>
        {speech.error && <p className="text-sm text-destructive">{speech.error}</p>}

        {own.length > 0 && (
          <ul className="grid gap-2" aria-label="Your own columns">
            {own.map((f) => (
              <li key={f.label} className="grid gap-2 rounded-xl bg-muted/60 p-3">
                <div className="flex items-center gap-2">
                  <span className="min-w-0 flex-1 truncate font-semibold">{f.label}</span>
                  <select aria-label={`Kind of answer for ${f.label}`} value={f.type === "multi" ? "choice" : f.type}
                    onChange={(e) => update(f.label, { type: e.target.value as FieldType, options: e.target.value === "choice" ? f.options ?? [] : undefined })}
                    className="h-10 rounded-md border bg-background px-2 text-sm">
                    {TYPES.map(([t, l]) => <option key={t} value={t}>{l}</option>)}
                  </select>
                  <button type="button" onClick={() => onChange(value.filter((x) => x.label !== f.label))} aria-label={`Remove ${f.label}`}
                    className="grid size-10 place-items-center rounded-md text-muted-foreground hover:text-destructive"><X className="size-4" aria-hidden /></button>
                </div>
                {(f.type === "choice" || f.type === "multi") && (
                  <Input aria-label={`Answers to pick from for ${f.label}, separated by commas`} placeholder="Answers to pick from, separated by commas"
                    defaultValue={(f.options ?? []).join(", ")} className="h-10 bg-background"
                    onBlur={(e) => update(f.label, { options: e.target.value.split(",").map((s) => s.trim()).filter(Boolean).slice(0, 12) })} />
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <p className="text-sm text-muted-foreground" aria-live="polite">
        {value.length ? `${value.length} column${value.length > 1 ? "s" : ""} chosen.` : "No extra columns. That's fine: the core is enough to start."}
      </p>
    </div>
  )
}

/** Check a column list before going on. Returns the first problem, or "". */
export function columnsProblem(kind: "patient" | "note", fields: Field[]): string {
  for (let i = 0; i < fields.length; i++) {
    const p = labelProblem(fields[i].label, kind, fields.slice(0, i))
    if (p) return p
    if (fields[i].type === "choice" && !(fields[i].options ?? []).length) return `Add the answers to pick from for "${fields[i].label}", or make it Words.`
  }
  return ""
}
