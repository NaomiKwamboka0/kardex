// What a nurse says to KARDEX, and what KARDEX says back. Plain functions, no browser, so node can test them.
// The microphone and the speaker are in speech-io.ts; the conversation is in screens/talk.tsx.
// A spoken note is never saved until the nurse says "save" (or taps Save) after hearing it read back.
import { NO_ALLERGIES, QUESTIONS, type Field, type HandoverCard, type Row } from "./kardex.ts"

const ONES = new Map(Object.entries({
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
  thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
  // Kiswahili, 1 to 10
  moja: 1, mbili: 2, tatu: 3, nne: 4, tano: 5, sita: 6, saba: 7, nane: 8, tisa: 9, kumi: 10,
}))
const TENS = new Map(Object.entries({ twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 }))

/** Lower-case words, no punctuation. "That's all." → ["thats", "all"] */
export const words = (s: string): string[] =>
  s.toLowerCase().replace(/['’]/g, "").replace(/[^a-z0-9]+/g, " ").trim().split(" ").filter(Boolean)

/** Spoken numbers as digits: ["bed", "twenty", "one"] → ["bed", "21"]. */
export function digits(tokens: string[]): string[] {
  const out: string[] = []
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i]
    const tens = TENS.get(t)
    const unit = ONES.get(tokens[i + 1] ?? "")
    if (tens !== undefined) {
      if (unit !== undefined && unit >= 1 && unit <= 9) { out.push(String(tens + unit)); i++ } else out.push(String(tens))
    } else if (ONES.has(t)) out.push(String(ONES.get(t)))
    else out.push(t)
  }
  return out
}

const BED = /^\d{1,3}[a-f]?$/
const NOT_NAME = new Set(("the a an please kardex hello hi hey okay ok open show me go to for of on in at about patient bed beds number no nambari namba " +
  "write add new take start note notes what whats must should next nurse do does is are tell read give who how and her his she he lets let can you i " +
  "need needs due mgonjwa kitanda andika wa ya handover").split(" "))

const bedKey = (b: string) => b.toLowerCase().replace(/\s+/g, "")

/** The bed a nurse named: "bed 9", "bed twenty one", "kitanda 4", or just "nine". "" if none. */
function bedFrom(t: string[]): string {
  const at = t.findIndex((x) => x === "bed" || x === "beds" || x === "kitanda")
  let k = -1
  if (at >= 0) {
    let j = at + 1
    while (["number", "no", "nambari", "namba"].includes(t[j])) j++
    if (BED.test(t[j] ?? "")) k = j
  } else {
    const nums = t.filter((x) => BED.test(x))
    if (nums.length === 1 && t.every((x) => BED.test(x) || NOT_NAME.has(x))) k = t.indexOf(nums[0])
  }
  if (k < 0) return ""
  let bed = t[k]
  const letter = t[k + 1]
  if (/^\d+$/.test(bed) && letter && /^[a-f]$/.test(letter) && (letter !== "a" || k + 2 >= t.length)) bed += letter
  return bed
}

function lev(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)])
  for (let j = 1; j <= b.length; j++) d[0][j] = j
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
  return d[a.length][b.length]
}

/** Every spoken word is one of the patient's name words, or one letter off (speech engines spell names oddly). */
function nameMatches(spoken: string[], full: string): boolean {
  const have = words(full)
  return spoken.length > 0 && spoken.every((s) => have.some((h) => h === s || (s.length >= 4 && h.startsWith(s)) || (s.length >= 5 && h.length >= 5 && lev(h, s) <= 1)))
}

export type Match = { kind: "one"; p: Row } | { kind: "many"; ps: Row[] } | { kind: "none"; bed: string }

/** Which patient was meant: by bed first, then by name. "none" carries the bed that was asked for, if any. */
export function findPatient(text: string, patients: Row[]): Match {
  const t = digits(words(text))
  const bed = bedFrom(t)
  let hits: Row[] = []
  if (bed) hits = patients.filter((p) => bedKey(p.Bed) === bed)
  else {
    // raw words, not digits: a name can contain "one" or "two"
    const spoken = words(text).filter((x) => !NOT_NAME.has(x) && !BED.test(x) && x.length >= 3)
    if (spoken.length) hits = patients.filter((p) => nameMatches(spoken, p["Patient name"]))
  }
  return hits.length === 1 ? { kind: "one", p: hits[0] } : hits.length > 1 ? { kind: "many", ps: hits } : { kind: "none", bed }
}

