import { useCallback, useEffect, useMemo, useState } from "react"
import { ClipboardList, Cloud, CloudOff, LayoutGrid, Mic, UserRound } from "lucide-react"
import { Toaster, toast } from "sonner"
import { latestPatients, localNow, shiftAt } from "@/lib/kardex"
import { flush, load, pendingCount, saveSettings, session as readSession, settings as readSettings, signOut, type Data, type Session, type Settings } from "@/lib/store"
import { AppContext, href, routeParts, useApp, type Ctx } from "@/lib/app"
import { cn } from "@/lib/utils"
import { Spinner } from "@/components/ui/spinner"
import { Ward } from "@/screens/ward"
import { PatientPage } from "@/screens/patient"
import { PatientForm } from "@/screens/patient-form"
import { NoteFlow } from "@/screens/note"
import { Handover } from "@/screens/handover"
import { MePage } from "@/screens/me"
import { SignIn, ConnectWard } from "@/screens/signin"
import { TalkScreen } from "@/screens/talk"

function useHash() {
  const [hash, setHash] = useState(location.hash)
  useEffect(() => {
    const on = () => { setHash(location.hash); window.scrollTo(0, 0) }
    addEventListener("hashchange", on)
    return () => removeEventListener("hashchange", on)
  }, [])
  return hash
}

/** Night shift gets the dark theme, unless the phone asks otherwise. */
function useTheme() {
  useEffect(() => {
    const mq = matchMedia("(prefers-color-scheme: dark)")
    const apply = () => document.documentElement.classList.toggle("dark", mq.matches)
    apply()
    mq.addEventListener("change", apply)
    return () => mq.removeEventListener("change", apply)
  }, [])
}

export default function App() {
  useTheme()
  const hash = useHash()
  const [settings, setSettingsState] = useState<Settings>(readSettings)
  const [me, setMe] = useState<Session | null>(() => readSession())
  const [data, setData] = useState<Data | null>(null)
  const [now, setNow] = useState(localNow)

  const leave = useCallback(() => { signOut(); setMe(null); setData(null); location.hash = "" }, [])

  const reload = useCallback(async () => {
    setNow(localNow())
    const d = await load()
    if (d.signedOut) { toast.message("Your shift pass ran out. Sign in again; notes on this phone are kept."); leave(); return }
    setData({ ...d, patients: latestPatients(d.patients) })
  }, [leave])

  useEffect(() => { if (me) void reload() }, [reload, me])

  // back online: send the outbox, then refresh. Keep the shift clock current, and sign out when the pass runs out.
  useEffect(() => {
    const online = () => { void flush().catch(() => undefined).finally(reload) }
    addEventListener("online", online)
    const t = setInterval(() => { setNow(localNow()); if (me && !readSession()) leave() }, 60_000)
    return () => { removeEventListener("online", online); clearInterval(t) }
  }, [reload, me, leave])

  const setSettings = useCallback((s: Settings) => { saveSettings(s); setSettingsState(s) }, [])
  const go = useCallback((h: string) => { location.hash = h }, [])
  const ctx: Ctx | null = useMemo(() => (data && me ? { data, settings, me, now, go, reload, setSettings, leave } : null),
    [data, settings, me, now, go, reload, setSettings, leave])

  const parts = routeParts(hash)
  const page = parts[0] ?? ""

  if (!me) {
    return (
      <div className="mx-auto min-h-dvh max-w-md px-5 py-8">
        {page === "connect"
          ? <ConnectWard settings={settings} onSaved={(s) => { setSettings(s); location.hash = "" }} />
          : <SignIn settings={settings} onSignedIn={(s) => { setMe(s); location.hash = "" }} />}
        <Toaster position="top-center" richColors />
      </div>
    )
  }

  if (!ctx) {
    return <div className="grid min-h-dvh place-items-center text-muted-foreground"><Spinner className="size-6" /></div>
  }

  let screen
  if (page === "handover") screen = <Handover />
  else if (page === "me") screen = <MePage />
  else if (page === "new") screen = <PatientForm />
  else if (page === "p" && parts[2] === "edit") screen = <PatientForm id={parts[1]} />
  else if (page === "p") screen = <PatientPage id={parts[1]} />
  else if (page === "note") screen = <NoteFlow id={parts[1]} corrects={parts[2]} key={hash} />
  else if (page === "talk") screen = <TalkScreen id={parts[1]} key={hash} />
  else screen = <Ward />

  const full = page === "note" || page === "talk"
  const cur = shiftAt(now)

  return (
    <AppContext.Provider value={ctx}>
      <div className="mx-auto flex min-h-dvh max-w-2xl flex-col">
        {!full && (
          <header className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b bg-background/90 px-4 py-3 backdrop-blur">
            <a href={href()} className="flex items-baseline gap-2 rounded-md">
              <span className="text-xl font-extrabold tracking-tight text-primary">KARDEX</span>
            </a>
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <span className="tabular">{cur.shift} shift</span>
              <SyncPill />
            </div>
          </header>
        )}
        <main className={cn("flex-1 px-4 pt-4", full ? "pb-6" : "pb-28")}>{screen}</main>
        {!full && <BottomNav page={page} />}
      </div>
      <Toaster position="top-center" richColors />
    </AppContext.Provider>
  )
}

function SyncPill() {
  const { data, me } = useApp()
  if (me.mode !== "ward") return <span className="rounded-full bg-accent px-2 py-0.5 font-medium text-accent-foreground">Demo</span>
  const pending = data.pending || pendingCount()
  if (data.offline || pending) {
    return (
      <span className="flex items-center gap-1 rounded-full bg-accent px-2 py-0.5 font-medium text-accent-foreground" role="status">
        <CloudOff className="size-3.5" aria-hidden /> {pending ? `${pending} waiting` : "Offline"}
      </span>
    )
  }
  return <span className="flex items-center gap-1" role="status"><Cloud className="size-3.5" aria-hidden /> Saved</span>
}

function BottomNav({ page }: { page: string }) {
  const items = [
    { to: href(), label: "Ward", icon: LayoutGrid, on: page === "" || page === "p" || page === "new" },
    { to: href("talk"), label: "Talk", icon: Mic, on: false, main: true },
    { to: href("handover"), label: "Handover", icon: ClipboardList, on: page === "handover" },
    { to: href("me"), label: "Me", icon: UserRound, on: page === "me" },
  ]
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-20 border-t bg-background/95 backdrop-blur" style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
      <ul className="mx-auto grid max-w-2xl grid-cols-4">
        {items.map(({ to, label, icon: Icon, on, main }) => (
          <li key={label}>
            <a href={to} aria-current={on ? "page" : undefined}
              className={cn("flex min-h-16 flex-col items-center justify-center gap-0.5 text-xs font-medium", on ? "text-primary" : "text-muted-foreground", main && "text-primary")}>
              {main
                ? <span className="grid size-10 place-items-center rounded-full bg-primary text-primary-foreground shadow-md"><Icon className="size-5" aria-hidden /></span>
                : <Icon className="size-5" aria-hidden />}
              {label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  )
}
