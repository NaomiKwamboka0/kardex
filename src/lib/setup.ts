// A ward's setup: its name, what kind of ward it is, and the columns it keeps beyond the core
// (on the patient card, and in every shift note next to the three questions).
// The setup lives on each phone and, in sheet mode, in the ward's Google Sheet, so every nurse sees the same columns.
import { LEGACY_PATIENT_FIELDS, NOTE_CORE, PATIENT_CORE, SAFETY_FLAGS, type Field, type FieldType } from "./kardex.ts"

export const WARD_KINDS = ["Maternity", "Medical", "Surgical", "Paediatric", "ICU or HDU", "Other"] as const
export type WardKind = (typeof WARD_KINDS)[number]

export type WardSetup = { ward: string; kind: WardKind; patient: Field[]; note: Field[] }

/** A column in the library: the field, other words nurses use for it, and the wards it is suggested for. */
type Lib = Field & { say: string[]; for: (WardKind | "all")[] }

const F = (label: string, type: FieldType, say: string, wards: (WardKind | "all")[], more: Partial<Field> = {}): Lib =>
  ({ label, type, say: say ? say.split(",").map((x) => x.trim()) : [], for: wards, ...more })

export const PATIENT_LIBRARY: Lib[] = [
  F("IP No.", "text", "ip, ip number, ip no, inpatient number, admission number, file number, hospital number", ["all"], { hint: "From the admission book." }),
  F("Safety flags", "multi", "safety, precautions, alerts, risks, flags", ["all"], { options: SAFETY_FLAGS }),
  F("Admission date", "text", "date admitted, admitted on, date of admission, admission", ["all"]),
  F("Doctor", "text", "consultant, doctor in charge, admitting doctor, physician", ["Medical", "Surgical", "Paediatric", "ICU or HDU"]),
  F("Next of kin", "text", "nok, relative, family contact, guardian, kin", ["all"]),
  F("Next of kin phone", "text", "nok phone, relative phone, guardian phone, phone number, contact number, phone", ["all"]),
  F("SHA number", "text", "sha, nhif, insurance, insurance number, social health authority", []),
  F("Diet", "choice", "food, feeding plan, meals", ["Medical", "Surgical"], { options: ["Normal", "Diabetic", "Soft", "Fluids only", "Nil by mouth"] }),
  F("Mobility", "choice", "walking, ambulation, moving", ["Medical", "Surgical"], { options: ["Walks alone", "Needs help", "Bed bound"] }),
  F("Weight (kg)", "number", "weight, body weight, kg", ["Paediatric"], { unit: "kg" }),
  F("Blood group", "text", "blood type, group, blood grouping", ["Maternity", "Surgical"]),
  F("Gestation (weeks)", "number", "gestation, gestational age, weeks pregnant, ga", ["Maternity"], { unit: "weeks" }),
  F("Parity", "text", "gravida, para, gravidity, gravida para", ["Maternity"]),
  F("Expected delivery date", "text", "edd, due date, expected date of delivery", ["Maternity"]),
  F("Operation", "text", "surgery, procedure, theatre, operation done", ["Surgical"]),
  F("Operation date", "text", "surgery date, date of operation, theatre date", ["Surgical"]),
  F("Mother's name", "text", "mother, mothers name, mum, parent", ["Paediatric"]),
  F("Lines and tubes", "multi", "devices, catheter, drains, tubes, lines, cannula", ["ICU or HDU", "Surgical"], { options: ["IV line", "Urinary catheter", "NG tube", "Drain", "Central line"] }),
  F("Resuscitation", "choice", "dnr, code status, resus, do not resuscitate", ["ICU or HDU"], { options: ["Full resuscitation", "Do not resuscitate"] }),
  F("Language", "text", "language spoken, speaks", []),
]

