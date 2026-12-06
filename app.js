// KARDEX screens: the ward list, a patient's card and notes, the three-question shift note, settings.
import { QUESTIONS, SEXES, STATUSES, SHIFTS, SAFETY_FLAGS, NO_ALLERGIES, KardexError,
  patientRow, latestPatients, noteRow, notesFor, shiftAt, localNow } from "./kardex.js"
import { load, add, settings, saveSettings, resetDemo } from "./store.js"

const app = document.getElementById("app")
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]))
const go = (h) => { location.hash = h }
let flash = ""

function showMode() {
  const s = settings()
  const m = document.getElementById("mode")
  m.hidden = s.mode === "sheet"
  m.textContent = "Demo: made-up patients, saved on this phone only. Connect your ward sheet in Settings."
}

async function data() {
  const [p, n] = await Promise.all([load("patients"), load("notes")])
  return { patients: latestPatients(p), notes: n }
}

function needNurse() {
  if (settings().nurse) return false
  flash = "First, type your name. KARDEX signs every note with it."
  go("#/settings")
  return true
}

// ---- Ward list ----
async function home() {
  const { patients, notes } = await data()
  const now = shiftAt(localNow())
  const done = new Set(notes.filter((n) => n["Shift date"] === now.date && n.Shift === now.shift).map((n) => n["Patient ID"]))
  const admitted = patients.filter((p) => p.Status === "Admitted")
  app.innerHTML = `
    ${flash ? `<div class="ok">${esc(flash)}</div>` : ""}
    <div class="row"><h1 class="grow">Patients</h1><a class="btn" href="#/patient/new">Add patient</a></div>
    <p class="muted">${esc(now.shift)} shift, ${esc(now.date)}. ${done.size} of ${admitted.length} patients have a note this shift.</p>
    <input id="q" type="search" placeholder="Search name, Patient ID, ward or bed" aria-label="Search patients">
    <div id="list"></div>`
  flash = ""
  const draw = (q = "") => {
    const t = q.toLowerCase()
    const shown = admitted.filter((p) => [p["Patient name"], p["Patient ID"], p.Ward, p.Bed].join(" ").toLowerCase().includes(t))
    document.getElementById("list").innerHTML = shown.map((p) => `
      <a class="card" href="#/patient/${encodeURIComponent(p["Patient ID"])}">
        <div class="row"><strong class="grow">${esc(p["Patient name"])}</strong>
          ${done.has(p["Patient ID"]) ? `<span class="tag">Note done</span>` : `<span class="tag warn">Needs a note</span>`}</div>
        <div class="muted">${esc(p.Ward)} · Bed ${esc(p.Bed || "–")} · ${esc(p["Patient ID"])} · ${esc(p.Diagnosis)}</div>
      </a>`).join("") || `<p class="muted">No patients found.</p>`
  }
  draw()
  document.getElementById("q").addEventListener("input", (e) => draw(e.target.value))
}

// ---- Patient card ----
async function patient(id) {
  const { patients, notes } = await data()
  const p = patients.find((x) => x["Patient ID"] === id)
  if (!p) { app.innerHTML = `<p>No patient ${esc(id)}.</p><a href="#/">Back</a>`; return }
  const list = notesFor(id, notes)
  app.innerHTML = `
    ${flash ? `<div class="ok">${esc(flash)}</div>` : ""}
    <a href="#/">← Patients</a>
    <div class="card" style="margin-top:10px">
      <h1>${esc(p["Patient name"])}</h1>
      <div class="muted">${esc(p["Patient ID"])} · ${esc(p.Age)} · ${esc(p.Sex)} · ${esc(p.Ward)}, bed ${esc(p.Bed || "–")}${p["IP No."] ? ` · IP ${esc(p["IP No."])}` : ""}</div>
      <p><strong>Diagnosis:</strong> ${esc(p.Diagnosis)}</p>
      <p class="${p.Allergies === NO_ALLERGIES ? "" : "allergy"}"><strong>Allergies:</strong> ${esc(p.Allergies)}</p>
      ${p["Safety flags"] ? `<div class="row">${p["Safety flags"].split(", ").map((f) => `<span class="tag warn">${esc(f)}</span>`).join("")}</div>` : ""}
      <div class="actions"><a class="btn" href="#/note/${encodeURIComponent(id)}">Write shift note</a>
        <a class="btn ghost" href="#/patient/${encodeURIComponent(id)}/edit">Update card</a></div>
    </div>
    <h2>Shift notes</h2>
    ${list.map((n) => `
      <div class="card note ${n.corrected ? "old" : ""}">
        <div class="row"><strong class="grow">${esc(n.Shift)} · ${esc(n["Shift date"])}</strong>
          ${n["Late entry"] ? `<span class="tag warn">Late entry</span>` : ""}
          ${n.corrected ? `<span class="tag warn">Corrected</span>` : ""}
          ${n["Corrects note"] ? `<span class="tag">Corrects ${esc(n["Corrects note"])}</span>` : ""}</div>
        <dl>${QUESTIONS.map((q) => `<dt>${esc(q.q)}</dt><dd>${esc(n[q.col])}</dd>`).join("")}</dl>
        <div class="row muted"><span class="grow">${esc(n["Written by"])} · ${esc(n.Time)} · ${esc(n["Note ID"])}</span>
          ${n.corrected ? "" : `<a href="#/note/${encodeURIComponent(id)}/${encodeURIComponent(n["Note ID"])}">Correct this</a>`}</div>
      </div>`).join("") || `<p class="muted">No notes yet.</p>`}`
  flash = ""
}

