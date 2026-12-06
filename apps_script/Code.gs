/**
 * KARDEX: the ward's Google Sheet is the database.
 *
 * Setup, once (5 minutes):
 * 1. Make a new Google Sheet. Extensions → Apps Script. Paste this file. Save.
 * 2. Project Settings → time zone (GMT+03:00) Nairobi.
 * 3. Pick setup in the toolbar and press Run. It makes the Patients and Shift notes tabs
 *    and a secret. Copy the secret from the log.
 * 4. Deploy → New deployment → Web app. Execute as: Me. Who has access: Anyone. Copy the /exec link.
 * 5. In KARDEX, the in-charge chooses "Set up my ward", picks the ward's columns and pastes the link and the secret.
 *    KARDEX adds the chosen columns to the tabs and keeps the setup here. Every other nurse chooses
 *    "Join my ward" and pastes the same link and secret: she gets the same columns.
 *
 * KARDEX only reads rows and adds rows. It never changes or deletes one. Columns are only ever added:
 * a column the ward stops using stays in the sheet with its data.
 */
// the columns every ward has; each ward's own columns are added after these
const COLS = {
  'Patients': ['Updated', 'Patient ID', 'Patient name', 'Age', 'Sex', 'Ward', 'Bed',
    'Diagnosis', 'Allergies', 'Status', 'Updated by'],
  'Shift notes': ['Note ID', 'Time', 'Shift date', 'Shift', 'Patient ID', 'Patient name', 'Ward', 'Bed',
    'Found', 'Did and response', 'Next nurse', 'Corrects note', 'Late entry', 'Written by'],
};

// a column name is plain text: no formulas, no tags, not too long
function colName_(c) {
  const s = String(c == null ? '' : c).replace(/[<>]/g, '').trim().slice(0, 60);
  return /^[=+\-@]/.test(s) ? '' : s;
}

// add any of `cols` the tab doesn't have yet, at the end. Never removes or moves a column.
function addColumns_(sh, cols) {
  const head = sh.getLastColumn() ? sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String) : [];
  const missing = [];
  cols.map(colName_).forEach(function (c) { if (c && head.indexOf(c) < 0 && missing.indexOf(c) < 0) missing.push(c); });
  if (missing.length) {
    sh.getRange(1, head.length + 1, 1, missing.length).setValues([missing]).setFontWeight('bold').setBackground('#E0F2F1');
  }
  return head.concat(missing);
}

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
  if (p.what === 'setup') {
    const kept = PropertiesService.getScriptProperties().getProperty('KARDEX_SETUP');
    return json_({ ok: true, setup: kept ? JSON.parse(kept) : null });
  }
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
  if (b.action === 'setup') return saveSetup_(b);
  if (!COLS[b.tab] || !b.row) return json_({ ok: false, error: 'Unknown tab.' });
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(b.tab);
    // a row may carry a column the sheet doesn't have yet (a phone with a newer setup): add it, so nothing is dropped
    const head = addColumns_(sh, Object.keys(b.row));
    // columns are matched by name; text that starts like a formula is stored as text
    sh.appendRow(head.map(function (h) {
      const s = String(b.row[h] == null ? '' : b.row[h]).slice(0, 2000);
      return /^[=+\-@]/.test(s) ? "'" + s : s;
    }));
  } finally { lock.releaseLock(); }
  return json_({ ok: true });
}

// keep the ward setup (its name, kind and columns) and add its columns to the tabs
function saveSetup_(b) {
  const text = JSON.stringify(b.setup || null);
  if (!b.setup || typeof b.setup !== 'object' || text.length > 8000) return json_({ ok: false, error: 'That setup is too big or empty.' });
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    Object.keys(COLS).forEach(function (name) {
      const sh = ss.getSheetByName(name) || ss.insertSheet(name);
      if (sh.getLastRow() === 0) { sh.appendRow(COLS[name]); sh.getRange(1, 1, 1, COLS[name].length).setFontWeight('bold').setBackground('#E0F2F1'); sh.setFrozenRows(1); }
      const cols = (b.cols && Array.isArray(b.cols[name])) ? b.cols[name] : [];
      addColumns_(sh, cols.slice(0, 80));
    });
    PropertiesService.getScriptProperties().setProperty('KARDEX_SETUP', text);
  } finally { lock.releaseLock(); }
  return json_({ ok: true });
}
