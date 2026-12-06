// Talk to KARDEX: the conversation rules, with no microphone.
import { test } from "node:test"
import assert from "node:assert/strict"
import { begin, findPatient, firstNumber, guessLang, noteBody, reply, says, type Turn } from "../src/lib/talk.ts"
import { examples, noteRow } from "../src/lib/kardex.ts"

const NOW = "2026-12-06 10:00"
const { patients } = examples(NOW)   // beds 4 (Maternity), 9 and 12 (Female Medical)

const chat = (start: Turn, ...lines: string[]) => lines.reduce((t, l) => reply(t.state, l, patients), start)

test("numbers in English, Kiswahili and digits", () => {
  assert.equal(firstNumber("bed four"), 4)
  assert.equal(firstNumber("Bed 12 please"), 12)
  assert.equal(firstNumber("kitanda kumi na mbili"), 12)
  assert.equal(firstNumber("twenty one"), 21)
  assert.equal(firstNumber("bed for"), 4)        // how speech-to-text often hears "bed four"
  assert.equal(firstNumber("I went for a walk"), null)
})

test("a bed number or a name finds the patient", () => {
  assert.equal(findPatient("bed nine", patients)[0]["Patient ID"], "KX-EX7DMO")
  assert.equal(findPatient("kitanda nne", patients)[0]["Bed"], "4")
  assert.equal(findPatient("patient three", patients)[0]["Bed"], "12")   // "three" is no bed, but it's in her name
  assert.equal(findPatient("bed 30", patients).length, 0)
})

test("the whole note by voice: bed, three answers, read back, save", () => {
  let t = begin(patients, "en")
  assert.match(t.say, /Which bed/)
  t = chat(t, "bed four")
  assert.equal(t.state.step, "found")
  assert.match(t.say, /Example Patient One.*What did you find/)
  t = chat(t, "BP 150 over 95, headache easing", "Gave nifedipine as charted, BP 140 over 90 an hour later", "BP every four hours, call the doctor if 160 over 110")
  assert.equal(t.state.step, "review")
  assert.match(t.say, /One: BP 150 over 95, headache easing\. Two: Gave nifedipine.*Three: BP every four hours.*\. Say save/)
  t = chat(t, "save")
  assert.equal(t.save, true)
  const row = noteRow(noteBody(t.state), "Nurse A", NOW, patients)
  assert.equal(row["Patient ID"], "KX-EX4MPL")
  assert.equal(row.Found, "BP 150 over 95, headache easing")
})

test("change one answer, then it reads the note back again", () => {
  let t = chat(begin(patients, "en", "KX-EX9TST"), "comfortable", "gave antibiotics", "watch the oxygen")
  t = chat(t, "change two")
  assert.equal(t.state.step, "did")
  t = chat(t, "gave IV antibiotics at six, no distress after")
  assert.equal(t.state.step, "review")
  assert.equal(t.state.answers.did, "gave IV antibiotics at six, no distress after")
  assert.equal(t.state.answers.found, "comfortable")
})

test("a clinical answer is never taken as a command", () => {
  const t = chat(begin(patients, "en", "KX-EX9TST"), "Bleeding stopped after the second dose, she says yes to food")
  assert.equal(t.state.step, "did")
  assert.equal(t.state.answers.found, "Bleeding stopped after the second dose, she says yes to food")
  assert.equal(says.cancel("bleeding stopped"), false)
  assert.equal(says.change("change of dressing at noon was done by me"), null)
})

test("repeat, back and cancel", () => {
  let t = chat(begin(patients, "en", "KX-EX9TST"), "slept well")
  assert.match(chat(t, "repeat").say, /What did you do/)
  t = chat(t, "go back")
  assert.equal(t.state.step, "found")
  assert.match(t.say, /I had: slept well/)
  assert.equal(chat(t, "cancel").state.step, "cancelled")
})

test("Kiswahili all the way through", () => {
  let t = chat(begin(patients, "sw"), "kitanda tisa")
  assert.match(t.say, /Ulimkuta akiwa vipi/)
  t = chat(t, "Sukari ni kumi na nne, kidonda kina maji", "Nimebadilisha bandeji na nimempa insulin", "Pima sukari asubuhi")
  assert.match(t.say, /Sema hifadhi/)
  assert.equal(chat(t, "hifadhi").save, true)
  assert.equal(guessLang("nimempa dawa na amelala", "en"), "sw")
})

test("nothing is saved without an answer to all three", () => {
  const t = chat(begin(patients, "en", "KX-EX9TST"), "save")
  assert.equal(t.save, undefined)
  assert.equal(t.state.answers.found, "save")   // during a question, "save" is just her answer, and she hears it back
})
