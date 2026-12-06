import { test } from "node:test"
import assert from "node:assert/strict"
import { examples, handover, noteRow } from "../src/lib/kardex.ts"
import {
  digits, dueSpeech, findPatient, firstName, forSpeech, handoverSpeech, isCancel, narrow,
  nextOnly, parseCommand, parseConfirm, patientSpeech, readBack, words,
} from "../src/lib/voice.ts"

const NOW = "2026-12-06 10:15"
const { patients, notes } = examples(NOW)
const bed = (n: string) => patients.find((p) => p.Bed === n)!

test("spoken numbers become digits", () => {
  assert.deepEqual(digits(words("Bed twenty one, please")), ["bed", "21", "please"])
  assert.deepEqual(digits(words("kitanda tisa")), ["kitanda", "9"])
  assert.deepEqual(digits(words("bed thirty")), ["bed", "30"])
})

test("a patient is found by bed, as digits or words, and by name", () => {
  assert.equal(findPatient("bed 9", patients).kind, "one")
  assert.equal((findPatient("Bed nine", patients) as { p: { Bed: string } }).p.Bed, "9")
  assert.equal((findPatient("open bed number 12 please", patients) as { p: { Bed: string } }).p.Bed, "12")
  assert.equal((findPatient("twelve", patients) as { p: { Bed: string } }).p.Bed, "12")
  assert.deepEqual(findPatient("bed 14", patients), { kind: "none", bed: "14" })
  assert.equal((findPatient("example patient two", patients) as { p: { Bed: string } }).p.Bed, "9")
})

test("a name the speech engine spelled slightly wrong still matches, and a shared name asks which one", () => {
  const ward = [{ ...bed("4"), "Patient name": "Achieng Otieno" }, { ...bed("9"), "Patient name": "Wanjiru Kamau" }, { ...bed("12"), "Patient name": "Wanjiru Njeri" }]
  assert.equal((findPatient("achiengh", ward) as { p: { Bed: string } }).p.Bed, "4")
  const many = findPatient("wanjiru", ward)
  assert.equal(many.kind, "many")
  assert.equal(narrow("the one in bed 12", (many as { ps: typeof ward }).ps)!.Bed, "12")
  assert.equal(narrow("njeri", (many as { ps: typeof ward }).ps)!.Bed, "12")
})

test("beds with a letter: 4a", () => {
  const ward = [{ ...bed("4"), Bed: "4A" }, { ...bed("9"), Bed: "4B" }]
  assert.equal((findPatient("bed 4 b", ward) as { p: { Bed: string } }).p.Bed, "4B")
  assert.equal((findPatient("bed 4a", ward) as { p: { Bed: string } }).p.Bed, "4A")
})

test("commands: handover, who is due, a bed, the next nurse, a note, stop", () => {
  assert.equal(parseCommand("handover", patients).kind, "handover")
  assert.equal(parseCommand("hand over please", patients).kind, "handover")
  assert.equal(parseCommand("who needs a note", patients).kind, "due")
  assert.equal(parseCommand("which patients are still pending", patients).kind, "due")
  assert.equal(parseCommand("bed 9", patients).kind, "patient")
  assert.equal(parseCommand("write a note for bed 4", patients).kind, "note")
  assert.equal(parseCommand("new note for example patient three", patients).kind, "note")
  assert.equal(parseCommand("what must the next nurse do for bed 4", patients).kind, "next")
  assert.equal(parseCommand("what do I need to watch for in bed 12", patients).kind, "next")
  assert.equal(parseCommand("that's all", patients).kind, "stop")
  assert.equal(parseCommand("goodbye", patients).kind, "stop")
  assert.equal(parseCommand("what can you do", patients).kind, "help")
  assert.equal(parseCommand("hello kardex", patients).kind, "unknown")
  assert.equal(parseCommand("", patients).kind, "unknown")
})

test("a note command with no bed still says it is a note, so KARDEX can ask which bed", () => {
  const c = parseCommand("write a note", patients)
  assert.equal(c.kind, "note")
  assert.deepEqual((c as { match: unknown }).match, { kind: "none", bed: "" })
})

test("a bed that doesn't exist is reported, not ignored", () => {
  const c = parseCommand("bed 40", patients) as { kind: string; match: { kind: string; bed: string } }
  assert.equal(c.kind, "patient")
  assert.equal(c.match.bed, "40")
})