export const NOTE_LIBRARY: Lib[] = [
  F("Temperature (°C)", "number", "temperature, temp, fever", ["all"], { unit: "°C" }),
  F("Pulse (per min)", "number", "pulse, heart rate, pr, hr, pulse rate", ["all"], { unit: "per min" }),
  F("Blood pressure", "text", "bp, blood pressure", ["all"], { hint: "Like 120/80." }),
  F("Respiratory rate (per min)", "number", "respiratory rate, resp, breathing rate, rr, respirations, respiration", ["Medical", "Paediatric", "ICU or HDU"], { unit: "per min" }),
  F("SpO2 (%)", "number", "spo2, sp o2, oxygen saturation, sats, saturation, saturations", ["Medical", "Paediatric", "ICU or HDU", "Surgical"], { unit: "%" }),
  F("Oxygen (L/min)", "number", "oxygen, oxygen flow, o2, litres of oxygen", ["ICU or HDU"], { unit: "L/min" }),
  F("Pain score (0-10)", "number", "pain, pain score, pain scale", ["Surgical", "Maternity"], { unit: "out of 10" }),
  F("Blood sugar (mmol/L)", "number", "blood sugar, rbs, glucose, sugar, cbg, blood glucose, sugars", ["Medical"], { unit: "mmol/L" }),
  F("Fluid in (ml)", "number", "fluid in, intake, input, fluids in, iv fluids, fluid intake, fluids", ["Surgical", "ICU or HDU", "Paediatric"], { unit: "ml" }),
  F("Urine out (ml)", "number", "urine out, output, urine, urine output, fluid out, fluid output", ["Surgical", "ICU or HDU"], { unit: "ml" }),
  F("Consciousness", "choice", "avpu, gcs, level of consciousness, conscious, consciousness level", ["ICU or HDU"], { options: ["Alert", "Voice", "Pain", "Unresponsive"] }),
  F("Fetal heart (per min)", "number", "fetal heart, fhr, foetal heart, fetal heart rate, foetal heart rate, baby heart", ["Maternity"], { unit: "per min" }),
  F("Contractions", "text", "contractions, uterine contractions, labour pains", ["Maternity"]),
  F("Breastfeeding", "yesno", "breastfeeding, breast feeding, bf, breastfed", ["Maternity"]),
  F("Wound", "choice", "wound, dressing, incision, wound site, surgical site", ["Surgical"], { options: ["Clean and dry", "Oozing", "Looks infected", "Not checked"] }),
  F("Bowels opened", "yesno", "bowels, bowel, stool, passed stool, bo, bowel movement", ["Medical", "Surgical"]),
  F("Turned", "yesno", "turned, turning, position change, repositioned, pressure care", ["ICU or HDU"]),
  F("Feeds", "text", "feeds, feeding, feed, milk", ["Paediatric"]),
  F("Weight (kg)", "number", "weight, body weight, kg", ["Paediatric"], { unit: "kg" }),
  F("Doctor informed", "yesno", "doctor informed, doctor called, called doctor, informed doctor", []),
]

const strip = (f: Lib): Field => {
  const { say: _s, for: _f, ...field } = f
  return field
}

export const library = (kind: "patient" | "note") => (kind === "patient" ? PATIENT_LIBRARY : NOTE_LIBRARY)

/** The library columns suggested for a kind of ward, as fields. */
export function suggested(kind: "patient" | "note", ward: WardKind): Field[] {
  return library(kind).filter((f) => f.for.includes("all") || f.for.includes(ward)).map(strip)
}

/** A new ward's starting setup: the suggested columns ticked. */
export const startSetup = (ward: string, kind: WardKind): WardSetup => ({ ward, kind, patient: suggested("patient", kind), note: suggested("note", kind) })

/** The practice ward: the example patients' columns, plus the vital signs most wards keep. */
export const PRACTICE_SETUP: WardSetup = {
  ward: "", kind: "Other", patient: [...LEGACY_PATIENT_FIELDS],
  note: NOTE_LIBRARY.filter((f) => ["Temperature (°C)", "Pulse (per min)", "Blood pressure"].includes(f.label)).map(strip),
}

/** Phones set up before wards chose columns: the two old card columns, no extra note columns. */
export const LEGACY_SETUP: WardSetup = { ward: "", kind: "Other", patient: [...LEGACY_PATIENT_FIELDS], note: [] }

