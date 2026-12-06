"""Talk to KARDEX with a pretend microphone and speaker, on a phone-sized screen.
A fake SpeechRecognition hears the lines in window.__said, one per listen; a fake speechSynthesis records what KARDEX says.
Run: npm run build && npx vite preview --port 5173 & python3 scripts/check_voice.py"""
import asyncio, json, os, sys
from playwright.async_api import async_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:5173/"
OUT = "shots"

FAKE = """
window.__said = []; window.__spoken = [];
class FakeRec {
  start() {
    const line = window.__said.shift();
    if (line === undefined) return;          // nothing scripted: stays quiet, so KARDEX's wait timer ends the listen
    setTimeout(() => {
      if (this.onresult) this.onresult({ resultIndex: 0, results: [Object.assign([{ transcript: line }], { isFinal: true })] });
      setTimeout(() => this.onend && this.onend(), 30);
    }, 60);
  }
  stop() { setTimeout(() => this.onend && this.onend(), 0); }
}
window.webkitSpeechRecognition = FakeRec; window.SpeechRecognition = FakeRec;
const synth = {
  speak(u) { window.__spoken.push(u.text); setTimeout(() => u.onend && u.onend(), 20); },
  cancel() {}, getVoices() { return []; },
};
Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
"""

async def main():
    os.makedirs(OUT, exist_ok=True)
    errors = []
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, locale="en-KE")
        await ctx.add_init_script(FAKE)
        pg = await ctx.new_page()
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.on("console", lambda m: m.type == "error" and errors.append(m.text))
        spoken = lambda: pg.evaluate("window.__spoken.join(' | ')")
        say = lambda *lines: pg.evaluate("l => window.__said.push(...l)", list(lines))

        await pg.goto(BASE); await pg.wait_for_selector("text=Three questions")
        await pg.evaluate("""() => { localStorage.setItem('kardex.v2.settings', JSON.stringify({mode:'demo', nurse:'Nurse Achieng Otieno', url:'', secret:'', lang:'en-KE'})) }""")
        await pg.goto(BASE + "#/talk"); await pg.reload()
        await pg.wait_for_selector("text=Talk to KARDEX")
        await pg.screenshot(path=f"{OUT}/10-talk.png", full_page=True)

        # 1. who needs a note, then the handover (heard and spoken)
        await say("who needs a note", "handover", "stop")
        await pg.click("button[aria-label='Start talking']")
        await pg.wait_for_function("window.__spoken.some(s => s.includes('Okay'))", timeout=15000)
        t = await spoken()
        assert "3 patients still need a note: bed 4 in Maternity" in t, t
        assert "Allergic to Penicillin (rash)" in t, "handover must say allergies: " + t
        assert "B P 148 over 96" not in t  # sanity: not from a note
        assert "Hello Achieng" in t, t
        await pg.wait_for_selector("button[aria-label='Start talking']")

        # 2. a bed, by voice, and a bed that doesn't exist
        await pg.evaluate("window.__spoken.length = 0")
        await say("bed nine", "bed 40", "what must the next nurse do for bed 4", "goodbye")
        await pg.click("button[aria-label='Start talking']")
        await pg.wait_for_function("window.__spoken.some(s => s.includes('Okay'))", timeout=15000)
        t = await spoken()
        assert "Bed 9, Example Patient Two, age 64" in t, t
        assert "I can't find bed 40" in t, t
        assert "The next nurse must: B P every 4 hours" in t, t   # BP spoken as letters
        assert "160 over 110" in t, t

        # 3. a full spoken note: three answers, read back, change one, save
        await pg.evaluate("window.__spoken.length = 0")
        await say("write a note for bed 12",
                  "Sleeping, SpO2 94 percent on room air, no cough.",
                  "Stopped the oxygen as charted. She stayed comfortable.",
                  "Check SpO2 at 6 o'clock.",
                  "change two",
                  "Stopped oxygen at 9 and watched her for an hour. SpO2 stayed 94.",
                  "save")
        await pg.click("button[aria-label='Start talking']")
        await pg.wait_for_selector("text=Saved and signed", timeout=20000)
        await pg.screenshot(path=f"{OUT}/11-talk-saved.png", full_page=True)
        t = await spoken()
        assert "Note for bed 12, Example Patient Three. What did you find?" in t, t
        assert "Here is the note." in t and "S P O 2 94 percent" in t, t
        assert "Which" not in t.split("Here is the note.")[0]
        assert t.count("Here is the note.") == 2, "read back again after the change: " + t
        assert "Saved and signed. 2 patients still need a note." in t, t
        notes = json.loads(await pg.evaluate("localStorage.getItem('kardex.v2.demo')"))["notes"]
        mine = [n for n in notes if n["Patient ID"] == "KX-EX9TST" and n["Written by"] == "Nurse Achieng Otieno"]
        assert len(mine) == 1, mine
        assert mine[0]["Did and response"].startswith("Stopped oxygen at 9"), "the changed answer is the one saved"
        assert mine[0]["Found"].startswith("Sleeping"), mine[0]
        assert mine[0]["Late entry"] == ""

        # 4. nothing is saved without "save": cancel leaves the notes as they were
        before = len(notes)
        await pg.evaluate("window.__spoken.length = 0")
        await say("write a note for bed 9", "found", "did", "next", "hmm what", "cancel")
        await pg.click("button[aria-label='Start talking']")
        await pg.wait_for_function("window.__spoken.some(s => s.includes('Cancelled. Nothing was saved'))", timeout=20000)
        assert len(json.loads(await pg.evaluate("localStorage.getItem('kardex.v2.demo')"))["notes"]) == before
        await pg.click("text=End") if await pg.is_visible("text=End") else None

        # 5. typing works the same way (a quiet ward, or a browser that can't listen), and the Save button saves
        await pg.evaluate("window.__spoken.length = 0")
        await pg.fill("input[aria-label='Type a command or an answer']", "write a note for bed 9")
        await pg.keyboard.press("Enter")
        await pg.wait_for_selector("text=Note for bed 9, Example Patient Two")
        for ans in ["Foot dressing dry. Sugar 8.1.", "Gave insulin as charted.", "Sugar before breakfast."]:
            await pg.wait_for_function("document.activeElement !== null")
            await pg.fill("input[aria-label='Type a command or an answer']", ans)
            await pg.keyboard.press("Enter")
            await pg.wait_for_timeout(250)
        await pg.wait_for_selector("section[aria-labelledby=draft-h] button:has-text('Save')")
        await pg.screenshot(path=f"{OUT}/12-talk-draft.png", full_page=True)
        await pg.click("section[aria-labelledby=draft-h] button:has-text('Save')")
        await pg.wait_for_selector("text=Saved and signed. 1 patient still needs a note.", timeout=10000)

        # 6. the ward board agrees
        await pg.click("a:has-text('Ward')"); await pg.wait_for_selector("text=1 of 3 patients need a note")

        await b.close()
    if errors:
        print("console errors:", *errors, sep="\n  "); sys.exit(1)
    print("voice check passed")

asyncio.run(main())
