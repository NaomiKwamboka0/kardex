// Sign-in and the outbox: notes written with no network are kept on the phone and sent, in order, when the sheet
// answers again. The fake sheet below behaves like apps_script/Code.gs.
import { test } from "node:test"
import assert from "node:assert/strict"

const mem = new Map<string, string>()
;(globalThis as Record<string, unknown>).localStorage = {
  getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v),
}

const sheet: Record<string, Record<string, string>[]> = { Patients: [], "Shift notes": [] }
const PASS = "good-pass"
let online = true
globalThis.fetch = (async (_input: string | URL, init?: RequestInit) => {
  if (!online) throw new TypeError("Failed to fetch")
  const reply = (o: unknown) => new Response(JSON.stringify(o))
  if (init?.method !== "POST") return reply({ ok: true, kardex: 2, ward: "Maternity, Machakos L5" })
  const b = JSON.parse(String(init.body))
  if (b.action === "signin") {
    return b.email === "achieng@ward.ke" && b.pin === "2468"
      ? reply({ ok: true, name: "Nurse Achieng Otieno", email: b.email, pass: PASS, hours: 14 })
      : reply({ ok: false, error: "That email and PIN don't match. 4 tries left." })
  }
  if (b.pass !== PASS) return reply({ ok: false, signin: true, error: "Please sign in again." })
  if (b.action === "read") return reply({ ok: true, rows: sheet[b.tab] })
  sheet[b.tab].push({ ...b.row, "Written by": "Nurse Achieng Otieno" })
  return reply({ ok: true })
}) as typeof fetch

const store = await import("../src/lib/store.ts")
const URL_ = "https://script.google.com/macros/s/abc/exec"

test("a ward link is checked before it is saved", async () => {
  await assert.rejects(store.testWard("https://example.com/exec"), /ends in \/exec/)
  assert.equal(await store.testWard(URL_), "Maternity, Machakos L5")
})

test("signing in: the demo account works with no ward; a ward needs its link and the right PIN", async () => {
  const demo = await store.signIn(store.DEMO_EMAIL, store.DEMO_PIN)
  assert.equal(demo.mode, "demo")
  await assert.rejects(store.signIn(store.DEMO_EMAIL, "1234"), /demo PIN/)
  store.signOut()
  await assert.rejects(store.signIn("achieng@ward.ke", "2468"), /isn't connected to a ward/)
  store.saveSettings({ ...store.settings(), url: URL_ })
  await assert.rejects(store.signIn("achieng@ward.ke", "1111"), /don't match/)
  const s = await store.signIn("Achieng@Ward.ke ", "2468")
  assert.equal(s.name, "Nurse Achieng Otieno")
  assert.equal(store.session()?.mode, "ward")
})

test("online: a row goes straight to the sheet, signed by the sheet", async () => {
  const r = await store.add("notes", { "Note ID": "N-1" })
  assert.equal(r.queued, false)
  assert.equal(sheet["Shift notes"][0]["Written by"], "Nurse Achieng Otieno")
})

test("offline: rows wait in the outbox, still show in the app, then go in order", async () => {
  online = false
  assert.equal((await store.add("notes", { "Note ID": "N-2" })).queued, true)
  assert.equal((await store.add("notes", { "Note ID": "N-3" })).queued, true)
  const d = await store.load()
  assert.equal(d.offline, true)
  assert.equal(d.pending, 2)
  assert.deepEqual(d.notes.map((n) => n["Note ID"]), ["N-1", "N-2", "N-3"])   // last copy + waiting rows
  online = true
  const back = await store.load()
  assert.equal(back.offline, false)
  assert.equal(back.pending, 0)
  assert.deepEqual(sheet["Shift notes"].map((n) => n["Note ID"]), ["N-1", "N-2", "N-3"])
})

test("an old pass: KARDEX asks her to sign in again and keeps the waiting notes", async () => {
  const s = store.session()!
  localStorage.setItem("kardex.v2.session", JSON.stringify({ ...s, pass: "stale" }))
  assert.equal((await store.add("notes", { "Note ID": "N-4" })).queued, true)
  const d = await store.load()
  assert.equal(d.signedOut, true)
  assert.equal(d.pending, 1)
  assert.ok(!sheet["Shift notes"].some((n) => n["Note ID"] === "N-4"))
})

test("a session ends when its shift pass runs out", () => {
  const s = store.session()!
  assert.equal(store.session(s.until + 1), null)
})

test("demo mode never calls the network", async () => {
  online = false
  await store.signIn(store.DEMO_EMAIL, store.DEMO_PIN)
  const d = await store.load()
  assert.equal(d.patients.length, 3)
  await store.add("notes", { "Note ID": "N-demo" })
  assert.ok((await store.load()).notes.some((n) => n["Note ID"] === "N-demo"))
  online = true
})
