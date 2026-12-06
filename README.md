# KARDEX

**The nursing kardex in three questions, with the columns your ward chooses.** A web app on its own, and part of [HatuaCare](https://github.com/NaomiKwamboka0/hatuacare).

For every patient, every shift, a nurse answers three questions:

1. **What did you find?**
2. **What did you do, and how did she respond?**
3. **What must the next nurse do?**

KARDEX adds the time, the shift and the nurse's name by itself, so every note is signed and timed. Nurses can speak their answers in English or Kiswahili instead of typing, or talk to KARDEX hands-free (see [Talk to KARDEX](#talk-to-kardex)). Notes go into the ward's Google Sheet and are never changed or deleted: a mistake gets a correction note that points to the old one. With no network, notes wait on the phone and are sent when it comes back.

Every ward records different things. When a ward starts, the in-charge picks its columns: KARDEX suggests them for the kind of ward (maternity, surgical, ICU and others), and she can tick more, or type or say what else the ward records, like "blood sugar, fluids in and out, vitamin K given". Whatever KARDEX doesn't know becomes the ward's own column. Those columns then show up everywhere: on the patient card, in each shift note, in the Google Sheet, and in the voice conversation.

**Try it:** [kardex-beta.vercel.app](https://kardex-beta.vercel.app). Choose **Practise first** to get three made-up patients saved on your phone only.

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
| **Getting started** | Set up a ward (its kind and its columns), join a ward that is already set up, or practise with made-up patients. Then her name, so every note is signed |
| **Ward** | A tile for every bed, with the bed number large. Amber tiles still need a note this shift. Search by name, bed or Patient ID, and filter by ward |
| **Patient** | Her card (bed, name, Patient ID, diagnosis, allergies in red, safety flags) and every note, newest first. Late and corrected notes are marked |
| **Shift note** | One question per screen, each with a **Speak your answer** button, then one screen for the ward's own columns (all optional), then a check screen before saving |
| **Talk** | A hands-free conversation: handover, a patient, a new note or a new patient, asking for the ward's columns too |
| **Handover** | What the next nurse must do for each patient. Patients without a note this shift come first. Prints cleanly |
| **Settings** | Her name, where notes are kept, and **Ward columns** to change them later. Install KARDEX to the home screen |

It follows the phone's light or dark setting, so night shifts get a dark screen.

## Run it yourself

You need [Node.js](https://nodejs.org) 22 or newer.

```bash
git clone https://github.com/NaomiKwamboka0/kardex.git
cd kardex
npm install
npm run dev        # http://localhost:5173
npm test           # 54 tests: the rules, the columns, voice, the outbox, and the real Code.gs on a pretend sheet
npm run build      # type-check and build into dist/
```

To check every screen in a phone-sized browser (needs Python with Playwright):

```bash
npm run build && npm run preview &
python3 scripts/check_ui.py           # every screen; prints ALL CHECKS PASSED
python3 scripts/check_onboarding.py   # set up a ward, choose columns, use them typed and by voice, a second nurse joins
python3 scripts/check_voice.py        # a whole spoken conversation with a pretend microphone
```

## Set up a ward

The in-charge does this once.

1. Make a new Google Sheet. Open **Extensions → Apps Script** and paste [apps_script/Code.gs](apps_script/Code.gs) (KARDEX has a **Copy the KARDEX script** button for this). Save.
2. In **Project Settings**, set the time zone to (GMT+03:00) Nairobi.
3. Choose `setup` in the toolbar and press **Run**. It makes the **Patients** and **Shift notes** tabs and prints a secret in the log.
4. **Deploy → New deployment → Web app.** Execute as: *Me*. Who has access: *Anyone*. Copy the link that ends in `/exec`.
5. Open KARDEX and choose **Set up my ward**. Name the ward, choose its kind, pick the columns for the patient card and the shift note, then choose **Our ward's Google Sheet** and paste the link and the secret. KARDEX adds the columns to the sheet and keeps the setup there.

Every other nurse chooses **Join my ward** and pastes the same link and secret. She gets the ward's columns from the sheet. When the in-charge changes the columns later (**Settings → Change columns**), every phone picks up the change the next time it loads.

The link and the secret stay on each phone. They are never in this repo.

### The columns

| | Always there | Suggested, by kind of ward | The ward's own |
|---|---|---|---|
| **Patient card** | Name, age, sex, ward, bed, diagnosis, allergies, status | IP No., safety flags, admission date, next of kin, gestation, operation, lines and tubes, and more | Anything typed or said, like "husband's name" |
| **Shift note** | The three questions | Temperature, pulse, blood pressure, SpO2, blood sugar, fluids in and out, fetal heart, wound, and more | Anything typed or said, like "vitamin K given" |

Each column has a kind of answer: words, a number, yes or no, or one of a list. KARDEX guesses it for a new column ("vitamin K given" is yes or no) and the in-charge can change it. A number column won't take words. The ward's own columns are optional, so a busy nurse can still save a note with just the three answers.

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
| Sheet safety | Text that starts like a formula (`=`, `+`, `-`, `@`) is stored as plain text, and so are column names |
| Columns are only added | Changing the ward's columns adds new ones to the sheet. A column the ward stops using stays, with its data |

## How it's built

| Part | Files |
|---|---|
| The rules: questions, shifts, signing, late entries, corrections, handover order | `src/lib/kardex.ts` (no browser code, tested in Node) |
| Saving: demo storage, the Google Sheet, the offline outbox, the ward setup | `src/lib/store.ts` |
| The ward's columns: suggestions, reading what a nurse typed or said, checking a setup | `src/lib/setup.ts` (tested in Node), `src/components/column-picker.tsx`, `src/screens/onboarding.tsx` |
| Screens | `src/screens/` (React, shadcn/ui and Tailwind, the same stack and look as HatuaCare) |
| Speaking answers | `src/hooks/use-speech.ts` (the phone's own speech recognition, `en-KE` or `sw-KE`) |
| Talk to KARDEX | `src/screens/talk.tsx` (the conversation), `src/lib/voice.ts` (what the words mean, tested), `src/lib/speech-io.ts` (microphone and speaker) |
| Offline and install | `public/sw.js`, `public/manifest.webmanifest` |
| Google Sheet side | `apps_script/Code.gs`. It reads rows and adds rows, nothing else |
| Tests | `tests/` (Node's test runner; `tests/sheet.test.ts` runs the real Code.gs) and `scripts/check_*.py` (browser click-throughs) |
| Releasing | Vercel (`vercel.json`), tests in `.github/workflows/test.yml`, checklist in [docs/deploy.md](docs/deploy.md) |

## Talk to KARDEX

Open **Talk** in the bottom bar and tap the microphone. KARDEX greets the nurse and listens. She can say:

| Say | KARDEX does |
|---|---|
| "Handover" | Reads every admitted patient: why she is here, allergies, precautions, and what the last nurse left for the next one |
| "Who needs a note" | Names the beds with no note this shift |
| "Bed 9" | Reads that patient's card, with the ward's own columns and what was last recorded |
| "What must the next nurse do for bed 4" | Reads only the instruction |
| "Write a note for bed 12" | Asks the three questions, then each of the ward's own note columns ("Temperature, in degrees?"), reads it all back, then waits |
| "Add a patient" | Asks for the card: name, age, sex, bed, diagnosis, allergies, then the ward's own card columns |
| "Save", "change two", "skip", "cancel" | Saves, asks item two again, leaves one of the ward's columns empty, or throws the draft away |
| "Stop" | Ends the conversation |

A note is **never saved until the nurse says "save"** (or taps Save) after hearing it read back. Everything can also be typed or tapped, so it still works in a quiet ward or in a browser that can't listen. Blood pressures and drug doses are read the way nurses say them ("150 over 95", "5 milligrams").

What to know before using it on a ward:
- It needs Chrome (Android or computer). Chrome usually sends the audio to Google to turn it into words, so it needs the internet and nothing that identifies a patient should be said: use bed numbers. Notes are read from the nurse's words, so check the read-back.
- Replies name patients and diagnoses. Use earphones, or switch off **Read answers aloud**.
- Commands are matched by words, not understood. It handles beds by number, beds with a letter (4A), and names that the microphone spells a little wrong. A few Kiswahili words work (*hifadhi*, *ghairi*, *kitanda*), but the spoken replies are English.
- Corrections to an old note are still done from the patient's card.

`npm run check:voice` runs a whole spoken conversation in a browser with a pretend microphone and speaker.

## Privacy

Use the made-up patients until the ward's setup has been checked. Under Kenya's Data Protection Act 2019, health data is sensitive personal data, and keeping real patient records needs the hospital's approval and registration with the Office of the Data Protection Commissioner. Share the ward sheet only with the nurses who need it.

## In HatuaCare

KARDEX is HatuaCare's record of each shift. HatuaCare adds voice notes with OpenJarvis, ward stock, early warning scores and an advisor on top of the same Google Sheet. See the [HatuaCare repo](https://github.com/NaomiKwamboka0/hatuacare).

## License

Apache 2.0. See [LICENSE](LICENSE).
