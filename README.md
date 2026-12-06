# KARDEX

**The nursing kardex in three questions.** Part of [HatuaCare](https://github.com/NaomiKwamboka0/hatuacare).

For every patient, every shift, a nurse answers three questions:

1. **What did you find?**
2. **What did you do, and how did she respond?**
3. **What must the next nurse do?**

KARDEX adds the time, the shift and the nurse's name by itself, so every note is signed and timed. A nurse can speak each answer instead of typing it. Notes go into the ward's Google Sheet, and they are never changed or deleted. A mistake gets a correction note that points to the old one.

**Try it:** open `index.html` through a local server (below) or the GitHub Pages link. It starts with three made-up patients saved on your phone only.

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
| Patients | Everyone admitted, by ward and bed, with **Needs a note** or **Note done** for this shift |
| Patient card | Name, Patient ID, age, sex, ward, bed, diagnosis, allergies (never empty) and safety flags such as fall risk or oxygen |
| Shift note | The three questions, with a **Speak** button on each |
| Notes list | Every note for the patient, newest first. Late entries and corrected notes are marked |

## Quick start

You need [Node.js](https://nodejs.org) 18 or newer, only to run the tests and a local server.

```bash
git clone https://github.com/NaomiKwamboka0/kardex.git
cd kardex
npm test        # 9 tests of the KARDEX rules
npm start       # opens on http://localhost:5173
```

There is no build step. The app is plain HTML, CSS and JavaScript.

## Connect a ward's Google Sheet

1. Make a new Google Sheet. Open **Extensions → Apps Script** and paste [apps_script/Code.gs](apps_script/Code.gs). Save.
2. In **Project Settings**, set the time zone to (GMT+03:00) Nairobi.
3. Choose `setup` in the toolbar and press **Run**. It makes the **Patients** and **Shift notes** tabs and prints a secret in the log.
4. **Deploy → New deployment → Web app.** Execute as: *Me*. Who has access: *Anyone*. Copy the link that ends in `/exec`.
5. On each nurse's phone, open KARDEX → **Settings**, choose **Ward Google Sheet**, and paste the link and the secret.

The link and the secret stay on that phone. They are never in this repo.

## The rules KARDEX keeps

| Rule | How |
|---|---|
| Every note answers all three questions | A note can't be saved with an empty answer |
| Every note is signed and timed | The nurse's name comes from Settings, and the time from the phone when the note is saved |
| Nothing is overwritten | The sheet only gets new rows. A changed card is a new Patients row, and the newest row per Patient ID is the card |
| Mistakes stay visible | **Correct this** writes a new note linked to the old one. The old one is greyed out and marked *Corrected* |
| Late notes are honest | A note for a shift that has ended is marked **Late entry** and keeps the real time it was written |
| Shifts | Morning 07:00–13:59, Afternoon 14:00–20:59, Night 21:00–06:59 (dated by the evening it started) |
| Allergies are never blank | The card won't save without them. **None known** fills in "No known allergies" |
| Sheet safety | Text that starts like a formula (`=`, `+`, `-`, `@`) is stored as plain text |

## Files

| File | What it is |
|---|---|
| `index.html`, `style.css` | The page |
| `app.js` | The screens |
| `kardex.js` | The rules: the three questions, shifts, signing, late entries, corrections. No browser code, so it is tested in Node |
| `store.js` | Saves to the phone (demo) or to the ward sheet |
| `apps_script/Code.gs` | The Google Sheet side. It reads rows and adds rows, nothing else |
| `tests/` | Tests for `kardex.js` |
| `docs/research.md` | The research behind the fields |

## Privacy

Use made-up patients until the ward's setup has been checked. Under Kenya's Data Protection Act 2019, health data is sensitive personal data, and keeping real patient records needs the hospital's approval and registration with the Office of the Data Protection Commissioner. Share the ward sheet only with the nurses who need it.

## In HatuaCare

KARDEX is HatuaCare's record of each shift. HatuaCare adds voice notes with OpenJarvis, ward stock, handover summaries and an advisor on top of the same Google Sheet. See the [HatuaCare repo](https://github.com/NaomiKwamboka0/hatuacare).

## License

Apache 2.0. See [LICENSE](LICENSE).
