// Talk to KARDEX: the shift note as a conversation. KARDEX asks which bed, then the three questions out loud,
// writes down each answer in the nurse's own words, reads the note back, and saves it when she says "save".
// No model invents anything: her words go into the note as she said them, and she hears them before they are saved.
// Works in English and Kiswahili, and she can mix them.
import { QUESTIONS, type Row } from "./kardex.ts"

export type Lang = "en" | "sw"
export type Step = "patient" | "found" | "did" | "next" | "review" | "saved" | "cancelled"
export type TalkState = {
  step: Step
  lang: Lang
  patientId: string
  answers: Record<string, string>
  candidates: string[]   // more than one bed matched: the Patient IDs she must choose between
  backToReview: boolean  // she asked to change one answer, so go back to the read-back after it
}
export type Turn = { state: TalkState; say: string; save?: boolean }

const Q: Record<string, Record<Lang, string>> = {
  found: { en: "What did you find?", sw: "Ulimkuta akiwa vipi?" },
  did: { en: "What did you do, and how did she respond?", sw: "Ulifanya nini, na aliitikiaje?" },
  next: { en: "What must the next nurse do?", sw: "Nesi anayefuata afanye nini?" },
}
const STEPS = ["found", "did", "next"] as const
const ACK: Record<Lang, string[]> = { en: ["Got it.", "Okay.", "Noted."], sw: ["Sawa.", "Nimeandika.", "Asante."] }

// ---- numbers, so "bed four" and "kitanda nne" both find bed 4 ----
const EN_NUM: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
  twenty: 20, thirty: 30, forty: 40, first: 1, second: 2, third: 3, for: 4, to: 2, too: 2, won: 1 }
const SW_NUM: Record<string, number> = { moja: 1, mbili: 2, tatu: 3, nne: 4, tano: 5, sita: 6, saba: 7, nane: 8, tisa: 9, kumi: 10,
  ishirini: 20, thelathini: 30, arobaini: 40, kwanza: 1, pili: 2 }

/** The first number in what she said: "4", "bed four", "twenty one", "kitanda kumi na mbili". null if none. */
export function firstNumber(text: string): number | null {
  const words = text.toLowerCase().replace(/[^a-z0-9\s-]/g, " ").split(/[\s-]+/).filter(Boolean)
  for (let i = 0; i < words.length; i++) {
    const w = words[i]
    if (/^\d+$/.test(w)) return Number(w)
    if (w in SW_NUM) {
      let n = SW_NUM[w]
      // kumi na mbili = 12, ishirini na moja = 21
      if (n >= 10 && words[i + 1] === "na" && words[i + 2] in SW_NUM && SW_NUM[words[i + 2]] < 10) n += SW_NUM[words[i + 2]]
      return n
    }
    if (w in EN_NUM && !["for", "to", "too", "won"].includes(w)) {
      let n = EN_NUM[w]
      if (n >= 20 && words[i + 1] in EN_NUM && EN_NUM[words[i + 1]] < 10) n += EN_NUM[words[i + 1]]
      return n
    }
    // "bed for" / "bed to": Whisper and phones often hear 4 and 2 this way, but only right after "bed"
    if ((w === "for" || w === "to" || w === "too" || w === "won") && i > 0 && /^(bed|number|kitanda)$/.test(words[i - 1])) return EN_NUM[w]
  }
  return null
}

