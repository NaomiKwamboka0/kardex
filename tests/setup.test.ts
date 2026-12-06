import { test } from "node:test"
import assert from "node:assert/strict"
import { examples, noteRow, patientRow, KardexError, LEGACY_PATIENT_FIELDS, NO_ALLERGIES } from "../src/lib/kardex.ts"
import {
  applyRequest, describeApplied, guessType, labelProblem, libraryMatch, phrases, readSetup, sheetColumns, startSetup, suggested, PRACTICE_SETUP,
} from "../src/lib/setup.ts"

const NOW = "2026-12-06 10:15"
const labels = (fs: { label: string }[]) => fs.map((f) => f.label)

test("each kind of ward gets its own suggestions", () => {
  const mat = labels(suggested("note", "Maternity"))
  assert.ok(mat.includes("Fetal heart (per min)"))
  assert.ok(mat.includes("Temperature (°C)"))
  assert.ok(!mat.includes("Turned"))
  assert.ok(labels(suggested("note", "ICU or HDU")).includes("Consciousness"))
  assert.ok(labels(suggested("patient", "Surgical")).includes("Operation"))
  assert.ok(labels(suggested("patient", "Maternity")).includes("Gestation (weeks)"))
  const s = startSetup("Ward 7", "Medical")
  assert.equal(s.ward, "Ward 7")
  assert.ok(labels(s.note).includes("Blood sugar (mmol/L)"))
})

test("a nurse's sentence is split into the columns she named", () => {
  assert.deepEqual(phrases("We track blood sugar and fluids, and next of kin phone."), ["blood sugar", "fluids", "next of kin phone"])
  assert.deepEqual(phrases("Vitamin K given and husband's name"), ["Vitamin K given", "husband's name"])
  assert.deepEqual(phrases("we also need to record the weight"), ["weight"])
  assert.deepEqual(phrases("BP; pulse\ntemp"), ["BP", "pulse", "temp"])
})

test("her words find the library column, by name or by the words nurses use", () => {
  assert.equal(libraryMatch("bp", "note")?.label, "Blood pressure")
  assert.equal(libraryMatch("rbs", "note")?.label, "Blood sugar (mmol/L)")
  assert.equal(libraryMatch("sats", "note")?.label, "SpO2 (%)")
  assert.equal(libraryMatch("check sugars twice", "note")?.label, "Blood sugar (mmol/L)")
  assert.equal(libraryMatch("nhif", "patient")?.label, "SHA number")
  assert.equal(libraryMatch("edd", "patient")?.label, "Expected delivery date")
  assert.equal(libraryMatch("cough", "note"), null)
})

test("asking for columns ticks library ones and makes the rest her own", () => {
  const { fields, done } = applyRequest("blood sugar, fluids, and cough", "note", [])
  assert.deepEqual(labels(done.ticked), ["Blood sugar (mmol/L)", "Fluid in (ml)"])
  assert.deepEqual(labels(done.added), ["Cough"])
  assert.equal(fields.length, 3)
  assert.equal(describeApplied(done), "Ticked Blood sugar (mmol/L), Fluid in (ml). Added your own: Cough.")
  const again = applyRequest("blood sugar", "note", fields)
  assert.deepEqual(again.done.already, ["Blood sugar (mmol/L)"])
  assert.equal(again.fields.length, 3)
})