test("only a clear save saves", () => {
  for (const s of ["save", "Save it", "yes", "yes please", "okay", "hifadhi"]) assert.equal(parseConfirm(s).kind, "save", s)
  for (const s of ["cancel", "discard it", "ghairi"]) assert.equal(parseConfirm(s).kind, "cancel", s)
  for (const s of ["hmm", "the patient is fine", "", "maybe later"]) assert.equal(parseConfirm(s).kind, "unknown", s)
  assert.deepEqual(parseConfirm("change two"), { kind: "change", n: 2 })
  assert.deepEqual(parseConfirm("change the last one"), { kind: "change", n: 3 })
  assert.deepEqual(parseConfirm("redo question one"), { kind: "change", n: 1 })
  assert.deepEqual(parseConfirm("change"), { kind: "change", n: undefined })
  assert.equal(parseConfirm("read it back").kind, "repeat")
  // "ok change two" is a change, not a save
  assert.equal(parseConfirm("ok change two").kind, "change")
})

test("while answering, only cancel is a command", () => {
  assert.equal(isCancel("cancel"), true)
  assert.equal(isCancel("cancel the note"), true)
  assert.equal(isCancel("never mind"), true)
  assert.equal(isCancel("patient cancelled her appointment"), false)
  assert.equal(isCancel("stop the drip at 10"), false)
})

test("blood pressures, drugs and abbreviations are said the way a nurse says them", () => {
  assert.equal(forSpeech("BP 150/95, SpO2 93%"), "B P 150 over 95, S P O 2 93%")
  assert.equal(forSpeech("Gave 5mg IV and 500 ml"), "Gave 5 milligrams I V and 500 millilitres")
  assert.equal(forSpeech("Seen on 12/12"), "Seen on 12/12")
})

test("the ward is read with allergies and the next nurse's instruction", () => {
  const cards = handover(patients, notes, NOW)
  const text = handoverSpeech(cards)
  assert.match(text, /^3 patients\./)
  assert.match(text, /Allergic to Penicillin \(rash\)\./)
  assert.match(text, /No known allergies\./)
  assert.match(text, /The next nurse must: BP every 4 hours\./)
  assert.match(text, /Precautions: fall risk\./)
})

test("who is due: beds only, with the ward when there is more than one", () => {
  const cards = handover(patients, notes, NOW)
  const said = dueSpeech(cards)
  assert.match(said, /^3 patients still need a note: bed 4 in Maternity, bed 9 in Female Medical/)
  assert.doesNotMatch(said, /Example Patient/)
  const row = noteRow({ patient_id: "KX-EX4MPL", found: "a", did: "b", next: "c" }, "N", NOW, patients, notes)
  const after = handover(patients, [...notes, row], NOW)
  assert.match(dueSpeech(after), /^2 patients still need a note: bed 9 in Female Medical, bed 12/)
  assert.equal(dueSpeech(handover(patients, [...notes, row, noteRow({ patient_id: "KX-EX7DMO", found: "a", did: "b", next: "c" }, "N", NOW, patients, notes), noteRow({ patient_id: "KX-EX9TST", found: "a", did: "b", next: "c" }, "N", NOW, patients, notes)], NOW)), "Every patient has a note this shift.")
})

test("a patient with no note says so instead of reading nothing", () => {
  assert.match(patientSpeech(bed("9")), /No instructions yet/)
  assert.match(nextOnly(bed("9")), /^Bed 9, Example Patient Two\. No instructions yet/)
})

test("'None' typed as an allergy is read as no known allergies, never 'allergic to none'", () => {
  assert.match(patientSpeech({ ...bed("4"), Allergies: "None" }), /No known allergies\./)
  assert.doesNotMatch(patientSpeech({ ...bed("4"), Allergies: "None" }), /Allergic/)
})

test("the read-back carries all three questions and answers", () => {
  const said = readBack({ found: "BP 150/95", did: "Gave nifedipine", next: "BP 4 hourly" })
  assert.match(said, /1, What did you find\? BP 150\/95\./)
  assert.match(said, /2, What did you do, and how did she respond\? Gave nifedipine\./)
  assert.match(said, /3, What must the next nurse do\? BP 4 hourly\./)
})

