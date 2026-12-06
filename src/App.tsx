import { useCallback, useEffect, useMemo, useState } from "react"
import { ClipboardList, Cloud, CloudOff, LayoutGrid, Mic, Settings as SettingsIcon } from "lucide-react"
import { Toaster } from "sonner"
import { latestPatients, localNow, shiftAt } from "@/lib/kardex"
import { flush, load, pendingCount, saveSettings, settings as readSettings, type Data, type Settings } from "@/lib/store"
import { AppContext, href, routeParts, useApp, type Ctx } from "@/lib/app"
import { cn } from "@/lib/utils"
import { CursorFx } from "@/components/cursor"
import { Spinner } from "@/components/ui/spinner"
import { Ward } from "@/screens/ward"
import { PatientPage } from "@/screens/patient"
import { PatientForm } from "@/screens/patient-form"
import { NoteFlow } from "@/screens/note"
import { Handover } from "@/screens/handover"
import { Talk } from "@/screens/talk"
import { ColumnsPage } from "@/screens/columns"
import { SettingsPage } from "@/screens/settings"
import { Welcome } from "@/screens/welcome"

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
  const [data, setData] = useState<Data | null>(null)
  const [now, setNow] = useState(localNow)

  const reload = useCallback(async () => {
    setNow(localNow())
    const d = await load()
    setData({ ...d, patients: latestPatients(d.patients) })
    // the sheet's setup wins: when the in-charge changes the ward's columns, every phone picks them up
    const sheetSetup = d.setup
    if (sheetSetup) {
      setSettingsState((s) => {
        if (JSON.stringify(s.setup) === JSON.stringify(sheetSetup)) return s
        const next = { ...s, setup: sheetSetup }
        saveSettings(next)
        return next
      })
    }
  }, [])

  useEffect(() => { void reload() }, [reload, settings.mode, settings.url])

  // back online: send the outbox, then refresh. Also keep the shift clock current.
  useEffect(() => {
    const online = () => { void flush().catch(() => undefined).finally(reload) }
    addEventListener("online", online)
    const t = setInterval(() => setNow(localNow()), 60_000)
    return () => { removeEventListener("online", online); clearInterval(t) }
  }, [reload])

  const setSettings = useCallback((s: Settings) => { saveSettings(s); setSettingsState(s) }, [])
  const go = useCallback((h: string) => { location.hash = h }, [])
  const ctx: Ctx | null = useMemo(() => (data ? { data, settings, now, go, reload, setSettings } : null), [data, settings, now, go, reload, setSettings])

  const parts = routeParts(hash)
  const page = parts[0] ?? ""

  if (!ctx) {
    return <div className="grid min-h-dvh place-items-center text-muted-foreground"><Spinner className="size-6" /></div>
  }

  let screen
  if (!settings.nurse || page === "welcome") screen = <Welcome />
  else if (page === "handover") screen = <Handover />
  else if (page === "talk") screen = <Talk />
  else if (page === "columns") screen = <ColumnsPage />
  else if (page === "settings") screen = <SettingsPage />
  else if (page === "new") screen = <PatientForm />
  else if (page === "p" && parts[2] === "edit") screen = <PatientForm id={parts[1]} />
  else if (page === "p") screen = <PatientPage id={parts[1]} />
  else if (page === "note") screen = <NoteFlow id={parts[1]} corrects={parts[2]} key={hash} />
  else screen = <Ward />

  const showNav = Boolean(settings.nurse) && page !== "welcome" && page !== "note"
  const cur = shiftAt(now)

  return (
    <AppContext.Provider value={ctx}>
      <div className="mx-auto flex min-h-dvh max-w-2xl flex-col">
        <header className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b bg-background/90 px-4 py-3 backdrop-blur">
          <a href={href()} className="flex items-baseline gap-2 rounded-md">
            <img src="./icon.svg" alt="" className="size-7 self-center rounded-lg" />
            <span className="text-xl font-extrabold tracking-tight text-primary">KARDEX</span>
            <span className="text-xs text-muted-foreground">by HatuaCare</span>
          </a>
          {settings.nurse && (
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <span className="tabular">{cur.shift} shift</span>
              <SyncPill />
            </div>
          )}
        </header>
        <main className={cn("flex-1 px-4 pt-4", showNav ? "pb-28" : "pb-8")}>{screen}</main>
        {showNav && <BottomNav page={page} />}
      </div>
      <Toaster position="top-center" richColors />
      <CursorFx />
    </AppContext.Provider>
  )
}

function SyncPill() {
  const { data, settings } = useApp()
  if (settings.mode !== "sheet") return <span className="rounded-full bg-accent px-2 py-0.5 font-medium text-accent-foreground">Demo</span>
  const pending = data.pending || pendingCount()
  if (data.offline || pending) {
    return (
      <span className="flex items-center gap-1 rounded-full bg-accent px-2 py-0.5 font-medium text-accent-foreground" role="status">
        <CloudOff className="size-3.5" aria-hidden /> {pending ? `${pending} waiting to send` : "Offline"}
      </span>
    )
  }
  return <span className="flex items-center gap-1" role="status"><Cloud className="size-3.5" aria-hidden /> Saved to sheet</span>
}

function BottomNav({ page }: { page: string }) {
  const items = [
    { to: href(), label: "Ward", icon: LayoutGrid, on: page === "" || page === "p" || page === "new" },
    { to: href("handover"), label: "Handover", icon: ClipboardList, on: page === "handover" },
    { to: href("talk"), label: "Talk", icon: Mic, on: page === "talk" },
    { to: href("settings"), label: "Settings", icon: SettingsIcon, on: page === "settings" },
  ]
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-20 border-t bg-background/95 backdrop-blur" style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
      <ul className="mx-auto grid max-w-2xl grid-cols-4">
        {items.map(({ to, label, icon: Icon, on }) => (
          <li key={label}>
            <a href={to} aria-current={on ? "page" : undefined}
              className={cn("flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs font-medium", on ? "text-primary" : "text-muted-foreground")}>
              <Icon className="size-5" aria-hidden />{label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  )
}
