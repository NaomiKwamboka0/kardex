// Where KARDEX keeps its rows. Two kinds:
// - demo: this browser only (localStorage), filled with made-up patients. Nothing leaves the phone.
// - sheet: the ward's Google Sheet, through the Apps Script in apps_script/Code.gs.
// The sheet link and secret are typed into Settings on each phone and stay in that phone's storage.
import { examples, localNow } from "./kardex.js"

const KEY = "kardex.v1"
const mem = {}
const storage = {
  get: (k) => { try { return JSON.parse(localStorage.getItem(k)) } catch { return mem[k] } },
  set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch { mem[k] = v } },
}

export const settings = () => storage.get(KEY + ".settings") || { mode: "demo", nurse: "", url: "", secret: "" }
export const saveSettings = (s) => storage.set(KEY + ".settings", s)

function demoData() {
  let d = storage.get(KEY + ".demo")
  if (!d) { d = examples(localNow()); storage.set(KEY + ".demo", d) }
  return d
}

const TAB = { patients: "Patients", notes: "Shift notes" }

/** Every row of one tab: "patients" or "notes". */
export async function load(which) {
  const s = settings()
  if (s.mode !== "sheet") return demoData()[which]
  const u = new URL(s.url)
  u.searchParams.set("tab", TAB[which])
  u.searchParams.set("secret", s.secret)
  const r = await fetch(u).then((x) => x.json())
  if (!r.ok) throw new Error(r.error || "The sheet did not answer.")
  return r.rows
}

/** Add one row to a tab. Rows are only ever added, never changed. */
export async function add(which, row) {
  const s = settings()
  if (s.mode !== "sheet") {
    const d = demoData()
    d[which].push(row)
    storage.set(KEY + ".demo", d)
    return
  }
  // text/plain keeps this a simple request, which Apps Script accepts from any page
  const r = await fetch(s.url, { method: "POST", headers: { "Content-Type": "text/plain" },
    body: JSON.stringify({ secret: s.secret, tab: TAB[which], row }) }).then((x) => x.json())
  if (!r.ok) throw new Error(r.error || "The sheet did not save the row.")
}

export const resetDemo = () => storage.set(KEY + ".demo", null)
