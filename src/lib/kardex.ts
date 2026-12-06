// KARDEX: who each patient is (Patients tab) and what each shift did for them (Shift notes tab).
// Every shift note asks three questions: What did you find? What did you do, and how did the patient
// respond? What must the next nurse do? KARDEX fills in the time, the nurse's name and the shift.
// Both tabs only ever get new rows. A changed patient is a new Patients row (the newest row for a
// Patient ID wins). A wrong note is never overwritten: a correction is a new note linked to it.


export const QUESTIONS = [
  { k: "found", col: "Found", q: "What did you find?", hint: "How she is, what she says, what you measured." },
  { k: "did", col: "Did and response", q: "What did you do, and how did she respond?", hint: "Drugs given as charted, dressings, who you called, and how she was after." },
  { k: "next", col: "Next nurse", q: "What must the next nurse do?", hint: "What to do or watch for, and when to call the doctor." },
]

export const SEXES = ["Female", "Male"]
export const STATUSES = ["Admitted", "Discharged", "Transferred", "Died"]
export const SHIFTS = ["Morning", "Afternoon", "Night"]
export const SAFETY_FLAGS = SAFETY_FLAGS_LIST()
export const NO_ALLERGIES = "No known allergies"

export type Row = Record<string, string>

export class KardexError extends Error {}

/**
 * A column the ward chose to keep, on the patient card or in every shift note.
 * The label is the column's name in the sheet. `unit` is how it is said aloud ("°C" → "degrees").
 */
export type FieldType = "text" | "number" | "choice" | "multi" | "yesno"
export type Field = { label: string; type: FieldType; options?: string[]; unit?: string; hint?: string }

/** The columns KARDEX fills in itself or always asks for. A ward's own column can't reuse these names. */
export const PATIENT_CORE = ["Updated", "Patient ID", "Patient name", "Age", "Sex", "Ward", "Bed", "Diagnosis", "Allergies", "Status", "Updated by"]
export const NOTE_CORE = ["Note ID", "Time", "Shift date", "Shift", "Patient ID", "Patient name", "Ward", "Bed",
  "Found", "Did and response", "Next nurse", "Corrects note", "Late entry", "Written by"]

/** Before wards chose their own columns, every card had an IP number and safety flags. Phones set up then keep them. */
export const LEGACY_PATIENT_FIELDS: Field[] = [
  { label: "IP No.", type: "text", hint: "From the admission book." },
  { label: "Safety flags", type: "multi", options: SAFETY_FLAGS_LIST() },
]
function SAFETY_FLAGS_LIST() { return ["Fall risk", "Nil by mouth", "Isolation", "Seizure precautions", "Oxygen", "IV line"] }
// old form names for the two legacy columns
const LEGACY_KEYS: Record<string, string> = { "IP No.": "ip", "Safety flags": "flags" }

/** One value for one column, cleaned by its type. Throws if a number column gets words. */
export function cleanValue(v: unknown, f: Field): string {
  const list = Array.isArray(v) ? (v as unknown[]).map(String) : String(v ?? "").split(",")
  if (f.type === "multi") return list.map((x) => pick(x, f.options ?? [])).filter(Boolean).join(", ")
  const s = txt(Array.isArray(v) ? list.join(", ") : v, 300)
  if (!s) return ""
  if (f.type === "choice") return pick(s, f.options ?? []) || s
  if (f.type === "yesno") return /^(y|yes|true|ndiyo)$/i.test(s) ? "Yes" : /^(n|no|false|hapana)$/i.test(s) ? "No" : ""
  if (f.type === "number") {
    const n = s.replace(/,/g, "").trim()
    if (!/^-?\d+(\.\d+)?$/.test(n)) throw new KardexError(`${f.label} must be a number.`)
    return n
  }
  return s
}

