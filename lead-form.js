/**
 * Free-registration popup (2026-11-28). Loaded on demand by script.js initLeadForm() in free mode only.
 * Collects Student/Parent, name, WhatsApp number, optional email and class, posts it to the Google Sheet
 * web app (data.json leadForm.endpoint, google-apps-script-leads.js), then opens the clicked button's link
 * (the thank-you page, which counts the Google Ads conversion). Wording and class choices come from data.json leadForm.
 * Never blocks a sign-up: if saving fails or takes longer than leadForm.timeoutMs, the visitor still moves on.
 *
 * PAID MODE (2026-12-09, data.json paidLeadForm): script.js initPaidLeadForm() calls open(checkoutUrl, { mode: 'paid' }).
 * Same fields and the same Google Sheet, but the row is tagged "[paid99-form ₹99]" in the Page column (no Apps Script
 * change needed), the wording comes from paidLeadForm.copy, and on submit the SuperProfile checkout opens in a NEW tab.
 * The tab is opened synchronously inside the submit handler (popup blockers allow that) and pointed at the checkout once
 * the save resolves or after paidLeadForm.timeoutMs, so a slow/failed save never blocks payment. The success panel
 * always shows a "Pay now" link too, in case the new tab was blocked. The free-mode path below is unchanged.
 *
 * RAZORPAY (2026-12-12, site-settings.json paymentGateway "razorpay"): script.js passes opts.razorpay = { endpoint, load }.
 * Then submit saves the same row in the background (tagged "[paid99-razorpay ₹99]") and opens the Razorpay modal ON THIS
 * PAGE (razorpay.js SLARazorpay.pay, no new tab); wording comes from data.json razorpay.copy laid over paidLeadForm.copy.
 * Verified payment -> thank-you page. Cancel / failure / error -> a message in the form, and the button works again.
 *
 * FIT CHECK (2026-12-15, data.fitCheck.enabled = site-settings.json "fitCheck"): before the form, fit-check.js asks
 * "Is this workshop right for you?" (who + 4 questions, English/Hindi). Its answers pre-fill "who" and go to the sheet
 * as payload.fit ("Fit check" column). Passed once per visit (sessionStorage sla_fit). If fit-check.js fails to load,
 * the form opens as before: the check never blocks a registration.
 *
 * OUTSIDE INDIA (2026-12-26, site-settings.json intlEnabled / intlPrice / intlPaymentLink): script.js calls
 * open(href, { mode: 'paid', intl: { price, currency, code, link } ... }). The form then shows the US-dollar price, a
 * WhatsApp box for any country ("+<country code> number", stored as "+14155550123"), wording from data.json intl.copy,
 * and either Razorpay in USD (region "intl") or, when intlPaymentLink is set, that link in a new tab.
 */