/** Narrow a list of possible patients with a spoken bed, ward or name. */
export function narrow(text: string, ps: Row[]): Row | null {
  const m = findPatient(text, ps)
  if (m.kind === "one") return m.p
  const said = words(text).filter((x) => x.length >= 3)
  const byWard = ps.filter((p) => said.some((x) => words(p.Ward).includes(x)))
  return byWard.length === 1 ? byWard[0] : null
}

export type Command =
  | { kind: "stop" } | { kind: "help" } | { kind: "handover" } | { kind: "due" } | { kind: "unknown" } | { kind: "add" }
  | { kind: "patient" | "next" | "note"; match: Match }

/** What the nurse asked for. Checked in this order, so "who needs a note" is a question, not a note to write. */
export function parseCommand(text: string, patients: Row[]): Command {
  const s = words(text).join(" ")
  if (!s) return { kind: "unknown" }
  if (/^(stop|exit|quit|cancel|goodbye|good bye|bye|thanks|thank you|that is all|thats all|enough|never ?mind|no thanks|kwaheri|acha|asante)( kardex)?$/.test(s)) return { kind: "stop" }
  if (/\b(help|what can (you|i) (do|say)|commands|msaada)\b/.test(s)) return { kind: "help" }
  if (/\bnext nurse\b|\bwhat (must|should|do i need)\b|\bwatch for\b|\binstructions?\b/.test(s)) return { kind: "next", match: findPatient(text, patients) }
  if (/\b(who|which|what|how many)\b.*\b(need|needs|due|left|pending|missing|without|not done|havent|hasnt)\b|\b(pending|notes? due|due notes?)\b/.test(s)) return { kind: "due" }
  if (/\b(hand ?over|handing over|ward round|shift report|kabidhi|makabidhiano)\b/.test(s)) return { kind: "handover" }
  if (/\b(add|admit|new|register|ongeza)\b.*\b(patient|admission|mgonjwa)\b|^(admission|admit)$/.test(s) && !/\bnote\b/.test(s)) return { kind: "add" }
  if (/\b(write|add|new|take|start|andika)\b.*\bnote\b|\bnote (for|on)\b|\bandika\b/.test(s)) return { kind: "note", match: findPatient(text, patients) }
  const match = findPatient(text, patients)
  return match.kind === "none" && !match.bed ? { kind: "unknown" } : { kind: "patient", match }
}

export type Confirm = { kind: "save" | "cancel" | "repeat" | "unknown" } | { kind: "change"; n?: number }
const ORDINALS = ["first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth"]

/** The reply after a note or card is read back. Only a clear "save" saves. `count` is how many items it has. */
export function parseConfirm(text: string, count = 3): Confirm {
  const t = digits(words(text))
  const s = t.join(" ")
  if (/\b(cancel|discard|delete|scrap|never ?mind|ghairi|futa)\b/.test(s)) return { kind: "cancel" }
  if (/\b(change|redo|edit|fix|correct|badilisha)\b/.test(s)) {
    // "change the last one" has "one" in it, so "last" and ordinals win over a bare number
    let n: number | undefined
    if (t.includes("last")) n = count
    else {
      const ord = ORDINALS.findIndex((o) => t.includes(o))
      if (ord >= 0) n = ord + 1
      else { const num = t.find((x) => /^\d+$/.test(x)); if (num) n = Number(num) }
    }
    return { kind: "change", n: n && n >= 1 && n <= count ? n : undefined }
  }
  if (/\b(repeat|read( it)? (back|again)|say it again)\b/.test(s)) return { kind: "repeat" }
  if (/^(save|yes|yeah|ok|okay|sure|confirm|go ahead|hifadhi|ndiyo|sawa)\b/.test(s)) return { kind: "save" }
  return { kind: "unknown" }
}

/** While answering a question, only "cancel" is a command. Everything else is the answer. */
export const isCancel = (text: string) => /^(cancel|stop|never ?mind|ghairi)( (the )?note)?$/.test(words(text).join(" "))

