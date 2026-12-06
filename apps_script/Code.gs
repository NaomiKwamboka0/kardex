/**
 * KARDEX: the ward's Google Sheet is the database.
 *
 * Setup, once (5 minutes):
 * 1. Make a new Google Sheet. Extensions → Apps Script. Paste this file. Save.
 * 2. Project Settings → time zone (GMT+03:00) Nairobi.
 * 3. Pick setup in the toolbar and press Run. It makes the Patients and Shift notes tabs
 *    and a secret. Copy the secret from the log.
 * 4. Deploy → New deployment → Web app. Execute as: Me. Who has access: Anyone. Copy the /exec link.
 * 5. On each nurse's phone, open KARDEX → Settings, choose "Ward sheet", paste the link and the secret.
 *
 * KARDEX only reads rows and adds rows. It never changes or deletes one.
 */
const COLS = {
  'Patients': ['Updated', 'Patient ID', 'Patient name', 'Age', 'Sex', 'Ward', 'Bed', 'IP No.',
    'Diagnosis', 'Allergies', 'Safety flags', 'Status', 'Updated by'],
  'Shift notes': ['Note ID', 'Time', 'Shift date', 'Shift', 'Patient ID', 'Patient name', 'Ward', 'Bed',
    'Found', 'Did and response', 'Next nurse', 'Corrects note', 'Late entry', 'Written by'],
};

function secretOk_(s) {
  const secret = PropertiesService.getScriptProperties().getProperty('KARDEX_SECRET');
  return secret && s === secret;
}
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

function setup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(COLS).forEach(function (name) {
    const sh = ss.getSheetByName(name) || ss.insertSheet(name);
    if (sh.getLastRow() === 0) {
      sh.appendRow(COLS[name]);
      sh.getRange(1, 1, 1, COLS[name].length).setFontWeight('bold').setBackground('#E0F2F1');
      sh.setFrozenRows(1);
    }
  });
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty('KARDEX_SECRET')) props.setProperty('KARDEX_SECRET', Utilities.getUuid());
  Logger.log('Tabs ready. Your secret: ' + props.getProperty('KARDEX_SECRET'));
}

function doGet(e) {
  if (!e || !e.parameter) return json_({ ok: false, error: 'Open the web app link instead of pressing Run.' });
  const p = e.parameter;
  if (!secretOk_(p.secret)) return json_({ ok: false, error: 'Wrong secret. Check Settings.' });
  if (!COLS[p.tab]) return json_({ ok: false, error: 'Unknown tab.' });
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(p.tab);
  if (!sh || sh.getLastRow() < 2) return json_({ ok: true, rows: [] });
  const v = sh.getRange(1, 1, sh.getLastRow(), sh.getLastColumn()).getDisplayValues();
  const head = v[0];
  const rows = v.slice(1).filter(function (r) { return r.some(function (x) { return x !== ''; }); })
    .map(function (r) { const o = {}; head.forEach(function (h, j) { o[h] = r[j]; }); return o; });
  return json_({ ok: true, rows: rows });
}

function doPost(e) {
  if (!e || !e.postData) return json_({ ok: false, error: 'Open the web app link instead of pressing Run.' });
  let b;
  try { b = JSON.parse(e.postData.contents); } catch (err) { return json_({ ok: false, error: 'Bad request.' }); }
  if (!secretOk_(b.secret)) return json_({ ok: false, error: 'Wrong secret. Check Settings.' });
  if (!COLS[b.tab] || !b.row) return json_({ ok: false, error: 'Unknown tab.' });
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(b.tab);
    const head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
    // columns are matched by name; text that starts like a formula is stored as text
    sh.appendRow(head.map(function (h) {
      const s = String(b.row[h] == null ? '' : b.row[h]).slice(0, 2000);
      return /^[=+\-@]/.test(s) ? "'" + s : s;
    }));
  } finally { lock.releaseLock(); }
  return json_({ ok: true });
}
