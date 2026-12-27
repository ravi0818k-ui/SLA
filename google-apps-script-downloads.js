/**
 * Super Learner Academy: certificate + medal downloads -> Google Sheet  (2026-12-13)
 *
 * get-certificate.html (certificate.js) and get-medal.html (medal.js) send one small message here each time
 * someone downloads their certificate or medal. This script writes one row per download into the "Downloads" tab:
 * the time, certificate or medal, the name printed on it and the name exactly as typed, the batch, the file format and the page.
 * No phone number, no email, no code (the code itself is never sent).
 *
 * SETUP (once, about 10 minutes):
 *  1. Create a new Google Sheet, name it "SLA Certificate Downloads".
 *  2. Extensions -> Apps Script. Delete everything in Code.gs and paste this whole file. Save (Ctrl+S).
 *  3. In the toolbar pick the function "setup" and click Run. Allow the permissions it asks for
 *     (Advanced -> Go to project -> Allow; it is your own script). This creates the "Downloads" tab with headers.
 *  4. Deploy -> New deployment -> gear icon -> Web app.
 *       Description: SLA downloads v1      Execute as: Me      Who has access: Anyone
 *     Click Deploy and copy the Web app URL (ends with /exec).
 *  5. Paste that URL into Pages CMS -> Site settings -> "Download log (Google Sheet web-app URL)". Save.
 *  6. Test: open the /exec URL in a browser. It should show
 *     {"ok":true,"service":"SLA downloads","sheet":"SLA Certificate Downloads","tab":"Downloads"}
 *     ("sheet" = the spreadsheet the rows go to: check it is the one you look at).
 *     Then make a test certificate on the website and download it: a row appears within a few seconds.
 *
 * CHANGING THIS SCRIPT LATER: Deploy -> Manage deployments -> pencil -> Version: New version -> Deploy.
 * That keeps the same URL. ("New deployment" makes a NEW URL, and the website would still call the old one.)
 *
 * Every download click is one row, so the same person downloading PDF + PNG gives 2 rows (column "Repeat?" marks
 * a name already seen for the same batch). A lock makes sure two downloads in the same second never overwrite each other.
 * Privacy: these are attendees' names (often students). Share the sheet only with your own team.
 *
 * 2026-12-27 update: the /exec page names the spreadsheet + tab the rows go to; a deleted "Downloads" tab or an
 * emptied header row is rebuilt by itself; optional Script Property SHEET_ID (Project Settings -> Script Properties)
 * sends the rows to another spreadsheet, e.g. when this script was made from script.google.com instead of the sheet.
 */

var SHEET_NAME = "Downloads";
var TIMEZONE = "Asia/Kolkata";

var HEADERS = [
  "Downloaded (IST)",
  "Type",
  "Name printed",
  "Name as typed",
  "Batch / workshop",
  "Batch date",
  "Title",
  "Certificate no.",
  "Format",
  "Repeat?",
  "Page",
  "Device",
];

/** The spreadsheet the rows go to: Script Property SHEET_ID if set, else the sheet this script belongs to. */
function book_() {
  var id = "";
  try { id = String(PropertiesService.getScriptProperties().getProperty("SHEET_ID") || "").trim(); } catch (e) { id = ""; }
  if (id) return SpreadsheetApp.openById(id);
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error("No spreadsheet: open this script from the sheet (Extensions -> Apps Script) or set the SHEET_ID Script Property");
  return ss;
}

/** The "Downloads" tab, created (with headers) if missing; an emptied header row is written again. */
function tab_() {
  var ss = book_();
  var sh = ss.getSheetByName(SHEET_NAME);
  if (!sh) { setup(); sh = ss.getSheetByName(SHEET_NAME); }
  else if (String(sh.getRange(1, 1).getValue()) !== HEADERS[0]) {
    sh.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]).setFontWeight("bold").setBackground("#E6EBFF");
    sh.setFrozenRows(1);
  }
  return sh;
}

function setup() {
  var ss = book_();
  var sh = ss.getSheetByName(SHEET_NAME) || ss.insertSheet(SHEET_NAME);
  sh.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]).setFontWeight("bold").setBackground("#E6EBFF");
  sh.setFrozenRows(1);
  sh.setColumnWidth(1, 150);
  sh.setColumnWidth(3, 220);
  sh.setColumnWidth(4, 200);
  sh.setColumnWidth(5, 260);
  return "ok";
}

function doGet() {
  // Names the spreadsheet + tab the rows go to (no rows, no names), so the owner can check the right sheet is used.
  try {
    var sh = tab_();
    return json_({ ok: true, service: "SLA downloads", sheet: sh.getParent().getName(), tab: sh.getName() });
  } catch (err) {
    return json_({ ok: false, service: "SLA downloads", error: String(err).slice(0, 200) });
  }
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    var body = {};
    try { body = JSON.parse((e && e.postData && e.postData.contents) || "{}"); } catch (err) { return json_({ ok: false, error: "bad json" }); }
    var type = clean_(body.type, 20).toLowerCase();
    if (type !== "certificate" && type !== "medal") return json_({ ok: false, error: "bad type" });
    var name = clean_(body.name, 80);
    if (!name) return json_({ ok: false, error: "no name" });

    lock.waitLock(20000);
    var sh = tab_();

    var batch = clean_(body.batch, 120), date = clean_(body.date, 20);
    var repeat = "";
    var last = sh.getLastRow();
    if (last > 1) {
      var from = Math.max(2, last - 1999); // look at the last 2000 rows only (fast)
      var rows = sh.getRange(from, 2, last - from + 1, 5).getValues(); // Type, Name printed, Name as typed, Batch, Date
      var key = ((type === "medal" ? "Medal" : "Certificate") + "|" + name + "|" + date).toLowerCase();
      for (var i = 0; i < rows.length; i++) {
        if ((String(rows[i][0]) + "|" + String(rows[i][1]) + "|" + String(rows[i][4])).toLowerCase() === key) { repeat = "Yes"; break; }
      }
    }

    sh.appendRow([
      Utilities.formatDate(new Date(), TIMEZONE, "yyyy-MM-dd HH:mm:ss"),
      type === "medal" ? "Medal" : "Certificate",
      name,
      clean_(body.typed, 80) || name,
      batch,
      date,
      clean_(body.title, 60),
      clean_(body.certNo, 30),
      clean_(body.format, 8).toUpperCase(),
      repeat,
      clean_(body.page, 120),
      clean_(body.device, 20),
    ]);
    return json_({ ok: true });
  } catch (err) {
    return json_({ ok: false, error: String(err).slice(0, 200) });
  } finally {
    try { lock.releaseLock(); } catch (e2) { /* not held */ }
  }
}

// Text only, length-capped, and never starting with = + - @ (stops a cell being read as a formula).
function clean_(v, max) {
  var s = String(v === undefined || v === null ? "" : v).replace(/[\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
  if (/^[=+\-@]/.test(s)) s = "'" + s;
  return s;
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
