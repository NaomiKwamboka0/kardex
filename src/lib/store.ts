// Where KARDEX keeps its rows, and who is signed in.
// - demo: this phone only (localStorage), filled with made-up patients. Sign in as strangers@gmail.com, PIN 000000.
// - ward: the ward's Google Sheet, through the Apps Script in apps_script/Code.gs. Nurses sign in with the email and
//   PIN in the sheet's Staff tab and get a signed pass for the shift. Every row is sent with that pass, and the sheet
//   signs the row with the nurse's name from the pass.
// In ward mode every new row goes into an outbox first, so a note written with no network is never lost.
// The outbox is sent, oldest first, as soon as the phone is back online.
import { examples, localNow, type Row } from "./kardex.ts"

export type Tab = "patients" | "notes"
export type Lang = "en-KE" | "sw-KE"
export type Settings = {
  url: string                 // the ward sheet's /exec link, set once per phone
  ward: string                // the sheet's name, shown on the sign-in screen
  lang: Lang
  jarvis: string              // OpenJarvis on the ward laptop, e.g. http://127.0.0.1:8000. "" = use the phone's voice
  jarvisKey: string           // only if OpenJarvis was started with an API key
  speakAloud: boolean         // KARDEX reads the questions out loud
}
export type Session = { mode: "demo" | "ward"; name: string; email: string; pass: string; until: number }
export type Data = { patients: Row[]; notes: Row[]; offline: boolean; pending: number; signedOut?: boolean }
type Outbox = { tab: Tab; row: Row }[]

export const DEMO_EMAIL = "strangers@gmail.com"
export const DEMO_PIN = "000000"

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

const DEFAULTS: Settings = { url: "", ward: "", lang: "en-KE", jarvis: "", jarvisKey: "", speakAloud: true }
export const settings = (): Settings => ({ ...DEFAULTS, ...get<Partial<Settings>>("settings", {}) })
export const saveSettings = (s: Settings) => set("settings", s)

/** The nurse signed in on this phone, or null when the shift pass has run out. */
export function session(now = Date.now()): Session | null {
  const s = get<Session | null>("session", null)
  return s && s.until > now ? s : null
}
export const signOut = () => set("session", null)

class SheetError extends Error {
  signin: boolean
  constructor(msg: string, signin = false) { super(msg); this.signin = signin }
}

async function call(url: string, body: Record<string, unknown>): Promise<{ ok: boolean; rows?: Row[]; error?: string; signin?: boolean } & Record<string, unknown>> {
  // text/plain keeps it a "simple" request, so Apps Script answers without a CORS preflight
  const r = await fetch(url, { method: "POST", headers: { "Content-Type": "text/plain" }, body: JSON.stringify(body), signal: AbortSignal.timeout(20000) })
  return r.json()
}

/** Check a ward link before saving it. Returns the ward's name. Throws with a reason the nurse can act on. */
export async function testWard(url: string): Promise<string> {
  if (!/^https:\/\/script\.google(usercontent)?\.com\/.+\/exec$/.test(url.trim())) throw new Error("Paste the web app link. It ends in /exec.")
  let r: { ok?: boolean; kardex?: number; ward?: string }
  try {
    r = await (await fetch(url.trim(), { signal: AbortSignal.timeout(20000) })).json()
  } catch {
    throw new Error("The link didn't answer. Check the network, and that the web app is shared with Anyone.")
  }
  if (!r.ok || !r.kardex) throw new Error("That link isn't a KARDEX ward sheet. Check you pasted the newest Apps Script.")
  return r.ward || "Your ward"
}

/** Sign in. The demo account works with no sheet. Throws with a reason the nurse can read. */
export async function signIn(email: string, pin: string): Promise<Session> {
  const e = email.trim().toLowerCase()
  if (e === DEMO_EMAIL) {
    if (pin !== DEMO_PIN) throw new Error(`The demo PIN is ${DEMO_PIN}.`)
    const s: Session = { mode: "demo", name: "Demo Nurse", email: e, pass: "", until: Date.now() + 12 * 3600e3 }
    set("session", s)
    return s
  }
  const { url } = settings()
  if (!url) throw new Error("This phone isn't connected to a ward yet. Use the demo account, or connect your ward first.")
  let r
  try { r = await call(url, { action: "signin", email: e, pin }) } catch { throw new Error("Couldn't reach the ward sheet. Check the network and try again.") }
  if (!r.ok) throw new Error(r.error || "Couldn't sign in.")
  const s: Session = { mode: "ward", name: String(r.name), email: e, pass: String(r.pass), until: Date.now() + Number(r.hours || 12) * 3600e3 }
  set("session", s)
  return s
}

function demo(): { patients: Row[]; notes: Row[] } {
  let d = get<{ patients: Row[]; notes: Row[] } | null>("demo", null)
  if (!d) { d = examples(localNow()); set("demo", d) }
  return d
}
export const resetDemo = () => set("demo", null)

const outbox = () => get<Outbox>("outbox", [])
export const pendingCount = () => outbox().length

/** Send what is waiting in the outbox. Stops at the first failure and keeps the rest for later. */
export async function flush(): Promise<number> {
  const s = settings(), who = session()
  if (!who || who.mode !== "ward" || !s.url) return outbox().length
  let box = outbox()
  while (box.length) {
    const { tab, row } = box[0]
    const r = await call(s.url, { action: "add", pass: who.pass, tab: TAB_NAME[tab], row })
    if (!r.ok) throw new SheetError(r.error || "The sheet did not save the row.", Boolean(r.signin))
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
  const s = settings(), who = session()
  if (!who || who.mode === "demo") return { ...demo(), offline: false, pending: 0 }
  let offline = false, signedOut = false
  try { await flush() } catch (x) { offline = true; signedOut = x instanceof SheetError && x.signin }
  let fresh: { patients: Row[]; notes: Row[] } | null = null
  if (!offline) {
    try {
      const [p, n] = await Promise.all([
        call(s.url, { action: "read", pass: who.pass, tab: TAB_NAME.patients }),
        call(s.url, { action: "read", pass: who.pass, tab: TAB_NAME.notes }),
      ])
      if (p.signin || n.signin) signedOut = true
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
    offline, pending: box.length, signedOut,
  }
}

/** Add one row. Rows are only ever added, never changed. In ward mode it is safe in the outbox even with no network. */
export async function add(tab: Tab, row: Row): Promise<{ queued: boolean }> {
  const who = session()
  if (!who || who.mode === "demo") {
    const d = demo()
    d[tab].push(row)
    set("demo", d)
    return { queued: false }
  }
  set("outbox", [...outbox(), { tab, row }])
  try { await flush(); return { queued: false } } catch { return { queued: true } }
}
