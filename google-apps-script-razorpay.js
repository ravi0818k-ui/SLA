/**
 * Super Learner Academy: Razorpay Standard Checkout backend  (2026-12-12)
 *
 * The website is a static GitHub Pages site, so this Google Apps Script web app is its small "server" (the same way
 * google-apps-script-leads.js is the server for the lead form). It does the two things a browser must never do itself:
 *
 *   action "create-order"    -> POST https://api.razorpay.com/v1/orders  -> { ok, order_id, amount, currency, key_id }
 *   action "verify-payment"  -> HMAC-SHA256(order_id + "|" + payment_id, KEY_SECRET) must equal razorpay_signature
 *                               -> { ok: true } only when they match; the payment is then written to the "Payments" tab.
 *
 * SECURITY
 *  - The KEY SECRET lives ONLY in this script's Script Properties. It is never in the website, the git repo or the browser.
 *  - The PRICE is decided HERE, never by the browser: Script Property PRICE_RUPEES if set, otherwise the "price" in the live
 *    site-settings.json (the Pages CMS value, the same number the page shows). Cached for 5 minutes.
 *  - Apps Script web apps always answer HTTP 200, so the real status is in the JSON: { ok:false, status:400|401|500, error }.
 *
 * SETUP (once, about 10 minutes)
 *  1. Create a new Google Sheet named "SLA Payments". Extensions -> Apps Script. Delete everything in Code.gs, paste this
 *     whole file, Save (Ctrl+S).
 *  2. Project Settings (gear icon, left) -> Script Properties -> Add script property, twice:
 *        RAZORPAY_KEY_ID      rzp_test_...   (later: rzp_live_...)
 *        RAZORPAY_KEY_SECRET  the secret from Razorpay Dashboard -> Account & Settings -> API Keys
 *     Optional: PRICE_RUPEES (e.g. 99) to fix the price here instead of following site-settings.json.
 *  3. Back in the editor pick the function "setup" and click Run. Allow the permissions (Advanced -> Go to project -> Allow;
 *     it is your own script). It creates the "Payments" tab and logs a test order (check View -> Logs / Execution log).
 *  4. Deploy -> New deployment -> gear icon -> Web app.   Execute as: Me    Who has access: Anyone    -> Deploy.
 *     Copy the Web app URL (ends with /exec) into Pages CMS -> Site settings -> "Razorpay endpoint".
 *  5. Test: open the /exec URL in a browser. It should show {"ok":true,"service":"SLA razorpay","configured":true,...}.
 *
 * OUTSIDE INDIA (2026-12-26): the "Outside India" button sends { action: "create-order", region: "intl" }. Then the order is
 * in US dollars: Script Property INTL_PRICE_USD if set, otherwise "intlPrice" in the live site-settings.json, and only
 * while site-settings.json "intlEnabled" is true. Razorpay must have INTERNATIONAL PAYMENTS switched on for the account
 * (Dashboard -> Account & Settings -> International payments); until then Razorpay refuses USD orders and the visitor
 * sees "payment could not open". Indian orders are unchanged.
 *
 * CHANGING THIS SCRIPT LATER: Deploy -> Manage deployments -> pencil -> Version: New version -> Deploy (keeps the same URL).
 * GOING LIVE: replace both Script Properties with the rzp_live_ key + its secret. No redeploy and no website change needed.
 */

var TIMEZONE = "Asia/Kolkata";
var SHEET_NAME = "Payments";
var SITE_SETTINGS_URL = "https://www.superlearneracademy.in/site-settings.json";
var RAZORPAY_API = "https://api.razorpay.com/v1";
var MIN_PAISE = 100;          // Razorpay's minimum order amount (₹1)
var MAX_RUPEES = 10000;       // safety cap: a typo in the price can never create a huge order
var MAX_USD = 500;            // same idea for the Outside-India price (US dollars)
var PRICE_CACHE_SECONDS = 300;

var HEADERS = ["Paid (IST)", "Name", "WhatsApp", "Email", "Amount (₹)", "Status", "Method", "Payment ID", "Order ID", "Page", "Lead ID", "Currency"];

