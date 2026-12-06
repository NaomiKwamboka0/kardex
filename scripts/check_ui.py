"""Click through KARDEX on a phone-sized screen, light and dark, with a fake ward sheet and a fake OpenJarvis.
The voice check feeds a recorded "voice" into the microphone, so the whole talk loop runs: KARDEX speaks, listens,
OpenJarvis writes the answer down, and the note is saved when she says "save".
Run: npm run build && npx vite preview --port 5173 & python3 scripts/check_ui.py"""
import asyncio, json, math, os, random, struct, sys, wave
from playwright.async_api import async_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:5173/"
OUT = "shots"
URL = "https://script.google.com/macros/s/abc/exec"
SHEET = {"Patients": [], "Shift notes": []}
CORS = {"Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*", "Access-Control-Allow-Methods": "*"}


async def fake_sheet(route):
    r = route.request
    if r.method != "POST":
        return await route.fulfill(json={"ok": True, "kardex": 2, "ward": "Maternity, Example Hospital"})
    b = json.loads(r.post_data)
    if b.get("action") == "signin":
        ok = b["email"] == "achieng@example.ke" and b["pin"] == "2468"
        return await route.fulfill(json={"ok": True, "name": "Nurse Achieng Otieno", "pass": "P", "hours": 14} if ok
                                   else {"ok": False, "error": "That email and PIN don't match. 4 tries left."})
    if b.get("pass") != "P":
        return await route.fulfill(json={"ok": False, "signin": True, "error": "Please sign in again."})
    if b["action"] == "read":
        return await route.fulfill(json={"ok": True, "rows": SHEET[b["tab"]]})
    SHEET[b["tab"]].append({**b["row"], "Written by" if b["tab"] == "Shift notes" else "Updated by": "Nurse Achieng Otieno"})
    await route.fulfill(json={"ok": True})


def voice_file(path):
    """1.6 s of 'speech' (a noisy tone), then 3 s of quiet, on a loop: one answer per loop."""
    rate = 16000
    with wave.open(path, "w") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(rate)
        frames = []
        for i in range(int(rate * 4.6)):
            t = i / rate
            v = (0.5 * math.sin(2 * math.pi * 220 * t) + 0.2 * (random.random() - 0.5)) if 0.3 < t < 1.9 else 0.0
            frames.append(struct.pack("<h", int(v * 20000)))
        w.writeframes(b"".join(frames))


def silent_wav():
    import io
    buf = io.BytesIO()
    with wave.open(buf, "w") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(16000); w.writeframes(b"\0\0" * 3200)
    return buf.getvalue()