const norm = (s: string) => s.toLowerCase().replace(/\(.*?\)/g, " ").replace(/['’]/g, "").replace(/[^a-z0-9]+/g, " ").trim()
const LEAD = /^(and |also |plus |we |i |they |the ward |our ward |nurses )?(also )?(need |want |track |record |use |keep |write |check |take |monitor |measure |do |add |would like |like )*(to )?(record |track |keep |add |write )?(a |an |the |their |her |his |patients |patient |column |columns |field |fields )*(for |of )?/i

/** The columns a nurse asked for in her own words: "we track blood sugar and fluids, and next of kin phone". */
export function phrases(text: string): string[] {
  return text.split(/,|;|\n|\.(?!\d)|\band\b|\bna\b|\bplus\b|\bas well as\b/i)
    // like norm(), but keeps her capitals and apostrophes, so "husband's name" and "vitamin K" stay her words
    .map((p) => p.replace(/\(.*?\)/g, " ").replace(/’/g, "'").replace(/[^A-Za-z0-9']+/g, " ").trim().replace(LEAD, "")
      .replace(/\b(please|too|as well|also|every shift|each shift)\b/gi, "").replace(/\s+/g, " ").trim())
    .filter((p) => p.length >= 2)
}

/** The library column a phrase means, if any. Exact names first, then other words for it. */
export function libraryMatch(phrase: string, kind: "patient" | "note"): Field | null {
  const p = norm(phrase)
  if (!p) return null
  const lib = library(kind)
  const exact = lib.find((f) => norm(f.label) === p || f.say.some((s) => norm(s) === p))
  if (exact) return strip(exact)
  // "check sugars twice" → "sugars"; only whole words, and only words long enough to mean something
  const words = ` ${p} `
  const part = lib.find((f) => [f.label, ...f.say].map(norm).some((s) => s.length >= 3 && words.includes(` ${s} `)))
  return part ? strip(part) : null
}

/** A column name made from a nurse's words: "next of kin phone" → "Next of kin phone". */
export function labelFrom(phrase: string): string {
  const s = phrase.replace(/[<>=+@]/g, "").replace(/\s+/g, " ").trim().slice(0, 40)
  return s.charAt(0).toUpperCase() + s.slice(1)
}

/** Guess a new column's type from its name. The nurse can change it. */
export function guessType(label: string): FieldType {
  const s = norm(label)
  if (/\b(phone|number of|name|date|time)\b/.test(s)) return "text"
  if (/\b(score|count|rate|level|weight|amount|volume|ml|kg|mmol|litres|liters|reading|temp|cm|mm)\b/.test(s)) return "number"
  if (/\b(given|done|seen|informed|opened|passed|changed|checked|taken|sent|completed|visited)\b/.test(s)) return "yesno"
  return "text"
}

/** Why a column name can't be used, or "" if it can. */
export function labelProblem(label: string, kind: "patient" | "note", others: Field[]): string {
  const l = label.trim()
  if (l.length < 2) return "Give the column a name."
  if (/^[=+\-@]/.test(l)) return "A column name can't start with = + - or @."
  const core = kind === "patient" ? PATIENT_CORE : NOTE_CORE
  if (core.some((c) => c.toLowerCase() === l.toLowerCase())) return `"${l}" is already on every ${kind === "patient" ? "card" : "note"}.`
  if (others.some((f) => f.label.toLowerCase() === l.toLowerCase())) return `"${l}" is already a column.`
  return ""
}

export type Applied = { ticked: Field[]; added: Field[]; already: string[] }

/**
 * What a nurse typed or said, turned into columns: library columns are ticked, anything else becomes her own column.
 * Returns the new list and what changed, so the screen can tell her.
 */
export function applyRequest(text: string, kind: "patient" | "note", chosen: Field[]): { fields: Field[]; done: Applied } {
  const fields = [...chosen]
  const done: Applied = { ticked: [], added: [], already: [] }
  const core = kind === "patient" ? PATIENT_CORE : NOTE_CORE
  for (const p of phrases(text)) {
    const lib = libraryMatch(p, kind)
    const coreHit = core.find((c) => norm(c) === norm(p))
    if (coreHit || (kind === "note" && /^(found|did|next nurse|what (you|she) (found|did))$/.test(norm(p)))) { done.already.push(coreHit ?? p); continue }
    if (lib) {
      if (fields.some((f) => f.label === lib.label)) done.already.push(lib.label)
      else { fields.push(lib); done.ticked.push(lib) }
      continue
    }
    const label = labelFrom(p)
    if (labelProblem(label, kind, fields)) { done.already.push(label); continue }
    const f: Field = { label, type: guessType(label) }
    fields.push(f)
    done.added.push(f)
  }
  return { fields, done }
}

/** One sentence for the screen (and the voice) about what a request changed. */
export function describeApplied(d: Applied): string {
  const names = (fs: Field[]) => fs.map((f) => f.label).join(", ")
  const parts: string[] = []
  if (d.ticked.length) parts.push(`Ticked ${names(d.ticked)}.`)
  if (d.added.length) parts.push(`Added your own: ${names(d.added)}.`)
  if (d.already.length && !parts.length) parts.push(`Already there: ${d.already.join(", ")}.`)
  return parts.join(" ") || "I didn't find a column in that. Try names, like blood sugar, weight."
}

/** Check a setup that came from a sheet or an old phone. Bad parts are dropped, never trusted. */
export function readSetup(x: unknown): WardSetup | null {
  if (!x || typeof x !== "object") return null
  const o = x as Record<string, unknown>
  const fields = (v: unknown, kind: "patient" | "note"): Field[] => {
    const out: Field[] = []
    for (const f of Array.isArray(v) ? v : []) {
      if (!f || typeof f !== "object") continue
      const r = f as Record<string, unknown>
      const raw = String(r.label ?? "").trim()
      if (/^[=+\-@]/.test(raw)) continue // looks like a formula: never trusted
      const label = labelFrom(raw)
      const type = (["text", "number", "choice", "multi", "yesno"] as const).find((t) => t === r.type) ?? "text"
      if (labelProblem(label, kind, out)) continue
      const options = Array.isArray(r.options) ? r.options.map((s) => String(s).slice(0, 40)).filter(Boolean).slice(0, 12) : undefined
      out.push({ label, type: (type === "choice" || type === "multi") && !options?.length ? "text" : type,
        ...(options?.length ? { options } : {}), ...(r.unit ? { unit: String(r.unit).slice(0, 20) } : {}), ...(r.hint ? { hint: String(r.hint).slice(0, 80) } : {}) })
    }
    return out.slice(0, 30)
  }
  const kind = WARD_KINDS.find((k) => k === o.kind) ?? "Other"
  return { ward: String(o.ward ?? "").replace(/[<>]/g, "").slice(0, 40), kind, patient: fields(o.patient, "patient"), note: fields(o.note, "note") }
}

/** The sheet's columns for this setup: core first, then the ward's own. */
export const sheetColumns = (s: WardSetup) => ({
  Patients: [...PATIENT_CORE, ...s.patient.map((f) => f.label)],
  "Shift notes": [...NOTE_CORE, ...s.note.map((f) => f.label)],
})
