/**
 * KARDEX: the ward's Google Sheet is the database, and its Staff tab is who may sign in.
 *
 * Setup, once (5 minutes):
 * 1. Make a new Google Sheet. Extensions → Apps Script. Paste this file. Save.
 * 2. Project Settings → time zone (GMT+03:00) Nairobi.
 * 3. Pick setup in the toolbar and press Run. It makes the Patients, Shift notes and Staff tabs.
 * 4. In the Staff tab, add one row per nurse: Name, Email, PIN (4 to 6 digits), Active = Yes.
 *    The first time a nurse signs in, her PIN is replaced by a scrambled copy, so nobody can read it later.
 *    To give a nurse a new PIN, type the new one over the scrambled one.
 * 5. Deploy → New deployment → Web app. Execute as: Me. Who has access: Anyone. Copy the /exec link.
 * 6. On each phone, open KARDEX → "Connect your ward", paste the link. Nurses then sign in with email and PIN.
 *
 * KARDEX only reads rows and adds rows to Patients and Shift notes. It never changes or deletes one.
 * Every saved row is signed with the name of the nurse who signed in, not a name typed on the phone.
 */
const COLS = {
  'Patients': ['Updated', 'Patient ID', 'Patient name', 'Age', 'Sex', 'Ward', 'Bed', 'IP No.',
    'Diagnosis', 'Allergies', 'Safety flags', 'Status', 'Updated by'],
  'Shift notes': ['Note ID', 'Time', 'Shift date', 'Shift', 'Patient ID', 'Patient name', 'Ward', 'Bed',
    'Found', 'Did and response', 'Next nurse', 'Corrects note', 'Late entry', 'Written by'],
};
const STAFF_COLS = ['Name', 'Email', 'PIN', 'Active'];
const SIGNED_BY = { 'Patients': 'Updated by', 'Shift notes': 'Written by' };
const PASS_HOURS = 14;        // one shift, plus time to send notes written offline
const MAX_TRIES = 5;          // wrong PINs before sign-in pauses
const PAUSE_MINUTES = 15;

function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function key_() { return PropertiesService.getScriptProperties().getProperty('KARDEX_KEY'); }
function hex_(bytes) { return bytes.map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join(''); }
function sign_(s) { return hex_(Utilities.computeHmacSha256Signature(s, key_())); }
function hash_(salt, pin) { return hex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + ':' + pin)); }

function setup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const tabs = Object.assign({}, COLS, { 'Staff': STAFF_COLS });
  Object.keys(tabs).forEach(function (name) {
    const sh = ss.getSheetByName(name) || ss.insertSheet(name);
    if (sh.getLastRow() === 0) {
      sh.appendRow(tabs[name]);
      sh.getRange(1, 1, 1, tabs[name].length).setFontWeight('bold').setBackground('#E8EAF6');
      sh.setFrozenRows(1);
    }
  });
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty('KARDEX_KEY')) props.setProperty('KARDEX_KEY', Utilities.getUuid() + Utilities.getUuid());
  Logger.log('Tabs ready. Add your nurses to the Staff tab, then deploy as a web app.');
}

/** Opening the link in a browser just says it is a KARDEX ward. KARDEX uses this to check the link. */
function doGet() {
  return json_({ ok: true, kardex: 2, ward: SpreadsheetApp.getActiveSpreadsheet().getName() });
}

function doPost(e) {
  if (!e || !e.postData) return json_({ ok: false, error: 'Open the web app link instead of pressing Run.' });
  let b;
  try { b = JSON.parse(e.postData.contents); } catch (err) { return json_({ ok: false, error: 'Bad request.' }); }
  if (b.action === 'signin') return json_(signIn_(String(b.email || ''), String(b.pin || '')));
  const who = check_(String(b.pass || ''));
  if (!who) return json_({ ok: false, signin: true, error: 'Please sign in again.' });
  if (!COLS[b.tab]) return json_({ ok: false, error: 'Unknown tab.' });
  if (b.action === 'read') return json_({ ok: true, rows: read_(b.tab) });
  if (b.action === 'add' && b.row) return json_(add_(b.tab, b.row, who));
  return json_({ ok: false, error: 'Unknown request.' });
}

