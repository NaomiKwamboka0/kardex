import { useState, type FormEvent } from "react"
import { ArrowLeft, Building2, Link2 } from "lucide-react"
import { DEMO_EMAIL, DEMO_PIN, signIn, testWard, type Session, type Settings } from "@/lib/store"
import { href } from "@/lib/app"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Field } from "@/components/kardex"

function Brand() {
  return (
    <div className="grid gap-1">
      <span className="text-3xl font-extrabold tracking-tight text-primary">KARDEX</span>
      <span className="text-sm text-muted-foreground">The shift note in three questions. Talk or type.</span>
    </div>
  )
}

/** Sign in with the email and PIN from the ward's Staff tab, or the demo account. */
export function SignIn({ settings, onSignedIn }: { settings: Settings; onSignedIn: (s: Session) => void }) {
  const [email, setEmail] = useState("")
  const [pin, setPin] = useState("")
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)

  async function go(e: string, p: string) {
    setError("")
    if (!e.trim() || !/^\d{4,6}$/.test(p)) { setError("Type your email and your 4 to 6 digit PIN."); return }
    setBusy(true)
    try { onSignedIn(await signIn(e, p)) } catch (x) { setError((x as Error).message); setBusy(false) }
  }
  const submit = (ev: FormEvent) => { ev.preventDefault(); void go(email, pin) }

  return (
    <div className="grid gap-8">
      <Brand />

      <form onSubmit={submit} noValidate className="grid gap-4 rounded-2xl bg-card p-5 shadow-sm ring-1 ring-border" aria-labelledby="si-h">
        <div className="grid gap-1">
          <h1 id="si-h" className="text-2xl font-extrabold tracking-tight">Sign in</h1>
          <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
            <Building2 className="size-4" aria-hidden />
            {settings.url ? settings.ward || "Your ward" : "Not connected to a ward yet"}
          </p>
        </div>
        <Field label="Email">
          {(a) => <Input {...a} type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username"
            autoCapitalize="none" spellCheck={false} className="h-12" placeholder="you@hospital.go.ke" />}
        </Field>
        <Field label="PIN" error={error}>
          {(a) => <Input {...a} type="password" inputMode="numeric" pattern="[0-9]*" maxLength={6} value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} autoComplete="current-password" className="h-12 tracking-[0.4em]" />}
        </Field>
        <Button type="submit" disabled={busy} className="h-12 text-base">{busy ? "Signing in…" : "Sign in"}</Button>
      </form>

      <div className="grid gap-3 rounded-2xl border border-dashed p-5">
        <p className="font-semibold">Just looking?</p>
        <p className="text-sm text-muted-foreground">
          Use the demo account: <b className="text-foreground">{DEMO_EMAIL}</b>, PIN <b className="text-foreground tabular">{DEMO_PIN}</b>.
          It has three made-up patients, saved on this phone only.
        </p>
        <Button variant="outline" className="h-11" disabled={busy} onClick={() => { setEmail(DEMO_EMAIL); setPin(DEMO_PIN); void go(DEMO_EMAIL, DEMO_PIN) }}>
          Try the demo
        </Button>
      </div>

      <a href={href("connect")} className="flex min-h-11 items-center justify-center gap-2 text-sm font-medium text-primary">
        <Link2 className="size-4" aria-hidden /> {settings.url ? "Change the ward on this phone" : "Connect this phone to your ward"}
      </a>
    </div>
  )
}

/** Once per phone: paste the ward sheet's web app link. The in-charge gets it when setting up the sheet. */
export function ConnectWard({ settings, onSaved }: { settings: Settings; onSaved: (s: Settings) => void }) {
  const [url, setUrl] = useState(settings.url)
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true); setError("")
    try {
      const ward = await testWard(url)
      onSaved({ ...settings, url: url.trim(), ward })
    } catch (x) { setError((x as Error).message); setBusy(false) }
  }

  return (
    <div className="grid gap-6">
      <a href={href()} className="flex min-h-10 w-fit items-center gap-1 text-sm font-medium text-primary"><ArrowLeft className="size-4" aria-hidden /> Sign in</a>
      <Brand />
      <form onSubmit={submit} noValidate className="grid gap-4 rounded-2xl bg-card p-5 shadow-sm ring-1 ring-border" aria-labelledby="cw-h">
        <h1 id="cw-h" className="text-2xl font-extrabold tracking-tight">Connect your ward</h1>
        <p className="text-sm text-muted-foreground">Do this once on each phone. Your in-charge has the link: it comes from setting up the ward's Google Sheet.</p>
        <Field label="Ward link" error={error} help="It starts with https://script.google.com and ends in /exec.">
          {(a) => <Input {...a} type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://script.google.com/macros/s/…/exec"
            autoCorrect="off" autoCapitalize="none" spellCheck={false} className="h-12" />}
        </Field>
        <Button type="submit" disabled={busy || !url.trim()} className="h-12 text-base">{busy ? "Checking…" : "Connect"}</Button>
      </form>
    </div>
  )
}
