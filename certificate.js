/* get-certificate.html: frontend-only certificate generator (2026-12-01).
 *
 * Flow: the attendee types the session code (shared at the end of a live session) + their name.
 * The code is checked against data.json -> certificate.sessions[].codeHash (SHA-256 of "sla-cert:" + the
 * normalised code), so the codes themselves never sit in the repo. A random certificate number is made
 * (SLA-YYMMDD-XXXXXX), remembered in this browser for the same code + name, and the certificate is drawn
 * on a canvas over Images/certificate/certificate-bg.png (designed in Illustrator:
 * Documents\Super_Learner_Academy\_build\rollout\certificate.jsx). Downloads: PNG, JPG or a one-page A4 PDF
 * built here (JPEG inside a minimal PDF, no library).
 *
 * Honest limits (until a backend exists): the check runs in the browser, so it only stops casual misuse;
 * certificate numbers are not stored anywhere online, so they can't be verified yet.
 * Download log (2026-12-13): when site-settings.json -> downloadLogEndpoint holds the Apps Script /exec URL
 * (google-apps-script-downloads.js), every download sends { type, name as typed, batch, date, certNo, format, page }
 * to the "SLA Certificate Downloads" Google Sheet (fire-and-forget, never blocks the download; the code is never sent).
 * Empty endpoint = nothing is sent. GA4 still gets only "certificate_create" / "certificate_download" (format), never the name.
 * New session code: node scripts/cert-code-hash.js YOURCODE  -> paste the hash into data.json.
 */
