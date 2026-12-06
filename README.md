# KARDEX

**The nursing kardex in three questions.** Part of [HatuaCare](https://github.com/NaomiKwamboka0/hatuacare).

For every patient, every shift, a nurse answers three questions:

1. **What did you find?**
2. **What did you do, and how did she respond?**
3. **What must the next nurse do?**

KARDEX adds the time, the shift and the nurse's name by itself, so every note is signed and timed. Nurses can speak their answers in English or Kiswahili instead of typing. Notes go into the ward's Google Sheet and are never changed or deleted: a mistake gets a correction note that points to the old one. With no network, notes wait on the phone and are sent when it comes back.

**Try it:** [kardex-beta.vercel.app](https://kardex-beta.vercel.app). It opens with three made-up patients saved on your phone only.

| Ward board | One question at a time | Handover |
|---|---|---|
| ![Ward board](docs/screens/ward.png) | ![A question](docs/screens/question.png) | ![Handover](docs/screens/handover.png) |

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
| **Ward** | A tile for every bed, with the bed number large. Amber tiles still need a note this shift. Search by name, bed or Patient ID, and filter by ward |
| **Patient** | Her card (bed, name, Patient ID, diagnosis, allergies in red, safety flags) and every note, newest first. Late and corrected notes are marked |
| **Shift note** | One question per screen, each with a **Speak your answer** button, then a check screen before saving |
| **Handover** | What the next nurse must do for each patient. Patients without a note this shift come first. Prints cleanly |
| **Settings** | Her name, and where notes are kept: this phone (practice) or the ward's Google Sheet. Install KARDEX to the home screen |

It follows the phone's light or dark setting, so night shifts get a dark screen.

## Run it yourself

You need [Node.js](https://nodejs.org) 22 or newer.

```bash
git clone https://github.com/NaomiKwamboka0/kardex.git
cd kardex
npm install
npm run dev        # http://localhost:5173
npm test           # 14 tests: the rules and the offline outbox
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
3. Choose `setup` in the toolbar and press **Run**. It makes the **Patients** and **Shift notes** tabs and prints a secret in the log.
4. **Deploy → New deployment → Web app.** Execute as: *Me*. Who has access: *Anyone*. Copy the link that ends in `/exec`.
5. On each nurse's phone, open KARDEX → **Settings**, choose **The ward's Google Sheet**, and paste the link and the secret. KARDEX checks them before saving.

The link and the secret stay on that phone. They are never in this repo.

## The rules KARDEX keeps

| Rule | How |
|---|---|
| Every note answers all three questions | The next question won't open until this one has an answer |
| Every note is signed and timed | The nurse's name comes from Settings, and the time from the phone when the note is saved |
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
| Saving: demo storage, the Google Sheet, the offline outbox | `src/lib/store.ts` |
| Screens | `src/screens/` (React, shadcn/ui and Tailwind, the same stack and look as HatuaCare) |
| Speaking answers | `src/hooks/use-speech.ts` (the phone's own speech recognition, `en-KE` or `sw-KE`) |
| Offline and install | `public/sw.js`, `public/manifest.webmanifest` |
| Google Sheet side | `apps_script/Code.gs`. It reads rows and adds rows, nothing else |
| Tests | `tests/` (Node's test runner) and `scripts/check_ui.py` (browser click-through) |
| Releasing | Vercel (`vercel.json`), tests in `.github/workflows/test.yml`, checklist in [docs/deploy.md](docs/deploy.md) |

## Privacy

Use the made-up patients until the ward's setup has been checked. Under Kenya's Data Protection Act 2019, health data is sensitive personal data, and keeping real patient records needs the hospital's approval and registration with the Office of the Data Protection Commissioner. Share the ward sheet only with the nurses who need it.

## In HatuaCare

KARDEX is HatuaCare's record of each shift. HatuaCare adds voice notes with OpenJarvis, ward stock, early warning scores and an advisor on top of the same Google Sheet. See the [HatuaCare repo](https://github.com/NaomiKwamboka0/hatuacare).

## License

Apache 2.0. See [LICENSE](LICENSE).