// ---------- helpers (pure ones are unit-tested in tests/unit/razorpay.test.js) ----------

function fail_(status, error, message) {
  return { ok: false, status: status, error: error, message: message || "" };
}

function clip_(v, n) {
  return String(v == null ? "" : v).replace(/[\u0000-\u001f]/g, " ").trim().slice(0, n);
}

/** Same phone rule as the website and the leads script: 10-digit Indian mobile or "". */
function phone_(v) {
  var d = String(v || "").replace(/\D/g, "");
  if (d.length === 12 && d.indexOf("91") === 0) d = d.slice(2);
  if (d.length === 11 && d.charAt(0) === "0") d = d.slice(1);
  return /^[6-9]\d{9}$/.test(d) ? d : "";
}

/**
 * WhatsApp number for the notes and the sheet: a 10-digit Indian mobile stays as before ("9876543210"); any other
 * number with a country code becomes "+<digits>" (8-15 digits, e.g. "+14155550123"); anything else -> "".
 */
function anyPhone_(v) {
  var raw = String(v || "").trim();
  var india = phone_(raw);
  if (india && raw.charAt(0) !== "+") return india;
  var d = raw.replace(/\D/g, "");
  if (d.indexOf("00") === 0) d = d.slice(2);
  if (d.indexOf("91") === 0 && phone_(d)) return phone_(d);
  return /^[1-9]\d{7,14}$/.test(d) ? "+" + d : "";
}

/** US dollars as typed in site-settings ("20") -> cents (2000); anything invalid or above MAX_USD -> 0. */
function toCents_(usd) {
  var s = String(usd == null ? "" : usd).trim();
  if (!/^[0-9]{1,3}$/.test(s)) return 0;
  var n = Number(s);
  if (n < 1 || n > MAX_USD) return 0;
  return n * 100;
}

/** A cell that starts with = + - @ would run as a formula; a leading apostrophe keeps it plain text. */
function cell_(v) {
  var s = String(v == null ? "" : v);
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}

/** Rupees as typed in site-settings ("99") -> paise (9900); anything invalid -> 0. */
function toPaise_(rupees) {
  var s = String(rupees == null ? "" : rupees).trim();
  if (!/^[0-9]{1,5}$/.test(s)) return 0;
  var r = Number(s);
  if (r > MAX_RUPEES) return 0;
  return r * 100;
}

/** Signed bytes from Utilities -> lowercase hex. */
function hex_(bytes) {
  var out = "";
  for (var i = 0; i < bytes.length; i++) {
    var b = bytes[i] < 0 ? bytes[i] + 256 : bytes[i];
    out += (b < 16 ? "0" : "") + b.toString(16);
  }
  return out;
}

function hmacHex_(value, secret) {
  return hex_(Utilities.computeHmacSha256Signature(value, secret, Utilities.Charset.UTF_8));
}

