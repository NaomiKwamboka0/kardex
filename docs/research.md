# Build HatuaCare around the Kenyan shift note

In Kenya, a nursing "kardex" (also spelled "cardex") is mainly the sheet where nurses write their running notes, shift by shift. It is not the US-style one-page summary card. Kenyan auditors check each kardex entry for six things: patient details on every sheet, an assessment, interventions, the patient's response, instructions for the next shift, and the nurse's name and signature. Most entries fail that check. In three county referral hospitals **only 22% of files were well documented**, and **only 11.4% carried the nurse's name and signature** ([Mukuna et al. 2025](https://researchonline.ljmu.ac.uk/id/eprint/27391/1/Enhancing%20Quality%20of%20Documentation%20of%20Nursing%20Care%20in%20Selected%20County%20Referral%20Hospitals%20in%20Kenya.pdf)). The classic Kardex from textbooks and US hospitals is something else: a summary of who the patient is, the safety flags (allergies, resuscitation status, isolation) and the current orders (diet, activity, treatments, tests). Nurses used it to run the verbal handover. Neither kind is the full legal record. HatuaCare should combine the two. A short patient sheet holds the stable summary, and a per-shift note sheet is built around the six things Kenyan auditors look for. The app can fill in the ID, time and nurse name by itself, which are the fields nurses most often leave blank. Because health data is "sensitive" under Kenyan law, a Google Sheets back-end needs real privacy controls before it holds any real patient's details. Until then, use made-up patients only.

## The classic Kardex is a one-page summary, not a legal record