test("nurse's first name", () => {
  assert.equal(firstName("Nurse Achieng Otieno"), "Achieng")
  assert.equal(firstName("Wanjiru Kamau"), "Wanjiru")
  assert.equal(firstName(""), "there")
})

// ---- the ward's own columns, by voice ----
import { promptFor, readBackItems, spokenValue } from "../src/lib/voice.ts"
import type { Field } from "../src/lib/kardex.ts"

const temp: Field = { label: "Temperature (°C)", type: "number", unit: "°C" }
const bo: Field = { label: "Bowels opened", type: "yesno" }
const wound: Field = { label: "Wound", type: "choice", options: ["Clean and dry", "Oozing", "Looks infected"] }
const lines: Field = { label: "Lines and tubes", type: "multi", options: ["IV line", "Urinary catheter", "NG tube"] }

test("KARDEX asks for a column the way a nurse would", () => {
  assert.equal(promptFor(temp), "Temperature, in degrees?")
  assert.equal(promptFor(bo), "Bowels opened? Yes or no.")
  assert.equal(promptFor(wound), "Wound: Clean and dry, Oozing, Looks infected?")
  assert.equal(promptFor({ label: "Cough", type: "text" }), "Cough?")
})

test("spoken numbers, as digits or words, with a decimal point", () => {
  assert.deepEqual(spokenValue("37.5", temp), { value: "37.5" })
  assert.deepEqual(spokenValue("thirty seven point five", temp), { value: "37.5" })
  assert.deepEqual(spokenValue("it was 38 degrees", temp), { value: "38" })
  assert.deepEqual(spokenValue("skip", temp), { skip: true })
  assert.ok("again" in spokenValue("she felt warm", temp))
})

test("yes, no, a choice, several choices, and free words", () => {
  assert.deepEqual(spokenValue("yes she did", bo), { value: "Yes" })
  assert.deepEqual(spokenValue("no", bo), { value: "No" })
  assert.deepEqual(spokenValue("skip", bo), { skip: true })
  assert.ok("again" in spokenValue("maybe", bo))
  assert.deepEqual(spokenValue("oozing a little", wound), { value: "Oozing" })
  assert.deepEqual(spokenValue("clean and dry", wound), { value: "Clean and dry" })
  assert.deepEqual(spokenValue("IV line and NG tube", lines), { value: "IV line, NG tube" })
  assert.deepEqual(spokenValue("woman", { label: "Sex", type: "choice", options: ["Female", "Male"] }), { value: "Female" })
  assert.deepEqual(spokenValue("120 over 80", { label: "Blood pressure", type: "text" }), { value: "120/80" })
})

test("change any item by number, up to how many there are", () => {
  assert.deepEqual(parseConfirm("change five", 6), { kind: "change", n: 5 })
  assert.deepEqual(parseConfirm("change the fourth", 6), { kind: "change", n: 4 })
  assert.deepEqual(parseConfirm("change the last one", 6), { kind: "change", n: 6 })
  assert.deepEqual(parseConfirm("change nine", 6), { kind: "change", n: undefined })
})

test("the read-back skips empty items but keeps their numbers", () => {
  const said = readBackItems("Here is your note.", [{ label: "What did you find?", value: "Fine" }, { label: "Temperature", value: "" }, { label: "Pulse", value: "88" }])
  assert.equal(said, "Here is your note. 1, What did you find? Fine. 3, Pulse: 88.")
})

test("'add a patient' is a command; 'add a note' is not", () => {
  assert.equal(parseCommand("add a patient", patients).kind, "add")
  assert.equal(parseCommand("new admission", patients).kind, "add")
  assert.equal(parseCommand("add a note for bed 4", patients).kind, "note")
})

test("a patient is read with the ward's own card columns and the last recorded values", () => {
  const last = { ...notes[0], "Temperature (°C)": "37.2", "Pulse (per min)": "88" }
  const said = patientSpeech({ ...bed("4"), "Blood group": "O+" }, last,
    { patient: [{ label: "Blood group", type: "text" }], note: [temp, { label: "Pulse (per min)", type: "number", unit: "per min" }] })
  assert.match(said, /Blood group O\+\./)
  assert.match(said, /Last recorded: Temperature 37\.2 degrees, Pulse 88 per minute\./)
})