/** Compares two hex strings without stopping at the first difference (no timing hint). */
function safeEqual_(a, b) {
  a = String(a || ""); b = String(b || "");
  if (!a || a.length !== b.length) return false;
  var diff = 0;
  for (var i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** True only when razorpay_signature is HMAC-SHA256(order_id + "|" + payment_id, secret). */
function signatureOk_(orderId, paymentId, signature, secret) {
  if (!orderId || !paymentId || !signature || !secret) return false;
  return safeEqual_(hmacHex_(orderId + "|" + paymentId, secret), String(signature).trim().toLowerCase());
}

function parse_(text) {
  try { return JSON.parse(text) || {}; } catch (e) { return {}; }
}

function keys_() {
  var p = PropertiesService.getScriptProperties();
  return {
    id: String(p.getProperty("RAZORPAY_KEY_ID") || "").trim(),
    secret: String(p.getProperty("RAZORPAY_KEY_SECRET") || "").trim(),
    price: String(p.getProperty("PRICE_RUPEES") || "").trim(),
    intlPrice: String(p.getProperty("INTL_PRICE_USD") || "").trim()
  };
}

function auth_(k) {
  return "Basic " + Utilities.base64Encode(k.id + ":" + k.secret);
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

// ---------- price ----------

/** Price in paise: Script Property PRICE_RUPEES, else the live site-settings.json "price" (cached 5 min); 0 = unknown. */
function pricePaise_(k) {
  if (k.price) return toPaise_(k.price);
  var cache = CacheService.getScriptCache();
  var hit = cache.get("price_paise");
  if (hit) return Number(hit);
  var paise = 0;
  try {
    var r = UrlFetchApp.fetch(SITE_SETTINGS_URL + "?v=" + Date.now(), { muteHttpExceptions: true });
    if (r.getResponseCode() === 200) paise = toPaise_(parse_(r.getContentText()).price);
  } catch (e) { paise = 0; }
  if (paise) cache.put("price_paise", String(paise), PRICE_CACHE_SECONDS);
  return paise;
}

/** The live site-settings.json (cached 5 min as text); {} when it can't be read. */
function siteSettings_() {
  var cache = CacheService.getScriptCache();
  var hit = cache.get("site_settings");
  if (hit) return parse_(hit);
  var text = "";
  try {
    var r = UrlFetchApp.fetch(SITE_SETTINGS_URL + "?v=" + Date.now(), { muteHttpExceptions: true });
    if (r.getResponseCode() === 200) text = r.getContentText();
  } catch (e) { text = ""; }
  if (text && text.length < 90000) cache.put("site_settings", text, PRICE_CACHE_SECONDS);
  return parse_(text);
}

/**
 * Outside-India price in cents, or 0 when the Outside-India button is off / the price is invalid.
 * site-settings.json "intlEnabled" must be true; the price is Script Property INTL_PRICE_USD, else "intlPrice".
 */
/**
 * Country check (2026-12-27, user: "block Pakistan"): true when the WhatsApp number's country code belongs to a
 * country in site-settings blockedCountries (missing field = ["PK"], the site default; empty = nobody).
 */
var BLOCKED_DIAL = { PK: "92" };
function blockedPhone_(phone, s) {
  var list = s && typeof s.blockedCountries === "string" ? s.blockedCountries : "PK";
  var p = String(phone || "");
  if (p.charAt(0) !== "+") return false; // Indian 10-digit numbers
  return list.toUpperCase().split(/\s*,\s*/).some(function (c) {
    var d = BLOCKED_DIAL[c.trim()];
    return !!d && p.indexOf("+" + d) === 0;
  });
}

function intlCents_(k, s) {
  if (!s || s.intlEnabled !== true) return 0;
  return toCents_(k.intlPrice || s.intlPrice);
}

// ---------- actions ----------

function createOrder_(b) {
  var k = keys_();
  if (!k.id || !k.secret) return fail_(500, "not_configured", "Razorpay keys are missing in Script Properties");
  var intl = b.region === "intl";
  var amount = intl ? intlCents_(k, siteSettings_()) : pricePaise_(k);
  if (intl && !amount) return fail_(400, "intl_off", "Outside-India payment is switched off or its price is not set");
  if (intl && blockedPhone_(anyPhone_(b.phone), siteSettings_())) return fail_(403, "region_blocked", "Registration is not available in this region");
  if (!(amount >= MIN_PAISE)) return fail_(400, "bad_amount", "Amount must be at least 100 paise");
  var order = {
    amount: amount,
    currency: intl ? "USD" : "INR",
    receipt: "sla_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    notes: {
      name: clip_(b.name, 60),
      whatsapp: anyPhone_(b.phone),
      email: clip_(b.email, 80),
      page: clip_(b.page, 120),
      lead_id: clip_(b.leadId, 40),
      region: intl ? "outside_india" : "india"
    }
  };
  var r = UrlFetchApp.fetch(RAZORPAY_API + "/orders", {
    method: "post",
    contentType: "application/json",
    payload: JSON.stringify(order),
    headers: { Authorization: auth_(k) },
    muteHttpExceptions: true
  });
  var code = r.getResponseCode();
  var res = parse_(r.getContentText());
  if (code === 401) return fail_(401, "auth", "Razorpay rejected the API keys");
  if (code < 200 || code >= 300 || !res.id) {
    return fail_(500, "razorpay_error", clip_((res.error && res.error.description) || ("HTTP " + code), 200));
  }
  return { ok: true, status: 200, order_id: res.id, amount: res.amount, currency: res.currency, key_id: k.id };
}

function verifyPayment_(b) {
  var orderId = clip_(b.razorpay_order_id, 60);
  var paymentId = clip_(b.razorpay_payment_id, 60);
  var signature = clip_(b.razorpay_signature, 200);
  if (!orderId || !paymentId || !signature) return fail_(400, "missing_fields", "order id, payment id and signature are required");
  var k = keys_();
  if (!k.secret) return fail_(500, "not_configured", "Razorpay keys are missing in Script Properties");
  if (!signatureOk_(orderId, paymentId, signature, k.secret)) return fail_(400, "signature_mismatch", "Payment could not be verified");

  // Signature is genuine. Fetch the payment only to fill the sheet (amount, contact, method).
  var p = {};
  try {
    var r = UrlFetchApp.fetch(RAZORPAY_API + "/payments/" + encodeURIComponent(paymentId), { headers: { Authorization: auth_(k) }, muteHttpExceptions: true });
    if (r.getResponseCode() === 200) p = parse_(r.getContentText());
  } catch (e) { p = {}; }
  if (p.order_id && p.order_id !== orderId) return fail_(400, "order_mismatch", "Payment does not belong to this order");

  try { logPayment_(orderId, paymentId, p, b); } catch (e) { /* the sheet is a convenience; Razorpay Dashboard has every payment */ }
  return { ok: true, status: 200, payment_id: paymentId, order_id: orderId };
}

function logPayment_(orderId, paymentId, p, b) {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var sheet = sheet_();
    var last = sheet.getLastRow();
    if (last > 1) {
      var ids = sheet.getRange(2, 8, last - 1, 1).getValues();
      for (var i = 0; i < ids.length; i++) if (String(ids[i][0]) === paymentId) return; // already written (page reloaded)
    }
    var notes = p.notes || {};
    sheet.appendRow([
      Utilities.formatDate(new Date(), TIMEZONE, "yyyy-MM-dd HH:mm:ss"),
      cell_(clip_(notes.name || b.name, 60)),
      cell_(anyPhone_(notes.whatsapp || p.contact || b.phone)),
      cell_(clip_(p.email || notes.email || b.email, 80)),
      p.amount ? p.amount / 100 : "",
      cell_(clip_(p.status || "verified", 20)),
      cell_(clip_(p.method || "", 20)),
      paymentId,
      orderId,
      cell_(clip_(notes.page || b.page, 120)),
      cell_(clip_(notes.lead_id || b.leadId, 40)),
      clip_(p.currency || "", 3)
    ]);
  } finally {
    lock.releaseLock();
  }
}

function sheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(SHEET_NAME);
    sh.appendRow(HEADERS);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, HEADERS.length).setFontWeight("bold");
  } else if (sh.getLastColumn() < HEADERS.length) {
    // Sheet made before the Currency column (2026-12-26): add the missing header(s) once.
    var from = sh.getLastColumn() + 1;
    sh.getRange(1, from, 1, HEADERS.length - from + 1).setValues([HEADERS.slice(from - 1)]).setFontWeight("bold");
  }
  return sh;
}

// ---------- web app ----------

function doGet() {
  var k = keys_();
  return json_({
    ok: true,
    service: "SLA razorpay",
    configured: !!(k.id && k.secret),
    mode: k.id.indexOf("rzp_live_") === 0 ? "live" : (k.id ? "test" : "")
  });
}

function doPost(e) {
  var body = parse_((e && e.postData && e.postData.contents) || "");
  var out;
  try {
    if (body.action === "create-order") out = createOrder_(body);
    else if (body.action === "verify-payment") out = verifyPayment_(body);
    else out = fail_(400, "unknown_action", "action must be create-order or verify-payment");
  } catch (err) {
    out = fail_(500, "server_error", clip_(err && err.message ? err.message : err, 200));
  }
  return json_(out);
}

/** Run once from the editor: creates the Payments tab and checks the keys with a real (unpaid) order. */
function setup() {
  sheet_();
  var r = createOrder_({ name: "Setup check", page: "setup" });
  Logger.log(JSON.stringify(r));
  return r;
}