/** The ward's own columns from a form body: `b.extra[label]`, or the old form names for the two legacy columns. */
function extras(b: Record<string, unknown>, fields: Field[], before?: Row): Row {
  const extra = (b.extra ?? {}) as Record<string, unknown>
  const out: Row = {}
  for (const f of fields) {
    const legacy = LEGACY_KEYS[f.label]
    const v = f.label in extra ? extra[f.label] : legacy && legacy in b ? b[legacy] : before?.[f.label]
    out[f.label] = cleanValue(v, f)
  }
  return out
}

/** Clean text: one line, no angle brackets, at most n characters. Also stops a cell being read as a formula. */
export const txt = (x: unknown, n = 300): string => {
  const s = String(x ?? "").replace(/[<>]/g, "").replace(/\s+/g, " ").trim().slice(0, n)
  return /^[=+\-@]/.test(s) ? "'" + s : s
}
const pick = (x: unknown, list: string[]): string => list.find((o) => o.toLowerCase() === String(x ?? "").trim().toLowerCase()) || ""

const ID_LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
const rand = (n: number): string => {
  const b = new Uint8Array(n)
  globalThis.crypto.getRandomValues(b)
  return [...b].map((x) => ID_LETTERS[x % ID_LETTERS.length]).join("")
}
export const newPatientId = () => "KX-" + rand(6)
/** A note ID that sorts by time and is short enough to say aloud: N-2612061430-7K3. */
export const newNoteId = (now: string): string => `N-${now.replace(/\D/g, "").slice(2, 12)}-${rand(3)}`

/** Local time as "YYYY-MM-DD HH:MM". */
export function localNow(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0")
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}

