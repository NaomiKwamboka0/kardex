// KARDEX: who each patient is (Patients tab) and what each shift did for them (Shift notes tab).
// Every shift note asks three questions: What did you find? What did you do, and how did the patient
// respond? What must the next nurse do? KARDEX fills in the time, the nurse's name and the shift.
// Both tabs only ever get new rows. A changed patient is a new Patients row (the newest row for a
// Patient ID wins). A wrong note is never overwritten: a correction is a new note linked to it.

export const PATIENT_COLS = ["Updated", "Patient ID", "Patient name", "Age", "Sex", "Ward", "Bed", "IP No.",
  "Diagnosis", "Allergies", "Safety flags", "Status", "Updated by"]
export const NOTE_COLS = ["Note ID", "Time", "Shift date", "Shift", "Patient ID", "Patient name", "Ward", "Bed",
  "Found", "Did and response", "Next nurse", "Corrects note", "Late entry", "Written by"]

export const QUESTIONS = [
  { k: "found", col: "Found", q: "What did you find?", hint: "How she is, what she says, what you measured." },
  { k: "did", col: "Did and response", q: "What did you do, and how did she respond?", hint: "Drugs given as charted, dressings, who you called, and how she was after." },
  { k: "next", col: "Next nurse", q: "What must the next nurse do?", hint: "What to do or watch for, and when to call the doctor." },
]

export const SEXES = ["Female", "Male"]
export const STATUSES = ["Admitted", "Discharged", "Transferred", "Died"]
export const SHIFTS = ["Morning", "Afternoon", "Night"]
export const SAFETY_FLAGS = ["Fall risk", "Nil by mouth", "Isolation", "Seizure precautions", "Oxygen", "IV line"]
export const NO_ALLERGIES = "No known allergies"

export class KardexError extends Error {}

/** Clean text: one line, no angle brackets, at most n characters. Also stops a cell being read as a formula. */
export const txt = (x, n = 300) => {
  const s = String(x ?? "").replace(/[<>]/g, "").replace(/\s+/g, " ").trim().slice(0, n)
  return /^[=+\-@]/.test(s) ? "'" + s : s
}
const pick = (x, list) => list.find((o) => o.toLowerCase() === String(x ?? "").trim().toLowerCase()) || ""

const ID_LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
const rand = (n) => {
  const b = new Uint8Array(n)
  globalThis.crypto.getRandomValues(b)
  return [...b].map((x) => ID_LETTERS[x % ID_LETTERS.length]).join("")
}
export const newPatientId = () => "KX-" + rand(6)
/** A note ID that sorts by time and is short enough to say aloud: N-2612061430-7K3. */
export const newNoteId = (now) => `N-${now.replace(/\D/g, "").slice(2, 12)}-${rand(3)}`

/** Local time as "YYYY-MM-DD HH:MM". */
export function localNow(d = new Date()) {
  const p = (n) => String(n).padStart(2, "0")
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}

/** Which shift a time falls in: Morning 07:00–13:59, Afternoon 14:00–20:59, Night 21:00–06:59 (dated by the evening it started). */
export function shiftAt(now) {
  const [d, t = "00:00"] = now.replace("T", " ").split(" ")
  const h = Number(t.slice(0, 2))
  if (h >= 7 && h < 14) return { date: d, shift: "Morning" }
  if (h >= 14 && h < 21) return { date: d, shift: "Afternoon" }
  if (h >= 21) return { date: d, shift: "Night" }
  const prev = new Date(`${d}T00:00:00Z`)
  prev.setUTCDate(prev.getUTCDate() - 1)
  return { date: prev.toISOString().slice(0, 10), shift: "Night" }
}

/** One Patients row from the form. A new patient gets a Patient ID; an update keeps hers. */
export function patientRow(b, who, now, known = []) {
  const id = txt(b.patient_id, 40).toUpperCase()
  const before = id ? known.find((p) => String(p["Patient ID"]).toUpperCase() === id) : undefined
  const get = (k, col) => (k in b ? b[k] : before?.[col])
  const flags = get("flags", "Safety flags")
  const row = {
    Updated: now,
    "Patient ID": id || newPatientId(),
    "Patient name": txt(get("name", "Patient name"), 80),
    Age: txt(get("age", "Age"), 12),
    Sex: pick(get("sex", "Sex"), SEXES),
    Ward: txt(get("ward", "Ward"), 40),
    Bed: txt(get("bed", "Bed"), 10),
    "IP No.": txt(get("ip", "IP No."), 30),
    Diagnosis: txt(get("diagnosis", "Diagnosis"), 200),
    Allergies: txt(get("allergies", "Allergies"), 200),
    "Safety flags": (Array.isArray(flags) ? flags : String(flags || "").split(","))
      .map((f) => pick(f, SAFETY_FLAGS)).filter(Boolean).join(", "),
    Status: pick(get("status", "Status"), STATUSES) || "Admitted",
    "Updated by": txt(who, 80) || "Nurse",
  }
  const missing = [["Patient name", "full name"], ["Age", "age"], ["Sex", "sex"], ["Ward", "ward"],
    ["Diagnosis", "diagnosis"], ["Allergies", `allergies (or "${NO_ALLERGIES}")`]]
    .filter(([c]) => !row[c]).map(([, l]) => l)
  if (missing.length) throw new KardexError(`Please fill in: ${missing.join(", ")}.`)
  return row
}