test("the core columns are never added twice", () => {
  const { done, fields } = applyRequest("diagnosis, allergies, bed", "patient", [])
  assert.equal(fields.length, 0)
  assert.deepEqual(done.already, ["Diagnosis", "Allergies", "Bed"])
  assert.match(labelProblem("Allergies", "patient", []), /already on every card/)
  assert.match(labelProblem("=SUM(A1)", "note", []), /can't start/)
})

test("a new column's type is guessed from its name", () => {
  assert.equal(guessType("Head circumference cm"), "number")
  assert.equal(guessType("Pain score"), "number")
  assert.equal(guessType("Vitamin K given"), "yesno")
  assert.equal(guessType("Next of kin phone"), "text")
  assert.equal(guessType("Cough"), "text")
})

test("a setup from the sheet is checked: bad columns dropped, types kept honest", () => {
  const s = readSetup({ ward: "Ward <7>", kind: "Maternity", patient: [{ label: "Diagnosis", type: "text" }, { label: "Blood group", type: "text" }],
    note: [{ label: "Fetal heart (per min)", type: "number", unit: "per min" }, { label: "Mood", type: "choice" }, { label: "Mood", type: "text" }, "junk", { label: "=bad", type: "text" }] })!
  assert.equal(s.ward, "Ward 7")
  assert.deepEqual(labels(s.patient), ["Blood group"])
  assert.deepEqual(s.note.map((f) => [f.label, f.type]), [["Fetal heart (per min)", "number"], ["Mood", "text"]])
  assert.equal(readSetup(null), null)
  assert.equal(readSetup({ kind: "Spaceship" })!.kind, "Other")
})

test("the sheet's columns are core first, then the ward's own", () => {
  const cols = sheetColumns(PRACTICE_SETUP)
  assert.deepEqual(cols.Patients.slice(-2), ["IP No.", "Safety flags"])
  assert.equal(cols["Shift notes"][0], "Note ID")
  assert.ok(cols["Shift notes"].includes("Temperature (°C)"))
})

test("a patient card keeps the ward's own columns", () => {
  const fields = [{ label: "Blood group", type: "text" as const }, { label: "Gestation (weeks)", type: "number" as const }, { label: "Lines and tubes", type: "multi" as const, options: ["IV line", "Drain"] }]
  const row = patientRow({ name: "A B", age: "27", sex: "female", ward: "Maternity", diagnosis: "Labour", allergies: NO_ALLERGIES,
    extra: { "Blood group": "O+", "Gestation (weeks)": "38", "Lines and tubes": ["IV line", "Not an option"] } }, "N", NOW, [], fields)
  assert.equal(row["Blood group"], "O+")
  assert.equal(row["Gestation (weeks)"], "38")
  assert.equal(row["Lines and tubes"], "IV line")
  assert.equal(row["IP No."], undefined)
  assert.throws(() => patientRow({ name: "A", age: "1", sex: "Male", ward: "W", diagnosis: "D", allergies: "x", extra: { "Gestation (weeks)": "about forty" } }, "N", NOW, [], fields), KardexError)
  // an update keeps what it isn't given
  const upd = patientRow({ patient_id: row["Patient ID"], extra: { "Blood group": "A+" } }, "N", NOW, [row], fields)
  assert.equal(upd["Blood group"], "A+")
  assert.equal(upd["Gestation (weeks)"], "38")
})

test("the old form names still work for phones set up before columns were chosen", () => {
  const row = patientRow({ name: "A", age: "1", sex: "Male", ward: "W", diagnosis: "D", allergies: "x", ip: "IP-9", flags: ["Fall risk"] }, "N", NOW, [], LEGACY_PATIENT_FIELDS)
  assert.equal(row["IP No."], "IP-9")
  assert.equal(row["Safety flags"], "Fall risk")
})

test("a note keeps the ward's own columns, cleaned by type", () => {
  const { patients, notes } = examples(NOW)
  const fields = [{ label: "Temperature (°C)", type: "number" as const }, { label: "Bowels opened", type: "yesno" as const },
    { label: "Wound", type: "choice" as const, options: ["Clean and dry", "Oozing"] }]
  const row = noteRow({ patient_id: "KX-EX4MPL", found: "a", did: "b", next: "c", extra: { "Temperature (°C)": "37.5", "Bowels opened": "yes", Wound: "oozing" } },
    "N", NOW, patients, notes, fields)
  assert.equal(row["Temperature (°C)"], "37.5")
  assert.equal(row["Bowels opened"], "Yes")
  assert.equal(row.Wound, "Oozing")
  const blank = noteRow({ patient_id: "KX-EX4MPL", found: "a", did: "b", next: "c" }, "N", NOW, patients, notes, fields)
  assert.equal(blank["Temperature (°C)"], "")
  assert.throws(() => noteRow({ patient_id: "KX-EX4MPL", found: "a", did: "b", next: "c", extra: { "Temperature (°C)": "hot" } }, "N", NOW, patients, notes, fields), /must be a number/)
})