/** Which shift a time falls in: Morning 07:00–13:59, Afternoon 14:00–20:59, Night 21:00–06:59 (dated by the evening it started). */
export function shiftAt(now: string): { date: string; shift: string } {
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
export function patientRow(b: Record<string, unknown>, who: string, now: string, known: Row[] = [], fields: Field[] = LEGACY_PATIENT_FIELDS): Row {
  const id = txt(b.patient_id, 40).toUpperCase()
  const before = id ? known.find((p) => String(p["Patient ID"]).toUpperCase() === id) : undefined
  const get = (k: string, col: string): unknown => (k in b ? b[k] : before?.[col])
  const row: Row = {
    Updated: now,
    "Patient ID": id || newPatientId(),
    "Patient name": txt(get("name", "Patient name"), 80),
    Age: txt(get("age", "Age"), 12),
    Sex: pick(get("sex", "Sex"), SEXES),
    Ward: txt(get("ward", "Ward"), 40),
    Bed: txt(get("bed", "Bed"), 10),
    Diagnosis: txt(get("diagnosis", "Diagnosis"), 200),
    Allergies: txt(get("allergies", "Allergies"), 200),
    Status: pick(get("status", "Status"), STATUSES) || "Admitted",
    "Updated by": txt(who, 80) || "Nurse",
    ...extras(b, fields, before),
  }
  const missing = [["Patient name", "full name"], ["Age", "age"], ["Sex", "sex"], ["Ward", "ward"],
    ["Diagnosis", "diagnosis"], ["Allergies", `allergies (or "${NO_ALLERGIES}")`]]
    .filter(([c]) => !row[c]).map(([, l]) => l)
  if (missing.length) throw new KardexError(`Please fill in: ${missing.join(", ")}.`)
  return row
}

/** The newest row for each Patient ID: that is the patient's card now. Sorted by ward, then bed. */
export function latestPatients(rows: Row[]): Row[] {
  const by = new Map<string, Row>()
  for (const r of rows) {
    const id = String(r["Patient ID"] || "").toUpperCase()
    if (id) by.set(id, r)
  }
  return [...by.values()].sort((a, b) => String(a.Ward).localeCompare(String(b.Ward)) ||
    String(a.Bed).localeCompare(String(b.Bed), "en", { numeric: true }))
}

/** One Shift notes row. Name, ward and bed come from the patient's card; time, writer and late-entry flag are added here. */
export function noteRow(b: Record<string, unknown>, nurse: string, now: string, patients: Row[], notes: Row[] = [], fields: Field[] = []): Row {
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
  const row: Row = {
    "Note ID": newNoteId(now), Time: now, "Shift date": date, Shift: shift,
    "Patient ID": p["Patient ID"], "Patient name": p["Patient name"], Ward: p.Ward, Bed: p.Bed,
  }
  for (const q of QUESTIONS) row[q.col] = txt(b[q.k], 1000)
  Object.assign(row, extras(b, fields))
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
export function notesFor(id: string, notes: Row[]): (Row & { corrected: boolean })[] {
  const mine = notes.filter((n) => String(n["Patient ID"]).toUpperCase() === String(id).toUpperCase())
  const corrected = new Set(mine.map((n) => n["Corrects note"]).filter(Boolean))
  return mine.sort((a, b) => String(b.Time).localeCompare(String(a.Time)))
    .map((n) => ({ ...n, corrected: corrected.has(n["Note ID"]) }) as unknown as Row & { corrected: boolean })
}

/** Made-up patients for the demo. Never real people. */
export function examples(now: string): { patients: Row[]; notes: Row[] } {
  const day = now.slice(0, 10)
  const prev = new Date(`${day}T00:00:00Z`)
  prev.setUTCDate(prev.getUTCDate() - 1)
  const y = prev.toISOString().slice(0, 10)
  const P = (id: string, name: string, age: string, ward: string, bed: string, dx: string, allergies: string, flags: string): Row => ({ Updated: `${y} 08:10`, "Patient ID": id,
    "Patient name": name, Age: age, Sex: "Female", Ward: ward, Bed: bed, "IP No.": "", Diagnosis: dx,
    Allergies: allergies, "Safety flags": flags, Status: "Admitted", "Updated by": "Example data" })
  const patients = [
    P("KX-EX4MPL", "Example Patient One", "27", "Maternity", "4", "Pre-eclampsia at 36 weeks", NO_ALLERGIES, "Seizure precautions, IV line"),
    P("KX-EX7DMO", "Example Patient Two", "64", "Female Medical", "9", "Type 2 diabetes, foot ulcer", "Penicillin (rash)", "Fall risk"),
    P("KX-EX9TST", "Example Patient Three", "41", "Female Medical", "12", "Pneumonia", NO_ALLERGIES, "Oxygen"),
  ]
  const N = (n: string, t: string, shift: string, p: Row, found: string, did: string, next: string): Row => ({ "Note ID": n, Time: t, "Shift date": y, Shift: shift,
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

export type HandoverCard = { patient: Row; last?: Row; doneThisShift: boolean; hoursSince?: number }

/** Hours between two "YYYY-MM-DD HH:MM" times. */
export function hoursBetween(from: string, to: string): number {
  const t = (s: string) => Date.parse(s.replace(" ", "T") + ":00Z")
  return Math.max(0, Math.round((t(to) - t(from)) / 36e5))
}

/**
 * The handover list: every admitted patient with her newest note that wasn't corrected.
 * Patients with no note this shift come first, then the ones whose last note is oldest, so nobody is missed.
 */
export function handover(patients: Row[], notes: Row[], now: string): HandoverCard[] {
  const cur = shiftAt(now)
  return patients.filter((p) => p.Status === "Admitted").map((p) => {
    const mine = notesFor(p["Patient ID"], notes).filter((n) => !n.corrected)
    const last = mine[0]
    const doneThisShift = mine.some((n) => n["Shift date"] === cur.date && n.Shift === cur.shift)
    return { patient: p, last, doneThisShift, hoursSince: last ? hoursBetween(last.Time, now) : undefined }
  }).sort((a, b) => Number(a.doneThisShift) - Number(b.doneThisShift) || (b.hoursSince ?? 1e9) - (a.hoursSince ?? 1e9))
}

/** The ward's numbers for this shift. */
export function shiftSummary(patients: Row[], notes: Row[], now: string) {
  const cards = handover(patients, notes, now)
  const done = cards.filter((c) => c.doneThisShift).length
  return { admitted: cards.length, done, left: cards.length - done, wards: [...new Set(cards.map((c) => c.patient.Ward))].sort() }
}