// ---- Add or update a patient ----
async function patientForm(id) {
  if (needNurse()) return
  const { patients } = await data()
  const p = id ? patients.find((x) => x["Patient ID"] === id) : {}
  if (id && !p) { go("#/"); return }
  const v = (c) => esc(p?.[c] ?? "")
  const opts = (list, cur) => list.map((o) => `<option ${o === cur ? "selected" : ""}>${esc(o)}</option>`).join("")
  const flags = new Set(String(p?.["Safety flags"] || "").split(", "))
  app.innerHTML = `
    <a href="${id ? `#/patient/${encodeURIComponent(id)}` : "#/"}">← Back</a>
    <h1>${id ? "Update card" : "Add patient"}</h1>
    <form id="f" novalidate>
      <label>Full name *<input name="name" value="${v("Patient name")}" autocomplete="off"></label>
      <div class="grid2">
        <label>Age *<input name="age" value="${v("Age")}" inputmode="numeric" placeholder="27 or 3 months"></label>
        <label>Sex *<select name="sex"><option value="">Choose</option>${opts(SEXES, p?.Sex)}</select></label>
        <label>Ward *<input name="ward" value="${v("Ward")}"></label>
        <label>Bed<input name="bed" value="${v("Bed")}"></label>
      </div>
      <label>IP number<input name="ip" value="${v("IP No.")}"></label>
      <label>Diagnosis *<input name="diagnosis" value="${v("Diagnosis")}"></label>
      <label>Allergies * <span class="hint">Never leave this empty.</span>
        <div class="row"><input class="grow" name="allergies" value="${v("Allergies")}" placeholder="e.g. Penicillin (rash)">
        <button type="button" class="ghost" id="none">None known</button></div></label>
      <label>Safety</label>
      <div class="checks">${SAFETY_FLAGS.map((f) => `<label><input type="checkbox" name="flags" value="${esc(f)}" ${flags.has(f) ? "checked" : ""}>${esc(f)}</label>`).join("")}</div>
      ${id ? `<label>Status<select name="status">${opts(STATUSES, p.Status)}</select></label>` : ""}
      <div id="err"></div>
      <div class="actions"><button>Save card</button></div>
    </form>`
  const f = document.getElementById("f")
  document.getElementById("none").onclick = () => { f.allergies.value = NO_ALLERGIES }
  f.onsubmit = async (e) => {
    e.preventDefault()
    const b = Object.fromEntries(new FormData(f))
    b.flags = [...f.querySelectorAll("[name=flags]:checked")].map((x) => x.value)
    if (id) b.patient_id = id
    try {
      const row = patientRow(b, settings().nurse, localNow(), patients)
      await add("patients", row)
      flash = id ? "Card updated." : `Added. Patient ID ${row["Patient ID"]}.`
      go(`#/patient/${encodeURIComponent(row["Patient ID"])}`)
    } catch (x) { document.getElementById("err").innerHTML = `<div class="error">${esc(x.message)}</div>` }
  }
}

