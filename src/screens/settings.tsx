import { useEffect, useState, type FormEvent } from "react"
import { Columns3, Download, RefreshCw } from "lucide-react"
import { toast } from "sonner"
import { flush, pendingCount, resetDemo, testSheet, type Settings } from "@/lib/store"
import { href, useApp } from "@/lib/app"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Field } from "@/components/kardex"
import { cn } from "@/lib/utils"
import { LEGACY_SETUP } from "@/lib/setup"

type InstallPrompt = Event & { prompt: () => Promise<void> }
type NavInstall = Navigator & { install?: () => Promise<unknown> }

/** Install KARDEX like an app: the Web Install API where the browser has it, the install prompt where it doesn't. */
export function useInstall() {
  const [prompt, setPrompt] = useState<InstallPrompt | null>(null)
  useEffect(() => {
    const on = (e: Event) => { e.preventDefault(); setPrompt(e as InstallPrompt) }
    addEventListener("beforeinstallprompt", on)
    return () => removeEventListener("beforeinstallprompt", on)
  }, [])
  const nav = navigator as NavInstall
  const installed = matchMedia("(display-mode: standalone)").matches
  if (installed) return null
  if (typeof nav.install === "function") return () => nav.install!().catch(() => undefined)
  if (prompt) return () => prompt.prompt()
  return null
}

export function SettingsPage() {
  const { settings, setSettings, reload, data, go } = useApp()
  const [mode, setMode] = useState(settings.mode)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const install = useInstall()

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>
    const errs: Record<string, string> = {}
    if (!f.nurse?.trim()) errs.nurse = "Type your name. Every note is signed with it."
    if (mode === "sheet" && !/^https:\/\/script\.google(usercontent)?\.com\/.+\/exec$/.test(f.url?.trim() ?? "")) errs.url = "Paste the web app link. It ends in /exec."
    if (mode === "sheet" && !f.secret) errs.secret = "Paste the secret from the Apps Script log."
    setErrors(errs)
    if (Object.keys(errs).length) return
    setBusy(true)
    if (mode === "sheet") {
      try { await testSheet(f.url.trim(), f.secret) } catch (x) {
        setErrors({ url: `The sheet didn't answer: ${(x as Error).message}` }); setBusy(false); return
      }
    }
    const next: Settings = { ...settings, nurse: f.nurse.trim(), mode, url: f.url?.trim() ?? "", secret: f.secret ?? "" }
    setSettings(next)
    await reload()
    setBusy(false)
    toast.success(mode === "sheet" ? "Connected to the ward sheet" : "Settings saved")
  }

  async function syncNow() {
    setBusy(true)
    try { await flush(); toast.success("Everything is in the sheet") } catch { toast.error("Still offline. KARDEX will send the notes when the network is back.") }
    await reload()
    setBusy(false)
  }

  const pending = settings.mode === "sheet" ? pendingCount() : 0

  return (
    <div className="grid gap-6">
      <h1 id="set-h" className="text-2xl font-extrabold tracking-tight">Settings</h1>
      <form onSubmit={submit} noValidate aria-labelledby="set-h" className="grid gap-5">
        <Field label="Your name" required error={errors.nurse} help="Every note you save is signed with it.">
          {(a) => <Input {...a} name="nurse" defaultValue={settings.nurse} autoComplete="name" className="h-12" />}
        </Field>

        <fieldset className="grid gap-2">
          <legend className="mb-1 text-sm font-semibold">Where notes are kept</legend>
          {([["demo", "On this phone", "Made-up patients to practise with. Nothing leaves the phone."],
             ["sheet", "The ward's Google Sheet", "Real notes, shared with the nurses on your ward."]] as const).map(([v, t, d]) => (
            <label key={v} className={cn("flex min-h-14 items-start gap-3 rounded-xl border p-3", mode === v && "border-primary bg-primary/5")}>
              <input type="radio" name="mode" value={v} checked={mode === v} onChange={() => setMode(v)} className="mt-1 size-5 accent-[var(--primary)]" />
              <span><span className="block font-semibold">{t}</span><span className="text-sm text-muted-foreground">{d}</span></span>
            </label>
          ))}
        </fieldset>

        {mode === "sheet" && (
          <div className="grid gap-4 rounded-xl bg-muted p-4">
            <Field label="Sheet web app link" required error={errors.url} help="Your ward in-charge gets this when setting up the sheet.">
              {(a) => <Input {...a} name="url" type="url" defaultValue={settings.url} placeholder="https://script.google.com/macros/s/…/exec"
                autoCorrect="off" autoCapitalize="none" spellCheck={false} className="h-12 bg-background" />}
            </Field>
            <Field label="Sheet secret" required error={errors.secret}>
              {(a) => <Input {...a} name="secret" type="password" defaultValue={settings.secret} autoComplete="off" className="h-12 bg-background" />}
            </Field>
          </div>
        )}
        <Button type="submit" disabled={busy} className="h-12 text-base">{busy ? "Checking…" : "Save settings"}</Button>
      </form>

      <section className="grid gap-2 rounded-xl bg-card p-4 ring-1 ring-border" aria-labelledby="cols-h">
        <h2 id="cols-h" className="font-bold">Ward columns</h2>
        <p className="text-sm text-muted-foreground">
          {(() => { const w = settings.setup ?? LEGACY_SETUP; return `${w.ward ? `${w.ward}: ` : ""}${w.patient.length} on the patient card, ${w.note.length} in each shift note.` })()}
        </p>
        <a href={href("columns")} className="flex min-h-11 w-fit items-center gap-2 rounded-md border px-3 text-sm font-medium"><Columns3 className="size-4" aria-hidden /> Change columns</a>
        <a href={href("welcome")} className="min-h-10 w-fit content-center text-sm text-primary underline">Set up or join a different ward</a>
      </section>

      {settings.mode === "sheet" && (
        <section className="grid gap-2 rounded-xl bg-card p-4 ring-1 ring-border" aria-labelledby="sync-h">
          <h2 id="sync-h" className="font-bold">Sending to the sheet</h2>
          <p className="text-sm text-muted-foreground" role="status">
            {pending ? `${pending} row${pending > 1 ? "s" : ""} saved on this phone, waiting for the network.` : data.offline ? "Offline. Showing the last copy of the ward." : "Everything is in the sheet."}
          </p>
          <Button variant="outline" onClick={syncNow} disabled={busy} className="h-11 w-fit"><RefreshCw className="size-4" aria-hidden /> Send now</Button>
        </section>
      )}

      {install && (
        <section className="grid gap-2 rounded-xl bg-card p-4 ring-1 ring-border" aria-labelledby="inst-h">
          <h2 id="inst-h" className="font-bold">Put KARDEX on your home screen</h2>
          <p className="text-sm text-muted-foreground">It opens like an app and works without network.</p>
          <Button variant="outline" onClick={install} className="h-11 w-fit"><Download className="size-4" aria-hidden /> Install KARDEX</Button>
        </section>
      )}

      {settings.mode === "demo" && (
        <Button variant="ghost" className="h-11 w-fit" onClick={async () => { resetDemo(); await reload(); toast.success("Example patients reset"); go(href()) }}>
          Reset the example patients
        </Button>
      )}

      <p className="text-xs text-muted-foreground">
        KARDEX is open source: <a className="underline" href="https://github.com/NaomiKwamboka0/kardex">github.com/NaomiKwamboka0/kardex</a>. Part of <a className="underline" href="https://github.com/NaomiKwamboka0/hatuacare">HatuaCare</a>.
      </p>
    </div>
  )
}