async def main():
    os.makedirs(OUT, exist_ok=True)
    errors = []
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, locale="en-KE")
        pg = await ctx.new_page()
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.on("console", lambda m: m.type == "error" and errors.append(m.text))
        await pg.route("https://script.google.com/**", fake_sheet)
        shot = lambda n: pg.screenshot(path=f"{OUT}/{n}.png", full_page=True)

        # 1 sign in: the demo account, a wrong PIN first
        await pg.goto(BASE); await pg.wait_for_selector("h1:has-text('Sign in')")
        await shot("01-signin")
        await pg.fill("input[type=email]", "strangers@gmail.com"); await pg.fill("input[type=password]", "1234")
        await pg.click("button:has-text('Sign in')"); await pg.wait_for_selector("text=The demo PIN is 000000")
        await pg.click("text=Try the demo")

        # 2 ward: greeting, the talk button, the list
        await pg.wait_for_selector("text=Good"); await pg.wait_for_selector("text=3 of 3 patients still need")
        await shot("02-ward")

        # 3 patient, then a typed note
        await pg.click("text=Example Patient One"); await pg.wait_for_selector("a:has-text('Type')")
        await shot("03-patient")
        await pg.click("a:has-text('Type')"); await pg.wait_for_function("document.activeElement.tagName === 'TEXTAREA'")
        await pg.click("text=Next question")
        assert await pg.is_visible("text=Answer this question to go on"), "empty answer should be refused"
        for t in ["BP 150/95, headache easing.", "Gave nifedipine as charted. BP 140/90 later.", "BP every 4 hours."]:
            await pg.wait_for_function("document.activeElement.tagName === 'TEXTAREA'")
            await pg.keyboard.type(t); await pg.click("text=/Next question|Check the note/")
        await pg.click("text=Save note"); await pg.wait_for_selector("text=Note saved and signed")
        assert await pg.is_visible("text=Signed by Demo Nurse"), "note should be signed by whoever signed in"

        # 4 Me: questions shown, not read out, for the typed talk check
        await pg.click("nav >> text=Me"); await pg.wait_for_selector("text=OpenJarvis")
        await shot("04-me")
        await pg.click("text=No, show them")

        # 5 talk, typing the answers: bed, three answers, change one, save
        await pg.click("nav >> text=Talk"); await pg.wait_for_selector("h1:has-text('Which bed?')")
        type_in = lambda t: pg.fill("input[aria-label='Type your answer']", t)
        await type_in("bed nine"); await pg.keyboard.press("Enter"); await pg.wait_for_selector("h1:has-text('What did you find?')")
        for t, nxt in [("Foot dressing wet, sugar 14", "What did you do"), ("Changed dressing, gave insulin", "What must the next nurse do"),
                       ("Sugar before breakfast", "Check, then save")]:
            await type_in(t); await pg.keyboard.press("Enter"); await pg.wait_for_selector(f"h1:has-text('{nxt}')")
        await pg.click("button:has-text('Change') >> nth=1"); await pg.wait_for_selector("h1:has-text('What did you do')")
        await type_in("Changed dressing with saline, insulin as charted, sugar 9.8 after"); await pg.keyboard.press("Enter")
        await pg.wait_for_selector("text=sugar 9.8 after >> nth=0")
        await shot("05-talk-review")
        await pg.click("button:has-text('Save note')"); await pg.wait_for_selector("text=Note saved and signed")
        await pg.wait_for_selector("text=sugar 9.8 after")

        # 6 handover
        await pg.click("nav >> text=Handover"); await pg.wait_for_selector("text=The next nurse must >> nth=0")
        await shot("06-handover")

        # 7 a real ward: connect, wrong PIN, sign in, add a patient, a note offline that sends when back
        await pg.click("nav >> text=Me"); await pg.click("text=Sign out"); await pg.wait_for_selector("h1:has-text('Sign in')")
        await pg.click("text=Connect this phone to your ward"); await pg.fill("input[type=url]", "https://example.com/x")
        await pg.click("button:has-text('Connect')"); await pg.wait_for_selector("text=It ends in /exec")
        await pg.fill("input[type=url]", URL); await pg.click("button:has-text('Connect')")
        await pg.wait_for_selector("text=Maternity, Example Hospital")
        await pg.fill("input[type=email]", "achieng@example.ke"); await pg.fill("input[type=password]", "1111")
        await pg.click("button:has-text('Sign in')"); await pg.wait_for_selector("text=don't match")
        await pg.fill("input[type=password]", "2468"); await pg.click("button:has-text('Sign in')")
        await pg.wait_for_selector("text=Good"); await pg.wait_for_selector("text=Achieng")
        await pg.click("text=Add a patient")
        for k, v in [("name", "Sheet Patient"), ("age", "50"), ("ward", "Female Medical"), ("bed", "3"), ("diagnosis", "Malaria"), ("allergies", "Sulfa (rash)")]:
            await pg.fill(f"input[name={k}]", v)
        await pg.select_option("select[name=sex]", "Female"); await pg.click("button:has-text('Add patient')")
        await pg.wait_for_selector("a:has-text('Type')")
        assert len(SHEET["Patients"]) == 1, "patient should reach the sheet"
        await ctx.set_offline(True)
        await pg.route("https://script.google.com/**", lambda r: r.abort())
        await pg.click("a:has-text('Type')")
        for t in ["Fever 38.9, shivering.", "Gave artesunate as charted. Temp 37.8 after.", "Temp 4-hourly."]:
            await pg.wait_for_function("document.activeElement.tagName === 'TEXTAREA'")
            await pg.keyboard.type(t); await pg.click("text=/Next question|Check the note/")
        await pg.click("text=Save note"); await pg.wait_for_selector("text=It goes to the sheet when you're back online")
        assert await pg.is_visible("text=1 waiting"), "outbox count should show"
        await pg.unroute("https://script.google.com/**"); await pg.route("https://script.google.com/**", fake_sheet)
        await ctx.set_offline(False)
        await pg.wait_for_selector("header >> text=Saved", timeout=15000)
        assert SHEET["Shift notes"][0]["Found"] == "Fever 38.9, shivering.", SHEET["Shift notes"]
        assert SHEET["Shift notes"][0]["Written by"] == "Nurse Achieng Otieno"

        # 8 night shift
        await pg.emulate_media(color_scheme="dark"); await pg.goto(BASE + "#/"); await pg.wait_for_timeout(500)
        await shot("07-ward-dark")
        await ctx.close()

        # 9 talking through OpenJarvis: a fake laptop, a recorded voice in the microphone
        voice_file("/tmp/kardex-voice.wav")
        b2 = await p.chromium.launch(args=["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream",
                                           "--use-file-for-fake-audio-capture=/tmp/kardex-voice.wav", "--autoplay-policy=no-user-gesture-required"])
        ctx2 = await b2.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, permissions=["microphone"])
        pg2 = await ctx2.new_page()
        pg2.on("pageerror", lambda e: errors.append(str(e)))
        said = ["Headache gone, BP 138 over 88, fetal heart 144", "Gave nifedipine as charted, she rested and BP settled",
                "BP four hourly, call the doctor if 160 over 110", "save"]
        heard = []
        wav = silent_wav()

        async def jarvis(route):
            r = route.request
            if r.method == "OPTIONS":
                return await route.fulfill(status=204, headers=CORS)
            if r.url.endswith("/v1/speech/health"):
                return await route.fulfill(json={"available": True, "backend": "faster-whisper"}, headers=CORS)
            if r.url.endswith("/v1/speech/tts/health"):
                return await route.fulfill(json={"available": True, "backend": "kokoro"}, headers=CORS)
            if r.url.endswith("/v1/speech/synthesize"):
                return await route.fulfill(body=wav, content_type="audio/wav", headers=CORS)
            if r.url.endswith("/v1/speech/transcribe"):
                text = said[len(heard)] if len(heard) < len(said) else ""
                heard.append(text)
                return await route.fulfill(json={"text": text, "language": "en"}, headers=CORS)
            await route.fulfill(status=404, headers=CORS)

        await pg2.route("http://127.0.0.1:8000/**", jarvis)
        await pg2.goto(BASE); await pg2.click("text=Try the demo"); await pg2.wait_for_selector("text=Good")
        await pg2.click("nav >> text=Me"); await pg2.click("button:has-text('Connect')")
        await pg2.wait_for_selector("text=OpenJarvis can hear and speak")
        await pg2.click("nav >> text=Ward"); await pg2.click("text=Example Patient One"); await pg2.click("a:has-text('Talk')")
        await pg2.wait_for_selector("text=OpenJarvis (hears and speaks)")
        await pg2.wait_for_selector("text=Listening", timeout=15000)
        await pg2.screenshot(path=f"{OUT}/08-talk-listening.png", full_page=True)
        await pg2.wait_for_selector("text=Note saved and signed", timeout=90000)
        assert heard[:4] == said, heard
        await pg2.wait_for_selector("text=Headache gone, BP 138 over 88")
        await pg2.screenshot(path=f"{OUT}/09-talk-saved.png", full_page=True)
        await b2.close()
        await b.close()

    bad = [e for e in errors if not any(s in e for s in ("Failed to fetch", "ERR_INTERNET_DISCONNECTED", "net::", "the server responded"))]
    print("console errors:", bad)
    assert not bad, bad
    print("ALL CHECKS PASSED")

asyncio.run(main())
