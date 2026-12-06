// Where KARDEX keeps its rows.
// - demo: this phone only (localStorage), filled with made-up patients. Nothing leaves the phone.
// - sheet: the ward's Google Sheet, through the Apps Script in apps_script/Code.gs.
// In sheet mode every new row goes into an outbox first, so a note written with no network is never lost.
// The outbox is sent, oldest first, as soon as the phone is back online.
import { examples, localNow, type Row } from "./kardex.ts"

export type Tab = "patients" | "notes"
export type Settings = { mode: "demo" | "sheet"; nurse: string; url: string; secret: string; lang: "en-KE" | "sw-KE" }
export type Data = { patients: Row[]; notes: Row[]; offline: boolean; pending: number }
type Outbox = { tab: Tab; row: Row }[]

const KEY = "kardex.v2"
const TAB_NAME: Record<Tab, string> = { patients: "Patients", notes: "Shift notes" }
const mem: Record<string, unknown> = {}

function get<T>(k: string, fallback: T): T {
  try {
    const v = localStorage.getItem(`${KEY}.${k}`)
    return v === null ? fallback : (JSON.parse(v) as T)
  } catch {
    return (mem[k] as T) ?? fallback
  }
}
function set(k: string, v: unknown) {
  try { localStorage.setItem(`${KEY}.${k}`, JSON.stringify(v)) } catch { mem[k] = v }
}

const DEFAULTS: Settings = { mode: "demo", nurse: "", url: "", secret: "", lang: "en-KE" }
export const settings = (): Settings => ({ ...DEFAULTS, ...get<Partial<Settings>>("settings", {}) })
export const saveSettings = (s: Settings) => set("settings", s)

function demo(): { patients: Row[]; notes: Row[] } {
  let d = get<{ patients: Row[]; notes: Row[] } | null>("demo", null)
  if (!d) { d = examples(localNow()); set("demo", d) }
  return d
}
export const resetDemo = () => set("demo", null)

const outbox = () => get<Outbox>("outbox", [])
export const pendingCount = () => outbox().length

async function call(s: Settings, init?: RequestInit, tab?: Tab): Promise<{ ok: boolean; rows?: Row[]; error?: string }> {
  const u = new URL(s.url)
  if (tab) { u.searchParams.set("tab", TAB_NAME[tab]); u.searchParams.set("secret", s.secret) }
  const r = await fetch(u, { ...init, signal: AbortSignal.timeout(15000) })
  return r.json()
}

/** Check a sheet link and secret before saving them. Throws with a reason the nurse can act on. */
export async function testSheet(url: string, secret: string) {
  const r = await call({ ...DEFAULTS, url, secret }, undefined, "patients")
  if (!r.ok) throw new Error(r.error || "The sheet did not answer.")
}

/** Send what is waiting in the outbox. Stops at the first failure and keeps the rest for later. */
export async function flush(): Promise<number> {
  const s = settings()
  if (s.mode !== "sheet") return 0
  let box = outbox()
  while (box.length) {
    const { tab, row } = box[0]
    const r = await call(s, { method: "POST", headers: { "Content-Type": "text/plain" },
      body: JSON.stringify({ secret: s.secret, tab: TAB_NAME[tab], row }) })
    if (!r.ok) throw new Error(r.error || "The sheet did not save the row.")
    box = box.slice(1)
    set("outbox", box)
    // keep the offline copy in step, so a sent row still shows if the network drops before the next refresh
    const cache = get("cache", { patients: [] as Row[], notes: [] as Row[] })
    cache[tab].push(row)
    set("cache", cache)
  }
  return box.length
}

/** Everything KARDEX shows: rows from the sheet (or the last copy, if offline) plus rows still in the outbox. */
export async function load(): Promise<Data> {
  const s = settings()
  if (s.mode !== "sheet") return { ...demo(), offline: false, pending: 0 }
  let offline = false
  try { await flush() } catch { offline = true }
  let fresh: { patients: Row[]; notes: Row[] } | null = null
  if (!offline) {
    try {
      const [p, n] = await Promise.all([call(s, undefined, "patients"), call(s, undefined, "notes")])
      if (!p.ok || !n.ok) throw new Error(p.error || n.error)
      fresh = { patients: p.rows ?? [], notes: n.rows ?? [] }
      set("cache", fresh)
    } catch { offline = true }
  }
  const base = fresh ?? get("cache", { patients: [] as Row[], notes: [] as Row[] })
  const box = outbox()
  return {
    patients: [...base.patients, ...box.filter((x) => x.tab === "patients").map((x) => x.row)],
    notes: [...base.notes, ...box.filter((x) => x.tab === "notes").map((x) => x.row)],
    offline, pending: box.length,
  }
}

/** Add one row. Rows are only ever added, never changed. In sheet mode it is safe in the outbox even with no network. */
export async function add(tab: Tab, row: Row): Promise<{ queued: boolean }> {
  const s = settings()
  if (s.mode !== "sheet") {
    const d = demo()
    d[tab].push(row)
    set("demo", d)
    return { queued: false }
  }
  set("outbox", [...outbox(), { tab, row }])
  try { await flush(); return { queued: false } } catch { return { queued: true } }
}