No standard Kardex form exists anywhere. Each hospital prints its own. Still, the sources agree on a common core. An open nursing textbook from Toronto Metropolitan University lists the **patient's name, hospital ID number and date of birth, the doctor, age, diagnoses, allergies, resuscitation status, safety precautions, emergency contact, medications, therapy orders (turning, walking, mobility aids, diet, dressing changes), tests and procedures, and hygiene needs**. It also says the card must be updated every shift ([TMU Pressbooks](https://pressbooks.library.torontomu.ca/documentation/chapter/documentation-components/)). A US hospital's multidisciplinary version adds skin and wound care, isolation, patient and family teaching needs, and protection items such as special mattresses ([Relias Media](https://www.reliasmedia.com/articles/49380-nursing-kardex-form-used-by-all-disciplines)). The modern US replacement is the printed "shift report sheet". UCLA's version carries the same core plus a fall-risk score, restraints, lines and drains, intake and output, a body-systems check, and an expected discharge date ([UCLA Health](https://uclahealth.org/sites/default/files/documents/3f/nur-sp-shiftreportsheet-1.pdf?f=79f091d9)).

These fields fall into six groups:

| Group | Typical fields | How often it changes |
|---|---|---|
| Who the patient is | Name, ID, age/date of birth, sex, ward/bed, admission date, doctor | Fixed for the stay |
| Clinical summary | Diagnosis, allergies, resuscitation status | Mostly fixed |
| Orders | Diet, activity, monitoring frequency, IV fluids, treatments, tests | Changes often |
| Safety | Isolation, fall/pressure/seizure risk, restraints | Changes sometimes |
| Daily care | Hygiene, elimination, self-care level | Changes sometimes |
| Care plan | Nursing problems, goals, interventions, teaching, discharge plan | Changes often |

The name "Kardex" comes from a card-filing brand. **American Kardex was founded in 1915** and later became part of Remington Rand ([Wikipedia](https://en.wikipedia.org/wiki/Kardex_Group)). Nurses wrote on it in pencil because orders kept changing. That is also why it **"is not a legal document when written in pencil"**, and anything important had to go into the permanent record too ([TMU Pressbooks](https://pressbooks.library.torontomu.ca/documentation/chapter/documentation-components/)). Hospitals often threw the card away at discharge ([Mount-Campbell et al. 2020](https://frontiersin.org/article/10.3389/fdgth.2020.00012/full)). The medication chart (MAR), the vital-signs charts and the nursing notes were the legal records. The Kardex only summarised them and pointed to them.

## Handover ran on the Kardex, and its main weakness was staying current

The Kardex was the main tool for the verbal shift report. The outgoing nurse went through each card, and the incoming nurse wrote notes on it ([Mount-Campbell et al. 2020](https://frontiersin.org/article/10.3389/fdgth.2020.00012/full)). Structured scripts such as **SBAR (Situation, Background, Assessment, Recommendation)** give that conversation a fixed order so items are not missed ([EasyNotecards](https://easynotecards.com/print_list/75393)). I-PASS is a similar script with five parts: illness severity (stable, "watcher" or unstable), a patient summary, an action list with owners and times, if/then contingency plans, and a read-back by the receiving nurse ([AHRQ](https://www.ahrq.gov/teamstepps-program/curriculum/communication/tools/ipass.html)). The Kardex already holds most of the patient summary. The severity rating, the to-do list and the "if this happens, do that" plan are the parts a digital tool should add.

The evidence for structured handover is strong. In a nine-hospital study of 10,740 admissions, I-PASS **cut medical errors by 23% and preventable adverse events by 30%**, and handover took no longer ([Starmer et al., NEJM 2014](https://pubmed.ncbi.nlm.nih.gov/25372088/)). That study covered resident doctors, and the result came from the script plus training, not from software. A form on its own will not produce those numbers.

In interviews, nurses said what they liked about the paper Kardex: one place to see a patient's status at a glance, a shared to-do list across shifts, and support for the verbal report. **13 of 18 nurses** thought it was easier than the electronic record that replaced it. The main complaint was that it was "only as good as it was updated", and medication information on it was often missing ([Mount-Campbell et al. 2020](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC8521873/)). That is the real design problem. A digital Kardex has to show clearly how recent each entry is and who wrote it.

## In Kenya, the kardex is the shift note, and audits show the gaps

Recent Kenyan research uses "nursing kardex" for the paper sheet of running nursing notes. A 2025 audit of 158 files in Isiolo, Nyeri and Nyandarua county referral hospitals scored each kardex against 11 items. The results show how far practice falls short:

| What auditors checked | Share of files that met it |
|---|---|
| Patient details on every kardex sheet | 44.3% |
| Detailed initial assessment | 12.7% |
| Focused assessment each shift | 17.7% |
| Interventions matching the problems found | 22.8% |
| Patient's response to interventions | 25.2% |
| Next-shift instructions | 21.7% |
| Entries specific / objective / complete / timely | 9.6% / 12.7% / 20.3% / 31.0% |
| Nurse's name and signature | 11.4% |

Source: [Mukuna et al. 2025](https://researchonline.ljmu.ac.uk/id/eprint/27391/1/Enhancing%20Quality%20of%20Documentation%20of%20Nursing%20Care%20in%20Selected%20County%20Referral%20Hospitals%20in%20Kenya.pdf).

Quality can improve fast. After a training module and five days of mentorship at Nyeri, **good documentation rose to 81.2%** and **signatures rose to 93.5%** ([Mukuna et al. 2025](https://researchonline.ljmu.ac.uk/id/eprint/27391/1/Enhancing%20Quality%20of%20Documentation%20of%20Nursing%20Care%20in%20Selected%20County%20Referral%20Hospitals%20in%20Kenya.pdf)). Neighbouring countries have the same problem. In Ethiopia, about half of nurses document well, and having documentation forms available roughly triples the odds of good practice ([Hardido et al. 2023](https://pmc.ncbi.nlm.nih.gov/articles/PMC10643037/)). In two Ghanaian hospitals, **46% of care went unrecorded and 57% of entries were unsigned** ([Asamani et al. 2014](https://ugspace.ug.edu.gh/items/17377c5b-8b9a-4ca8-bde2-c4d2cac1c5be)).

The kardex is one of several separate ward forms. In 20 Kenyan newborn units, researchers counted up to **seven forms**: fluid, feed, weight and temperature/vitals charts, a treatment sheet, doctor's notes, and a nursing cardex that "may include vitals and notes". Fields differed from hospital to hospital, and nurses copied prescriptions by hand up to three times ([Muinga et al. 2021](https://pure.itg.be/ws/portalfiles/portal/13223617/2021bhsr1010.pdf)). Their redesign merged everything into one chart, with patient details at the top and fixed-option fields to cut writing.

The Nursing Council of Kenya (NCK) sets the documentation rules. Its 2025 policy brief says records must be **"accurate, timely, clear, and objective"** and written **"contemporaneously"** (at the time of care) using standard terms. It flags vague words like "appears" and "seems", and it warns that delayed entries **"may be viewed as falsification"**. The same brief also cautions that electronic records can be "complex and unintuitive" and demand too much data entry ([NCK Policy Brief 001/2025](https://nckenya.com/wp-content/uploads/2025/10/DOCUMENTATION-OF-CARE-IN-NURSING-AND-MIDWIFERY-001.2025.pdf)). An earlier brief says documentation gaps "have surrounded every professional-conduct inquiry" the Council has handled ([NCK Policy Brief 002/2024](https://nckenya.com/wp-content/uploads/2025/03/Policy-brief-NURSING-AND-MIDWIFERY-CARE-DOCUMENTATION-GAPS-AND-REMEDIES-stds-003.pdf)). The detailed field lists are probably in the NCK *Documentation of Care Handbook* (2024). The research team could not get its full text, so it is worth asking NCK for a copy. No national Ministry of Health kardex template was found, and nothing was found on the forms used at KNH, Aga Khan or Nairobi Hospital.

## Electronic Kardex tools fill most fields automatically, which HatuaCare cannot

Big hospital systems rebuild the Kardex as a dashboard that fills itself in. Cerner's CareCompass shows each patient's room and bed, isolation, risk flags (falls, skin, seizure, restraints, aspiration), age, sex, resuscitation status, allergies, diet, admission diagnosis, length of stay, doctor, weight, and counts of due and overdue tasks. When no allergies have been entered it shows a red **"No Allergies Recorded"**, so a blank field is never mistaken for "no allergies" ([MU Health Care](https://ced.muhealth.org/sites/ced/files/PDFs/CareCompass-07.31.17.pdf)). In Stanford's Epic handover template, medications, allergies, vitals, labs and resuscitation status come in automatically. The clinician types only four things: the severity rating, a summary, a to-do list and an if/then plan. Completeness rose sharply, with **vitals going from 18.4% to 100%** and **severity from 1.0% to 98.8%** ([Tisdale et al. 2018](https://pmc.ncbi.nlm.nih.gov/articles/PMC6045731)).

Those systems update themselves because they are linked to doctors' orders. HatuaCare has no order entry, so it cannot do this. Instead, it should carry stable fields forward from the patient sheet and stamp every entry with the time and the nurse's name. Kenya's own open-source systems don't fill this gap either. TaifaCare (KenyaEMR) handles admission, ward and bed assignment, and finds patients by name, OpenMRS ID or **Unique Patient Number**. Its admission guide doesn't describe nursing notes or a handover view ([KenyaHMIS SOP 2025](https://kenyahmis.org/wp-content/uploads/2025/09/SOP_Inpatient-Admission_Final_Aug-2025.pdf)). In April 2026 KNH began moving to its own in-house system, Afya Apex, but the announcement doesn't say whether nursing notes are covered ([The Star](https://www.the-star.co.ke/news/2026-05-03-knh-rolls-out-full-digital-system)).

Field experience from Ghana is a warning for any simple mobile tool. Uploads failed without anyone noticing, so phone data and paper records drifted apart by up to two weeks. Duplicate IDs caused problems, typing on small phones was slow, and staff turnover meant constant retraining. The fixes were offline saving with a visible "saved" confirmation, as few required fields as possible, and pick-lists and checkboxes instead of typing ([Rothstein et al. 2016](https://pmc.ncbi.nlm.nih.gov/articles/PMC5192299)). No study was found of a spreadsheet-backed Kardex or of voice-input handover in Africa. HatuaCare's design is new ground, not a copy of something tested.

## Recommended minimal field list for HatuaCare

The list below has two sheets in Google Sheets: a **Patients** sheet with one row per patient, and a **Shift Notes** sheet with one row per patient per shift, linked by Patient ID. "Auto" means the app fills it in, so the nurse never types it. The per-shift fields follow the Kenyan audit items, so a completed note passes the checks Kenyan nurses fail most often. The structure is my synthesis from the sources above. No source sets out this exact list.

### Patients sheet (one row per patient)

| Field | Required? | Notes |
|---|---|---|
| Patient ID | Required (auto) | Unique HatuaCare ID, never reused. Use it to link every note. |
| Hospital number / Unique Patient Number | Optional, strongly advised | The inpatient number or TaifaCare UPN. Makes later linking easier and avoids duplicates. |
| Full name | Required | The nurse needs it at the bedside to confirm identity. |
| Age (or date of birth) | Required | Age in years, or months for babies. |
| Sex | Required | Pick-list. |
| Ward | Required | Pick-list. |
| Bed number | Optional | |
| Admission date | Required | Date picker. |
| Diagnosis / reason for admission | Required | Short text. |
| Allergies | Required | Must be either a list or an explicit "No known allergies". Never left blank. |
| Doctor or team | Optional | |
| Safety flags | Optional | Checkboxes: fall risk, pressure sore risk, isolation, seizure, other. |
| Diet | Optional | Pick-list: normal, NPO (nil by mouth), soft, diabetic, other. |
| Activity / mobility | Optional | Pick-list: bed rest, assisted, independent. |
| Resuscitation status | Optional | Include only if the hospital records it. |
| Next of kin phone | Optional | Sensitive. Collect only if the ward needs it. |
| Status | Required | Admitted / transferred / discharged / died, with the date. |
| Last updated at, by | Required (auto) | Shows how recent the summary is. |

### Shift Notes sheet (one row per patient per shift)

| Field | Required? | Notes |
|---|---|---|
| Note ID | Required (auto) | |
| Patient ID | Required | Picked from the patient list, never typed. Name and ID are shown on every note screen. |
| Date and shift | Required | Shift pick-list: day / night (or the ward's own shifts). |
| Time saved | Required (auto) | Real save time. Flag entries saved long after the shift ended as "late entry". |
| Nurse name (and NCK number) | Required (auto) | Taken from the signed-in account. This replaces the signature. |
| Assessment this shift | Required | What the nurse saw and measured. Prompt for objective words. |
| Vital signs | Optional | Separate number fields: temperature (°C), pulse, respiration, BP, SpO2, pain score. |
| Care given (interventions) | Required | |
| Patient's response | Required | |
| Plan / next-shift instructions | Required | The handover to-do list. |
| Condition | Optional, advised | Stable / watch closely / unstable. |
| If-then instructions | Optional | e.g. "If temp above 38.5, inform doctor." |
| Voice note | Optional | Link to the audio file in a restricted folder. |
| Transcript | Optional | Text from the voice note. The nurse must check and confirm it before saving. |
| Handover received by | Optional | Incoming nurse taps to confirm they read the note. |
| Saved / sync status | Required (auto) | A visible "Saved to sheet at 14:02", so a failed save is never silent. |
| Correction of note | Optional | Corrections are added as a new linked entry. Old notes are never overwritten or deleted. |

A few design rules go with the list. Show the patient's summary and the last shift's plan at the top of every new note, so the nurse only records what changed. Use pick-lists wherever possible. Keep the four core free-text fields (assessment, care given, response, plan), because those are the items auditors check. Let a voice note fill those fields only after the nurse reads and confirms the text. Keep notes append-only. NCK treats late or altered entries as a serious matter, so the sheet should keep every version.

### Key privacy cautions

Under Kenya's Data Protection Act 2019, health data is **sensitive personal data**. Anyone running HatuaCare with real patients must **register with the Office of the Data Protection Commissioner (ODPC)**. The Digital Health Act 2023 adds **notification to the Digital Health Agency within 7 days**, **keeping health records for at least 20 years**, and **reporting breaches within 48 hours to the Agency and 72 hours to the ODPC**. Processor contracts must be in writing, and cross-border data transfers face limits that the law states unclearly ([Clyde & Co, Mar 2026](https://www.clydeco.com/en/insights/2026/03/health-data-protection-in-kenya-strategic-complian)). Google Sheets is usually stored outside Kenya, so hosting needs a legal check before any real data goes in. Google includes Sheets in its US health-data agreement only for paid Workspace accounts that are set up correctly. Its documentation does not cover free Gmail accounts ([Google Cloud](https://docs.cloud.google.com/docs/security/compliance/hipaa)).

In practice:

- Use only made-up patients for demos and the hackathon.
- Use an organisation Workspace account, not personal Gmail.
- Share the sheet and the voice-note folder with named accounts only, never "anyone with the link".
- Turn on 2-step verification and a screen lock on every phone.
- Keep patient names out of file names, voice-note titles and URLs. Use the Patient ID instead.
- Don't send audio to a third-party transcription service unless there is a written data agreement.
- Leave out sensitive social comments. Nurses once kept these on the throwaway paper Kardex, but a sheet keeps everything permanently ([Mount-Campbell et al. 2020](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC8521873/)).
- Rely on Sheets version history as the record of who changed what, and write down a breach plan before going live.

## Conclusion

The main lesson is that HatuaCare doesn't need to copy the American summary card. The Kenyan kardex is already a shift note, and Kenyan auditors have defined what a good one looks like. A tool that makes assessment, care given, response and plan the four required boxes, and fills in identity, time and signature by itself, targets the exact failures behind the 22% baseline. That is a stronger pitch than "a digital Kardex". The training result from Nyeri shows that nurses can document well when the expectations are clear, and a form with prompts makes those expectations clear on every shift.

Two things are still unknown. First, the NCK Handbook's exact field requirements: one request to the Council could confirm or adjust the list above. Second, whether voice notes speed up documentation in Kenyan wards: no study has tested it, so HatuaCare could produce that evidence itself. Taifa Care and KNH's Afya Apex don't show a nursing handover view either, so a small, well-designed shift-note tool fills a real gap rather than repeating existing work. The tradeoff is that the privacy and hosting questions have to be settled before any real patient's name goes into a spreadsheet.
