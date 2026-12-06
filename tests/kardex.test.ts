import { test } from "node:test"
import assert from "node:assert/strict"
import { QUESTIONS, patientRow, latestPatients, noteRow, notesFor, shiftAt, examples, KardexError, NO_ALLERGIES } from "../src/lib/kardex.ts"

const NOW = "2026-12-06 10:15"
const { patients, notes } = examples(NOW)
const answers = { found: "BP 150/95", did: "Gave nifedipine. BP 140/90 after.", next: "BP 4-hourly." }

test("asks exactly three questions", () => {
  assert.deepEqual(QUESTIONS.map((q) => q.q), ["What did you find?", "What did you do, and how did she respond?", "What must the next nurse do?"])
})

test("shifts: morning, afternoon, and a night that belongs to the evening before", () => {
  assert.deepEqual(shiftAt("2026-12-06 07:00"), { date: "2026-12-06", shift: "Morning" })
  assert.deepEqual(shiftAt("2026-12-06 14:00"), { date: "2026-12-06", shift: "Afternoon" })
  assert.deepEqual(shiftAt("2026-12-06 22:30"), { date: "2026-12-06", shift: "Night" })
  assert.deepEqual(shiftAt("2026-12-06 03:00"), { date: "2026-12-05", shift: "Night" })
})

test("a note is signed, timed and needs all three answers", () => {
  const row = noteRow({ patient_id: "KX-EX4MPL", ...answers }, "Nurse Achieng", NOW, patients, notes)
  assert.equal(row["Written by"], "Nurse Achieng")
  assert.equal(row.Time, NOW)
  assert.equal(row.Shift, "Morning")
  assert.equal(row["Late entry"], "")
  assert.equal(row["Patient name"], "Example Patient One")
  assert.throws(() => noteRow({ patient_id: "KX-EX4MPL", found: "x", did: "y" }, "N", NOW, patients), /What must the next nurse do/)
})

test("a note for an earlier shift is marked late", () => {
  const row = noteRow({ patient_id: "KX-EX4MPL", shift: "Night", shift_date: "2026-12-05", ...answers }, "N", NOW, patients)
  assert.equal(row["Late entry"], "Yes")
})

test("corrections must point at a real note for the same patient", () => {
  assert.throws(() => noteRow({ patient_id: "KX-EX4MPL", corrects: "N-NOPE", ...answers }, "N", NOW, patients, notes), KardexError)
  assert.throws(() => noteRow({ patient_id: "KX-EX4MPL", corrects: "N-EX02", ...answers }, "N", NOW, patients, notes), /same patient/)
  const fix = noteRow({ patient_id: "KX-EX4MPL", corrects: "N-EX01", ...answers }, "N", NOW, patients, notes)
  const shown = notesFor("KX-EX4MPL", [...notes, fix])
  assert.equal(shown.find((n) => n["Note ID"] === "N-EX01").corrected, true)
})

test("unknown patient is refused", () => {
  assert.throws(() => noteRow({ patient_id: "KX-NOBODY", ...answers }, "N", NOW, patients), /Choose a patient/)
})

test("patient card needs the safety fields, and allergies can't be empty", () => {
  assert.throws(() => patientRow({ name: "A", age: "30", sex: "Female", ward: "W", diagnosis: "D" }, "N", NOW), /allergies/)
  const p = patientRow({ name: "A B", age: "30", sex: "female", ward: "W", diagnosis: "D", allergies: NO_ALLERGIES, flags: ["Fall risk", "Bogus"] }, "N", NOW)
  assert.match(p["Patient ID"], /^KX-[A-Z2-9]{6}$/)
  assert.equal(p.Sex, "Female")
  assert.equal(p["Safety flags"], "Fall risk")
})

test("an update keeps the ID and the newest row wins", () => {
  const upd = patientRow({ patient_id: "KX-EX7DMO", bed: "3" }, "N", NOW, patients)
  assert.equal(upd["Patient name"], "Example Patient Two")
  const latest = latestPatients([...patients, upd])
  assert.equal(latest.filter((p) => p["Patient ID"] === "KX-EX7DMO").length, 1)
  assert.equal(latest.find((p) => p["Patient ID"] === "KX-EX7DMO").Bed, "3")
})

test("text that looks like a spreadsheet formula is stored as text", () => {
  const row = noteRow({ patient_id: "KX-EX4MPL", found: "=HYPERLINK(\"x\")", did: "<b>y</b>", next: "z" }, "N", NOW, patients)
  assert.equal(row.Found[0], "'")
  assert.equal(row["Did and response"], "by/b")
})

test("handover puts patients without a note this shift first, and skips corrected notes", async () => {
  const { handover, shiftSummary } = await import("../src/lib/kardex.ts")
  const now = "2026-12-06 10:15"
  const fresh = noteRow({ patient_id: "KX-EX7DMO", ...answers }, "N", now, patients, notes)
  const cards = handover(patients, [...notes, fresh], now)
  assert.equal(cards.at(-1)!.patient["Patient ID"], "KX-EX7DMO")
  assert.equal(cards.at(-1)!.doneThisShift, true)
  assert.ok(cards.slice(0, 2).every((c) => !c.doneThisShift))
  const fix = noteRow({ patient_id: "KX-EX4MPL", corrects: "N-EX01", ...answers, found: "corrected" }, "N", now, patients, notes)
  const one = handover(patients, [...notes, fix], now).find((c) => c.patient["Patient ID"] === "KX-EX4MPL")!
  assert.equal(one.last!.Found, "corrected")
  assert.deepEqual(shiftSummary(patients, [...notes, fresh], now), { admitted: 3, done: 1, left: 2, wards: ["Female Medical", "Maternity"] })
})
