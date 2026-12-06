# KARDEX

**The nursing kardex in three questions.** Part of [HatuaCare](https://github.com/NaomiKwamboka0/hatuacare).

For every patient, every shift, a nurse answers three questions:

1. **What did you find?**
2. **What did you do, and how did she respond?**
3. **What must the next nurse do?**

KARDEX adds the time, the shift and the nurse's name by itself, so every note is signed and timed. The nurse can **talk the note through**: KARDEX asks the three questions out loud, listens, reads the note back and saves it when she says "save", in English or Kiswahili. With [OpenJarvis](https://github.com/open-jarvis/OpenJarvis) on the ward laptop, Whisper does the listening on that laptop, so voices never leave the hospital. She can also type.

Nurses sign in with their email and a PIN. Notes go into the ward's Google Sheet and are never changed or deleted: a mistake gets a correction note that points to the old one. With no network, notes wait on the phone and are sent when it comes back.

**Try it:** [naomikwamboka0.github.io/kardex](https://naomikwamboka0.github.io/kardex/). Sign in with the demo account **strangers@gmail.com**, PIN **000000**. It has three made-up patients, saved on your phone only.

| Sign in | Ward | Talk | Check, then save |
|---|---|---|---|
| ![Sign in](docs/screens/signin.png) | ![Ward](docs/screens/ward.png) | ![Talk](docs/screens/talk.png) | ![Check](docs/screens/check.png) |

## Why three questions

In Kenya, the nursing kardex is the sheet where nurses write what happened to each patient on their shift. A 2025 audit of 158 files in Isiolo, Nyeri and Nyandarua county referral hospitals found that:

| What auditors checked | Files that had it |
|---|---|
| A focused assessment each shift | 17.7% |
| The patient's response to care | 25.2% |
| Instructions for the next shift | 21.7% |
| The nurse's name and signature | 11.4% |

Source: [Mukuna et al. 2025](https://researchonline.ljmu.ac.uk/id/eprint/27391/1/Enhancing%20Quality%20of%20Documentation%20of%20Nursing%20Care%20in%20Selected%20County%20Referral%20Hospitals%20in%20Kenya.pdf).

The three questions cover all of those. Question 2 asks for the care given and the patient's response together, because one only makes sense with the other. The signature, time and shift are no longer the nurse's job. The full research is in [docs/research.md](docs/research.md).

## What a nurse sees

| Screen | What it does |
|---|---|
| **Sign in** | Email and PIN from the ward's Staff tab, or the demo account. A sign-in lasts one shift (14 hours), then she signs in again |
| **Ward** | "Good morning, Achieng", how many patients still need a note, a big **Talk to KARDEX** button, and one list: patients who still need a note come first, in amber |
| **Talk** | KARDEX asks "Which bed?", then the three questions out loud, writes each answer in her own words, reads the note back, and saves it when she says *save*. She can say *repeat*, *go back*, *change two* or *cancel*, or tap and type instead |
| **Patient** | Her card (bed, name, Patient ID, diagnosis, allergies in red, safety flags), two buttons, **Talk** and **Type**, and every note, newest first |
| **Type** | One question per screen, then a check screen before saving |
| **Handover** | What the next nurse must do for each patient. Patients without a note this shift come first. Prints cleanly |
| **Me** | Who is signed in, the language she speaks, whether questions are read out loud, OpenJarvis, and **Sign out** |

It follows the phone's light or dark setting, so night shifts get a dark screen.
## Run it yourself

You need [Node.js](https://nodejs.org) 22 or newer.

```bash
git clone https://github.com/NaomiKwamboka0/kardex.git
cd kardex
npm install
npm run dev        # http://localhost:5173
npm test           # 25 tests: the rules, the conversation, sign-in and the offline outbox
npm run build      # type-check and build into dist/
```

To check every screen in a phone-sized browser (needs Python with Playwright):

```bash
npm run build && npm run preview &
python3 scripts/check_ui.py      # prints ALL CHECKS PASSED
```

## Connect a ward's Google Sheet

1. Make a new Google Sheet. Open **Extensions → Apps Script** and paste [apps_script/Code.gs](apps_script/Code.gs). Save.
2. In **Project Settings**, set the time zone to (GMT+03:00) Nairobi.
3. Choose `setup` in the toolbar and press **Run**. It makes the **Patients**, **Shift notes** and **Staff** tabs.
4. In **Staff**, add a row for each nurse: **Name** (as it should appear on her notes), **Email**, **PIN** (4 to 6 digits) and **Active** = Yes. The first time she signs in, her PIN is replaced by a scrambled copy that nobody can read. To give her a new PIN, type it over the scrambled one. To stop someone signing in, set Active to No.
5. **Deploy → New deployment → Web app.** Execute as: *Me*. Who has access: *Anyone*. Copy the link that ends in `/exec`.
6. On each phone, open KARDEX, tap **Connect this phone to your ward** and paste the link. Nurses then sign in with their email and PIN.

Five wrong PINs pause sign-in for that email for 15 minutes. Every row is signed by the sheet with the name of the nurse who signed in, whatever the phone sends.

## Talk with OpenJarvis

Without OpenJarvis, KARDEX uses the phone's own speech recognition (best in Chrome) and voice. With it, Whisper writes down what the nurse says on the ward laptop, so it works without internet and the recordings stay in the hospital. OpenJarvis can also speak the questions in a natural voice (English; Kiswahili uses the phone's voice).

On the ward laptop:

```bash
curl -fsSL https://open-jarvis.github.io/OpenJarvis/install.sh | bash
uv pip install "openjarvis[speech]"
# let KARDEX call it: the Pages site, and the dev server
export OPENJARVIS_CORS_ORIGINS="https://naomikwamboka0.github.io,http://localhost:5173"
jarvis serve
```

Then in KARDEX open **Me → OpenJarvis**, keep `http://127.0.0.1:8000` and tap **Connect**. It says whether OpenJarvis can hear and speak. Chrome may ask once to let the site reach devices on your network: allow it. A phone on the ward Wi-Fi uses the laptop's address instead of 127.0.0.1, which needs `jarvis serve --host 0.0.0.0` and HTTPS in front of it, because phones only allow the microphone on secure pages.

## The rules KARDEX keeps

| Rule | How |
|---|---|
| Every note answers all three questions | Typing: the next question won't open until this one has an answer. Talking: KARDEX reads all three back before saving |
| Talk never invents | Her words go into the note as she said them. No model rewrites them, and she hears the note before it is saved |
| Every note is signed and timed | The name comes from her sign-in, and the sheet writes it again from her signed pass. The time comes from the phone when the note is saved |
| Nothing is overwritten | The sheet only gets new rows. A changed card is a new Patients row, and the newest row per Patient ID is the card |
| Mistakes stay visible | **Correct this note** writes a new note linked to the old one. The old one is struck through and marked *Corrected* |
| Late notes are honest | A note for an earlier shift is marked **Written late** and keeps the real time it was saved |
| No network, no lost notes | New rows go into an outbox on the phone first, and are sent in order when the sheet answers |
| Shifts | Morning 07:00–13:59, Afternoon 14:00–20:59, Night 21:00–06:59 (dated by the evening it started) |
| Allergies are never blank | The card won't save without them. **None known** fills in "No known allergies" |
| Sheet safety | Text that starts like a formula (`=`, `+`, `-`, `@`) is stored as plain text |

## How it's built

| Part | Files |
|---|---|
| The rules: questions, shifts, signing, late entries, corrections, handover order | `src/lib/kardex.ts` (no browser code, tested in Node) |
| Saving: demo storage, the Google Sheet, the offline outbox, the shift pass | `src/lib/store.ts` |
| Screens | `src/screens/` (React, shadcn/ui and Tailwind, the same stack and look as HatuaCare) |
| Talk: the conversation | `src/lib/talk.ts` (which bed, the three questions, read-back, save or change; no browser code, tested in Node) |
| Talk: ears and voice | `src/lib/voice.ts` (OpenJarvis speech-to-text and text-to-speech, or the phone's own, `en-KE` or `sw-KE`) |
| Sign-in | `src/lib/store.ts` and `src/screens/signin.tsx`; the Staff tab check is in `apps_script/Code.gs` |
| Offline and install | `public/sw.js`, `public/manifest.webmanifest` |
| Google Sheet side | `apps_script/Code.gs`. Signs nurses in, reads rows and adds rows. It never changes or deletes a note |
| Tests | `tests/` (Node's test runner) and `scripts/check_ui.py` (browser click-through, including a whole spoken note through a fake OpenJarvis) |
| Releasing | `.github/workflows/pages.yml` and [docs/deploy.md](docs/deploy.md) |

## Privacy

Use the made-up patients until the ward's setup has been checked. Under Kenya's Data Protection Act 2019, health data is sensitive personal data, and keeping real patient records needs the hospital's approval and registration with the Office of the Data Protection Commissioner. Share the ward sheet only with the nurses who need it.

## In HatuaCare

KARDEX is HatuaCare's record of each shift, and talks through the same OpenJarvis setup. HatuaCare adds ward stock, early warning scores and an advisor on top of the same Google Sheet. See the [HatuaCare repo](https://github.com/NaomiKwamboka0/hatuacare).

## License

Apache 2.0. See [LICENSE](LICENSE).
