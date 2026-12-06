import { useEffect, useState } from "react"
import { Download, LogOut, RefreshCw } from "lucide-react"
import { toast } from "sonner"
import { flush, pendingCount, resetDemo } from "@/lib/store"
import { jarvisStatus, type JarvisStatus } from "@/lib/voice"
import { href, useApp } from "@/lib/app"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Field } from "@/components/kardex"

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
  if (matchMedia("(display-mode: standalone)").matches) return null
  if (typeof nav.install === "function") return () => nav.install!().catch(() => undefined)
  if (prompt) return () => prompt.prompt()
  return null
}

function Choice<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="grid gap-1.5">
      <span className="text-sm font-semibold">{label}</span>
      <div className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1" role="radiogroup" aria-label={label}>
        {options.map(([v, l]) => (
          <button key={v} type="button" role="radio" aria-checked={value === v} onClick={() => onChange(v)}
            className={cn("min-h-11 rounded-lg text-sm font-semibold", value === v ? "bg-background shadow-sm" : "text-muted-foreground")}>{l}</button>
        ))}
      </div>
    </div>
  )
}

export function MePage() {
  const { me, settings, setSettings, reload, data, go, leave } = useApp()
  const [jarvis, setJarvis] = useState(settings.jarvis || "http://127.0.0.1:8000")
  const [jkey, setJkey] = useState(settings.jarvisKey)
  const [status, setStatus] = useState<JarvisStatus | null>(null)
  const [busy, setBusy] = useState(false)
  const install = useInstall()
  const pending = me.mode === "ward" ? pendingCount() : 0

  async function connectJarvis() {
    setBusy(true)
    const s = await jarvisStatus({ url: jarvis, key: jkey })
    setStatus(s)
    if (s.ears) { setSettings({ ...settings, jarvis: jarvis.trim(), jarvisKey: jkey }); toast.success("KARDEX will listen with OpenJarvis") }
    setBusy(false)
  }
  const usePhone = () => { setSettings({ ...settings, jarvis: "", jarvisKey: "" }); setStatus(null); toast.success("KARDEX will use this phone's voice") }

  async function syncNow() {
    setBusy(true)
    try { await flush(); toast.success("Everything is in the sheet") } catch { toast.error("Still offline. KARDEX will send the notes when the network is back.") }
    await reload()
    setBusy(false)
  }

  return (
    <div className="grid gap-6">
      <section className="grid gap-1 rounded-2xl bg-card p-5 ring-1 ring-border" aria-labelledby="me-h">
        <h1 id="me-h" className="text-2xl font-extrabold tracking-tight">{me.name}</h1>
        <p className="text-sm text-muted-foreground">{me.email}</p>
        <p className="text-sm text-muted-foreground">{me.mode === "demo" ? "Demo account: made-up patients on this phone" : settings.ward || "Ward sheet"}</p>
        <p className="mt-1 text-xs text-muted-foreground">Every note you save is signed with this name.</p>
      </section>

      <section className="grid gap-4" aria-labelledby="voice-h">
        <h2 id="voice-h" className="text-lg font-bold">Talking</h2>
        <Choice label="I speak" value={settings.lang} options={[["en-KE", "English"], ["sw-KE", "Kiswahili"]]} onChange={(lang) => setSettings({ ...settings, lang })} />
        <Choice label="Read the questions out loud" value={settings.speakAloud ? "on" : "off"} options={[["on", "Yes"], ["off", "No, show them"]]}
          onChange={(v) => setSettings({ ...settings, speakAloud: v === "on" })} />

        <div className="grid gap-3 rounded-2xl bg-card p-4 ring-1 ring-border">
          <div className="grid gap-0.5">
            <h3 className="font-bold">OpenJarvis</h3>
            <p className="text-sm text-muted-foreground">
              {settings.jarvis
                ? <>Connected at <span className="tabular">{settings.jarvis}</span>. KARDEX listens with Whisper on the ward laptop, so voices stay in the hospital.</>
                : "Not connected. KARDEX uses this phone's own speech. Connect OpenJarvis on the ward laptop for better hearing, offline and private."}
            </p>
          </div>
          <Field label="OpenJarvis address" help="On the laptop running jarvis serve: http://127.0.0.1:8000. From a phone on the ward Wi-Fi: the laptop's address.">
            {(a) => <Input {...a} type="url" value={jarvis} onChange={(e) => setJarvis(e.target.value)} autoCapitalize="none" spellCheck={false} className="h-11" />}
          </Field>
          <Field label="API key (only if you set one)">
            {(a) => <Input {...a} type="password" value={jkey} onChange={(e) => setJkey(e.target.value)} autoComplete="off" className="h-11" />}
          </Field>
          {status && (
            <p role="status" className={cn("rounded-lg p-2.5 text-sm", status.ears ? "bg-primary/10 text-primary" : "bg-destructive/10 text-destructive")}>
              {status.ears ? `OpenJarvis can hear${status.voice ? " and speak" : ". It has no voice of its own, so the phone reads the questions"}.` : status.reason}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button onClick={connectJarvis} disabled={busy} className="h-11">{busy ? "Checking…" : settings.jarvis ? "Test again" : "Connect"}</Button>
            {settings.jarvis && <Button variant="ghost" onClick={usePhone} className="h-11">Use the phone instead</Button>}
          </div>
        </div>
      </section>

      {me.mode === "ward" && (
        <section className="grid gap-2 rounded-2xl bg-card p-4 ring-1 ring-border" aria-labelledby="sync-h">
          <h2 id="sync-h" className="font-bold">Sending to the sheet</h2>
          <p className="text-sm text-muted-foreground" role="status">
            {pending ? `${pending} row${pending > 1 ? "s" : ""} saved on this phone, waiting for the network.` : data.offline ? "Offline. Showing the last copy of the ward." : "Everything is in the sheet."}
          </p>
          <Button variant="outline" onClick={syncNow} disabled={busy} className="h-11 w-fit"><RefreshCw className="size-4" aria-hidden /> Send now</Button>
        </section>
      )}

      {install && (
        <Button variant="outline" onClick={install} className="h-12"><Download className="size-4" aria-hidden /> Put KARDEX on the home screen</Button>
      )}

      {me.mode === "demo" && (
        <Button variant="ghost" className="h-11 w-fit" onClick={async () => { resetDemo(); await reload(); toast.success("Example patients reset"); go(href()) }}>
          Reset the example patients
        </Button>
      )}

      <Button variant="outline" onClick={leave} className="h-12 border-destructive/40 text-destructive"><LogOut className="size-4" aria-hidden /> Sign out</Button>

      <p className="text-xs text-muted-foreground">
        KARDEX is open source: <a className="underline" href="https://github.com/NaomiKwamboka0/kardex">github.com/NaomiKwamboka0/kardex</a>. Part of <a className="underline" href="https://github.com/NaomiKwamboka0/hatuacare">HatuaCare</a>. Voice by <a className="underline" href="https://github.com/open-jarvis/OpenJarvis">OpenJarvis</a>.
      </p>
    </div>
  )
}