// ---- what she meant, when it is a command and not an answer. Only short sayings count, so a clinical answer
// such as "bleeding stopped after the second dose" is never read as "stop" or "second". ----
const short = (t: string) => t.trim().split(/\s+/).length <= 4
const clean = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}\s']/gu, " ").replace(/\s+/g, " ").trim()
export const says = {
  cancel: (t: string) => short(t) && /^(cancel|stop|stop it|never mind|forget it|acha|sitisha|wacha)\b/.test(clean(t)),
  repeat: (t: string) => short(t) && /^(repeat|say (that|it) again|again|pardon|sorry what|what|rudia|sema tena)\b/.test(clean(t)),
  back: (t: string) => short(t) && /^(go back|back|previous|rudi( nyuma)?)\b/.test(clean(t)),
  save: (t: string) => short(t) && /^(save|save it|yes|yes save|yeah|ok save|okay save|that'?s right|correct|hifadhi|ndiyo|ndio|sawa|weka)\b/.test(clean(t)),
  change: (t: string): number | null => {
    const c = clean(t)
    if (!short(c) || !/^(change|fix|redo|badilisha|rekebisha)\b/.test(c)) return null
    const n = firstNumber(c.replace(/^\S+/, ""))
    return n && n >= 1 && n <= 3 ? n : null
  },
}

const SW_HINT = /\b(kitanda|ulimkuta|alikuwa|amepewa|nimempa|dawa|homa|anapumua|presha|daktari|mgonjwa|ndiyo|hapana|sawa|na|ya|wa|kwa|ni|amelala|anakula|maumivu)\b/gi
const EN_HINT = /\b(bed|she|he|the|and|was|given|gave|doctor|patient|pain|has|is|with|for|of|to)\b/gi
/** Kiswahili or English, from her own words. With no clear sign, keep the language used so far. */
export function guessLang(text: string, before: Lang): Lang {
  const sw = (text.match(SW_HINT) || []).length, en = (text.match(EN_HINT) || []).length
  return sw > en ? "sw" : en > sw ? "en" : before
}

const bedName = (p: Row, lang: Lang) => (lang === "sw" ? `kitanda ${p.Bed}` : `bed ${p.Bed}`)

/** Start a conversation, for one patient or (no id) asking which bed first. */
export function begin(patients: Row[], lang: Lang, patientId = ""): Turn {
  const p = patients.find((x) => x["Patient ID"] === patientId)
  const state: TalkState = { step: p ? "found" : "patient", lang, patientId: p ? patientId : "", answers: {}, candidates: [], backToReview: false }
  if (p) {
    const hi = lang === "sw" ? `Sawa, ${bedName(p, lang)}, ${p["Patient name"]}.` : `Okay, ${bedName(p, lang)}, ${p["Patient name"]}.`
    return { state, say: `${hi} ${Q.found[lang]}` }
  }
  return { state, say: lang === "sw" ? "Habari. Ni kitanda gani?" : "Hi. Which bed?" }
}

/** The patients a sentence points to: by bed number (and ward, if she named one), or by name. */
export function findPatient(text: string, patients: Row[]): Row[] {
  const admitted = patients.filter((p) => p.Status === "Admitted")
  const c = clean(text)
  const n = firstNumber(c)
  let hits = n === null ? [] : admitted.filter((p) => String(p.Bed).trim().toLowerCase() === String(n))
  if (!hits.length) {
    // a name: every word she said that is in the patient's name
    const words = c.split(" ").filter((w) => w.length > 2)
    const scored = admitted.map((p) => ({ p, s: words.filter((w) => clean(p["Patient name"]).split(" ").includes(w)).length }))
    const best = Math.max(0, ...scored.map((x) => x.s))
    hits = best ? scored.filter((x) => x.s === best).map((x) => x.p) : []
  }
  if (hits.length > 1) {
    const inWard = hits.filter((p) => clean(p.Ward).split(" ").some((w) => w.length > 3 && c.includes(w)))
    if (inWard.length) hits = inWard
  }
  return hits
}

/** The note read back, so she hears exactly what will be saved. */
export function readBack(s: TalkState, patients: Row[]): string {
  const p = patients.find((x) => x["Patient ID"] === s.patientId)!
  const nums = s.lang === "sw" ? ["Moja", "Mbili", "Tatu"] : ["One", "Two", "Three"]
  const end = (t: string) => (/[.!?]$/.test(t.trim()) ? t.trim() : `${t.trim()}.`)
  const lines = STEPS.map((k, i) => `${nums[i]}: ${end(s.answers[k])}`).join(" ")
  return s.lang === "sw"
    ? `Hii ndiyo noti ya ${bedName(p, "sw")}. ${lines} Sema hifadhi, au sema badilisha na namba.`
    : `Here's the note for ${bedName(p, "en")}. ${lines} Say save, or say change and the number.`
}

/** One answer from the nurse. Returns what KARDEX says next, and save: true when she has said to save it. */
export function reply(prev: TalkState, heard: string, patients: Row[]): Turn {
  const text = heard.trim()
  const lang = guessLang(text, prev.lang)
  const s: TalkState = { ...prev, lang, answers: { ...prev.answers } }
  const ack = ACK[lang][Object.keys(s.answers).length % ACK[lang].length]

  if (!text) return { state: s, say: lang === "sw" ? "Sijasikia. Sema tena." : "I didn't hear anything. Say it again." }
  if (says.cancel(text)) return { state: { ...s, step: "cancelled" }, say: lang === "sw" ? "Sawa, sijahifadhi chochote." : "Okay, nothing was saved." }

  if (s.step === "patient") {
    const pool = s.candidates.length ? patients.filter((p) => s.candidates.includes(p["Patient ID"])) : patients
    const hits = findPatient(text, pool)
    if (hits.length === 1) return begin(patients, lang, hits[0]["Patient ID"])
    if (hits.length > 1) {
      s.candidates = hits.map((p) => p["Patient ID"])
      const wards = hits.map((p) => p.Ward).join(lang === "sw" ? " au " : " or ")
      return { state: s, say: lang === "sw" ? `Kuna zaidi ya mmoja. Wodi gani: ${wards}?` : `There's more than one. Which ward: ${wards}?` }
    }
    return { state: s, say: lang === "sw" ? "Sijapata kitanda hicho. Sema namba ya kitanda, kama kitanda nne." : "I couldn't find that bed. Say the bed number, like bed four." }
  }

  if (s.step === "review") {
    if (says.save(text)) return { state: { ...s, step: "saved" }, say: lang === "sw" ? "Imehifadhiwa." : "Saved.", save: true }
    const n = says.change(text)
    if (n) {
      const k = STEPS[n - 1]
      return { state: { ...s, step: k, backToReview: true }, say: lang === "sw" ? `Sawa, swali la ${n}. ${Q[k].sw}` : `Okay, question ${n}. ${Q[k].en}` }
    }
    if (says.repeat(text)) return { state: s, say: readBack(s, patients) }
    return { state: s, say: lang === "sw" ? "Sema hifadhi, au sema badilisha moja, mbili au tatu." : "Say save, or say change one, two or three." }
  }

  // one of the three questions
  const i = STEPS.indexOf(s.step as (typeof STEPS)[number])
  const k = STEPS[i]
  if (says.repeat(text)) return { state: s, say: Q[k][lang] }
  if (says.back(text)) {
    if (i === 0) return { state: s, say: Q[k][lang] }
    return { state: { ...s, step: STEPS[i - 1] }, say: `${Q[STEPS[i - 1]][lang]} ${lang === "sw" ? "Nilikuwa nimeandika" : "I had"}: ${s.answers[STEPS[i - 1]]}` }
  }
  s.answers[k] = text
  if (s.backToReview || i === 2) {
    const r = { ...s, step: "review" as Step, backToReview: false }
    return { state: r, say: `${ack} ${readBack(r, patients)}` }
  }
  return { state: { ...s, step: STEPS[i + 1] }, say: `${ack} ${Q[STEPS[i + 1]][lang]}` }
}

/** The answers in the shape noteRow() wants. */
export const noteBody = (s: TalkState) => ({ patient_id: s.patientId, ...Object.fromEntries(QUESTIONS.map((q) => [q.k, s.answers[q.k] ?? ""])) })

/** The question on screen right now, in her language. */
export const question = (s: TalkState): string => (s.step in Q ? Q[s.step][s.lang] : "")
