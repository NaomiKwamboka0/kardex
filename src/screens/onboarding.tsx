import { useState, type FormEvent, type ReactNode } from "react"
import { ArrowLeft, ClipboardCopy, Hospital, Link2, NotebookPen } from "lucide-react"
import { toast } from "sonner"
import CODE from "../../apps_script/Code.gs?raw"
import { PRACTICE_SETUP, WARD_KINDS, startSetup, type WardKind, type WardSetup } from "@/lib/setup"
import { fetchSetup, pushSetup, testSheet } from "@/lib/store"
import { href, useApp } from "@/lib/app"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Field } from "@/components/kardex"
import { ColumnPicker, columnsProblem } from "@/components/column-picker"

type Path = "setup" | "join" | "practise"
type Step = "path" | "ward" | "patient" | "note" | "sheet" | "join" | "name"
const SETUP_STEPS: Step[] = ["ward", "patient", "note", "sheet", "name"]
const SHEET_URL = /^https:\/\/script\.google(usercontent)?\.com\/.+\/exec$/

/**
 * After the welcome screens: set up a ward (its kind and its columns), join a ward that is already set up,
 * or practise with made-up patients. Ends with the nurse's name, so every note is signed.
 */
export function Onboarding() {
  const { settings, setSettings, go } = useApp()
  const [path, setPath] = useState<Path>("setup")
  const [step, setStep] = useState<Step>("path")
  const [history, setHistory] = useState<Step[]>([])
  const [ward, setWard] = useState(settings.setup?.ward ?? "")
  const [kind, setKind] = useState<WardKind | "">(settings.setup?.kind ?? "")
  const [setup, setSetup] = useState<WardSetup | null>(null)
  const [where, setWhere] = useState<"phone" | "sheet">("phone")
  const [url, setUrl] = useState(settings.url)
  const [secret, setSecret] = useState(settings.secret)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)

  const to = (s: Step) => { setHistory((h) => [...h, step]); setErrors({}); setStep(s); scrollTo(0, 0) }
  const back = () => { const h = [...history]; const s = h.pop(); setHistory(h); setErrors({}); if (s) setStep(s) }

  function choosePath(p: Path) {
    setPath(p)
    to(p === "setup" ? "ward" : p === "join" ? "join" : "name")
  }

  function wardNext(e: FormEvent) {
    e.preventDefault()
    const errs: Record<string, string> = {}
    if (!ward.trim()) errs.ward = "Type the ward's name, like Maternity 2 or Ward 7."
    if (!kind) errs.kind = "Choose the kind of ward. It decides which columns are suggested."
    setErrors(errs)
    if (Object.keys(errs).length) return
    // keep the nurse's picks if she only went back to fix the name
    if (!setup || setup.kind !== kind) setSetup(startSetup(ward.trim(), kind as WardKind))
    else setSetup({ ...setup, ward: ward.trim() })
    to("patient")
  }

  function columnsNext(k: "patient" | "note") {
    const p = columnsProblem(k, setup![k])
    if (p) { setErrors({ cols: p }); return }
    to(k === "patient" ? "note" : "sheet")
  }

  async function connect(e: FormEvent) {
    e.preventDefault()
    if (where === "phone") return to("name")
    const errs = sheetErrors()
    setErrors(errs)
    if (Object.keys(errs).length) return
    setBusy(true)
    try {
      await testSheet(url.trim(), secret)
      await pushSetup(url.trim(), secret, setup!)
      toast.success("Columns saved in the ward sheet")
      to("name")
    } catch (x) {
      setErrors({ url: `The sheet didn't take the setup: ${(x as Error).message}` })
    }
    setBusy(false)
  }

  async function join(e: FormEvent) {
    e.preventDefault()
    const errs = sheetErrors()
    setErrors(errs)
    if (Object.keys(errs).length) return
    setBusy(true)
    try {
      const s = await fetchSetup(url.trim(), secret)
      if (!s) setErrors({ url: "This sheet has no ward setup yet. Ask your in-charge to set the ward up in KARDEX first, or go back and choose Set up my ward." })
      else { setSetup(s); to("name") }
    } catch (x) {
      setErrors({ url: `The sheet didn't answer: ${(x as Error).message}` })
    }
    setBusy(false)
  }

  function sheetErrors() {
    const errs: Record<string, string> = {}
    if (!SHEET_URL.test(url.trim())) errs.url = "Paste the web app link. It ends in /exec."
    if (!secret.trim()) errs.secret = "Paste the secret from the Apps Script log."
    return errs
  }

  function finish(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const name = String(new FormData(e.currentTarget).get("nurse") ?? "").trim()
    if (!name) { setErrors({ nurse: "Type your name. Every note is signed with it." }); (e.currentTarget.elements.namedItem("nurse") as HTMLElement).focus(); return }
    const sheet = path === "join" || (path === "setup" && where === "sheet")
    setSettings({ ...settings, nurse: name, setup: path === "practise" ? PRACTICE_SETUP : setup!,
      mode: sheet ? "sheet" : "demo", url: sheet ? url.trim() : settings.url, secret: sheet ? secret : settings.secret })
    go(href())
  }

  const n = SETUP_STEPS.indexOf(step)
  const progress = path === "setup" && n >= 0 ? `Step ${n + 1} of ${SETUP_STEPS.length}` : ""

  return (
    <div className="grid gap-5">
      {step !== "path" && (
        <div className="flex items-center justify-between">
          <button type="button" onClick={back} className="flex min-h-11 items-center gap-1 text-sm font-medium text-primary">
            <ArrowLeft className="size-4" aria-hidden /> Back
          </button>
          {progress && <p className="text-sm font-semibold text-muted-foreground">{progress}</p>}
        </div>
      )}

      <div key={step} className="slide-in grid gap-5">
        {step === "path" && (
          <section aria-labelledby="path-h" className="grid gap-4">
            <Heading id="path-h" title="How are you starting?" sub="You can change this later in Settings." />
            <div className="grid gap-3">
              <PathCard icon={<Hospital className="size-6" aria-hidden />} title="Set up my ward" onClick={() => choosePath("setup")}
                text="For the in-charge. Choose what your ward records on each card and in each note." />
              <PathCard icon={<Link2 className="size-6" aria-hidden />} title="Join my ward" onClick={() => choosePath("join")}
                text="Your ward is already on KARDEX. Paste the sheet link and secret from your in-charge." />
              <PathCard icon={<NotebookPen className="size-6" aria-hidden />} title="Practise first" onClick={() => choosePath("practise")}
                text="Three made-up patients on this phone. Nothing is shared." />
            </div>
          </section>
        )}

        {step === "ward" && (
          <form onSubmit={wardNext} noValidate className="grid gap-5" aria-labelledby="ward-h">
            <Heading id="ward-h" title="Your ward" sub="KARDEX suggests columns for this kind of ward. You choose what stays." />
            <Field label="Ward name" required error={errors.ward}>
              {(a) => <Input {...a} value={ward} onChange={(e) => setWard(e.target.value)} placeholder="Maternity 2" className="h-12" autoCapitalize="words" />}
            </Field>
            <fieldset className="grid gap-2" aria-describedby={errors.kind ? "kind-err" : undefined}>
              <legend className="mb-1 text-sm font-semibold">Kind of ward <span className="text-destructive" aria-hidden>*</span></legend>
              <div className="grid grid-cols-2 gap-2">
                {WARD_KINDS.map((k) => (
                  <label key={k} className={cn("flex min-h-12 items-center gap-2 rounded-xl border bg-card px-3 font-medium", kind === k && "border-primary bg-primary/5")}>
                    <input type="radio" name="kind" value={k} checked={kind === k} onChange={() => { setKind(k); setErrors(({ kind: _, ...r }) => r) }} className="size-4 accent-[var(--primary)]" />{k}
                  </label>
                ))}
              </div>
              {errors.kind && <p id="kind-err" className="text-xs font-medium text-destructive">{errors.kind}</p>}
            </fieldset>
            <Button type="submit" className="h-12 text-base">Choose the columns</Button>
          </form>
        )}

        {(step === "patient" || step === "note") && setup && (
          <section aria-labelledby="cols-h" className="grid gap-5">
            <Heading id="cols-h" title={step === "patient" ? "The patient card" : "Every shift note"}
              sub={step === "patient" ? "What your ward keeps about each patient, beyond the basics." : "What nurses record each shift, next to the three questions."} />
            <ColumnPicker kind={step} ward={setup.kind} value={setup[step]} lang={settings.lang}
              onChange={(f) => { setSetup({ ...setup, [step]: f }); setErrors({}) }} />
            {errors.cols && <p role="alert" className="text-sm font-medium text-destructive">{errors.cols}</p>}
            <Button type="button" className="h-12 text-base" onClick={() => columnsNext(step)}>
              {step === "patient" ? "Next: the shift note" : "Next: where records go"}
            </Button>
          </section>
        )}

        {step === "sheet" && setup && (
          <form onSubmit={connect} noValidate className="grid gap-5" aria-labelledby="sheet-h">
            <Heading id="sheet-h" title="Where records go" sub={`${setup.patient.length} card columns and ${setup.note.length} note columns are ready.`} />
            <fieldset className="grid gap-2">
              <legend className="sr-only">Where records go</legend>
              {([["phone", "On this phone for now", "Try it with made-up patients. Connect the ward sheet later in Settings."],
                 ["sheet", "Our ward's Google Sheet", "Real records, shared by every nurse on the ward."]] as const).map(([v, t, d]) => (
                <label key={v} className={cn("flex min-h-14 items-start gap-3 rounded-xl border p-3", where === v && "border-primary bg-primary/5")}>
                  <input type="radio" name="where" value={v} checked={where === v} onChange={() => setWhere(v)} className="mt-1 size-5 accent-[var(--primary)]" />
                  <span><span className="block font-semibold">{t}</span><span className="text-sm text-muted-foreground">{d}</span></span>
                </label>
              ))}
            </fieldset>
            {where === "sheet" && (
              <div className="grid gap-4 rounded-xl bg-muted p-4">
                <details className="grid gap-2 text-sm">
                  <summary className="min-h-11 cursor-pointer content-center font-semibold text-primary">How to make the ward sheet (5 minutes)</summary>
                  <ol className="mt-2 grid list-decimal gap-1.5 pl-5">
                    <li>Make a new Google Sheet. Open Extensions, then Apps Script.</li>
                    <li>Delete what is there and paste the KARDEX script. Save.</li>
                    <li>Choose <b>setup</b> in the toolbar and press Run. Allow it. Copy the secret from the log.</li>
                    <li>Deploy, New deployment, Web app. Execute as Me, access Anyone. Copy the link that ends in /exec.</li>
                  </ol>
                  <Button type="button" variant="outline" className="mt-2 h-11 w-fit bg-background"
                    onClick={() => navigator.clipboard.writeText(CODE).then(() => toast.success("Script copied"), () => toast.error("Couldn't copy. Open apps_script/Code.gs on GitHub instead."))}>
                    <ClipboardCopy className="size-4" aria-hidden /> Copy the KARDEX script
                  </Button>
                </details>
                <SheetFields url={url} secret={secret} setUrl={setUrl} setSecret={setSecret} errors={errors} />
              </div>
            )}
            <Button type="submit" disabled={busy} className="h-12 text-base">
              {where === "phone" ? "Next: your name" : busy ? "Saving the columns…" : "Save the columns to the sheet"}
            </Button>
          </form>
        )}

        {step === "join" && (
          <form onSubmit={join} noValidate className="grid gap-5" aria-labelledby="join-h">
            <Heading id="join-h" title="Join your ward" sub="Your in-charge has the link and the secret. You get the ward's columns from the sheet." />
            <div className="grid gap-4 rounded-xl bg-muted p-4">
              <SheetFields url={url} secret={secret} setUrl={setUrl} setSecret={setSecret} errors={errors} />
            </div>
            <Button type="submit" disabled={busy} className="h-12 text-base">{busy ? "Checking…" : "Join the ward"}</Button>
          </form>
        )}

        {step === "name" && (
          <form onSubmit={finish} noValidate className="grid gap-4" aria-label="Start using KARDEX">
            <div className="sky grid gap-1 rounded-3xl p-5 shadow-xl">
              <h1 className="text-3xl leading-tight font-extrabold tracking-tight">Who is on shift?</h1>
              <p className="opacity-80">
                {path === "join" && setup ? `You're joining ${setup.ward || "your ward"}. ` : ""}Your name signs every note you write.
              </p>
            </div>
            <Field label="Your name" required error={errors.nurse} help="As it should appear on your notes, like Nurse Achieng Otieno.">
              {(a) => <Input {...a} name="nurse" defaultValue={settings.nurse} autoComplete="name" autoCapitalize="words" className="h-12" onInput={() => setErrors({})} enterKeyHint="go" />}
            </Field>
            <Button type="submit" className="h-12 text-base">Open the ward</Button>
            {path !== "join" && !(path === "setup" && where === "sheet") && (
              <p className="text-sm text-muted-foreground">You'll start with three made-up patients to practise on.</p>
            )}
          </form>
        )}
      </div>
    </div>
  )
}