/** Text the speaker reads better: "150/95" → "150 over 95", "BP" → "B P", "5mg" → "5 milligrams". */
export const forSpeech = (s: string): string => s
  .replace(/\b(\d{2,3})\s*\/\s*(\d{2,3})\b/g, (m, a: string, b: string) => (+a >= 50 && +b >= 30 && +a > +b ? `${a} over ${b}` : m))
  .replace(/\bSpO2\b/gi, "S P O 2")
  .replace(/\b(BP|IV|IM|HR|RR|GCS|FHR|NG|NBM)\b/g, (m) => m.split("").join(" "))
  .replace(/(\d)\s*mg\b/gi, "$1 milligrams")
  .replace(/(\d)\s*ml\b/gi, "$1 millilitres")
  .replace(/(\d)\s*kg\b/gi, "$1 kilograms")

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`
const stop = (s: string) => (/[.!?]$/.test(s.trim()) ? s.trim() : s.trim() + ".")
const who = (p: Row) => `Bed ${p.Bed}, ${p["Patient name"]}`
const noAllergy = (a: string) => !a || a === NO_ALLERGIES || /^(none|nil|nka|no allergies?|no known.*)$/i.test(a.trim())
const allergySpeech = (p: Row) => (noAllergy(p.Allergies) ? "No known allergies." : `Allergic to ${stop(p.Allergies)}`)
const flagsSpeech = (p: Row) => (p["Safety flags"] ? `Precautions: ${p["Safety flags"].toLowerCase()}.` : "")
const nextSpeech = (last?: Row) => (last ? `The next nurse must: ${stop(last["Next nurse"])}` : "No instructions yet. She has no note.")

export const HELP = "You can say: handover. Who needs a note. Bed 4. What must the next nurse do for bed 4. Write a note for bed 4. Or add a patient. Say stop when you are done."

const valuesSpeech = (fields: Field[], row?: Row) =>
  (row ? fields.filter((f) => f.label !== "Safety flags" && row[f.label]).map((f) => `${spokenLabel(f)} ${row[f.label]}${f.unit && f.type === "number" ? ` ${UNIT_WORDS[f.unit] ?? f.unit}` : ""}`) : [])

/**
 * One patient: who, why she is here, allergies first among the safety facts, the ward's own card columns,
 * what was last recorded in the ward's note columns, then what the last nurse left for you.
 */
export function patientSpeech(p: Row, last?: Row, fields: { patient: Field[]; note: Field[] } = { patient: [], note: [] }): string {
  const from = last ? ` Last note was ${last.Shift.toLowerCase()} shift, by ${last["Written by"]}.` : ""
  const card = valuesSpeech(fields.patient, p)
  const obs = valuesSpeech(fields.note, last)
  return [`${who(p)}, age ${p.Age}.`, stop(p.Diagnosis), allergySpeech(p), flagsSpeech(p),
    card.length ? stop(card.join(". ")) : "", obs.length ? `Last recorded: ${obs.join(", ")}.` : "", nextSpeech(last) + from].filter(Boolean).join(" ")
}

export const nextOnly = (p: Row, last?: Row): string => `${who(p)}. ${nextSpeech(last)}`

/** Who still needs a note this shift. Beds only, so names are not said aloud on the ward unless asked for. */
export function dueSpeech(cards: HandoverCard[]): string {
  const due = cards.filter((c) => !c.doneThisShift)
  if (!cards.length) return "There are no admitted patients."
  if (!due.length) return "Every patient has a note this shift."
  const manyWards = new Set(cards.map((c) => c.patient.Ward)).size > 1
  const beds = due.map((c) => `bed ${c.patient.Bed}${manyWards ? ` in ${c.patient.Ward}` : ""}`)
  return `${plural(due.length, "patient")} still ${due.length === 1 ? "needs" : "need"} a note: ${beds.join(", ")}.`
}

/** The whole ward, for the nurse coming on: each patient, her safety facts and what the last nurse left for her. */
export function handoverSpeech(cards: HandoverCard[]): string {
  if (!cards.length) return "There are no admitted patients."
  const each = cards.map(({ patient: p, last }) => [`${who(p)}.`, stop(p.Diagnosis), allergySpeech(p), flagsSpeech(p), nextSpeech(last)].filter(Boolean).join(" "))
  return [`${plural(cards.length, "patient")}.`, dueSpeech(cards), ...each].join(" ")
}

/** Numbered items read back before saving. Empty ones are left out, but keep their number, so "change 5" still means 5. */
export function readBackItems(intro: string, items: { label: string; value: string }[]): string {
  const said = items.map((it, i) => (it.value ? `${i + 1}, ${/[?:]$/.test(it.label) ? it.label : it.label + ":"} ${stop(it.value)}` : "")).filter(Boolean)
  return `${intro} ${said.join(" ")}`
}

/** The three answers, read back before saving. */
export function readBack(a: Record<string, string>): string {
  return readBackItems("Here is your note.", QUESTIONS.map((q) => ({ label: q.q, value: a[q.k] ?? "" })))
}

const UNIT_WORDS: Record<string, string> = { "°C": "degrees", "per min": "per minute", "%": "percent", "L/min": "litres per minute",
  "mmol/L": "millimoles per litre", ml: "millilitres", kg: "kilograms", weeks: "weeks", "out of 10": "out of 10" }

/** A column's name as it is said: "Temperature (°C)" → "Temperature". */
export const spokenLabel = (f: Field) => f.label.replace(/\s*\(.*?\)\s*$/, "")

/** What KARDEX asks for one of the ward's columns. */
export function promptFor(f: Field): string {
  const l = spokenLabel(f)
  if (f.type === "yesno") return `${l}? Yes or no.`
  if ((f.type === "choice" || f.type === "multi") && f.options?.length) return `${l}: ${f.options.join(", ")}?`
  if (f.type === "number" && f.unit) return `${l}, in ${UNIT_WORDS[f.unit] ?? f.unit}?`
  return `${l}?`
}

const SKIP = /^(skip|none|nothing|not done|not checked|not taken|pass|leave it|blank|empty|ruka|hakuna)$/
const YES = /^(yes|yeah|yep|yup|done|it was|she did|he did|ndiyo|ndio)\b/
const NO = /^(no|nope|not|she didnt|he didnt|hapana|la)\b/
const SEX_WORDS: Record<string, string> = { woman: "Female", lady: "Female", girl: "Female", mwanamke: "Female", man: "Male", boy: "Male", mwanaume: "Male" }

export type Heard = { value: string } | { skip: true } | { again: string }

/**
 * What a nurse said for one column, as the value to store: "thirty seven point five" → "37.5", "yes" → "Yes",
 * "oozing a little" → "Oozing". `again` says what to ask for when it didn't fit.
 */
export function spokenValue(text: string, f: Field): Heard {
  const w = words(text).join(" ")
  if (!w) return { again: "I didn't hear anything." }
  if (f.type === "yesno") {
    if (YES.test(w)) return { value: "Yes" }
    if (SKIP.test(w)) return { skip: true }
    if (NO.test(w)) return { value: "No" }
    return { again: "Say yes or no, or skip." }
  }
  if (SKIP.test(w) || w === "no") return { skip: true }
  if (f.type === "number") {
    const t = digits(words(text.replace(/(\d)\.(\d)/g, "$1 point $2").replace(/(\d),(\d{3})\b/g, "$1$2")))
    const i = t.findIndex((x) => /^\d+$/.test(x))
    if (i < 0) return { again: `Say a number for ${spokenLabel(f).toLowerCase()}, or skip.` }
    const minus = t[i - 1] === "minus" ? "-" : ""
    return { value: t[i + 1] === "point" && /^\d+$/.test(t[i + 2] ?? "") ? `${minus}${t[i]}.${t[i + 2]}` : `${minus}${t[i]}` }
  }
  if (f.type === "choice" || f.type === "multi") {
    const opts = f.options ?? []
    const said = words(text).map((x) => SEX_WORDS[x] ?? x).join(" ")
    const hit = (o: string) => ` ${said} `.includes(` ${words(o).join(" ")} `) || words(said).includes(words(o)[0]) || said.split(" ").includes(o.toLowerCase())
    const found = opts.filter(hit)
    if (!found.length) return { again: `Say one of: ${opts.join(", ")}. Or skip.` }
    return { value: f.type === "multi" ? found.join(", ") : found[0] }
  }
  return { value: text.trim().replace(/\b(\d{2,3}) over (\d{2,3})\b/gi, "$1/$2") }
}

/** "Nurse Achieng Otieno" → "Achieng". */
export const firstName = (nurse: string): string => nurse.replace(/^(nurse|sister|sr\.?|dr\.?|mr\.?|mrs\.?|ms\.?)\s+/i, "").split(/\s+/)[0] || "there"