/** Email and PIN against the Staff tab. Returns a signed pass for this shift. */
function signIn_(email, pin) {
  email = email.trim().toLowerCase();
  if (!email || !/^\d{4,6}$/.test(pin)) return { ok: false, error: 'Type your email and your 4 to 6 digit PIN.' };
  const cache = CacheService.getScriptCache();
  const tries = Number(cache.get('tries:' + email) || 0);
  if (tries >= MAX_TRIES) return { ok: false, error: 'Too many wrong PINs. Wait ' + PAUSE_MINUTES + ' minutes, or ask your in-charge.' };

  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Staff');
  if (!sh || sh.getLastRow() < 2) return { ok: false, error: 'No staff on this ward yet. Ask your in-charge to add you to the Staff tab.' };
  const v = sh.getRange(1, 1, sh.getLastRow(), sh.getLastColumn()).getValues();
  const col = function (name) { return v[0].indexOf(name); };
  const iName = col('Name'), iEmail = col('Email'), iPin = col('PIN'), iActive = col('Active');
  for (let r = 1; r < v.length; r++) {
    if (String(v[r][iEmail]).trim().toLowerCase() !== email) continue;
    if (iActive >= 0 && !/^(yes|y|true|1)$/i.test(String(v[r][iActive]).trim())) {
      return { ok: false, error: 'Your account is switched off. Ask your in-charge.' };
    }
    let stored = String(v[r][iPin]).trim();
    if (!/^h:/.test(stored)) {          // a PIN the in-charge just typed: scramble it now
      if (!/^\d{4,6}$/.test(stored)) return { ok: false, error: 'Your PIN in the Staff tab must be 4 to 6 digits. Ask your in-charge.' };
      const salt = Utilities.getUuid().slice(0, 8);
      const plain = stored;
      stored = 'h:' + salt + ':' + hash_(salt, plain);
      sh.getRange(r + 1, iPin + 1).setValue(stored);
    }
    const parts = stored.split(':');
    if (hash_(parts[1], pin) !== parts[2]) break;
    cache.remove('tries:' + email);
    const name = String(v[r][iName]).trim() || email;
    const body = Utilities.base64EncodeWebSafe(JSON.stringify({ n: name, e: email, x: Date.now() + PASS_HOURS * 3600e3 }));
    return { ok: true, name: name, email: email, pass: body + '.' + sign_(body), hours: PASS_HOURS };
  }
  cache.put('tries:' + email, String(tries + 1), PAUSE_MINUTES * 60);
  return { ok: false, error: 'That email and PIN don\'t match. ' + (MAX_TRIES - tries - 1) + ' tries left.' };
}

/** The nurse a pass belongs to, or null if it is forged or expired. */
function check_(pass) {
  const dot = pass.lastIndexOf('.');
  if (dot < 1) return null;
  const body = pass.slice(0, dot);
  if (sign_(body) !== pass.slice(dot + 1)) return null;
  try {
    const p = JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(body)).getDataAsString());
    return p.x > Date.now() ? p : null;
  } catch (err) { return null; }
}

function read_(tab) {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(tab);
  if (!sh || sh.getLastRow() < 2) return [];
  const v = sh.getRange(1, 1, sh.getLastRow(), sh.getLastColumn()).getDisplayValues();
  const head = v[0];
  return v.slice(1).filter(function (r) { return r.some(function (x) { return x !== ''; }); })
    .map(function (r) { const o = {}; head.forEach(function (h, j) { o[h] = r[j]; }); return o; });
}

function add_(tab, row, who) {
  row[SIGNED_BY[tab]] = who.n;          // signed by whoever signed in, whatever the phone sent
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(tab);
    const head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
    // the same note sent twice (a retry after a dropped network) is only kept once
    const idCol = tab === 'Shift notes' ? 'Note ID' : null;
    if (idCol && row[idCol] && sh.getLastRow() > 1) {
      const c = head.indexOf(idCol) + 1;
      const ids = sh.getRange(2, c, sh.getLastRow() - 1, 1).getValues().map(function (x) { return String(x[0]); });
      if (ids.indexOf(String(row[idCol])) >= 0) return { ok: true, duplicate: true };
    }
    // columns are matched by name; text that starts like a formula is stored as text
    sh.appendRow(head.map(function (h) {
      const s = String(row[h] == null ? '' : row[h]).slice(0, 2000);
      return /^[=+\-@]/.test(s) ? "'" + s : s;
    }));
  } finally { lock.releaseLock(); }
  return { ok: true };
}
