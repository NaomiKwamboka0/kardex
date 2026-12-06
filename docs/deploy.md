# Releasing KARDEX

KARDEX is a static site on Vercel. GitHub Actions tests and builds every push. Vercel publishes `main` to production and gives every other branch its own preview link.

## One-time setup

1. On Vercel, **Add New → Project**, and import `NaomiKwamboka0/kardex` from GitHub.
2. Keep the settings Vercel reads from `vercel.json` (Vite, `npm run build`, output `dist`). No environment variables are needed.
3. Press **Deploy**. It goes live at `kardex-beta.vercel.app`, and every push to `main` deploys again by itself.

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

In Vercel, open **Deployments**, pick the last good one and choose **Promote to Production** (instant). Or revert the last commit on `main` and push.
Notes are never lost in a rollback: they live in the ward's Google Sheet, and anything not yet sent stays in each phone's outbox.

Roll back if:
- the ward board doesn't load on Android Chrome,
- a note can't be saved, or
- notes stop reaching the sheet while phones are online.