(function () {
    'use strict';

    var TRACK_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'gclid', 'fbclid', 'gbraid', 'wbraid'];
    var STORE_KEY = 'sla_lead_tracking';
    var state = { root: null, lastFocus: null, target: '', busy: false, mode: 'free', builtMode: '', onCheckout: null, razorpay: null, fit: null, intl: null };
    var FIT_SRC = (function () {
        var s = document.currentScript && document.currentScript.src;
        return s ? s.replace(/lead-form\.js(\?[^#]*)?$/, 'fit-check.js$1') : 'fit-check.js';
    })();
    var fitLoading = null;

    // ---------- pure helpers (tested) ----------

    /** "+91 98765-43210", "098765 43210", "9876543210" -> "9876543210"; anything else -> "". Same rule as the Apps Script. */
    function normalizePhone(v) {
        var d = String(v || '').replace(/\D/g, '');
        if (d.length === 12 && d.indexOf('91') === 0) d = d.slice(2);
        if (d.length === 11 && d.charAt(0) === '0') d = d.slice(1);
        return /^[6-9]\d{9}$/.test(d) ? d : '';
    }

    /**
     * Cleans the WhatsApp box while typing / on autofill: digits only, and a saved number's
     * "+91", "91", "0091" or "0" in front is cut off at once, so a child sees just the 10 digits.
     * An 11-digit number starting with 91 is left alone: someone may still be typing "+91…".
     */
    function cleanPhoneInput(v) {
        var d = String(v || '').replace(/\D/g, '');
        if (d.length > 12 && d.indexOf('0091') === 0) d = d.slice(4);
        if (d.length >= 12 && d.indexOf('91') === 0) d = d.slice(2);
        else if (d.length >= 11 && d.charAt(0) === '0') d = d.slice(1);
        if (d.length > 10 && !(d.length === 11 && d.indexOf('91') === 0)) d = d.slice(0, 10);
        return d;
    }

    /**
     * Outside-India WhatsApp number -> "+<country code><number>" (8-15 digits, no leading 0), e.g.
     * "+1 (415) 555-0123" -> "+14155550123", "0044 7700 900123" -> "+447700900123"; anything else -> "".
     */
    function normalizeIntlPhone(v) {
        var d = String(v || '').replace(/\D/g, '');
        if (d.indexOf('00') === 0) d = d.slice(2);
        return /^[1-9]\d{7,14}$/.test(d) ? '+' + d : '';
    }

    /** Outside-India box while typing: digits, spaces and one leading +; at most 20 characters. */
    function cleanIntlPhoneInput(v) {
        var s = String(v || '');
        var plus = /^\s*\+/.test(s);
        var body = s.replace(/[-().\/]/g, ' ').replace(/[^\d ]/g, '').replace(/\s+/g, ' ').replace(/^ /, '');
        return ((plus ? '+' : '') + body).slice(0, 20);
    }

    /**
     * Typed class -> what the sheet stores. mode "number": 1-12 only ("10", "10th", "class 10" -> "Class 10").
     * mode "text": a class number becomes "Class N", anything else ("College", "B.Com") is kept as typed.
     * Returns "" when it isn't usable.
     */
    function normalizeClass(v, mode) {
        var s = String(v || '').replace(/\s+/g, ' ').trim();
        var m = s.match(/^(?:class|kaksha|कक्षा)?\s*(\d{1,2})\s*(?:st|nd|rd|th|वीं|वी)?$/i);
        if (m) {
            var n = parseInt(m[1], 10);
            return n >= 1 && n <= 12 ? 'Class ' + n : '';
        }
        if (mode === 'number') return '';
        return s.length >= 2 ? s.slice(0, 30) : '';
    }

    function isEmail(v) {
        return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v || '').trim());
    }

    /** Returns { field: errorKey } for every problem; empty object = valid. */
    function validate(values, set, intl, blockedDial) {
        var err = {};
        var mode = (set && set.classInput) || 'text';
        if (set.who && !values.who) err.who = 'errWho';
        if (!String(values.name || '').trim()) err.name = 'errName';
        var ph = intl ? normalizeIntlPhone(values.phone) : normalizePhone(values.phone);
        if (!ph) err.phone = 'errPhone';
        // Country check (2026-12-27): a WhatsApp number from a blocked country (e.g. +92) can't book.
        else if (intl && (blockedDial || []).some(function (d) { return ph.indexOf('+' + d) === 0; })) err.phone = 'errRegion';
        if (String(values.email || '').trim() && !isEmail(values.email)) err.email = 'errEmail';
        if (mode === 'chips') { if (!values.klass) err.klass = 'errClass'; }
        else if (!normalizeClass(values.klass, mode)) err.klass = mode === 'number' ? 'errClassNum' : 'errClass';
        return err;
    }

    /** Page language -> copy key: hi (Devanagari), hinglish (hi-Latn), en (everything else). */
    function pickLang(lang) {
        lang = String(lang || '').toLowerCase();
        if (lang === 'hi') return 'hi';
        if (lang.indexOf('hi') === 0) return 'hinglish';
        return 'en';
    }

    function pickSet(cfg, name) {
        var sets = (cfg && cfg.sets) || {};
        return sets[name] || sets.all || { who: true, whoDefault: '', classInput: 'text' };
    }

    /** First-touch ad parameters: kept for the visit so they survive moving between pages. */
    function collectTracking(search) {
        var saved = {};
        try { saved = JSON.parse(sessionStorage.getItem(STORE_KEY) || '{}') || {}; } catch (e) { saved = {}; }
        var params;
        try { params = new URLSearchParams(search || ''); } catch (e) { params = null; }
        var fresh = {};
        TRACK_KEYS.forEach(function (k) { var v = params && params.get(k); if (v) fresh[k] = v.slice(0, 200); });
        var out = Object.keys(fresh).length ? fresh : saved;
        try { sessionStorage.setItem(STORE_KEY, JSON.stringify(out)); } catch (e) { /* storage off */ }
        return out;
    }

    // ---------- UI ----------

    function el(tag, cls, text) {
        var n = document.createElement(tag);
        if (cls) n.className = cls;
        if (text) n.textContent = text;
        return n;
    }

    function copyFor(cfg) {
        var all = (cfg && cfg.copy) || {};
        var k = pickLang(document.documentElement.getAttribute('lang'));
        var c = all[k] || all.en || {};
        var base = all.en || {};
        // Paid mode: paidLeadForm.copy (same languages) is laid over the normal wording; {price} = "₹99" from data.json.
        var paid = (cfg && cfg.paidCopy) || null;
        var pc = paid ? (paid[k] || {}) : {};
        var pbase = paid ? (paid.en || {}) : {};
        var price = (cfg && cfg.priceText) || '';
        return function (key) {
            var v = pc[key] !== undefined ? pc[key] : (c[key] !== undefined ? c[key] : (pbase[key] !== undefined ? pbase[key] : (base[key] !== undefined ? base[key] : key)));
            return typeof v === 'string' ? v.replace(/\{price\}/g, price) : v;
        };
    }

    function build(cfg) {
        var t = copyFor(cfg);
        var set = pickSet(cfg, document.documentElement.getAttribute('data-lead-form') || 'all');
        var names = (t('classNames') && typeof t('classNames') === 'object') ? t('classNames') : {};
        var root = el('div', 'slaf');
        root.setAttribute('hidden', '');
        root.innerHTML = '';
        var back = el('div', 'slaf-back');
        back.setAttribute('data-slaf-close', '');
        var panel = el('div', 'slaf-panel');
        panel.setAttribute('role', 'dialog');
        panel.setAttribute('aria-modal', 'true');
        panel.setAttribute('aria-labelledby', 'slaf-title');
        panel.setAttribute('aria-describedby', 'slaf-sub');

        var x = el('button', 'slaf-x');
        x.type = 'button';
        x.setAttribute('aria-label', t('close'));
        x.setAttribute('data-slaf-close', '');
        x.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>';
        panel.appendChild(x);

        var head = el('div', 'slaf-head');
        head.appendChild(el('p', 'slaf-chip', t('chip')));
        var h = el('h2', 'slaf-title', t('title')); h.id = 'slaf-title';
        head.appendChild(h);
        var sub = el('p', 'slaf-sub', t('sub')); sub.id = 'slaf-sub';
        head.appendChild(sub);
        panel.appendChild(head);

        var form = el('form', 'slaf-form');
        form.noValidate = true;
        form.setAttribute('autocomplete', 'on');

        // Who is filling this?
        if (set.who) {
            var fsWho = el('fieldset', 'slaf-field slaf-who');
            fsWho.setAttribute('data-field', 'who');
            fsWho.appendChild(el('legend', 'slaf-label', t('whoLabel')));
            // Two big full-width cards with a whole sentence each ("I'm a student / I will attend the class"):
            // a one-word "Student | Parent" toggle was hard for a 4th grader to read as a choice.
            var seg = el('div', 'slaf-seg');
            // Which cards: data.json sets.<page>.whoOptions (the master/all-audience pages add "Professional").
            var WHO = {
                Student: ['Student', t('studentTitle'), t('studentSub'), '🎒'],
                Parent: ['Parent', t('parentTitle'), t('parentSub'), '👪'],
                Professional: ['Professional', t('proTitle'), t('proSub'), '💼']
            };
            (set.whoOptions || ['Student', 'Parent']).filter(function (k) { return WHO[k]; }).map(function (k) { return WHO[k]; }).forEach(function (o) {
                var lab = el('label', 'slaf-seg-opt');
                var inp = el('input');
                inp.type = 'radio'; inp.name = 'who'; inp.value = o[0];
                if (set.whoDefault === o[0]) inp.checked = true;
                var face = el('span', 'slaf-seg-face');
                face.appendChild(el('span', 'slaf-radio'));
                face.appendChild(el('span', 'slaf-emoji', o[3]));
                var words = el('span', 'slaf-seg-words');
                words.appendChild(el('strong', '', o[1]));
                words.appendChild(el('small', '', o[2]));
                face.appendChild(words);
                lab.appendChild(inp); lab.appendChild(face);
                seg.appendChild(lab);
            });
            fsWho.appendChild(seg);
            fsWho.appendChild(errNode('who'));
            form.appendChild(fsWho);
        }

        form.appendChild(textField('name', t('nameLabel'), '', { type: 'text', autocomplete: 'name', placeholder: t('namePh'), maxLength: 80, required: true }));
        var intl = !!cfg.intl;
        var phone = intl
            ? textField('phone', t('phoneLabel'), '', { type: 'tel', autocomplete: 'tel', inputMode: 'tel', placeholder: t('phonePh'), maxLength: 20, required: true }, '🌍')
            : textField('phone', t('phoneLabel'), '', { type: 'tel', autocomplete: 'tel-national', inputMode: 'numeric', placeholder: t('phonePh'), maxLength: 20, required: true }, '+91');
        var phoneBox = phone.querySelector('.slaf-box');
        phoneBox.appendChild(el('span', 'slaf-ok', '✓'));
        phone.appendChild(el('p', 'slaf-help', t('phoneHelp')));
        form.appendChild(phone);
        var phoneInput = phone.querySelector('input');
        // Saved numbers ("09876543210", "+91 98765 43210") are trimmed to 10 digits the moment they land in the box.
        var tidyPhone = function () {
            var c = intl ? cleanIntlPhoneInput(phoneInput.value) : cleanPhoneInput(phoneInput.value);
            if (c !== phoneInput.value) phoneInput.value = c;
            phone.classList.toggle('is-ok', !!(intl ? normalizeIntlPhone(c) : normalizePhone(c)));
        };
        ['input', 'change', 'blur', 'paste'].forEach(function (ev) { phoneInput.addEventListener(ev, function () { setTimeout(tidyPhone, 0); }); });
        form.appendChild(textField('email', t('emailLabel'), t('optional'), { type: 'email', autocomplete: 'email', placeholder: t('emailPh'), maxLength: 120 }));

        // Class: one box to type in (a number keypad on school pages). Only the professionals page keeps choice chips.
        var mode = set.classInput || 'text';
        var fsClass, classLegend;
        if (mode === 'chips') {
            fsClass = el('fieldset', 'slaf-field');
            fsClass.setAttribute('data-field', 'klass');
            classLegend = el('legend', 'slaf-label');
            fsClass.appendChild(classLegend);
            var chips = el('div', 'slaf-chips');
            (set.classes || []).forEach(function (c) {
                var lab = el('label', 'slaf-chip-opt');
                var inp = el('input');
                inp.type = 'radio'; inp.name = 'klass'; inp.value = c;
                lab.appendChild(inp);
                lab.appendChild(el('span', '', names[c] || c));
                chips.appendChild(lab);
            });
            fsClass.appendChild(chips);
            fsClass.appendChild(errNode('klass'));
        } else if (mode === 'number') {
            fsClass = textField('klass', '', '', { type: 'text', inputMode: 'numeric', autocomplete: 'off', placeholder: String(t('classPh')).replace('{n}', set.classExample || 10), maxLength: 2, required: true }, t('classPrefix'));
            fsClass.classList.add('slaf-class-num');
            classLegend = fsClass.querySelector('label');
            var classInput = fsClass.querySelector('input');
            classInput.addEventListener('input', function () {
                var d = classInput.value.replace(/\D/g, '').slice(0, 2);
                if (d !== classInput.value) classInput.value = d;
            });
        } else {
            fsClass = textField('klass', '', '', { type: 'text', autocomplete: 'off', placeholder: t('classPhText'), maxLength: 30, required: true });
            classLegend = fsClass.querySelector('label');
        }
        form.appendChild(fsClass);

        var minor = el('p', 'slaf-minor', t('minorNote'));
        minor.setAttribute('hidden', '');
        form.appendChild(minor);

        // Hidden trap field: people never see it, form-filling bots do.
        var trap = el('input', 'slaf-trap');
        trap.type = 'text'; trap.name = 'website'; trap.tabIndex = -1; trap.setAttribute('autocomplete', 'off'); trap.setAttribute('aria-hidden', 'true');
        form.appendChild(trap);

        var btn = el('button', 'slaf-submit', t('submit'));
        btn.type = 'submit';
        form.appendChild(btn);
        if (cfg.paidCopy) form.appendChild(el('p', 'slaf-paynote', t('payNote')));
        var status = el('p', 'slaf-status');
        status.setAttribute('role', 'status');
        status.setAttribute('aria-live', 'polite');
        form.appendChild(status);

        var priv = el('p', 'slaf-privacy');
        priv.appendChild(document.createTextNode(t('privacy') + ' '));
        var pl = el('a', '', t('privacyLink'));
        pl.href = (document.documentElement.getAttribute('data-root') || '') + 'privacy-policy.html';
        pl.target = '_blank'; pl.rel = 'noopener';
        priv.appendChild(pl);
        form.appendChild(priv);

        panel.appendChild(form);
        if (cfg.paidCopy) {
            // Paid mode success panel: shown after submit. The pay link is the fallback when the new tab was blocked.
            var done = el('div', 'slaf-done');
            done.setAttribute('hidden', '');
            done.appendChild(el('p', 'slaf-done-icon', '✓'));
            done.appendChild(el('h3', 'slaf-done-title', t('doneTitle')));
            done.appendChild(el('p', 'slaf-done-text', ''));
            var pay = el('a', 'slaf-pay', t('payLink'));
            pay.target = '_blank'; pay.rel = 'noopener';
            done.appendChild(pay);
            done.appendChild(el('p', 'slaf-paynote', t('payNote')));
            panel.appendChild(done);
        }
        root.appendChild(back);
        root.appendChild(panel);
        document.body.appendChild(root);

        function syncWho() {
            var who = whoValue(form, set);
            var text = !set.who ? t('classLabelPro') : (who === 'Parent' ? t('classLabelParent') : (who === 'Professional' ? t('classLabelWork') : t('classLabel')));
            classLegend.textContent = text;
            // a professional types their work or course instead of a class
            var ci = mode === 'text' ? fsClass.querySelector('input') : null;
            if (ci) ci.setAttribute('placeholder', who === 'Professional' ? t('classPhWork') : t('classPhText'));
            if (who === 'Student') minor.removeAttribute('hidden'); else minor.setAttribute('hidden', '');
        }
        syncWho();
        form.addEventListener('change', function (e) {
            if (e.target && e.target.name === 'who') syncWho();
            if (e.target && e.target.name) clearErr(form, e.target.name);
        });
        form.addEventListener('input', function (e) { if (e.target && e.target.name) clearErr(form, e.target.name); });
        form.addEventListener('submit', function (e) { e.preventDefault(); submit(cfg, set, form, t); });
        root.addEventListener('click', function (e) { if (e.target.closest('[data-slaf-close]')) close(); });
        root.addEventListener('keydown', function (e) {
            if (e.key === 'Escape') { close(); return; }
            if (e.key === 'Tab') trapFocus(e, panel);
        });

        function textField(name, label, hint, attrs, prefix) {
            var wrap = el('div', 'slaf-field');
            wrap.setAttribute('data-field', name);
            var lab = el('label', 'slaf-label', label);
            lab.htmlFor = 'slaf-' + name;
            if (hint) lab.appendChild(el('span', 'slaf-opt', ' (' + hint + ')'));
            wrap.appendChild(lab);
            var box = el('div', 'slaf-box' + (prefix ? ' slaf-has-prefix' : ''));
            if (prefix) box.appendChild(el('span', 'slaf-prefix', prefix));
            var inp = el('input', 'slaf-input');
            inp.id = 'slaf-' + name; inp.name = name;
            Object.keys(attrs).forEach(function (k) {
                if (k === 'inputMode') inp.setAttribute('inputmode', attrs[k]);
                else if (k === 'maxLength') inp.maxLength = attrs[k];
                else if (k === 'required') { if (attrs[k]) inp.setAttribute('aria-required', 'true'); }
                else inp.setAttribute(k, attrs[k]);
            });
            inp.setAttribute('aria-describedby', 'slaf-err-' + name);
            box.appendChild(inp);
            wrap.appendChild(box);
            wrap.appendChild(errNode(name));
            return wrap;
        }
        return root;
    }

    function errNode(name) {
        var p = el('p', 'slaf-err');
        p.id = 'slaf-err-' + name;
        return p;
    }

    function whoValue(form, set) {
        if (!set.who) return set.whoDefault || '';
        var c = form.querySelector('input[name="who"]:checked');
        return c ? c.value : '';
    }

    function clearErr(form, name) {
        var f = form.querySelector('[data-field="' + name + '"]');
        if (!f) return;
        f.classList.remove('is-bad');
        var p = f.querySelector('.slaf-err');
        if (p) p.textContent = '';
        var i = f.querySelector('input.slaf-input');
        if (i) i.removeAttribute('aria-invalid');
    }

    function showErrors(form, errors, t) {
        var first = null;
        Object.keys(errors).forEach(function (name) {
            var f = form.querySelector('[data-field="' + name + '"]');
            if (!f) return;
            f.classList.add('is-bad');
            var p = f.querySelector('.slaf-err');
            if (p) p.textContent = t(errors[name]);
            var i = f.querySelector('input.slaf-input') || f.querySelector('input');
            if (i && i.classList.contains('slaf-input')) i.setAttribute('aria-invalid', 'true');
            if (!first) first = i;
        });
        if (first) first.focus();
    }

    function trapFocus(e, panel) {
        var items = Array.prototype.filter.call(
            panel.querySelectorAll('button, a[href], input:not([type="hidden"]):not(.slaf-trap), select, textarea'),
            function (n) { return !n.disabled && n.offsetParent !== null; });
        if (!items.length) return;
        var first = items[0], last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }

    function gtagEvent(name, params) {
        try { if (typeof window.gtag === 'function') window.gtag('event', name, params || {}); } catch (e) { /* analytics never breaks the form */ }
    }

    function newId() {
        return 'L' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    }

    /** Sends the registration. Resolves when it was handed over (or failed); never rejects. */
    function send(endpoint, payload) {
        var body = JSON.stringify(payload);
        // text/plain + no-cors = a "simple" request: no CORS pre-flight, which Apps Script can't answer.
        // keepalive lets it finish even if the page moves on after the timeout.
        if (typeof fetch === 'function') {
            return fetch(endpoint, { method: 'POST', mode: 'no-cors', keepalive: true, headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: body })
                .then(function () { return true; })
                .catch(function () {
                    try { return navigator.sendBeacon(endpoint, new Blob([body], { type: 'text/plain;charset=utf-8' })); } catch (e) { return false; }
                });
        }
        try { return Promise.resolve(navigator.sendBeacon(endpoint, new Blob([body], { type: 'text/plain;charset=utf-8' }))); } catch (e) { return Promise.resolve(false); }
    }

    function submit(cfg, set, form, t) {
        if (state.busy) return;
        var get = function (n) { var i = form.querySelector('[name="' + n + '"]'); return i ? i.value : ''; };
        var mode = set.classInput || 'text';
        var klass = mode === 'chips' ? (form.querySelector('input[name="klass"]:checked') || {}).value || '' : get('klass');
        var values = { who: whoValue(form, set), name: get('name').trim(), phone: get('phone'), email: get('email').trim(), klass: klass };
        var intl = !!(cfg && cfg.intl);
        var errors = validate(values, set, intl, intl && cfg.intl.blockedDial);
        if (Object.keys(errors).length) { showErrors(form, errors, t); return; }

        var btn = form.querySelector('.slaf-submit');
        var status = form.querySelector('.slaf-status');
        var preview = !cfg.endpoint;
        state.busy = true;
        btn.disabled = true;
        btn.textContent = t('saving');

        var payload = {
            who: values.who, name: values.name, phone: intl ? normalizeIntlPhone(values.phone) : normalizePhone(values.phone), email: values.email,
            klass: mode === 'chips' ? values.klass : normalizeClass(values.klass, mode),
            website: get('website'),
            page: location.pathname, lang: document.documentElement.getAttribute('lang') || '',
            referrer: (document.referrer || '').slice(0, 200),
            device: window.matchMedia && window.matchMedia('(max-width: 760px)').matches ? 'mobile' : 'desktop',
            leadId: newId(),
            fit: state.fit ? String(state.fit.summary || '').slice(0, 200) : ''
        };
        // Fit-check answers in plain English, one sheet column each (2026-12-27): class language, all 3 days, practice...
        var fd = (state.fit && state.fit.details) || {};
        ['klass', 'problem', 'exam', 'classLang', 'live', 'practice', 'result'].forEach(function (k) {
            payload['fit_' + k] = String(fd[k] || '').slice(0, 80);
        });
        var tr = collectTracking(location.search);
        Object.keys(tr).forEach(function (k) { payload[k] = tr[k]; });

        if (state.mode === 'paid') { submitPaid(cfg, payload, values, btn, status, t, preview); return; }

        if (preview) {
            btn.textContent = t('submit');
            btn.disabled = false;
            state.busy = false;
            status.textContent = t('previewDone');
            return;
        }

        var timeout = new Promise(function (res) { setTimeout(res, Number(cfg.timeoutMs) || 8000); });
        Promise.race([send(cfg.endpoint, payload), timeout]).then(function () {
            gtagEvent('sign_up', { method: 'lead_form', who: values.who || '', class_name: payload.klass });
            try { sessionStorage.setItem('sla_lead_name', values.name.split(' ')[0]); } catch (e) { /* storage off */ }
            btn.textContent = t('done');
            status.textContent = t('done');
            window.location.href = state.target;
        });
    }

    /** "[paid99-form ₹99]": the tag added to the sheet's Page column for paid-intent rows. */
    function paidTag(price, currency) {
        return '[paid' + String(price || '') + '-form ' + String(currency || '₹') + String(price || '') + ']';
    }

    /** "[paid99-razorpay ₹99]": Page-column tag for rows saved before a Razorpay payment. */
    function razorpayTag(price, currency) {
        return '[paid' + String(price || '') + '-razorpay ' + String(currency || '₹') + String(price || '') + ']';
    }

    /** Per-language merge: razorpay.copy[lang] laid over paidLeadForm.copy[lang]. */
    function mergeCopy(base, over) {
        var out = {};
        [base || {}, over || {}].forEach(function (src) {
            Object.keys(src).forEach(function (lang) {
                out[lang] = out[lang] || {};
                Object.keys(src[lang] || {}).forEach(function (k) { out[lang][k] = src[lang][k]; });
            });
        });
        return out;
    }

    /**
     * Leadform settings for paid mode: leadForm (fields, sets, endpoint) + paidLeadForm (copy, timeout, endpoint override).
     * withRazorpay: data.json razorpay.copy is laid over the paid wording.
     */
    function paidConfig(data, withRazorpay, intl) {
        var lf = data.leadForm || {};
        var p = data.paidLeadForm || {};
        var reg = data.registration || {};
        var cfg = {};
        Object.keys(lf).forEach(function (k) { cfg[k] = lf[k]; });
        cfg.endpoint = p.endpoint || lf.endpoint || '';
        cfg.timeoutMs = Number(p.timeoutMs) || 4000;
        cfg.paidCopy = withRazorpay ? mergeCopy(p.copy, (data.razorpay || {}).copy) : (p.copy || {});
        cfg.price = String(reg.price || '');
        cfg.currency = reg.currency || '₹';
        if (intl) {
            // Outside India: US-dollar price and wording (data.json intl.copy) on top of the paid / Razorpay wording.
            cfg.intl = intl;
            cfg.price = String(intl.price || '');
            cfg.currency = intl.currency || '$';
            cfg.paidCopy = mergeCopy(cfg.paidCopy, (data.intl || {}).copy);
        }
        cfg.priceText = cfg.currency + cfg.price;
        return cfg;
    }

    function submitPaid(cfg, payload, values, btn, status, t, preview) {
        if (state.razorpay) { submitRazorpay(cfg, payload, values, btn, status, t, preview); return; }
        var form = btn.form || state.root.querySelector('.slaf-form');
        payload.mode = 'paid' + cfg.price + (cfg.intl ? 'usd' : '') + '-form';
        payload.price = cfg.price;
        payload.page = String(payload.page || '') + ' ' + paidTag(cfg.price, cfg.currency);

        // Open the tab NOW, inside the submit event (a user gesture), so popup blockers allow it; point it at the
        // checkout once the row is saved. Opening it later, after the fetch, would be blocked.
        var w = null;
        if (!preview) {
            try { w = window.open('', '_blank'); } catch (e) { w = null; }
            if (w) {
                try { w.opener = null; } catch (e) { /* ignore */ }
                try { w.document.title = 'SuperProfile'; w.document.body.innerHTML = '<p style="font:18px/1.5 system-ui,sans-serif;padding:32px;text-align:center">' + String(t('opening')).replace(/[<>&]/g, '') + '</p>'; } catch (e) { /* cross-origin or closed */ }
            }
        }
        state.busy = true;
        btn.disabled = true;
        btn.textContent = t('saving');

        var finished = false;
        var finish = function () {
            if (finished) return;
            finished = true;
            if (typeof state.onCheckout === 'function') { try { state.onCheckout(); } catch (e) { /* analytics never blocks payment */ } }
            gtagEvent('generate_lead', { method: 'paid_lead_form', who: values.who || '', class_name: payload.klass });
            try { sessionStorage.setItem('sla_lead_name', values.name.split(' ')[0]); } catch (e) { /* storage off */ }
            var opened = false;
            if (w && !w.closed) { try { w.location.href = state.target; opened = true; } catch (e) { opened = false; } }
            state.busy = false;
            btn.disabled = false;
            btn.textContent = t('submit');
            showPaidDone(form, opened, t);
            if (preview) { var dt = state.root.querySelector('.slaf-done-text'); if (dt) dt.textContent = t('previewDone') + ' ' + dt.textContent; }
        };
        if (preview) { finish(); return; }
        var timeout = new Promise(function (res) { setTimeout(res, cfg.timeoutMs); });
        Promise.race([send(cfg.endpoint, payload), timeout]).then(finish, finish);
    }

    /**
     * Razorpay: the lead row is saved in the background (never blocks payment), then the modal opens on this page.
     * Only a payment whose signature the backend verified goes on to the thank-you page.
     */
    function submitRazorpay(cfg, payload, values, btn, status, t, preview) {
        var rz = state.razorpay;
        payload.mode = 'paid' + cfg.price + (cfg.intl ? 'usd' : '') + '-razorpay';
        payload.price = cfg.price;
        payload.page = String(payload.page || '') + ' ' + razorpayTag(cfg.price, cfg.currency);
        state.busy = true;
        btn.disabled = true;
        btn.textContent = t('rzpOpening');
        status.textContent = '';
        if (!preview) send(cfg.endpoint, payload);
        if (typeof state.onCheckout === 'function') { try { state.onCheckout(); } catch (e) { /* analytics never blocks payment */ } }
        gtagEvent('generate_lead', { method: 'paid_lead_form_razorpay', who: values.who || '', class_name: payload.klass });
        try { sessionStorage.setItem('sla_lead_name', values.name.split(' ')[0]); } catch (e) { /* storage off */ }

        var reset = function (msg) {
            state.busy = false;
            btn.disabled = false;
            btn.textContent = t('submit');
            status.textContent = msg || '';
        };
        var view = null;
        var onStatus = function (s, info) {
            if (s === 'creating') btn.textContent = t('rzpOpening');
            else if (s === 'open') btn.textContent = t('rzpWaiting');
            else if (s === 'received') view = showRzpWait(info || {}, t);
            else if (s === 'verifying' && view && info > 1) view.text.textContent = t('rzpStill');
        };
        Promise.resolve().then(function () { return rz.load(); }).then(function (R) {
            return R.pay({ endpoint: rz.endpoint, region: cfg.intl ? 'intl' : 'india', name: values.name, phone: payload.phone, email: values.email, page: payload.page, leadId: payload.leadId, onStatus: onStatus })
                .then(function (r) {
                    if (r.state === 'paid') {
                        if (view) view.text.textContent = t('rzpPaid');
                        btn.textContent = t('rzpPaid');
                        R.goToThankYou(r);
                        return;
                    }
                    if (r.state === 'unverified') {
                        // Paid at Razorpay, not confirmed by our server: never a dead end. WhatsApp us with the IDs typed in.
                        state.busy = false;
                        showRzpHelp(view || showRzpWait(r, t), r, values, payload.phone, t, R);
                        return;
                    }
                    if (r.state === 'dismissed') reset(t('rzpCancelled'));
                    else if (r.state === 'failed') reset(t('rzpFailed') + ' ' + (r.message || ''));
                    else reset(t('rzpError'));
                });
        }).catch(function () { reset(t('rzpError')); });
    }

    /** Razorpay took the money; we are confirming it. Replaces the form; the popup can't be closed meanwhile (state.busy). */
    function showRzpWait(ids, t) {
        var panel = state.root.querySelector('.slaf-panel');
        var form = state.root.querySelector('.slaf-form');
        var old = state.root.querySelector('.slaf-rzp');
        if (old) old.parentNode.removeChild(old);
        var box = el('div', 'slaf-rzp');
        box.setAttribute('role', 'status');
        box.setAttribute('aria-live', 'polite');
        var icon = el('p', 'slaf-done-icon', '✓');
        var title = el('h3', 'slaf-done-title', t('rzpReceived'));
        var spin = el('span', 'slaf-spin');
        spin.setAttribute('aria-hidden', 'true');
        var text = el('p', 'slaf-rzp-text', t('rzpVerifying'));
        var warn = el('p', 'slaf-rzp-warn', t('rzpDontClose'));
        var idLine = el('p', 'slaf-rzp-id', ids.paymentId ? t('rzpIdLabel') + ' ' + ids.paymentId : '');
        [icon, title, spin, text, warn, idLine].forEach(function (n) { box.appendChild(n); });
        if (form) form.setAttribute('hidden', '');
        panel.appendChild(box);
        return { box: box, title: title, spin: spin, text: text, warn: warn, idLine: idLine };
    }

    function showRzpHelp(view, r, values, phone, t, R) {
        var data = window.SLA_DATA || {};
        var msg = String(t('rzpHelpMsg'))
            .replace(/\{id\}/g, r.paymentId || '-')
            .replace(/\{order\}/g, r.orderId || '-')
            .replace(/\{name\}/g, values.name || '')
            .replace(/\{phone\}/g, phone || '');
        var href = R.helpLink((data.razorpay && data.razorpay.helpWhatsapp) || '', msg);
        view.title.textContent = t('rzpHelpTitle');
        view.spin.setAttribute('hidden', '');
        view.text.textContent = t('rzpUnverified');
        view.warn.setAttribute('hidden', '');
        if (href) {
            var wa = el('a', 'slaf-pay slaf-wa', t('rzpHelpBtn'));
            wa.href = href; wa.target = '_blank'; wa.rel = 'noopener';
            view.box.insertBefore(wa, view.idLine);
            setTimeout(function () { try { wa.focus(); } catch (e) { /* ignore */ } }, 30);
        }
        gtagEvent('razorpay_unverified', { error: r.error || '', rejected: !!r.rejected });
    }

    function showPaidDone(form, opened, t) {
        var done = state.root.querySelector('.slaf-done');
        if (!done) return;
        done.querySelector('.slaf-done-text').textContent = opened ? t('doneText') : t('blockedText');
        var pay = done.querySelector('.slaf-pay');
        pay.href = state.target;
        form.setAttribute('hidden', '');
        done.removeAttribute('hidden');
        setTimeout(function () { try { pay.focus(); } catch (e) { /* ignore */ } }, 30);
    }

    /**
     * Opens the popup. target = where to go after submit. opts.mode 'paid' (script.js initPaidLeadForm) = paid-mode
     * wording + checkout in a new tab; opts.onCheckout runs when the checkout is opened (GA4/Meta + thank-you gate).
     */
    /** Loads fit-check.js once; resolves null if it can't load (the form then opens without the check). */
    function loadFit() {
        if (window.SLAFitCheck) return Promise.resolve(window.SLAFitCheck);
        if (fitLoading) return fitLoading;
        fitLoading = new Promise(function (resolve) {
            var js = document.createElement('script');
            js.src = FIT_SRC; js.async = true;
            js.onload = function () { resolve(window.SLAFitCheck || null); };
            js.onerror = function () { fitLoading = null; resolve(null); };
            document.head.appendChild(js);
        });
        return fitLoading;
    }

    function fitWanted(data, opts) {
        if (opts.fitDone || state.fit || !(data.fitCheck && data.fitCheck.enabled)) return false;
        try { var s = JSON.parse(sessionStorage.getItem('sla_fit') || 'null'); if (s && s.summary) { state.fit = s; return false; } } catch (e) { /* storage off */ }
        return true;
    }

    function preselectWho(root) {
        var map = { student: 'Student', parent: 'Parent', pro: 'Professional' };
        var v = state.fit && map[state.fit.who];
        if (!v || !root || root.querySelector('input[name="who"]:checked')) return;
        var r = root.querySelector('input[name="who"][value="' + v + '"]');
        if (r) { r.checked = true; r.dispatchEvent(new Event('change', { bubbles: true })); }
    }

    function open(target, opts) {
        opts = opts || {};
        var data = window.SLA_DATA || {};
        if (fitWanted(data, opts)) {
            var again = {}; Object.keys(opts).forEach(function (k) { again[k] = opts[k]; }); again.fitDone = true;
            loadFit().then(function (fc) {
                if (!fc) { open(target, again); return; }
                fc.run({
                    lang: fc.langFor(document.documentElement.getAttribute('lang')),
                    track: gtagEvent,
                    onContinue: function (info) {
                        state.fit = { who: info.who, result: info.result, summary: info.summary, details: info.details || null };
                        try { sessionStorage.setItem('sla_fit', JSON.stringify(state.fit)); } catch (e) { /* storage off */ }
                        open(target, again);
                    }
                });
            });
            return;
        }
        var mode = opts.mode === 'paid' ? 'paid' : 'free';
        var rz = mode === 'paid' && opts.razorpay && opts.razorpay.endpoint && typeof opts.razorpay.load === 'function' ? opts.razorpay : null;
        var intl = mode === 'paid' && opts.intl && opts.intl.price ? opts.intl : null;
        var built = mode + (rz ? '-razorpay' : '') + (intl ? '-intl' : '');
        var cfg = mode === 'paid' ? paidConfig(data, !!rz, intl) : (data.leadForm || {});
        if (state.root && state.builtMode !== built) { if (state.root.parentNode) state.root.parentNode.removeChild(state.root); state.root = null; }
        if (!state.root) { state.root = build(cfg); state.builtMode = built; }
        state.razorpay = rz;
        state.intl = intl;
        state.mode = mode;
        state.onCheckout = opts.onCheckout || null;
        if (mode === 'paid') {
            // A visitor who closed the success panel and clicks Register again gets the form again.
            var f = state.root.querySelector('.slaf-form');
            var d = state.root.querySelector('.slaf-done');
            if (f) f.removeAttribute('hidden');
            if (d) d.setAttribute('hidden', '');
            var st = state.root.querySelector('.slaf-status');
            if (st) st.textContent = '';
            // Paid but not confirmed: keep the WhatsApp help screen (never a second payment form).
            if (f && state.root.querySelector('.slaf-rzp')) f.setAttribute('hidden', '');
        }
        state.target = target || (data.freeSignup && data.freeSignup.link) || 'thank-you.html';
        state.lastFocus = document.activeElement;
        state.root.removeAttribute('hidden');
        document.documentElement.classList.add('slaf-open');
        preselectWho(state.root);
        gtagEvent('lead_form_open', { page: location.pathname });
        var whoFirst = state.root.querySelector('input[name="who"]');
        var first = whoFirst && !state.root.querySelector('input[name="who"]:checked') ? whoFirst : state.root.querySelector('#slaf-name');
        setTimeout(function () { if (first) first.focus(); }, 30);
    }

    function close() {
        if (!state.root || state.busy) return;
        state.root.setAttribute('hidden', '');
        document.documentElement.classList.remove('slaf-open');
        if (state.lastFocus && state.lastFocus.focus) state.lastFocus.focus();
    }

    window.SLALeadForm = {
        open: open,
        close: close,
        normalizePhone: normalizePhone,
        cleanPhoneInput: cleanPhoneInput,
        normalizeIntlPhone: normalizeIntlPhone,
        cleanIntlPhoneInput: cleanIntlPhoneInput,
        normalizeClass: normalizeClass,
        isEmail: isEmail,
        validate: validate,
        pickLang: pickLang,
        pickSet: pickSet,
        collectTracking: collectTracking,
        paidTag: paidTag,
        razorpayTag: razorpayTag,
        mergeCopy: mergeCopy,
        paidConfig: paidConfig,
        loadFit: loadFit
    };
    // Warm the fit check in the background so the first Register click doesn't wait for it.
    if (window.SLA_DATA && window.SLA_DATA.fitCheck && window.SLA_DATA.fitCheck.enabled) loadFit();
    document.dispatchEvent(new Event('slaf:ready'));
})();