function Heading({ id, title, sub }: { id: string; title: string; sub: string }) {
  return (
    <div className="grid gap-1">
      <h1 id={id} className="text-3xl leading-tight font-extrabold tracking-tight text-balance">{title}</h1>
      <p className="text-muted-foreground">{sub}</p>
    </div>
  )
}

function PathCard({ icon, title, text, onClick }: { icon: ReactNode; title: string; text: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} data-spot
      className="flex items-start gap-4 rounded-2xl bg-card p-4 text-left ring-1 ring-border transition-shadow hover:ring-2 hover:ring-primary">
      <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">{icon}</span>
      <span className="grid gap-0.5"><span className="text-lg font-bold">{title}</span><span className="text-sm text-muted-foreground">{text}</span></span>
    </button>
  )
}

function SheetFields({ url, secret, setUrl, setSecret, errors }: {
  url: string; secret: string; setUrl: (s: string) => void; setSecret: (s: string) => void; errors: Record<string, string>
}) {
  return (
    <>
      <Field label="Sheet web app link" required error={errors.url}>
        {(a) => <Input {...a} type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://script.google.com/macros/s/…/exec"
          autoCorrect="off" autoCapitalize="none" spellCheck={false} className="h-12 bg-background" />}
      </Field>
      <Field label="Sheet secret" required error={errors.secret}>
        {(a) => <Input {...a} type="password" value={secret} onChange={(e) => setSecret(e.target.value)} autoComplete="off" className="h-12 bg-background" />}
      </Field>
    </>
  )
}