// ---- The shift note: three questions ----
const Speech = window.SpeechRecognition || window.webkitSpeechRecognition
async function noteForm(id, corrects) {
  if (needNurse()) return
  const { patients, notes } = await data()
  const p = patients.find((x) => x["Patient ID"] === id)
  if (!p) { go("#/"); return }
  const now = shiftAt(localNow())
  app.innerHTML = `
    <a href="#/patient/${encodeURIComponent(id)}">← ${esc(p["Patient name"])}</a>
    <h1>${corrects ? `Correct note ${esc(corrects)}` : "Shift note"}</h1>
    <p class="muted">${esc(p["Patient name"])} · ${esc(p.Ward)}, bed ${esc(p.Bed || "–")} ·
      <span class="${p.Allergies === NO_ALLERGIES ? "" : "allergy"}">Allergies: ${esc(p.Allergies)}</span></p>
    <form id="f" novalidate>
      <div class="grid2">
        <label>Shift date<input type="date" name="shift_date" value="${esc(now.date)}"></label>
        <label>Shift<select name="shift">${SHIFTS.map((s) => `<option ${s === now.shift ? "selected" : ""}>${s}</option>`).join("")}</select></label>
      </div>
      ${QUESTIONS.map((q, i) => `
        <div class="q">
          <div class="row"><label class="grow" for="${q.k}"><span class="num">${i + 1}.</span>${esc(q.q)}</label>
            ${Speech ? `<button type="button" class="ghost mic" data-k="${q.k}" aria-label="Speak your answer to: ${esc(q.q)}">Speak</button>` : ""}</div>
          <textarea id="${q.k}" name="${q.k}" placeholder="${esc(q.hint)}"></textarea>
        </div>`).join("")}
      <p class="muted">Signed as ${esc(settings().nurse)}. The time is added when you save. Saved notes can't be changed, only corrected.</p>
      <div id="err"></div>
      <div class="actions"><button>Save note</button></div>
    </form>`
  const f = document.getElementById("f")
  f.oninput = () => { document.getElementById("err").innerHTML = "" }
  let rec = null
  f.querySelectorAll(".mic").forEach((btn) => btn.onclick = () => {
    if (rec) { rec.stop(); return }
    rec = new Speech()
    rec.lang = "en-KE"
    rec.interimResults = false
    const box = f[btn.dataset.k]
    rec.onresult = (e) => { box.value = (box.value + " " + [...e.results].map((r) => r[0].transcript).join(" ")).trim() }
    rec.onend = () => { btn.classList.remove("on"); btn.textContent = "Speak"; rec = null }
    btn.classList.add("on"); btn.textContent = "Stop"
    rec.start()
  })
  f.onsubmit = async (e) => {
    e.preventDefault()
    const b = { ...Object.fromEntries(new FormData(f)), patient_id: id, corrects }
    try {
      const row = noteRow(b, settings().nurse, localNow(), patients, notes)
      await add("notes", row)
      flash = row["Late entry"] ? "Saved. Marked as a late entry with the real time." : "Note saved and signed."
      go(`#/patient/${encodeURIComponent(id)}`)
    } catch (x) { document.getElementById("err").innerHTML = `<div class="error">${esc(x.message)}</div>` }
  }
}

// ---- Settings ----
function settingsPage() {
  const s = settings()
  app.innerHTML = `
    ${flash ? `<div class="ok">${esc(flash)}</div>` : ""}
    <h1>Settings</h1>
    <form id="f">
      <label>Your name * <span class="hint">Every note you save is signed with it.</span><input name="nurse" value="${esc(s.nurse)}" autocomplete="name"></label>
      <label>Where to save</label>
      <div class="checks">
        <label><input type="radio" name="mode" value="demo" ${s.mode !== "sheet" ? "checked" : ""}>Demo on this phone</label>
        <label><input type="radio" name="mode" value="sheet" ${s.mode === "sheet" ? "checked" : ""}>Ward Google Sheet</label>
      </div>
      <label>Sheet web app link <span class="hint">The /exec link from apps_script/Code.gs.</span><input name="url" value="${esc(s.url)}" placeholder="https://script.google.com/macros/s/…/exec"></label>
      <label>Sheet secret<input name="secret" type="password" value="${esc(s.secret)}" autocomplete="off"></label>
      <div id="err"></div>
      <div class="actions"><button>Save settings</button><button type="button" class="ghost" id="reset">Reset demo patients</button></div>
    </form>`
  flash = ""
  const f = document.getElementById("f")
  document.getElementById("reset").onclick = () => { resetDemo(); flash = "Demo patients reset."; go("#/") }
  f.onsubmit = async (e) => {
    e.preventDefault()
    const n = Object.fromEntries(new FormData(f))
    const err = (m) => { document.getElementById("err").innerHTML = `<div class="error">${esc(m)}</div>` }
    if (!n.nurse.trim()) return err("Please type your name.")
    if (n.mode === "sheet" && !/^https:\/\/script\.google\.com\/macros\/s\/.+\/exec$/.test(n.url.trim())) return err("The sheet link should end in /exec.")
    saveSettings({ nurse: n.nurse.trim(), mode: n.mode, url: n.url.trim(), secret: n.secret })
    try { if (n.mode === "sheet") await load("patients") } catch (x) { return err(`Saved, but the sheet didn't answer: ${x.message}`) }
    flash = "Settings saved."
    go("#/")
  }
}

async function route() {
  showMode()
  const parts = location.hash.replace(/^#\/?/, "").split("/").map(decodeURIComponent)
  try {
    if (parts[0] === "settings") return settingsPage()
    if (parts[0] === "patient" && parts[1] === "new") return await patientForm()
    if (parts[0] === "patient" && parts[2] === "edit") return await patientForm(parts[1])
    if (parts[0] === "patient") return await patient(parts[1])
    if (parts[0] === "note") return await noteForm(parts[1], parts[2])
    return await home()
  } catch (x) {
    app.innerHTML = `<div class="error">${esc(x instanceof KardexError ? x.message : `Something went wrong: ${x.message}`)}</div><a href="#/settings">Check Settings</a>`
  }
}
addEventListener("hashchange", () => { route(); scrollTo(0, 0) })
route()
