/**
 * Bedspace Manager – Google Sheet → Firebase payment sync
 * -------------------------------------------------------
 * Paste this into the sheet: Extensions → Apps Script → Code.gs.
 * Every 5 minutes it sends the rows of the "Payments" tab to your Firebase
 * database, where the Bedspace website matches each one to a tenant.
 *
 * Runs as YOUR Google account, which must be the owner (or an Editor) of the
 * Firebase project. The sheet stays private; nothing is published.
 */

// 1) Your Firebase project ID (Firebase → ⚙️ Project settings → "Project ID").
const FIREBASE_PROJECT_ID = 'PASTE_PROJECT_ID';

// 2) Name of the tab that holds payments. Run "Bedspace → Set up Payments sheet" to create it.
const SHEET_NAME = 'Payments';

const HEADERS = ['Date', 'Bed', 'Tenant name', 'Amount', 'Method', 'Reference', 'Notes', 'Sync ID (auto)', 'Last synced (auto)'];
const METHODS = ['Cash', 'GCash', 'Maya', 'Bank transfer', 'Check', 'Other'];

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Bedspace')
    .addItem('Sync payments now', 'syncNow')
    .addItem('Set up Payments sheet', 'setupSheet')
    .addItem('Turn on automatic sync (every 5 minutes)', 'installTrigger')
    .addItem('Turn off automatic sync', 'removeTrigger')
    .addToUi();
}

/** Creates (or tidies) the Payments tab with headers and helpers. */
function setupSheet() {
  const ss = SpreadsheetApp.getActive();
  const sh = ss.getSheetByName(SHEET_NAME) || ss.insertSheet(SHEET_NAME);
  sh.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]).setFontWeight('bold').setBackground('#e2e9fa');
  sh.setFrozenRows(1);
  sh.getRange('A2:A').setNumberFormat('yyyy-mm-dd');
  sh.getRange('D2:D').setNumberFormat('#,##0.00');
  sh.getRange('E2:E').setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(METHODS, true).setAllowInvalid(true).build());
  sh.getRange('H:I').setFontColor('#8a96a6');
  sh.getRange('H1').setNote('Filled in by the sync. Don’t edit or copy this column.');
  sh.autoResizeColumns(1, HEADERS.length);
  ss.toast('Payments sheet is ready. Type one payment per row.', 'Bedspace');
}

function installTrigger() {
  removeTrigger(true);
  ScriptApp.newTrigger('syncPayments').timeBased().everyMinutes(5).create();
  syncNow();
  SpreadsheetApp.getActive().toast('Automatic sync is on: every 5 minutes.', 'Bedspace');
}

function removeTrigger(silent) {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'syncPayments').forEach(t => ScriptApp.deleteTrigger(t));
  if (silent !== true) SpreadsheetApp.getActive().toast('Automatic sync is off.', 'Bedspace');
}

function syncNow() {
  const n = syncPayments();
  SpreadsheetApp.getActive().toast(n + ' payments synced to Bedspace.', 'Bedspace');
}

/** Sends every complete row to Firebase and removes payments deleted from the sheet. */
function syncPayments() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return 0;
  try {
    if (!FIREBASE_PROJECT_ID || /PASTE/.test(FIREBASE_PROJECT_ID)) throw new Error('Put your Firebase project ID at the top of the script (FIREBASE_PROJECT_ID).');
    const ss = SpreadsheetApp.getActive();
    const sh = ss.getSheetByName(SHEET_NAME);
    if (!sh) throw new Error('No tab named "' + SHEET_NAME + '". Use Bedspace → Set up Payments sheet.');
    const tz = ss.getSpreadsheetTimeZone();
    const last = sh.getLastRow();
    const rows = last > 1 ? sh.getRange(2, 1, last - 1, HEADERS.length).getValues() : [];
    const base = 'projects/' + FIREBASE_PROJECT_ID + '/databases/(default)/documents';
    const stamp = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd HH:mm');
    const writes = [], keep = {}, back = [];
    let skipped = 0;

    rows.forEach((r, i) => {
      let [date, bed, name, amount, method, ref, notes, id] = r;
      const amt = typeof amount === 'number' ? amount : parseFloat(String(amount).replace(/[^0-9.\-]/g, ''));
      const blank = !date && amount === '' && !name && !bed;
      if (blank) { back.push(['', '']); return; }
      if (!date || !isFinite(amt) || (!bed && !name)) { skipped++; back.push([id || '', 'Incomplete: needs date, amount and tenant name or bed']); return; }
      id = String(id || '').replace(/[^A-Za-z0-9_-]/g, '');
      if (!id || keep[id]) id = Utilities.getUuid().replace(/-/g, '').slice(0, 20); // new row, or a copied ID
      keep[id] = true;
      const d = date instanceof Date ? Utilities.formatDate(date, tz, 'yyyy-MM-dd') : String(date).slice(0, 10);
      writes.push({
        update: { name: base + '/sheetPayments/' + id, fields: {
          date: str(d), bed: str(bed), name: str(name), amount: { doubleValue: amt },
          method: str(method || 'Google Sheet'), ref: str(ref), note: str(notes), row: { integerValue: String(i + 2) } } },
        // Only these fields are written, so a tenant chosen in the app is kept.
        updateMask: { fieldPaths: ['date', 'bed', 'name', 'amount', 'method', 'ref', 'note', 'row'] }
      });
      back.push([id, stamp]);
    });

    listIds(base).forEach(x => { if (!keep[x]) writes.push({ delete: base + '/sheetPayments/' + x }); });
    writes.push({ update: { name: base + '/meta/sheetSync', fields: {
      at: str(new Date().toISOString()), rows: { integerValue: String(Object.keys(keep).length) },
      skipped: { integerValue: String(skipped) }, sheet: str(ss.getName()) } } });

    for (let i = 0; i < writes.length; i += 400) api('post', base + ':commit', { writes: writes.slice(i, i + 400) });
    if (back.length) sh.getRange(2, 8, back.length, 2).setValues(back);
    return Object.keys(keep).length;
  } finally {
    lock.releaseLock();
  }
}

function listIds(base) {
  const ids = [];
  let token = '';
  do {
    const res = api('get', base + '/sheetPayments?pageSize=300&mask.fieldPaths=date' + (token ? '&pageToken=' + encodeURIComponent(token) : ''));
    (res.documents || []).forEach(d => ids.push(d.name.split('/').pop()));
    token = res.nextPageToken || '';
  } while (token);
  return ids;
}

function api(method, path, body) {
  const opts = {
    method: method, muteHttpExceptions: true,
    headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken(), 'x-goog-user-project': FIREBASE_PROJECT_ID }
  };
  if (body) { opts.contentType = 'application/json'; opts.payload = JSON.stringify(body); }
  const res = UrlFetchApp.fetch('https://firestore.googleapis.com/v1/' + path, opts);
  const code = res.getResponseCode(), txt = res.getContentText();
  if (code === 403) throw new Error('Firebase refused access (403). Use the same Google account that owns the Firebase project, and check the project ID. ' + txt.slice(0, 200));
  if (code >= 300) throw new Error('Firebase error ' + code + ': ' + txt.slice(0, 300));
  return txt ? JSON.parse(txt) : {};
}

function str(v) { return { stringValue: String(v == null ? '' : v).trim() }; }
