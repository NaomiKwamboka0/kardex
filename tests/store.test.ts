// The outbox: notes written with no network are kept on the phone and sent, in order, when the sheet answers again.
import { test } from "node:test"
import assert from "node:assert/strict"

const mem = new Map<string, string>()
;(globalThis as Record<string, unknown>).localStorage = {
  getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v),
}

const sheet: Record<string, Record<string, string>[]> = { Patients: [], "Shift notes": [] }
let online = true
globalThis.fetch = (async (input: string | URL, init?: RequestInit) => {
  if (!online) throw new TypeError("Failed to fetch")
  const u = new URL(String(input))
  const reply = (o: unknown) => new Response(JSON.stringify(o))
  if (init?.method === "POST") {
    const b = JSON.parse(String(init.body))
    if (b.secret !== "s3cret") return reply({ ok: false, error: "Wrong secret. Check Settings." })
    sheet[b.tab].push(b.row)
    return reply({ ok: true })
  }
  if (u.searchParams.get("secret") !== "s3cret") return reply({ ok: false, error: "Wrong secret. Check Settings." })
  return reply({ ok: true, rows: sheet[u.searchParams.get("tab")!] })
}) as typeof fetch

const store = await import("../src/lib/store.ts")
const URL_ = "https://script.google.com/macros/s/abc/exec"

test("a wrong secret is caught before saving settings", async () => {
  await assert.rejects(store.testSheet(URL_, "nope"), /Wrong secret/)
  await store.testSheet(URL_, "s3cret")
})

test("online: a row goes straight to the sheet", async () => {
  store.saveSettings({ mode: "sheet", nurse: "N", url: URL_, secret: "s3cret", lang: "en-KE" })
  const r = await store.add("notes", { "Note ID": "N-1" })
  assert.equal(r.queued, false)
  assert.equal(sheet["Shift notes"].length, 1)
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

test("demo mode never calls the network", async () => {
  online = false
  store.saveSettings({ mode: "demo", nurse: "N", url: "", secret: "", lang: "en-KE" })
  const d = await store.load()
  assert.equal(d.patients.length, 3)
  await store.add("notes", { "Note ID": "N-demo" })
  assert.ok((await store.load()).notes.some((n) => n["Note ID"] === "N-demo"))
  online = true
})
