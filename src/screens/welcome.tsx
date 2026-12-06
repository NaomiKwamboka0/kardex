import { useState, type FormEvent } from "react"
import { QUESTIONS } from "@/lib/kardex"
import { href, useApp } from "@/lib/app"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Field } from "@/components/kardex"

/** First open: what KARDEX asks, and the nurse's name so every note is signed. */
export function Welcome() {
  const { settings, setSettings, go } = useApp()
  const [error, setError] = useState("")

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const name = String(new FormData(e.currentTarget).get("nurse") ?? "").trim()
    if (!name) { setError("Type your name. Every note is signed with it."); (e.currentTarget.elements.namedItem("nurse") as HTMLElement).focus(); return }
    setSettings({ ...settings, nurse: name })
    go(href())
  }

  return (
    <div className="grid gap-8 pt-4">
      <section aria-labelledby="w-h" className="grid gap-4">
        <h1 id="w-h" className="text-[2.25rem] leading-[1.05] font-extrabold tracking-tight text-balance">
          Every patient, every shift. Three questions.
        </h1>
        <p className="text-lg text-muted-foreground">KARDEX is the shift note, made short enough to finish. Speak or type, and it signs and times the note for you.</p>
      </section>

      <ol className="grid gap-3" aria-label="The three questions">
        {QUESTIONS.map((q, i) => (
          <li key={q.k} className="flex items-baseline gap-4 rounded-xl bg-card p-4 ring-1 ring-border">
            <span className="bed-num text-4xl font-extrabold text-primary">{i + 1}</span>
            <span className="text-lg leading-snug font-bold">{q.q}</span>
          </li>
        ))}
      </ol>

      <form onSubmit={submit} noValidate className="grid gap-3" aria-label="Start using KARDEX">
        <Field label="Your name" required error={error} help="As it should appear on your notes, like Nurse Achieng Otieno.">
          {(a) => <Input {...a} name="nurse" defaultValue={settings.nurse} autoComplete="name" autoCapitalize="words" className="h-12" onInput={() => setError("")} enterKeyHint="go" />}
        </Field>
        <Button type="submit" className="h-12 text-base">Open the ward</Button>
        <p className="text-sm text-muted-foreground">You'll start with three made-up patients to practise on. Connect your ward's Google Sheet in Settings when you're ready.</p>
      </form>
    </div>
  )
}
