import { useState, type FormEvent } from "react"
import { ArrowRight, Mic } from "lucide-react"
import { QUESTIONS } from "@/lib/kardex"
import { href, useApp } from "@/lib/app"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Field } from "@/components/kardex"
import { HeroScene, StepArt } from "@/components/art"
import { cn } from "@/lib/utils"

const STEPS = [
  { art: "found", e: "Pale, sweating, pulse 112. Complained of a headache at 10:30." },
  { art: "did", e: "Gave paracetamol 1 g. Headache eased within the hour and she slept." },
  { art: "next", e: "Check her temperature at 14:00. Call the doctor if it is above 38." },
] as const

/** First open: the idea in four short screens, then the nurse's name so every note is signed. */
export function Welcome() {
  const { settings, setSettings, go } = useApp()
  const [step, setStep] = useState(0) // 0 hero, 1-3 the questions, 4 name
  const [error, setError] = useState("")
  const last = step === 4

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const name = String(new FormData(e.currentTarget).get("nurse") ?? "").trim()
    if (!name) { setError("Type your name. Every note is signed with it."); (e.currentTarget.elements.namedItem("nurse") as HTMLElement).focus(); return }
    setSettings({ ...settings, nurse: name })
    go(href())
  }

  return (
    <div className="grid gap-5 pt-1">
      <div className="flex items-center justify-between" aria-label={`Step ${step + 1} of 5`} role="group">
        <ol className="flex gap-1.5">
          {[0, 1, 2, 3, 4].map((i) => (
            <li key={i}><button type="button" aria-label={`Go to step ${i + 1}`} aria-current={i === step ? "step" : undefined} onClick={() => setStep(i)}
              className={cn("block h-2 rounded-full transition-all", i === step ? "w-8 bg-primary" : "w-2 bg-primary/25")} /></li>
          ))}
        </ol>
        {!last && <button type="button" className="min-h-10 px-2 text-sm font-semibold text-muted-foreground" onClick={() => setStep(4)}>Skip</button>}
      </div>

      <div key={step} className="slide-in grid gap-5">
        {step === 0 && (
          <>
            <HeroScene className="shadow-xl ring-1 ring-primary/20" />
            <section aria-labelledby="w-h" className="grid gap-3">
              <h1 id="w-h" className="text-[2.25rem] leading-[1.05] font-extrabold tracking-tight text-balance">Every patient, every shift. Three questions.</h1>
              <p className="text-lg text-muted-foreground">KARDEX is the shift note, made short enough to finish. Speak or type, and it signs and times the note for you.</p>
            </section>
          </>
        )}
        {step >= 1 && step <= 3 && (() => {
          const q = QUESTIONS[step - 1], s = STEPS[step - 1]
          return (
            <section aria-labelledby="q-h" className="grid gap-4">
              <StepArt step={s.art} className="shadow-xl ring-1 ring-primary/20" />
              <div className="grid gap-2">
                <p className="text-sm font-bold text-primary">Question {step} of 3</p>
                <h1 id="q-h" className="text-3xl leading-tight font-extrabold tracking-tight text-balance">{q.q}</h1>
              </div>
              <figure className="rounded-2xl bg-card p-4 ring-1 ring-border" data-spot>
                <figcaption className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-muted-foreground"><Mic className="size-3.5" aria-hidden /> Spoken or typed, in English or Kiswahili</figcaption>
                <p className="text-lg leading-snug">{s.e}</p>
              </figure>
            </section>
          )
        })()}
        {last && (
          <form onSubmit={submit} noValidate className="grid gap-4" aria-label="Start using KARDEX">
            <div className="sky grid gap-1 rounded-3xl p-5 shadow-xl">
              <h1 className="text-3xl leading-tight font-extrabold tracking-tight">Who is on shift?</h1>
              <p className="opacity-80">Your name signs every note you write.</p>
            </div>
            <Field label="Your name" required error={error} help="As it should appear on your notes, like Nurse Achieng Otieno.">
              {(a) => <Input {...a} name="nurse" defaultValue={settings.nurse} autoComplete="name" autoCapitalize="words" className="h-12" onInput={() => setError("")} enterKeyHint="go" />}
            </Field>
            <Button type="submit" className="h-12 text-base">Open the ward</Button>
            <p className="text-sm text-muted-foreground">You'll start with three made-up patients to practise on. Connect your ward's Google Sheet in Settings when you're ready.</p>
          </form>
        )}
      </div>

      {!last && (
        <div className="flex gap-3">
          {step > 0 && <Button type="button" variant="outline" className="h-12" onClick={() => setStep(step - 1)}>Back</Button>}
          <Button type="button" className="h-12 flex-1 text-base" onClick={() => setStep(step + 1)}>
            {step === 0 ? "See how it works" : step === 3 ? "Start" : "Next"} <ArrowRight className="size-5" aria-hidden />
          </Button>
        </div>
      )}
    </div>
  )
}
