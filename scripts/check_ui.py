"""Click through KARDEX on a phone-sized screen, light and dark, with a fake ward sheet.
Run: npm run build && npx vite preview --port 5173 & python3 scripts/check_ui.py"""
import asyncio, json, sys
from urllib.parse import urlparse, parse_qs
from playwright.async_api import async_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:5173/"
OUT = "shots"
SHEET = {"Patients": [], "Shift notes": []}

async def fake_sheet(route):
    r = route.request
    if r.method == "POST":
        b = json.loads(r.post_data)
        if b.get("action") == "setup": return await route.fulfill(json={"ok": True})
        SHEET[b["tab"]].append(b["row"])
        return await route.fulfill(json={"ok": True})
    q = parse_qs(urlparse(r.url).query)
    if q.get("secret") != ["s3cret"]:
        return await route.fulfill(json={"ok": False, "error": "Wrong secret. Check Settings."})
    if q.get("what") == ["setup"]: return await route.fulfill(json={"ok": True, "setup": None})
    await route.fulfill(json={"ok": True, "rows": SHEET[q["tab"][0]]})

async def main():
    import os; os.makedirs(OUT, exist_ok=True)
    errors = []
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, locale="en-KE")
        pg = await ctx.new_page()
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.on("console", lambda m: m.type == "error" and errors.append(m.text))
        await pg.route("https://script.google.com/**", fake_sheet)
        shot = lambda n: pg.screenshot(path=f"{OUT}/{n}.png", full_page=True)

        # 1 welcome: empty name is refused, then accepted
        await pg.goto(BASE); await pg.wait_for_selector("text=Three questions")
        await shot("01-welcome")
        await pg.click("text=See how it works"); await shot("01b-question")
        for _ in range(3): await pg.click("button:has-text('Next'), button:has-text('Start')")
        await pg.click("text=Practise first")
        await pg.click("text=Open the ward")
        assert await pg.is_visible("text=Type your name"), "welcome should ask for a name"
        await pg.fill("input[name=nurse]", "Nurse Achieng Otieno"); await pg.click("text=Open the ward")

        # 2 ward board
        await pg.wait_for_selector("text=3 of 3 patients need a note")
        await shot("02-ward")

        # 3 patient card, then the three-question note
        await pg.click("text=Example Patient One"); await pg.wait_for_selector("text=Write shift note")
        await shot("03-patient")
        await pg.click("text=Write shift note"); await pg.wait_for_function("document.activeElement.tagName === 'TEXTAREA'")
        await pg.click("text=Next question")
        assert await pg.is_visible("text=Answer this question to go on"), "empty answer should be refused"
        assert await pg.evaluate("document.activeElement.tagName") == "TEXTAREA", "focus should stay on the answer"
        await pg.keyboard.type("BP 150/95, headache easing. Fetal heart 142.")
        await shot("04-question")
        await pg.click("text=Next question")
        await pg.keyboard.type("Gave nifedipine as charted. BP 140/90 an hour later.")
        await pg.click("text=Next question")
        await pg.keyboard.type("BP every 4 hours. Call the doctor if 160/110 or she has a fit.")
        await pg.click("button:text-is('Next')")
        # the ward's own note columns: a number column refuses words
        await pg.wait_for_selector("text=Anything else this shift?")
        await pg.fill("input >> nth=0", "hot"); await pg.click("text=Check the note")
        assert await pg.is_visible("text=Temperature (°C) must be a number."), "number columns should refuse words"
        await pg.fill("input >> nth=0", "37.4"); await pg.click("text=Check the note")
        assert await pg.is_visible("text=Temperature (°C): 37.4"), "the check screen should show the ward's columns"
        await shot("05-check")
        await pg.click("text=Save note"); await pg.wait_for_selector("text=Note saved and signed")
        assert await pg.is_visible("text=Signed by Nurse Achieng Otieno"), "note should be signed"
        await shot("06-saved")

        # 4 correction
        await pg.click("text=Correct this note >> nth=0"); await pg.wait_for_selector("text=You're correcting note")
        while not await pg.is_visible("text=Save note"): await pg.click("button:text-matches('^(Next question|Next|Check the note)$')")
        await pg.click("text=Save note"); await pg.wait_for_selector("text=Corrected")

        # 5 add a patient: errors first, then success
        await pg.goto(BASE + "#/new"); await pg.click("button:has-text('Add patient')")
        assert await pg.is_visible("text=Type her full name."), "missing fields should be named"
        assert await pg.evaluate("document.activeElement.name") == "name", "focus should go to the first missing field"
        await shot("07-add-errors")
        await pg.fill("input[name=name]", "Example Patient Four"); await pg.fill("input[name=age]", "33")
        await pg.select_option("select[name=sex]", "Female"); await pg.fill("input[name=ward]", "Maternity")
        await pg.fill("input[name=bed]", "7"); await pg.fill("input[name=diagnosis]", "Post-partum haemorrhage")
        await pg.click("text=None known"); await pg.click("text=Fall risk")
        await pg.click("button:has-text('Add patient')"); await pg.wait_for_selector("text=Patient ID KX-")

        # 6 handover
        await pg.goto(BASE + "#/handover"); await pg.wait_for_selector("text=The next nurse must >> nth=0")
        await shot("08-handover")
        first = await pg.inner_text("ol li >> nth=0")
        assert "Note done" not in first, "patients without a note should come first"

        # 7 sheet mode: wrong secret refused, right one connects; offline note waits then sends
        await pg.goto(BASE + "#/settings"); await pg.click("text=The ward's Google Sheet")
        await pg.fill("input[name=url]", "https://script.google.com/macros/s/abc/exec"); await pg.fill("input[name=secret]", "nope")
        await pg.click("text=Save settings"); await pg.wait_for_selector("text=Wrong secret")
        await pg.fill("input[name=secret]", "s3cret"); await pg.click("text=Save settings")
        await pg.wait_for_selector("text=Connected to the ward sheet")
        await shot("09-settings-sheet")
        await pg.goto(BASE + "#/new")
        for k, v in [("name", "Sheet Patient"), ("age", "50"), ("ward", "Female Medical"), ("diagnosis", "Malaria"), ("allergies", "Sulfa (rash)")]:
            await pg.fill(f"input[name={k}]", v)
        await pg.select_option("select[name=sex]", "Female"); await pg.click("button:has-text('Add patient')")
        await pg.wait_for_selector("text=Write shift note")
        assert len(SHEET["Patients"]) == 1, "patient should reach the sheet"
        await ctx.set_offline(True)
        await pg.route("https://script.google.com/**", lambda r: r.abort())
        await pg.click("text=Write shift note"); await pg.wait_for_function("document.activeElement.tagName === 'TEXTAREA'")
        for t in ["Fever 38.9, shivering.", "Gave artesunate as charted. Temp 37.8 after.", "Temp 4-hourly."]:
            await pg.wait_for_function("document.activeElement.tagName === 'TEXTAREA'")
            await pg.keyboard.type(t); await pg.click("button:text-matches('^(Next question|Next|Check the note)$')")
        while not await pg.is_visible("text=Save note"): await pg.click("button:text-matches('^(Next|Check the note)$')")
        await pg.click("text=Save note"); await pg.wait_for_selector("text=It goes to the sheet when you're back online")
        assert await pg.is_visible("text=1 waiting to send"), "outbox count should show"
        await shot("10-offline")
        await pg.unroute("https://script.google.com/**"); await pg.route("https://script.google.com/**", fake_sheet)
        await ctx.set_offline(False)
        await pg.wait_for_selector("text=Saved to sheet", timeout=10000)
        assert len(SHEET["Shift notes"]) == 1, "the waiting note should reach the sheet"
        assert SHEET["Shift notes"][0]["Found"] == "Fever 38.9, shivering.", SHEET["Shift notes"][0]["Found"]

        # 8 dark (night shift)
        await pg.emulate_media(color_scheme="dark"); await pg.goto(BASE + "#/"); await pg.wait_for_timeout(400)
        await shot("11-ward-dark")
        await b.close()
    print("console errors:", [e for e in errors if "Failed to fetch" not in e and "ERR_INTERNET_DISCONNECTED" not in e and "net::" not in e])
    print("ALL CHECKS PASSED")

asyncio.run(main())
