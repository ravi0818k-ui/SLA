/* get-medal.html: frontend-only "Super Memory Champion" medal (2026-12-13).
 *
 * For the most active participants of a live session: the coach gives them a separate MEDAL code (not the
 * certificate code). The code is checked against site-settings.json -> medalBatches[].codeHash
 * (SHA-256 of "sla-medal:" + the normalised code, made on cert-code.html with "Medal" picked), so a certificate
 * code never opens a medal and the codes themselves never sit in the repo.
 * The medal is drawn on a 2160 x 2160 canvas over Images/medal/medal-bg.jpg (designed in Illustrator:
 * Documents\Super_Learner_Academy\02_Sessions_and_Teaching\Medal\SLA_Medal_Template.ai, built by
 * _build\rollout\medal.jsx). The title, name and batch line are written by this file (MEDAL_SPEC, measured from the
 * .ai's "Sample text" layer at 2x). Downloads: PNG or JPG (square, for WhatsApp / Instagram).
 * Download log: same as certificates (certificate.js logDownload -> site-settings downloadLogEndpoint -> Google Sheet),
 * with type "medal". Needs certificate.js loaded first (window.SLACert: sha256, cleanName, nameError, logDownload).
 */
(function () {
    'use strict';

    var MEDAL_SPEC = {
        w: 2160, h: 2160, bg: 'Images/medal/medal-bg.jpg',
        title1: { x: 1080, y: 1538, maxW: 660, size: 72, min: 40, weight: 800, family: '"Montserrat Alternates", "Poppins", sans-serif', color: '#3A5BFF', align: 'center' },
        title2: { x: 1080, y: 1615, maxW: 660, size: 72, min: 40, weight: 800, family: '"Montserrat Alternates", "Poppins", sans-serif', color: '#3A5BFF', align: 'center' },
        title1Only: { x: 1080, y: 1590, maxW: 660, size: 80, min: 40, weight: 800, family: '"Montserrat Alternates", "Poppins", sans-serif', color: '#3A5BFF', align: 'center' },
        name: { x: 1080, y: 1731, maxW: 620, size: 60, min: 32, weight: 600, family: '"Poppins", sans-serif', color: '#141A3A', align: 'center' },
        footer: { x: 1080, y: 1845, maxW: 500, size: 30, min: 20, weight: 500, family: '"Poppins", sans-serif', color: '#8A5A0A', align: 'center' }
    };
    var HASH_PREFIX = 'sla-medal:';
    var DEFAULT_TITLE = 'Super Memory Champion';
    var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

    function C() { return window.SLACert; }
    function medalHash(code) { return C().sha256(HASH_PREFIX + C().normalizeCode(code)); }

    // "Super Memory Champion" -> ["SUPER MEMORY", "CHAMPION"]; "A|B" splits where the admin says; one word = one line.
    function titleLines(t) {
        t = String(t || DEFAULT_TITLE).replace(/\s+/g, ' ').trim().toUpperCase().slice(0, 40) || DEFAULT_TITLE.toUpperCase();
        if (t.indexOf('|') >= 0) { var p = t.split('|'); return [p[0].trim(), p.slice(1).join(' ').trim()].filter(Boolean); }
        var w = t.split(' ');
        if (w.length < 2) return [t];
        return [w.slice(0, -1).join(' '), w[w.length - 1]];
    }
    function footerLine(b) {
        if (b && b.footer) return String(b.footer).trim().slice(0, 60);
        var p = String((b && b.date) || '').split('-');
        var m = MONTHS[(+p[1] || 0) - 1];
        return 'Super Learner Academy' + (m ? ' · ' + m + ' ' + p[0] : '');
    }

    function findBatch(code, batches, today) {
        if (!C().normalizeCode(code)) return { error: 'empty' };
        var h = medalHash(code), t = today || C().todayISO();
        for (var i = 0; i < (batches || []).length; i++) {
            var b = batches[i];
            if (b && b.codeHash === h) {
                if (b.date && t < b.date) return { error: 'early' };
                if (b.openUntil && t > b.openUntil) return { error: 'closed' };
                return { batch: b };
            }
        }
        return { error: 'nomatch' };
    }

    // site-settings.json (Pages CMS): medalPageOpen + medalBatches[] ({ codeHash, title, date, openUntil, footer }).
    function applyMedalSettings(s) {
        var out = { enabled: false, batches: [] };
        if (!s || typeof s !== 'object') return out;
        out.enabled = s.medalPageOpen === true;
        var day = /^\d{4}-\d{2}-\d{2}$/;
        if (Array.isArray(s.medalBatches)) {
            out.batches = s.medalBatches.filter(function (b) {
                return b && /^[0-9a-f]{64}$/.test(String(b.codeHash || '').trim()) && day.test(String(b.date || '')) && (!b.openUntil || day.test(String(b.openUntil)));
            }).map(function (b) {
                var o = { codeHash: String(b.codeHash).trim(), date: b.date, title: String(b.title || DEFAULT_TITLE).trim() || DEFAULT_TITLE };
                if (b.openUntil) o.openUntil = b.openUntil;
                if (b.footer && String(b.footer).trim()) o.footer = String(b.footer).trim();
                return o;
            });
        }
        return out;
    }

    function drawText(ctx, text, f) {
        var size = f.size;
        ctx.font = f.weight + ' ' + size + 'px ' + f.family;
        while (ctx.measureText(text).width > f.maxW && size > f.min) { size -= 2; ctx.font = f.weight + ' ' + size + 'px ' + f.family; }
        ctx.fillStyle = f.color; ctx.textAlign = f.align; ctx.textBaseline = 'alphabetic';
        ctx.fillText(text, f.x, f.y, f.maxW);
        return size;
    }
    function drawMedal(canvas, bg, d) {
        canvas.width = MEDAL_SPEC.w; canvas.height = MEDAL_SPEC.h;
        var ctx = canvas.getContext('2d'), lines = titleLines(d.title);
        ctx.drawImage(bg, 0, 0, MEDAL_SPEC.w, MEDAL_SPEC.h);
        if (lines.length === 1) drawText(ctx, lines[0], MEDAL_SPEC.title1Only);
        else {
            // both title lines get the same (smaller of the two) size so they look like one block
            var s1 = fitSize(ctx, lines[0], MEDAL_SPEC.title1), s2 = fitSize(ctx, lines[1], MEDAL_SPEC.title2), s = Math.min(s1, s2);
            drawText(ctx, lines[0], withSize(MEDAL_SPEC.title1, s));
            drawText(ctx, lines[1], withSize(MEDAL_SPEC.title2, s));
        }
        drawText(ctx, d.name, MEDAL_SPEC.name);
        drawText(ctx, footerLine(d), MEDAL_SPEC.footer);
    }
    function fitSize(ctx, text, f) {
        var size = f.size; ctx.font = f.weight + ' ' + size + 'px ' + f.family;
        while (ctx.measureText(text).width > f.maxW && size > f.min) { size -= 2; ctx.font = f.weight + ' ' + size + 'px ' + f.family; }
        return size;
    }
    function withSize(f, s) { var o = {}, k; for (k in f) o[k] = f[k]; o.size = s; return o; }

    function fileBase(name) { return 'SLA-Medal-' + (String(name).replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'Champion'); }
    function saveBlob(blob, filename) {
        var url = URL.createObjectURL(blob), a = document.createElement('a');
        a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
    }
    function track(name, params) { try { if (typeof window.gtag === 'function') window.gtag('event', name, params || {}); } catch (e) { /* ignore */ } }

    function init() {
        var form = document.getElementById('medal-form');
        if (!form || !C()) return;
        var codeIn = document.getElementById('medal-code'), nameIn = document.getElementById('medal-name');
        var msg = document.getElementById('medal-msg'), btn = document.getElementById('medal-submit');
        var result = document.getElementById('medal-result'), canvas = document.getElementById('medal-canvas');
        var editBtn = document.getElementById('medal-edit');
        var cfg = null, logUrl = '', bg = null, current = null, fails = 0, lockUntil = 0;

        function say(text, kind) { msg.textContent = text; msg.className = 'cert-msg' + (kind ? ' is-' + kind : ''); msg.hidden = !text; }
        var ready = fetch('site-settings.json', { cache: 'no-cache' }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; })
            .then(function (s) { cfg = applyMedalSettings(s); logUrl = C().validLogUrl(s && s.downloadLogEndpoint); });
        function loadBg() {
            if (bg) return Promise.resolve(bg);
            return new Promise(function (res, rej) { var im = new Image(); im.onload = function () { bg = im; res(im); }; im.onerror = rej; im.src = MEDAL_SPEC.bg; });
        }
        function loadFonts() {
            if (!document.fonts || !document.fonts.load) return Promise.resolve();
            return Promise.all(['800 100px "Montserrat Alternates"', '600 100px Poppins', '500 100px Poppins'].map(function (f) { return document.fonts.load(f); })).catch(function () {});
        }

        form.addEventListener('submit', function (ev) {
            ev.preventDefault();
            if (Date.now() < lockUntil) { say('Too many wrong codes. Please wait 30 seconds and check the code again.', 'error'); return; }
            var typed = String(nameIn.value || '').trim().slice(0, 80), name = C().cleanName(nameIn.value), nErr = C().nameError(name);
            if (!C().normalizeCode(codeIn.value)) { say('Please type your medal code.', 'error'); codeIn.focus(); return; }
            if (nErr) { say(nErr, 'error'); nameIn.focus(); return; }
            btn.disabled = true; say('Checking your code…');
            ready.then(function () {
                if (!cfg || !cfg.enabled) throw { user: 'Medals are not open right now. Please try again later, or message us.' };
                var r = findBatch(codeIn.value, cfg.batches);
                if (r.error) {
                    if (r.error === 'nomatch' && ++fails >= 5) { lockUntil = Date.now() + 30000; fails = 0; }
                    throw { user: { nomatch: 'This code doesn’t match a medal. Medal codes are given only to the winners, separately from the certificate code. Check the code the coach sent you.',
                        early: 'This medal code opens after the session. Please try again later.',
                        closed: 'Medals for this session are closed. Please message us and we’ll help.', empty: 'Please type your medal code.' }[r.error] };
                }
                fails = 0;
                var b = r.batch;
                current = { name: name, typed: typed, title: b.title, date: b.date, footer: b.footer || '' };
                return Promise.all([loadBg(), loadFonts()]);
            }).then(function () {
                drawMedal(canvas, bg, current);
                nameIn.value = current.name;
                result.hidden = false; form.closest('.cert-card').classList.add('is-done');
                say('');
                track('medal_create', { batch_date: current.date });
                result.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }).catch(function (e) {
                say(e && e.user ? e.user : 'Something went wrong while making the medal. Please refresh the page and try again.', 'error');
            }).then(function () { btn.disabled = false; });
        });

        editBtn.addEventListener('click', function () { result.hidden = true; form.closest('.cert-card').classList.remove('is-done'); nameIn.focus(); });

        Array.prototype.forEach.call(document.querySelectorAll('[data-medal-download]'), function (b) {
            b.addEventListener('click', function () {
                if (!current) return;
                var fmt = b.getAttribute('data-medal-download'), base = fileBase(current.name);
                if (fmt === 'png') canvas.toBlob(function (blob) { saveBlob(blob, base + '.png'); }, 'image/png');
                else canvas.toBlob(function (blob) { saveBlob(blob, base + '.jpg'); }, 'image/jpeg', 0.92);
                track('medal_download', { format: fmt });
                C().logDownload(logUrl, { type: 'medal', name: current.name, typed: current.typed, batch: footerLine(current), date: current.date, title: current.title, format: fmt });
            });
        });
    }

    window.SLAMedal = { MEDAL_SPEC: MEDAL_SPEC, HASH_PREFIX: HASH_PREFIX, medalHash: medalHash, titleLines: titleLines, footerLine: footerLine,
        findBatch: findBatch, applyMedalSettings: applyMedalSettings, drawMedal: drawMedal, fileBase: fileBase };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
