// The real apps_script/Code.gs, run against a pretend Google Sheet, driven by the app's own store.ts.
// This is the whole path a ward uses: set up columns, join from another phone, write rows, read them back.
import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import vm from "node:vm"

type Sheet = { name: string; data: string[][] }
const tabs = new Map<string, Sheet>()
const props = new Map<string, string>()
const range = (sh: Sheet, r: number, c: number, nr: number, nc: number) => {
  const self = {
    getValues: () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => sh.data[r - 1 + i]?.[c - 1 + j] ?? "")),
    getDisplayValues: () => self.getValues(),
    setValues: (v: string[][]) => { v.forEach((row, i) => row.forEach((x, j) => { (sh.data[r - 1 + i] ??= [])[c - 1 + j] = String(x) })); return self },
    setFontWeight: () => self, setBackground: () => self,
  }
  return self
}
const sheetApi = (sh: Sheet) => ({
  getLastRow: () => sh.data.length,
  getLastColumn: () => Math.max(0, ...sh.data.map((r) => r.length)),
  getRange: (r: number, c: number, nr: number, nc: number) => range(sh, r, c, nr, nc),
  appendRow: (row: unknown[]) => { sh.data.push(row.map(String)) },
  setFrozenRows: () => undefined,
})
const ctx = vm.createContext({
  SpreadsheetApp: { getActiveSpreadsheet: () => ({
    getSheetByName: (n: string) => (tabs.has(n) ? sheetApi(tabs.get(n)!) : null),
    insertSheet: (n: string) => { tabs.set(n, { name: n, data: [] }); return sheetApi(tabs.get(n)!) },
  }) },
  PropertiesService: { getScriptProperties: () => ({ getProperty: (k: string) => props.get(k) ?? null, setProperty: (k: string, v: string) => props.set(k, v) }) },
  LockService: { getScriptLock: () => ({ waitLock: () => undefined, releaseLock: () => undefined }) },
  ContentService: { MimeType: { JSON: "json" }, createTextOutput: (t: string) => ({ setMimeType: () => ({ text: t }) }) },
  Utilities: { getUuid: () => "s3cret" },
  Logger: { log: () => undefined },
  JSON,
})
vm.runInContext(readFileSync(new URL("../apps_script/Code.gs", import.meta.url), "utf8"), ctx)
const gs = ctx as unknown as { setup: () => void; doGet: (e: unknown) => { text: string }; doPost: (e: unknown) => { text: string } }
gs.setup()

const URL_ = "https://script.google.com/macros/s/abc/exec"
globalThis.fetch = (async (input: string | URL, init?: RequestInit) => {
  const u = new URL(String(input))
  const out = init?.method === "POST"
    ? gs.doPost({ postData: { contents: String(init.body) } })
    : gs.doGet({ parameter: Object.fromEntries(u.searchParams) })
  return new Response(out.text)
}) as typeof fetch
const mem = new Map<string, string>()
;(globalThis as Record<string, unknown>).localStorage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) }

const store = await import("../src/lib/store.ts")
const { startSetup } = await import("../src/lib/setup.ts")
const { noteRow, patientRow, NO_ALLERGIES } = await import("../src/lib/kardex.ts")
const head = (t: string) => tabs.get(t)!.data[0]

test("a new sheet has only the core columns and no setup", async () => {
  assert.ok(!head("Patients").includes("IP No."))
  assert.equal(await store.fetchSetup(URL_, "s3cret"), null)
  await assert.rejects(store.fetchSetup(URL_, "wrong"), /Wrong secret/)
})

test("the in-charge's setup adds the ward's columns and is kept in the sheet", async () => {
  const s = startSetup("Maternity 2", "Maternity")
  s.note.push({ label: "Vitamin K given", type: "yesno" })
  await store.pushSetup(URL_, "s3cret", s)
  assert.ok(head("Shift notes").includes("Fetal heart (per min)"))
  assert.ok(head("Shift notes").includes("Vitamin K given"))
  assert.ok(head("Patients").includes("Gestation (weeks)"))
  const joined = await store.fetchSetup(URL_, "s3cret")
  assert.equal(joined!.ward, "Maternity 2")
  assert.deepEqual(joined!.note.map((f) => f.label), s.note.map((f) => f.label))
})

test("a nurse who joined writes a card and a note with the ward's columns, and reads them back", async () => {
  const s = (await store.fetchSetup(URL_, "s3cret"))!
  store.saveSettings({ mode: "sheet", nurse: "Nurse Wanjiru", url: URL_, secret: "s3cret", lang: "en-KE", setup: s })
  const p = patientRow({ name: "Example Mother", age: "24", sex: "Female", ward: s.ward, bed: "3", diagnosis: "Labour", allergies: NO_ALLERGIES,
    extra: { "Gestation (weeks)": "39" } }, "Nurse Wanjiru", "2026-12-06 10:00", [], s.patient)
  await store.add("patients", p)
  const n = noteRow({ patient_id: p["Patient ID"], found: "Contractions 3 in 10", did: "Monitored", next: "Check FHR hourly",
    extra: { "Fetal heart (per min)": "140", "Vitamin K given": "no" } }, "Nurse Wanjiru", "2026-12-06 10:15", [p], [], s.note)
  await store.add("notes", n)
  const d = await store.load()
  assert.equal(d.patients[0]["Gestation (weeks)"], "39")
  assert.equal(d.notes[0]["Fetal heart (per min)"], "140")
  assert.equal(d.notes[0]["Vitamin K given"], "No")
  assert.equal(d.setup!.ward, "Maternity 2")
})

test("changing columns later only adds: old columns and their data stay", async () => {
  const s = (await store.fetchSetup(URL_, "s3cret"))!
  const fewer = { ...s, note: s.note.filter((f) => f.label !== "Vitamin K given").concat({ label: "Lochia", type: "text" as const }) }
  await store.pushSetup(URL_, "s3cret", fewer)
  assert.ok(head("Shift notes").includes("Vitamin K given"))
  assert.ok(head("Shift notes").includes("Lochia"))
  const d = await store.load()
  assert.equal(d.notes[0]["Vitamin K given"], "No")
})

test("a row with a column the sheet hasn't got yet adds the column instead of losing the value", async () => {
  await store.add("notes", { "Note ID": "N-x", "Patient ID": "KX-1", "Head circumference (cm)": "34" })
  assert.ok(head("Shift notes").includes("Head circumference (cm)"))
  const d = await store.load()
  assert.equal(d.notes.find((n) => n["Note ID"] === "N-x")!["Head circumference (cm)"], "34")
})

test("formula-looking column names and values are never stored as formulas", async () => {
  await store.add("notes", { "Note ID": "N-y", "=HYPERLINK(1)": "x", Found: "=1+1" })
  assert.ok(!head("Shift notes").some((h) => h.startsWith("=")))
  const row = tabs.get("Shift notes")!.data.at(-1)!
  assert.equal(row[head("Shift notes").indexOf("Found")], "'=1+1")
})
