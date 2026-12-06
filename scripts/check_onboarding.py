"""End to end on a phone-sized screen: an in-charge sets up a ward and its columns (tapping, typing and speaking),
saves them to a pretend ward sheet, then uses those columns on a card, in a typed note and by voice.
A second nurse joins the same ward and gets the same columns.
Run: npm run build && npx vite preview --port 5173 & python3 scripts/check_onboarding.py"""
import asyncio, json, os, sys
from urllib.parse import urlparse, parse_qs
from playwright.async_api import async_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:5173/"
OUT = "shots"
URL = "https://script.google.com/macros/s/ward/exec"
SHEET = {"Patients": [], "Shift notes": [], "setup": None}

FAKE_SPEECH = """
window.__said = []; window.__spoken = [];
class FakeRec {
  start() {
    const line = window.__said.shift();
    if (line === undefined) return;
    setTimeout(() => {
      if (this.onresult) this.onresult({ resultIndex: 0, results: [Object.assign([{ transcript: line }], { isFinal: true })] });
      setTimeout(() => this.onend && this.onend(), 30);
    }, 60);
  }
  stop() { setTimeout(() => this.onend && this.onend(), 0); }
}
window.webkitSpeechRecognition = FakeRec; window.SpeechRecognition = FakeRec;
Object.defineProperty(window, 'speechSynthesis', { value: {
  speak(u) { window.__spoken.push(u.text); setTimeout(() => u.onend && u.onend(), 15); }, cancel() {}, getVoices() { return []; },
}, configurable: true });
"""

async def fake_sheet(route):
    r = route.request
    if r.method == "POST":
        b = json.loads(r.post_data)
        if b["secret"] != "s3cret": return await route.fulfill(json={"ok": False, "error": "Wrong secret. Check Settings."})
        if b.get("action") == "setup":
            SHEET["setup"] = b["setup"]
            return await route.fulfill(json={"ok": True})
        SHEET[b["tab"]].append(b["row"])
        return await route.fulfill(json={"ok": True})
    q = parse_qs(urlparse(r.url).query)
    if q.get("secret") != ["s3cret"]: return await route.fulfill(json={"ok": False, "error": "Wrong secret. Check Settings."})
    if q.get("what") == ["setup"]: return await route.fulfill(json={"ok": True, "setup": SHEET["setup"]})
    await route.fulfill(json={"ok": True, "rows": SHEET[q["tab"][0]]})