/** The newest row for each Patient ID: that is the patient's card now. Sorted by ward, then bed. */
export function latestPatients(rows) {
  const by = new Map()
  for (const r of rows) {
    const id = String(r["Patient ID"] || "").toUpperCase()
    if (id) by.set(id, r)
  }
  return [...by.values()].sort((a, b) => String(a.Ward).localeCompare(String(b.Ward)) ||
    String(a.Bed).localeCompare(String(b.Bed), "en", { numeric: true }))
}

/** One Shift notes row. Name, ward and bed come from the patient's card; time, writer and late-entry flag are added here. */
export function noteRow(b, nurse, now, patients, notes = []) {
  const id = txt(b.patient_id, 40).toUpperCase()
  const p = patients.find((x) => String(x["Patient ID"]).toUpperCase() === id)
  if (!p) throw new KardexError("Choose a patient first.")
  const cur = shiftAt(now)
  const date = /^\d{4}-\d{2}-\d{2}$/.test(String(b.shift_date || "")) ? String(b.shift_date) : cur.date
  const shift = pick(b.shift, SHIFTS) || cur.shift
  const corrects = txt(b.corrects, 30)
  if (corrects) {
    const old = notes.find((n) => n["Note ID"] === corrects)
    if (!old) throw new KardexError(`There is no note ${corrects} to correct.`)
    if (String(old["Patient ID"]).toUpperCase() !== id) throw new KardexError("A correction must be for the same patient.")
  }
  const row = {
    "Note ID": newNoteId(now), Time: now, "Shift date": date, Shift: shift,
    "Patient ID": p["Patient ID"], "Patient name": p["Patient name"], Ward: p.Ward, Bed: p.Bed,
  }
  for (const q of QUESTIONS) row[q.col] = txt(b[q.k], 1000)
  Object.assign(row, {
    "Corrects note": corrects,
    // written for a shift that has already ended: the real time stays on the row, and it is marked
    "Late entry": date !== cur.date || shift !== cur.shift ? "Yes" : "",
    "Written by": txt(nurse, 80) || "Nurse",
  })
  const missing = QUESTIONS.filter((q) => !row[q.col]).map((q) => `"${q.q}"`)
  if (missing.length) throw new KardexError(`Please answer: ${missing.join(", ")}`)
  return row
}

/** A patient's notes, newest first, with corrected notes marked. */
export function notesFor(id, notes) {
  const mine = notes.filter((n) => String(n["Patient ID"]).toUpperCase() === String(id).toUpperCase())
  const corrected = new Set(mine.map((n) => n["Corrects note"]).filter(Boolean))
  return mine.map((n) => ({ ...n, corrected: corrected.has(n["Note ID"]) }))
    .sort((a, b) => String(b.Time).localeCompare(String(a.Time)))
}

/** Made-up patients for the demo. Never real people. */
export function examples(now) {
  const day = now.slice(0, 10)
  const prev = new Date(`${day}T00:00:00Z`)
  prev.setUTCDate(prev.getUTCDate() - 1)
  const y = prev.toISOString().slice(0, 10)
  const P = (id, name, age, ward, bed, dx, allergies, flags) => ({ Updated: `${y} 08:10`, "Patient ID": id,
    "Patient name": name, Age: age, Sex: "Female", Ward: ward, Bed: bed, "IP No.": "", Diagnosis: dx,
    Allergies: allergies, "Safety flags": flags, Status: "Admitted", "Updated by": "Example data" })
  const patients = [
    P("KX-EX4MPL", "Example Patient One", "27", "Maternity", "4", "Pre-eclampsia at 36 weeks", NO_ALLERGIES, "Seizure precautions, IV line"),
    P("KX-EX7DMO", "Example Patient Two", "64", "Female Medical", "9", "Type 2 diabetes, foot ulcer", "Penicillin (rash)", "Fall risk"),
    P("KX-EX9TST", "Example Patient Three", "41", "Female Medical", "12", "Pneumonia", NO_ALLERGIES, "Oxygen"),
  ]
  const N = (n, t, shift, p, found, did, next) => ({ "Note ID": n, Time: t, "Shift date": y, Shift: shift,
    "Patient ID": p["Patient ID"], "Patient name": p["Patient name"], Ward: p.Ward, Bed: p.Bed,
    Found: found, "Did and response": did, "Next nurse": next, "Corrects note": "", "Late entry": "", "Written by": "Example nurse" })
  const notes = [
    N("N-EX01", `${y} 13:20`, "Morning", patients[0], "Headache since morning. BP 158/104, no visual changes, fetal heart 140.",
      "Gave nifedipine as prescribed and told the doctor. Headache eased by 13:00, BP 148/96.",
      "BP every 4 hours. Call the doctor if BP is 160/110 or more, or she has a fit, visual changes or pain under the ribs."),
    N("N-EX02", `${y} 20:40`, "Afternoon", patients[1], "Foot ulcer dressing wet. Blood sugar 14.2 before supper.",
      "Changed the dressing with saline, gave insulin as charted. Sugar 9.8 at 20:00, dressing dry.",
      "Check sugar before breakfast. Help her to the toilet: fall risk."),
    N("N-EX03", `${day} 06:30`, "Night", patients[2], "Slept well. SpO2 93% on 2 litres of oxygen, coughing less.",
      "Kept oxygen at 2 litres, gave IV antibiotics at 06:00. Comfortable, no breathing difficulty.",
      "Try her off oxygen after the ward round if SpO2 stays above 94%."),
  ]
  return { patients, notes }
}
