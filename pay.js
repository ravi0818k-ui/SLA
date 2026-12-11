/**
 * PAY BY UPI page (pay.html, 2026-12-11; user: "a page where I can put my mobile number and generate a
 * payment QR so my students can scan it and pay; UPI ID, price, name and note all editable").
 *
 * - The QR holds a standard UPI link: upi://pay?pa=<UPI ID>&pn=<name>&am=<amount>&cu=INR&tn=<note>.
 *   Any UPI app (PhonePe, Google Pay, Paytm, BHIM, bank apps) opens it with the details filled in.
 * - The SAVED details everyone sees come from site-settings.json (Pages CMS: upiId, upiName, upiAmount,
 *   upiNote), falling back to PAY_DEFAULTS below.
 * - The "Edit details" form changes the QR on THIS screen only (nothing is saved or sent). Use it to make a
 *   QR image for a different amount and download it for WhatsApp.
 * - Safety: the link for students may carry ?am= (amount) and ?tn= (note), never a UPI ID or name, so nobody
 *   can share a superlearneracademy.in link that shows somebody else's UPI ID.
 * - No payment is processed here; the site never sees the money, a PIN or any bank detail.
 * QR encoding: vendor/qrcode-generator.js (Kazuhiko Arase, MIT).
 */
(function () {
    'use strict';

    var PAY_DEFAULTS = {
        upiId: '8210731080@ybl',
        name: 'Super Learner Academy',
        amount: '455',
        note: 'Super Learner Academy Course'
    };
    var LIMITS = { name: 50, note: 50, amountMax: 100000 };

    // ---------- pure helpers (exported on window.SLAPay for tests) ----------
    function cleanUpiId(v) { return String(v == null ? '' : v).trim().replace(/\s+/g, ''); }
    function isUpiId(v) { return /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z][a-zA-Z0-9.-]{1,63}$/.test(cleanUpiId(v)); }
    function isMobileOnly(v) { return /^(\+?91)?[6-9]\d{9}$/.test(cleanUpiId(v)); }
    function cleanText(v, max) {
        return String(v == null ? '' : v).replace(/[\u0000-\u001F\u007F<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, max);
    }
    /** '' = no fixed amount (payer types it). Otherwise "455.00"; null when invalid. */
    function normAmount(v) {
        var s = String(v == null ? '' : v).trim().replace(/[,₹\s]/g, '');
        if (s === '') return '';
        if (!/^\d{1,6}(\.\d{1,2})?$/.test(s)) return null;
        var n = Number(s);
        if (!(n > 0) || n > LIMITS.amountMax) return null;
        return n.toFixed(2);
    }
    function buildUpiLink(d) {
        // '@' stays as is in pa (as on bank-printed UPI QRs); some UPI apps don't decode %40.
        var p = ['pa=' + encodeURIComponent(cleanUpiId(d.upiId)).replace(/%40/g, '@'), 'pn=' + encodeURIComponent(cleanText(d.name, LIMITS.name))];
        var am = normAmount(d.amount);
        if (am) p.push('am=' + am);
        p.push('cu=INR');
        var tn = cleanText(d.note, LIMITS.note);
        if (tn) p.push('tn=' + encodeURIComponent(tn));
        return 'upi://pay?' + p.join('&');
    }
    function validate(d) {
        var e = {};
        if (!isUpiId(d.upiId)) e.upiId = isMobileOnly(d.upiId)
            ? 'Add your UPI app’s ending after the number, e.g. ' + cleanUpiId(d.upiId).slice(-10) + '@ybl (check the exact UPI ID in your app).'
            : 'Enter a UPI ID like 9876543210@ybl or name@okhdfcbank.';
        if (!cleanText(d.name, LIMITS.name)) e.name = 'Enter the name students should see.';
        if (normAmount(d.amount) === null) e.amount = 'Amount: numbers only, more than 0 and up to ₹1,00,000 (or leave empty).';
        return e;
    }
    /** Settings from site-settings.json laid over the defaults; bad values are ignored. */
    function mergeSettings(def, s) {
        var d = { upiId: def.upiId, name: def.name, amount: def.amount, note: def.note };
        if (!s || typeof s !== 'object') return d;
        if (isUpiId(s.upiId)) d.upiId = cleanUpiId(s.upiId);
        if (cleanText(s.upiName, LIMITS.name)) d.name = cleanText(s.upiName, LIMITS.name);
        if (s.upiAmount != null && normAmount(s.upiAmount) !== null) d.amount = String(s.upiAmount).trim();
        if (s.upiNote != null) d.note = cleanText(s.upiNote, LIMITS.note);
        return d;
    }
    /** Only amount (am) and note (tn) may come from the page URL. */
    function applyQuery(d, search) {
        var out = { upiId: d.upiId, name: d.name, amount: d.amount, note: d.note };
        var q = new URLSearchParams(search || '');
        if (q.has('am') && normAmount(q.get('am')) !== null) out.amount = q.get('am').trim();
        if (q.has('tn')) { var tn = cleanText(q.get('tn'), LIMITS.note); if (tn) out.note = tn; }
        return out;
    }
    function shareLink(base, saved, d) {
        var p = [];
        if (normAmount(d.amount) !== normAmount(saved.amount)) p.push('am=' + encodeURIComponent(normAmount(d.amount) ? String(Number(normAmount(d.amount))) : ''));
        if (cleanText(d.note, LIMITS.note) !== cleanText(saved.note, LIMITS.note)) p.push('tn=' + encodeURIComponent(cleanText(d.note, LIMITS.note)));
        return base + (p.length ? '?' + p.join('&') : '');
    }
    function rupees(am) {
        if (!am) return 'Any amount';
        var n = Number(am);
        return '₹' + n.toLocaleString('en-IN', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });
    }
    function qrMatrix(text) {
        if (typeof window.qrcode !== 'function') return null;
        var qr = window.qrcode(0, 'H');   // H = ~30% damage tolerance, so the logo in the middle doesn't break scanning
        qr.addData(text);
        qr.make();
        var n = qr.getModuleCount(), m = [];
        for (var r = 0; r < n; r++) { m.push([]); for (var c = 0; c < n; c++) m[r].push(qr.isDark(r, c)); }
        return m;
    }
    /** Logo box size in modules: about 22% of the code's width (~5% of its area), always an odd number so it sits centred. */
    function logoModules(n) { var k = Math.round(n * 0.22); return k % 2 ? k : k + 1; }
    function drawQR(ctx, m, x, y, size, mark) {
        var n = m.length, quiet = 4, cell = size / (n + quiet * 2);
        ctx.fillStyle = '#FFFFFF'; ctx.fillRect(x, y, size, size);
        ctx.fillStyle = '#141A3A';
        for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) {
            if (m[r][c]) ctx.fillRect(Math.floor(x + (c + quiet) * cell), Math.floor(y + (r + quiet) * cell), Math.ceil(cell), Math.ceil(cell));
        }
        // Brand mark in the middle: a white rounded box over the centre modules, then the brain-cloud mark.
        if (mark && mark.complete && mark.naturalWidth) {
            var k = logoModules(n), box = k * cell, bx = x + (quiet + (n - k) / 2) * cell, by = y + (quiet + (n - k) / 2) * cell;
            ctx.fillStyle = '#FFFFFF'; roundRect(ctx, bx, by, box, box, box * 0.22); ctx.fill();
            var pad = box * 0.12, w = box - pad * 2, h = w * mark.naturalHeight / mark.naturalWidth;
            ctx.drawImage(mark, bx + pad, by + (box - h) / 2, w, h);
        }
    }

    // ---------- page ----------
    var $ = function (id) { return document.getElementById(id); };
    var saved = { upiId: PAY_DEFAULTS.upiId, name: PAY_DEFAULTS.name, amount: PAY_DEFAULTS.amount, note: PAY_DEFAULTS.note };
    var cur = saved, logo = null, mark = null, touched = false;

    function track(name, params) { try { if (typeof window.gtag === 'function') window.gtag('event', name, params || {}); } catch (e) { /* ignore */ } }

    function render() {
        var link = buildUpiLink(cur), m = qrMatrix(link), cv = $('pay-qr');
        var ctx = cv && m && cv.getContext ? cv.getContext('2d') : null;
        if (ctx) {
            var px = 600; cv.width = px; cv.height = px;
            drawQR(ctx, m, 0, 0, px, mark);
        }
        $('pay-name').textContent = cleanText(cur.name, LIMITS.name);
        $('pay-upi').textContent = cleanUpiId(cur.upiId);
        $('pay-amount').textContent = rupees(normAmount(cur.amount));
        $('pay-note').textContent = cleanText(cur.note, LIMITS.note) || '—';
        $('pay-app').setAttribute('href', link);
        var edited = cleanUpiId(cur.upiId) !== cleanUpiId(saved.upiId) || cleanText(cur.name, 50) !== cleanText(saved.name, 50);
        $('pay-edited').hidden = !edited;
    }

    function fillForm(d) {
        $('pay-f-upi').value = d.upiId; $('pay-f-name').value = d.name; $('pay-f-amount').value = d.amount; $('pay-f-note').value = d.note;
    }
    function readForm() {
        return { upiId: $('pay-f-upi').value, name: $('pay-f-name').value, amount: $('pay-f-amount').value, note: $('pay-f-note').value };
    }
    function showErrors(e) {
        ['upiId', 'name', 'amount'].forEach(function (k) {
            var p = $('pay-err-' + k);
            p.textContent = e[k] || ''; p.hidden = !e[k];
        });
    }
    function onInput() {
        touched = true;
        var d = readForm(), e = validate(d);
        showErrors(e);
        if (!Object.keys(e).length) { cur = d; render(); }
    }

    function copyText(text, btn) {
        var done = function () { var t = btn.textContent; btn.textContent = 'Copied ✓'; setTimeout(function () { btn.textContent = t; }, 1600); };
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, function () { legacyCopy(text); done(); });
        else { legacyCopy(text); done(); }
    }
    function legacyCopy(text) {
        var t = document.createElement('textarea'); t.value = text; t.setAttribute('readonly', '');
        t.style.position = 'fixed'; t.style.opacity = '0'; document.body.appendChild(t); t.select();
        try { document.execCommand('copy'); } catch (e) { /* ignore */ }
        document.body.removeChild(t);
    }

    // Shareable image 1080x1350: logo, "Scan & pay", QR, name, UPI ID, amount, note.
    function downloadCard() {
        var W = 1080, H = 1350, c = document.createElement('canvas'); c.width = W; c.height = H;
        var x = c.getContext('2d'), m = qrMatrix(buildUpiLink(cur));
        if (!m) return;
        x.fillStyle = '#3A5BFF'; x.fillRect(0, 0, W, H);
        x.fillStyle = '#141A3A'; roundRect(x, 78, 92, W - 140, H - 170, 44); x.fill();
        x.fillStyle = '#FFFFFF'; roundRect(x, 70, 80, W - 140, H - 170, 44); x.fill();
        if (logo && logo.complete && logo.naturalWidth) { var lw = 380, lh = lw * logo.naturalHeight / logo.naturalWidth; x.drawImage(logo, (W - lw) / 2, 130, lw, lh); }
        x.textAlign = 'center'; x.fillStyle = '#141A3A';
        x.font = '800 54px "Montserrat Alternates", Poppins, sans-serif'; x.fillText('Scan & pay with any UPI app', W / 2, 300);
        var q = 600; drawQR(x, m, (W - q) / 2, 340, q, mark);
        x.font = '700 44px Poppins, sans-serif'; x.fillText(cleanText(cur.name, 50), W / 2, 1012);
        x.font = '500 34px Poppins, sans-serif'; x.fillStyle = '#555B7A'; x.fillText('UPI ID: ' + cleanUpiId(cur.upiId), W / 2, 1062);
        x.fillStyle = '#FFC93C'; roundRect(x, W / 2 - 230, 1092, 460, 86, 43); x.fill();
        x.fillStyle = '#141A3A'; x.font = '800 46px Poppins, sans-serif'; x.fillText(rupees(normAmount(cur.amount)), W / 2, 1152);
        var tn = cleanText(cur.note, 50);
        if (tn) { x.font = '500 30px Poppins, sans-serif'; x.fillStyle = '#555B7A'; x.fillText(tn, W / 2, 1222); }
        x.font = '500 26px Poppins, sans-serif'; x.fillStyle = '#FFFFFF'; x.fillText('Check the name in your UPI app before you pay  ·  superlearneracademy.in', W / 2, H - 38);
        var a = document.createElement('a');
        a.download = 'SLA_UPI_QR_' + (normAmount(cur.amount) ? String(Number(normAmount(cur.amount))) : 'any') + '.png';
        a.href = c.toDataURL('image/png');
        document.body.appendChild(a); a.click(); document.body.removeChild(a);
        track('upi_qr_download', { value: Number(normAmount(cur.amount)) || 0, currency: 'INR' });
    }
    function roundRect(x, l, t, w, h, r) {
        x.beginPath(); x.moveTo(l + r, t); x.arcTo(l + w, t, l + w, t + h, r); x.arcTo(l + w, t + h, l, t + h, r);
        x.arcTo(l, t + h, l, t, r); x.arcTo(l, t, l + w, t, r); x.closePath();
    }

    function init() {
        if (!$('pay-qr')) return;
        logo = new Image(); logo.src = 'Images/bright/sla-c-logo.svg';
        mark = new Image(); mark.onload = function () { render(); }; mark.src = 'Images/bright/sla-c-mark.svg';
        var settings = fetch('site-settings.json?v=' + Math.floor(Date.now() / 300000), { cache: 'no-cache' })
            .then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
        settings.then(function (s) {
            saved = mergeSettings(PAY_DEFAULTS, s);
            if (touched) { render(); return; }   // never overwrite what the user is typing
            cur = applyQuery(saved, window.location.search);
            fillForm(cur); render();
        });
        cur = applyQuery(saved, window.location.search); fillForm(cur); render();

        $('pay-form').addEventListener('input', onInput);
        $('pay-form').addEventListener('submit', function (e) { e.preventDefault(); onInput(); });
        $('pay-reset').addEventListener('click', function () { touched = false; cur = saved; fillForm(cur); showErrors({}); render(); });
        $('pay-copy-upi').addEventListener('click', function () { copyText(cleanUpiId(cur.upiId), this); });
        $('pay-download').addEventListener('click', downloadCard);
        $('pay-share').addEventListener('click', function () {
            var base = window.location.href.split('?')[0].split('#')[0];
            copyText(shareLink(base, saved, cur), this);
        });
        $('pay-app').addEventListener('click', function () { track('upi_app_open', { value: Number(normAmount(cur.amount)) || 0, currency: 'INR' }); });
        Array.prototype.forEach.call(document.querySelectorAll('[data-upi-handle]'), function (b) {
            b.addEventListener('click', function () {
                var f = $('pay-f-upi'), num = cleanUpiId(f.value).split('@')[0].replace(/^\+?91(?=\d{10}$)/, '');
                f.value = num + b.getAttribute('data-upi-handle'); onInput(); f.focus();
            });
        });
    }

    window.SLAPay = { PAY_DEFAULTS: PAY_DEFAULTS, isUpiId: isUpiId, isMobileOnly: isMobileOnly, cleanText: cleanText, normAmount: normAmount,
        buildUpiLink: buildUpiLink, validate: validate, mergeSettings: mergeSettings, applyQuery: applyQuery, shareLink: shareLink, rupees: rupees, qrMatrix: qrMatrix, logoModules: logoModules };

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
