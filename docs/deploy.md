# Releasing KARDEX

KARDEX is a static site. GitHub Actions tests and builds every push, and publishes `main` to GitHub Pages.

## One-time setup

1. On GitHub, open the repo's **Settings → Pages**.
2. Under **Build and deployment → Source**, choose **GitHub Actions**.
3. Push to `main`. The site appears at `https://naomikwamboka0.github.io/kardex/`.

## Before each release

- [ ] `npm test` passes (rules and offline outbox)
- [ ] `npm run build` passes (type-check and build)
- [ ] `npm run preview`, then `python3 scripts/check_ui.py` prints **ALL CHECKS PASSED**
- [ ] If `apps_script/Code.gs` changed, paste it into each ward's Apps Script and deploy a **new version** of the same web app, so the `/exec` link stays the same
- [ ] If the columns changed, the old tabs still work: Apps Script matches columns by name, and empty new columns are fine
- [ ] Bump `CACHE` in `public/sw.js` if `index.html`, the icons or the manifest changed, so phones fetch the new copy

## After release

- [ ] Open the Pages link on a phone. The ward board loads with the example patients
- [ ] Write a note on an example patient and see it on the patient card and in Handover
- [ ] On a ward phone in sheet mode, check that **Saved to sheet** shows in the top bar

## Roll back

Revert the last commit on `main` and push. Pages republishes the previous build in about a minute.
Notes are never lost in a rollback: they live in the ward's Google Sheet, and anything not yet sent stays in each phone's outbox.

Roll back if:
- the ward board doesn't load on Android Chrome,
- a note can't be saved, or
- notes stop reaching the sheet while phones are online.