(function () {
    'use strict';

    // Positions in the 3508 x 2480 background (measured from the Illustrator sample layer, 2x artboard px).
    var SPEC = {
        w: 3508, h: 2480, bg: 'Images/certificate/certificate-bg.png',
        name: { x: 2174, y: 1100, maxW: 1800, size: 184, min: 90, weight: 800, family: '"Montserrat Alternates", "Poppins", sans-serif', color: '#3A5BFF', align: 'center' },
        workshop: { x: 2174, y: 1436, maxW: 2160, size: 76, min: 44, weight: 600, family: '"Poppins", sans-serif', color: '#141A3A', align: 'center' },
        date: { x: 2174, y: 1549, maxW: 2160, size: 60, min: 40, weight: 400, family: '"Poppins", sans-serif', color: '#555B7A', align: 'center' },
        certNo: { x: 2042, y: 2022, maxW: 640, size: 52, min: 34, weight: 600, family: '"Poppins", sans-serif', color: '#141A3A', align: 'left' },
        issued: { x: 2042, y: 2215, maxW: 640, size: 44, min: 30, weight: 600, family: '"Poppins", sans-serif', color: '#141A3A', align: 'left' }
    };
    var HASH_PREFIX = 'sla-cert:';
    var ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no 0/O, 1/I/L
    var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    var DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

    // ---------------- SHA-256 (pure JS, so it also works where crypto.subtle is missing)
    function sha256(str) {
        var bytes = utf8(str), K = [], H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
        var primes = [], n = 2, i, j;
        while (primes.length < 64) { var p = true; for (j = 0; j < primes.length && primes[j] * primes[j] <= n; j++) if (n % primes[j] === 0) { p = false; break; } if (p) primes.push(n); n++; }
        for (i = 0; i < 64; i++) K[i] = (Math.pow(primes[i], 1 / 3) % 1) * 4294967296 | 0;
        var l = bytes.length, withOne = l + 1, total = Math.ceil((withOne + 8) / 64) * 64, m = new Uint8Array(total);
        m.set(bytes); m[l] = 0x80;
        var bits = l * 8; m[total - 4] = bits >>> 24; m[total - 3] = bits >>> 16 & 255; m[total - 2] = bits >>> 8 & 255; m[total - 1] = bits & 255;
        m[total - 5] = Math.floor(bits / 4294967296) & 255;
        var w = new Array(64);
        for (var off = 0; off < total; off += 64) {
            for (i = 0; i < 16; i++) w[i] = (m[off + i * 4] << 24) | (m[off + i * 4 + 1] << 16) | (m[off + i * 4 + 2] << 8) | m[off + i * 4 + 3];
            for (i = 16; i < 64; i++) {
                var a0 = w[i - 15], a1 = w[i - 2];
                var s0 = ror(a0, 7) ^ ror(a0, 18) ^ (a0 >>> 3), s1 = ror(a1, 17) ^ ror(a1, 19) ^ (a1 >>> 10);
                w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
            }
            var a = H[0], b = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
            for (i = 0; i < 64; i++) {
                var t1 = (h + (ror(e, 6) ^ ror(e, 11) ^ ror(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0;
                var t2 = ((ror(a, 2) ^ ror(a, 13) ^ ror(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
                h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
            }
            H[0] = (H[0] + a) | 0; H[1] = (H[1] + b) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0;
            H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
        }
        return H.map(function (x) { return ('00000000' + (x >>> 0).toString(16)).slice(-8); }).join('');
    }
    function ror(x, n) { return (x >>> n) | (x << (32 - n)); }
    function utf8(str) {
        var out = [], i, c;
        for (i = 0; i < str.length; i++) {
            c = str.charCodeAt(i);
            if (c >= 0xd800 && c < 0xdc00 && i + 1 < str.length) { c = 0x10000 + ((c - 0xd800) << 10) + (str.charCodeAt(++i) - 0xdc00); }
            if (c < 128) out.push(c);
            else if (c < 2048) out.push(192 | c >> 6, 128 | c & 63);
            else if (c < 65536) out.push(224 | c >> 12, 128 | c >> 6 & 63, 128 | c & 63);
            else out.push(240 | c >> 18, 128 | c >> 12 & 63, 128 | c >> 6 & 63, 128 | c & 63);
        }
        return out;
    }

    // ---------------- pure helpers (exposed on window.SLACert for tests)
    function normalizeCode(s) { return String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); }
    function codeHash(code) { return sha256(HASH_PREFIX + normalizeCode(code)); }

    function cleanName(s) {
        var n = String(s || '').replace(/[\u0000-\u001f<>{}\[\]\\|@#$%^*=+_~`"]/g, '').replace(/\s+/g, ' ').trim();
        // all lower- or all upper-case Latin names get Title Case ("priya sharma" -> "Priya Sharma")
        if (/^[A-Za-z .'-]+$/.test(n) && (n === n.toLowerCase() || n === n.toUpperCase())) {
            n = n.toLowerCase().replace(/(^|[\s'-])([a-z])/g, function (m, p, ch) { return p + ch.toUpperCase(); });
        }
        return n;
    }
    function nameError(n) {
        if (!n) return 'Please type your name.';
        if (n.length > 60) return 'Please keep the name under 60 characters.';
        var letters = n.match(/\p{L}/gu);
        if (!letters || letters.length < 2) return 'Please type your full name.';
        return '';
    }

    function todayISO(d) {
        d = d || new Date();
        return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
    }
    function parseISO(iso) { var p = String(iso).split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
    function formatDate(iso, weekday) {
        var d = parseISO(iso);
        if (isNaN(d.getTime())) return '';
        return (weekday ? DAYS[d.getDay()] + ', ' : '') + d.getDate() + ' ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear();
    }

    function findSession(code, sessions, today) {
        var h = codeHash(code), t = today || todayISO();
        if (!normalizeCode(code)) return { error: 'empty' };
        for (var i = 0; i < (sessions || []).length; i++) {
            var s = sessions[i];
            if (s && s.codeHash === h) {
                if (s.enabled === false) return { error: 'closed' };
                if (s.date && t < s.date) return { error: 'early' };
                if (s.openUntil && t > s.openUntil) return { error: 'closed' };
                return { session: s };
            }
        }
        return { error: 'nomatch' };
    }

    function randomChars(n) {
        var out = '', buf = new Uint32Array(n), i;
        if (window.crypto && window.crypto.getRandomValues) window.crypto.getRandomValues(buf);
        else for (i = 0; i < n; i++) buf[i] = Math.floor(Math.random() * 4294967296);
        for (i = 0; i < n; i++) out += ALPHABET[buf[i] % ALPHABET.length];
        return out;
    }
    function makeCertNo(sessionDate) {
        var ymd = String(sessionDate || todayISO()).replace(/-/g, '').slice(2);
        return 'SLA-' + ymd + '-' + randomChars(6);
    }
    function storageKey(hash, name) { return 'sla_cert_' + hash.slice(0, 12) + '_' + name.toLowerCase(); }
    function certNoFor(session, name) {
        var key = storageKey(session.codeHash, name), saved = null;
        try { saved = window.localStorage.getItem(key); } catch (e) { /* private mode */ }
        if (saved && /^SLA-\d{6}-[A-Z2-9]{6}$/.test(saved)) return saved;
        var no = makeCertNo(session.date);
        try { window.localStorage.setItem(key, no); } catch (e) { /* ignore */ }
        return no;
    }

    // ---------------- PDF: one A4 landscape page with the JPEG filling it (no library)
    function jpegToPdf(jpg, pxW, pxH) {
        var PW = '841.89', PH = '595.28', chunks = [], offsets = [], len = 0;
        function add(x) { var b = typeof x === 'string' ? ascii(x) : x; chunks.push(b); len += b.length; }
        function obj(n, body) { offsets[n] = len; add(n + ' 0 obj\n' + body + '\nendobj\n'); }
        add('%PDF-1.4\n'); add(new Uint8Array([37, 226, 227, 207, 211, 10]));
        obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
        obj(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
        obj(3, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + PW + ' ' + PH + '] /Resources << /XObject << /Im0 4 0 R >> /ProcSet [/PDF /ImageC] >> /Contents 5 0 R >>');
        offsets[4] = len;
        add('4 0 obj\n<< /Type /XObject /Subtype /Image /Width ' + pxW + ' /Height ' + pxH + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + jpg.length + ' >>\nstream\n');
        add(jpg); add('\nendstream\nendobj\n');
        var content = 'q ' + PW + ' 0 0 ' + PH + ' 0 0 cm /Im0 Do Q';
        obj(5, '<< /Length ' + content.length + ' >>\nstream\n' + content + '\nendstream');
        obj(6, '<< /Title (Super Learner Academy Certificate) /Producer (superlearneracademy.in) >>');
        var xref = len, x = 'xref\n0 7\n0000000000 65535 f \n';
        for (var i = 1; i <= 6; i++) x += ('0000000000' + offsets[i]).slice(-10) + ' 00000 n \n';
        add(x + 'trailer\n<< /Size 7 /Root 1 0 R /Info 6 0 R >>\nstartxref\n' + xref + '\n%%EOF\n');
        var out = new Uint8Array(len), p = 0;
        chunks.forEach(function (c) { out.set(c, p); p += c.length; });
        return out;
    }
    function ascii(s) { var b = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) b[i] = s.charCodeAt(i) & 255; return b; }

    // ---------------- drawing
    function fitText(ctx, text, f) {
        var size = f.size;
        ctx.font = f.weight + ' ' + size + 'px ' + f.family;
        while (ctx.measureText(text).width > f.maxW && size > f.min) { size -= 4; ctx.font = f.weight + ' ' + size + 'px ' + f.family; }
        return size;
    }
    function drawText(ctx, text, f) {
        fitText(ctx, text, f);
        ctx.fillStyle = f.color; ctx.textAlign = f.align; ctx.textBaseline = 'alphabetic';
        ctx.fillText(text, f.x, f.y, f.maxW);
    }
    function drawCertificate(canvas, bg, d) {
        canvas.width = SPEC.w; canvas.height = SPEC.h;
        var ctx = canvas.getContext('2d');
        ctx.drawImage(bg, 0, 0, SPEC.w, SPEC.h);
        drawText(ctx, d.name, SPEC.name);
        drawText(ctx, d.workshop, SPEC.workshop);
        drawText(ctx, 'held on ' + (d.heldOn || formatDate(d.date, true)), SPEC.date); // heldOn: optional text for multi-day batches, e.g. "5, 6 & 8 December 2026"
        drawText(ctx, d.certNo, SPEC.certNo);
        drawText(ctx, formatDate(d.issued, false), SPEC.issued);
    }

    function fileBase(name) { return 'SLA-Certificate-' + (name.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'Learner'); }
    function saveBlob(blob, filename) {
        var url = URL.createObjectURL(blob), a = document.createElement('a');
        a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
    }
    // ---------------- download log -> Google Sheet (shared with medal.js)
    function validLogUrl(u) {
        u = String(u || '').trim();
        return /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]{20,}\/exec$/.test(u) ? u : '';
    }
    function deviceType() {
        var w = window.innerWidth || 1024;
        return w < 700 ? 'mobile' : w < 1100 ? 'tablet' : 'desktop';
    }
    function logDownload(url, row) {
        url = validLogUrl(url);
        if (!url || !row || !row.name) return false;
        var body = {}, k;
        for (k in row) body[k] = row[k];
        body.page = body.page || (location.pathname + location.search).slice(0, 120);
        body.device = body.device || deviceType();
        try {
            // text/plain + no-cors = no CORS pre-flight (same as lead-form.js); keepalive survives the download navigation
            fetch(url, { method: 'POST', mode: 'no-cors', keepalive: true, headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) }).catch(function () {});
            return true;
        } catch (e) { return false; }
    }
    function track(name, params) { try { if (typeof window.gtag === 'function') window.gtag('event', name, params || {}); } catch (e) { /* ignore */ } }

    // ---------------- page wiring
    function init() {
        var form = document.getElementById('cert-form');
        if (!form) return;
        var codeIn = document.getElementById('cert-code'), nameIn = document.getElementById('cert-name');
        var msg = document.getElementById('cert-msg'), btn = document.getElementById('cert-submit');
        var result = document.getElementById('cert-result'), canvas = document.getElementById('cert-canvas');
        var noOut = document.getElementById('cert-no'), editBtn = document.getElementById('cert-edit');
        var cfg = null, bg = null, current = null, fails = 0, lockUntil = 0, logUrl = '';

        function say(text, kind) { msg.textContent = text; msg.className = 'cert-msg' + (kind ? ' is-' + kind : ''); msg.hidden = !text; }

        // site-settings.json (Pages CMS) is laid over data.json -> certificate (see applyCertSettings).
        var settingsReady = fetch('site-settings.json', { cache: 'no-cache' }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
        var cfgReady = fetch('data.json', { cache: 'no-cache' }).then(function (r) { return r.json(); })
            .then(function (d) { cfg = d.certificate || null; return settingsReady; })
            .then(function (s) { cfg = applyCertSettings(cfg, s); logUrl = validLogUrl(s && s.downloadLogEndpoint); })
            .catch(function () { cfg = null; });
        function loadBg() {
            if (bg) return Promise.resolve(bg);
            return new Promise(function (res, rej) { var im = new Image(); im.onload = function () { bg = im; res(im); }; im.onerror = rej; im.src = SPEC.bg; });
        }
        function loadFonts() {
            if (!document.fonts || !document.fonts.load) return Promise.resolve();
            return Promise.all(['800 100px "Montserrat Alternates"', '600 100px Poppins', '400 100px Poppins'].map(function (f) { return document.fonts.load(f); })).catch(function () {});
        }

        form.addEventListener('submit', function (ev) {
            ev.preventDefault();
            if (Date.now() < lockUntil) { say('Too many wrong codes. Please wait 30 seconds and check the code again.', 'error'); return; }
            var name = cleanName(nameIn.value), nErr = nameError(name);
            if (!normalizeCode(codeIn.value)) { say('Please type the session code.', 'error'); codeIn.focus(); return; }
            if (nErr) { say(nErr, 'error'); nameIn.focus(); return; }
            btn.disabled = true; say('Checking your code…');
            cfgReady.then(function () {
                if (!cfg || cfg.enabled === false) throw { user: 'Certificates are not open right now. Please try again after your session, or message us.' };
                var r = findSession(codeIn.value, cfg.sessions);
                if (r.error) {
                    if (r.error === 'nomatch' && ++fails >= 5) { lockUntil = Date.now() + 30000; fails = 0; }
                    throw { user: { nomatch: 'This code doesn’t match a session. Check the code shared at the end of your session (letters and numbers only).',
                        early: 'This code opens after the session ends. Please try again after the session.',
                        closed: 'Certificates for this session are closed. Please message us and we’ll help.', empty: 'Please type the session code.' }[r.error] };
                }
                fails = 0;
                var s = r.session;
                current = { name: name, typed: String(nameIn.value || '').trim().slice(0, 80), workshop: s.workshop || 'Super Learner Live Workshop', date: s.date, heldOn: s.heldOn || '', issued: todayISO(), certNo: certNoFor(s, name) };
                return Promise.all([loadBg(), loadFonts()]);
            }).then(function () {
                drawCertificate(canvas, bg, current);
                nameIn.value = current.name;
                noOut.textContent = current.certNo;
                result.hidden = false; form.closest('.cert-card').classList.add('is-done');
                say('');
                track('certificate_create', { workshop_date: current.date });
                result.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }).catch(function (e) {
                say(e && e.user ? e.user : 'Something went wrong while making the certificate. Please refresh the page and try again.', 'error');
            }).then(function () { btn.disabled = false; });
        });

        editBtn.addEventListener('click', function () { result.hidden = true; form.closest('.cert-card').classList.remove('is-done'); nameIn.focus(); });

        Array.prototype.forEach.call(document.querySelectorAll('[data-cert-download]'), function (b) {
            b.addEventListener('click', function () {
                if (!current) return;
                var fmt = b.getAttribute('data-cert-download'), base = fileBase(current.name);
                if (fmt === 'png') canvas.toBlob(function (blob) { saveBlob(blob, base + '.png'); }, 'image/png');
                else canvas.toBlob(function (blob) {
                    if (fmt === 'jpg') { saveBlob(blob, base + '.jpg'); return; }
                    blob.arrayBuffer().then(function (buf) { saveBlob(new Blob([jpegToPdf(new Uint8Array(buf), SPEC.w, SPEC.h)], { type: 'application/pdf' }), base + '.pdf'); });
                }, 'image/jpeg', 0.92);
                track('certificate_download', { format: fmt });
                logDownload(logUrl, { type: 'certificate', name: current.name, typed: current.typed, batch: current.workshop, date: current.date, certNo: current.certNo, format: fmt });
            });
        });
    }

    /**
     * site-settings.json (2026-12-10, edited in Pages CMS): certificatePageOpen (true/false) and certificateBatches[]
     * ({ codeHash, workshop, date, heldOn, openUntil }) replace data.json -> certificate.enabled / sessions.
     * The list replaces the data.json sessions completely (deleting a batch in the form really closes it).
     * Invalid batches are skipped; no settings file = data.json as before. Never the code itself: only its hash.
     */
    function applyCertSettings(cert, s) {
        var out = {}, k;
        for (k in (cert || {})) out[k] = cert[k];
        if (!s || typeof s !== 'object') return cert ? out : null;
        if (typeof s.certificatePageOpen === 'boolean') out.enabled = s.certificatePageOpen;
        if (Array.isArray(s.certificateBatches)) {
            var day = /^\d{4}-\d{2}-\d{2}$/;
            out.sessions = s.certificateBatches.filter(function (b) {
                return b && /^[0-9a-f]{64}$/.test(String(b.codeHash || '').trim()) && day.test(String(b.date || '')) &&
                    (!b.openUntil || day.test(String(b.openUntil))) && String(b.workshop || '').trim();
            }).map(function (b) {
                var o = { codeHash: String(b.codeHash).trim(), workshop: String(b.workshop).trim(), date: b.date };
                if (b.heldOn && String(b.heldOn).trim()) o.heldOn = String(b.heldOn).trim();
                if (b.openUntil) o.openUntil = b.openUntil;
                return o;
            });
        }
        return out;
    }

    window.SLACert = { SPEC: SPEC, sha256: sha256, normalizeCode: normalizeCode, codeHash: codeHash, cleanName: cleanName, nameError: nameError, applyCertSettings: applyCertSettings,
        formatDate: formatDate, todayISO: todayISO, validLogUrl: validLogUrl, logDownload: logDownload, deviceType: deviceType, findSession: findSession, makeCertNo: makeCertNo, certNoFor: certNoFor, jpegToPdf: jpegToPdf, fileBase: fileBase, drawCertificate: drawCertificate };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