async def main():
    os.makedirs(OUT, exist_ok=True)
    errors = []
    async with async_playwright() as p:
        b = await p.chromium.launch()

        async def phone():
            ctx = await b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, locale="en-KE")
            await ctx.add_init_script(FAKE_SPEECH)
            pg = await ctx.new_page()
            pg.on("pageerror", lambda e: errors.append(str(e)))
            pg.on("console", lambda m: m.type == "error" and errors.append(m.text))
            await pg.route("https://script.google.com/**", fake_sheet)
            return pg

        pg = await phone()
        shot = lambda n: pg.screenshot(path=f"{OUT}/{n}.png", full_page=True)

        # 1 the in-charge sets up the ward
        await pg.goto(BASE); await pg.click("text=Skip")
        await pg.wait_for_selector("text=How are you starting?"); await shot("20-path")
        await pg.click("text=Set up my ward")
        await pg.click("text=Choose the columns")
        assert await pg.is_visible("text=Type the ward's name"), "ward name is needed"
        assert await pg.is_visible("text=Choose the kind of ward"), "kind of ward is needed"
        await pg.fill("input >> nth=0", "Maternity 2"); await pg.click("label:has-text('Maternity')")
        await pg.click("text=Choose the columns")

        # 2 patient card: suggestions are ticked; untick one; type more
        await pg.wait_for_selector("text=Suggested for maternity wards")
        assert await pg.get_attribute("button:has-text('Gestation (weeks)')", "aria-pressed") == "true", "maternity suggestions should be ticked"
        await pg.click("button:has-text('Next of kin') >> nth=0")
        assert await pg.get_attribute("button:text-is('Next of kin')", "aria-pressed") == "false"
        await pg.fill("input[aria-label='Columns to add to the patient card']", "blood group, nhif, husband's name")
        await pg.click("button:text-is('Add')")
        await pg.wait_for_selector("text=Ticked SHA number. Added your own: Husband's name.")
        await shot("21-patient-columns")
        await pg.click("text=Next: the shift note")

        # 3 shift note: say the columns
        await pg.wait_for_selector("text=Every shift note")
        await pg.evaluate("window.__said.push('vitamin K given and lochia')")
        await pg.click("button[aria-label='Say the columns']")
        await pg.wait_for_selector("text=Added your own: Vitamin K given, Lochia.")
        assert await pg.input_value("select[aria-label='Kind of answer for Vitamin K given']") == "yesno", "'given' should be a yes or no column"
        await shot("22-note-columns")
        await pg.click("text=Next: where records go")

        # 4 save the columns to the ward sheet
        await pg.click("text=Our ward's Google Sheet")
        await pg.fill("input[type=url]", URL); await pg.fill("input[type=password]", "wrong")
        await pg.click("text=Save the columns to the sheet")
        await pg.wait_for_selector("text=Wrong secret")
        await pg.fill("input[type=password]", "s3cret")
        await shot("23-sheet")
        await pg.click("text=Save the columns to the sheet")
        await pg.wait_for_selector("text=Who is on shift?")
        note_cols = [f["label"] for f in SHEET["setup"]["note"]]
        assert "Vitamin K given" in note_cols and "Fetal heart (per min)" in note_cols, note_cols
        assert "Next of kin" not in [f["label"] for f in SHEET["setup"]["patient"]]
        await pg.fill("input[name=nurse]", "Nurse Achieng Otieno"); await pg.click("text=Open the ward")
        await pg.wait_for_selector("text=No patients on the ward yet")

        # 5 the card form has the ward's columns
        await pg.goto(BASE + "#/new"); await pg.wait_for_selector("text=Gestation (weeks)")
        assert await pg.is_visible("text=Husband's name") and not await pg.is_visible("label:text-is('Next of kin')")
        for k, v in [("name", "Example Mother One"), ("age", "24"), ("bed", "3"), ("diagnosis", "Labour at term")]:
            await pg.fill(f"input[name={k}]", v)
        assert await pg.input_value("input[name=ward]") == "Maternity 2", "the ward's name is filled in"
        await pg.select_option("select[name=sex]", "Female"); await pg.click("text=None known")
        await pg.get_by_label("Gestation (weeks)").fill("39")
        await pg.click("button:has-text('Add patient')"); await pg.wait_for_selector("text=Write shift note")
        assert SHEET["Patients"][0]["Gestation (weeks)"] == "39"
        await shot("24-card")

        # 6 a typed note with the ward's columns
        await pg.click("text=Write shift note")
        for t in ["Contractions 3 in 10, comfortable.", "Encouraged walking. Coping well.", "Fetal heart hourly."]:
            await pg.wait_for_function("document.activeElement.tagName === 'TEXTAREA'")
            await pg.keyboard.type(t); await pg.click("button:text-matches('^(Next question|Next)$')")
        await pg.wait_for_selector("text=Anything else this shift?")
        await pg.get_by_label("Fetal heart (per min)").fill("140")
        await pg.click("fieldset:has-text('Vitamin K given') label:has-text('Yes')")
        await shot("25-note-columns-step")
        await pg.click("text=Check the note"); await pg.click("text=Save note")
        await pg.wait_for_selector("text=Note saved and signed")
        n = SHEET["Shift notes"][0]
        assert n["Fetal heart (per min)"] == "140" and n["Vitamin K given"] == "Yes", n
        assert await pg.is_visible("dd:text-is('140')"), "the note shows the ward's columns"

        # 7 by voice: the card is read with the ward's columns, then a spoken note asks for every column
        await pg.goto(BASE + "#/talk"); await pg.wait_for_selector("text=Talk to KARDEX")
        await pg.evaluate("""() => window.__said.push('bed 3', 'write a note for bed 3',
            'Contractions stronger, 4 in 10.', 'Helped her into the bath. Relaxed after.', 'Call the midwife at full dilatation.',
            'thirty seven point two', '88', '110 over 70', 'skip', '142', 'skip', 'yes', 'no', 'moderate, red',
            'save', 'stop')""")
        await pg.click("button[aria-label='Start talking']")
        await pg.wait_for_function("window.__spoken.some(s => s.startsWith('Okay'))", timeout=30000)
        said = await pg.evaluate("window.__spoken.join(' | ')")
        assert "Gestation 39 weeks" in said, said
        assert "Last recorded: Fetal heart 140 per minute" in said, said
        assert "Now your ward's columns. Say skip for any you didn't check. Temperature, in degrees?" in said, said
        assert "Vitamin K given? Yes or no." in said, said
        assert "Saved and signed" in said, said
        v = SHEET["Shift notes"][-1]
        assert (v["Temperature (°C)"], v["Blood pressure"], v["Pain score (0-10)"], v["Fetal heart (per min)"], v["Vitamin K given"], v["Lochia"]) == \
            ("37.2", "110/70", "", "142", "No", "moderate, red"), v
        await shot("26-talk-note")

        # 8 add a patient by voice, with the ward's card columns
        await pg.evaluate("window.__spoken.length = 0")
        await pg.evaluate("""() => window.__said.push('add a patient', 'Example Mother Two', '31', 'female', 'bed 5', 'Malaria in pregnancy', 'none',
            'IP 4471', 'fall risk', 'skip', 'skip', 'O positive', '34', 'skip', 'skip', 'skip', 'skip', 'save', 'stop')""")
        await pg.click("button[aria-label='Start talking']")
        await pg.wait_for_function("window.__spoken.some(s => s.startsWith('Okay'))", timeout=30000)
        said = await pg.evaluate("window.__spoken.join(' | ')")
        assert "Added bed 5, Example Mother Two" in said, said
        r = SHEET["Patients"][-1]
        assert (r["Ward"], r["Bed"], r["Allergies"], r["Safety flags"], r["Gestation (weeks)"], r["IP No."]) == \
            ("Maternity 2", "5", "No known allergies", "Fall risk", "34", "IP 4471"), r

        # 9 a second nurse joins the ward and gets the same columns
        pg2 = await phone()
        await pg2.goto(BASE); await pg2.click("text=Skip"); await pg2.click("text=Join my ward")
        await pg2.fill("input[type=url]", URL); await pg2.fill("input[type=password]", "s3cret")
        await pg2.click("text=Join the ward"); await pg2.wait_for_selector("text=You're joining Maternity 2.")
        await pg2.fill("input[name=nurse]", "Nurse Wanjiru"); await pg2.click("text=Open the ward")
        await pg2.wait_for_selector("text=Example Mother Two")
        await pg2.goto(BASE + "#/new"); await pg2.wait_for_selector("text=Husband's name")

        # 10 she changes the ward's columns; the sheet keeps the change for everyone
        await pg2.goto(BASE + "#/columns"); await pg2.click("role=tab[name=/Shift note/]")
        await pg2.fill("input[aria-label='Columns to add to the shift note']", "blood sugar"); await pg2.click("button:text-is('Add')")
        await pg2.click("text=Save columns"); await pg2.wait_for_selector("text=Columns saved for the whole ward")
        assert "Blood sugar (mmol/L)" in [f["label"] for f in SHEET["setup"]["note"]]
        await pg.goto(BASE + "#/note/" + SHEET["Patients"][0]["Patient ID"]); await pg.reload()
        for t in ["a", "b", "c"]:
            await pg.wait_for_function("document.activeElement.tagName === 'TEXTAREA'")
            await pg.keyboard.type(t); await pg.click("button:text-matches('^(Next question|Next)$')")
        await pg.wait_for_selector("text=Blood sugar (mmol/L)"), "the first phone picks up the new column"
        await b.close()
    if errors:
        print("console errors:", *errors, sep="\n  "); sys.exit(1)
    print("onboarding check passed")

asyncio.run(main())
