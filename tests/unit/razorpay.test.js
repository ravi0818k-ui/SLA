/**
 * Razorpay Standard Checkout (2026-12-12): razorpay.js (browser), google-apps-script-razorpay.js (backend on Apps Script),
 * scripts/razorpay-dev-server.mjs (local test backend), lead-form.js Razorpay branch, script.js switches, settings.
 */
import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import crypto from 'crypto';

const root = resolve(__dirname, '..', '..');
const read = (f) => readFileSync(resolve(root, f), 'utf-8');
const SECRET = 'test_secret_for_unit_tests';
const sign = (o, p, s = SECRET) => crypto.createHmac('sha256', s).update(`${o}|${p}`).digest('hex');
const EP = 'https://script.google.com/macros/s/AKfycbx_Test-123/exec';

let R, S;
beforeAll(() => {
    new Function(read('script.js'))();
    new Function(read('razorpay.js'))();
    S = window.SLA;
    R = window.SLARazorpay;
});

// ---------- Apps Script backend, run with small fakes for the Google services ----------
function loadAppsScript(props = {}, fetchImpl) {
    const rows = [];
    const fakes = {
        Utilities: {
            Charset: { UTF_8: 'utf8' },
            computeHmacSha256Signature: (v, k) => [...crypto.createHmac('sha256', k).update(v).digest()].map((b) => (b > 127 ? b - 256 : b)),
            base64Encode: (s) => Buffer.from(s).toString('base64'),
            formatDate: () => '2026-12-12 19:00:00'
        },
        PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => (k in props ? props[k] : null) }) },
        CacheService: { getScriptCache: () => ({ get: () => null, put: () => {} }) },
        UrlFetchApp: { fetch: fetchImpl || (() => { throw new Error('no network in tests'); }) },
        LockService: { getScriptLock: () => ({ waitLock: () => {}, releaseLock: () => {} }) },
        SpreadsheetApp: {
            getActiveSpreadsheet: () => ({
                getSheetByName: () => ({ getLastColumn: () => 12, getLastRow: () => rows.length + 1, getRange: () => ({ getValues: () => rows.map((r) => [r[7]]) }), appendRow: (r) => rows.push(r) })
            })
        },
        ContentService: { MimeType: { JSON: 'json' }, createTextOutput: (t) => ({ setMimeType: () => ({ text: t }) }) },
        Logger: { log: () => {} }
    };
    const names = Object.keys(fakes);
    const api = new Function(...names, read('google-apps-script-razorpay.js') +
        '\nreturn { signatureOk_, safeEqual_, toPaise_, phone_, cell_, createOrder_, verifyPayment_, doPost };')(...names.map((n) => fakes[n]));
    return { api, rows };
}
const resp = (code, obj) => ({ getResponseCode: () => code, getContentText: () => JSON.stringify(obj) });

describe('Apps Script backend (google-apps-script-razorpay.js)', () => {
    const keys = { RAZORPAY_KEY_ID: 'rzp_test_abc', RAZORPAY_KEY_SECRET: SECRET };

    it('signature: HMAC-SHA256(order_id|payment_id, secret), hex, exact match only', () => {
        const { api } = loadAppsScript();
        const sig = sign('order_A', 'pay_B');
        expect(api.signatureOk_('order_A', 'pay_B', sig, SECRET)).toBe(true);
        expect(api.signatureOk_('order_A', 'pay_B', sig.toUpperCase(), SECRET)).toBe(true);
        expect(api.signatureOk_('order_A', 'pay_C', sig, SECRET)).toBe(false);
        expect(api.signatureOk_('order_A', 'pay_B', sign('order_A', 'pay_B', 'other'), SECRET)).toBe(false);
        expect(api.signatureOk_('order_A', 'pay_B', '', SECRET)).toBe(false);
        expect(api.safeEqual_('abc', 'abd')).toBe(false);
    });

    it('price: rupees -> paise, nothing invalid, capped', () => {
        const { api } = loadAppsScript();
        expect(api.toPaise_('99')).toBe(9900);
        for (const bad of ['', 'abc', '9.5', '-1', '20000']) expect(api.toPaise_(bad), bad).toBe(0);
        expect(api.phone_('+91 98765 43210')).toBe('9876543210');
        expect(api.cell_('=HYPERLINK()')).toBe("'=HYPERLINK()");
    });

    it('create-order: amount from PRICE_RUPEES / site-settings (never from the browser), returns order + key id', () => {
        let sent;
        const { api } = loadAppsScript({ ...keys, PRICE_RUPEES: '99' }, (url, o) => { sent = { url, o }; return resp(200, { id: 'order_X', amount: 9900, currency: 'INR' }); });
        const r = api.createOrder_({ name: 'Asha', phone: '9876543210', amount: 1 });
        expect(r).toMatchObject({ ok: true, order_id: 'order_X', amount: 9900, currency: 'INR', key_id: 'rzp_test_abc' });
        expect(sent.url).toBe('https://api.razorpay.com/v1/orders');
        const body = JSON.parse(sent.o.payload);
        expect(body.amount).toBe(9900);              // the browser's "amount: 1" is ignored
        expect(body.currency).toBe('INR');
        expect(body.receipt.length).toBeLessThanOrEqual(40);
        expect(sent.o.headers.Authorization).toBe('Basic ' + Buffer.from('rzp_test_abc:' + SECRET).toString('base64'));
        expect(JSON.stringify(r)).not.toContain(SECRET);
    });

    it('create-order errors: no keys = 500, price under 100 paise = 400, Razorpay 401 = 401, other = 500', () => {
        expect(loadAppsScript({}).api.createOrder_({})).toMatchObject({ ok: false, status: 500, error: 'not_configured' });
        expect(loadAppsScript({ ...keys, PRICE_RUPEES: '0' }).api.createOrder_({})).toMatchObject({ ok: false, status: 400, error: 'bad_amount' });
        expect(loadAppsScript({ ...keys, PRICE_RUPEES: '99' }, () => resp(401, { error: { description: 'bad key' } })).api.createOrder_({})).toMatchObject({ status: 401, error: 'auth' });
        expect(loadAppsScript({ ...keys, PRICE_RUPEES: '99' }, () => resp(400, { error: { description: 'oops' } })).api.createOrder_({})).toMatchObject({ status: 500, error: 'razorpay_error', message: 'oops' });
    });

    it('verify-payment: missing fields 400, bad signature 400 (nothing logged), good signature ok + one sheet row', () => {
        const { api, rows } = loadAppsScript(keys, () => resp(200, { order_id: 'order_A', amount: 9900, status: 'captured', method: 'upi', email: 'a@b.in', notes: { name: 'Asha', whatsapp: '9876543210' } }));
        expect(api.verifyPayment_({ razorpay_order_id: 'order_A' })).toMatchObject({ ok: false, status: 400, error: 'missing_fields' });
        expect(api.verifyPayment_({ razorpay_order_id: 'order_A', razorpay_payment_id: 'pay_B', razorpay_signature: 'f'.repeat(64) })).toMatchObject({ ok: false, status: 400, error: 'signature_mismatch' });
        expect(rows).toHaveLength(0);
        const good = { razorpay_order_id: 'order_A', razorpay_payment_id: 'pay_B', razorpay_signature: sign('order_A', 'pay_B') };
        expect(api.verifyPayment_(good)).toMatchObject({ ok: true, payment_id: 'pay_B' });
        expect(api.verifyPayment_(good)).toMatchObject({ ok: true });   // reload: verified again, not logged twice
        expect(rows).toHaveLength(1);
        expect(rows[0]).toEqual(expect.arrayContaining(['Asha', '9876543210', 99, 'captured', 'upi', 'pay_B', 'order_A']));
    });

    it('verify-payment: a payment from another order is refused', () => {
        const { api } = loadAppsScript(keys, () => resp(200, { order_id: 'order_OTHER' }));
        expect(api.verifyPayment_({ razorpay_order_id: 'order_A', razorpay_payment_id: 'pay_B', razorpay_signature: sign('order_A', 'pay_B') })).toMatchObject({ ok: false, error: 'order_mismatch' });
    });

    it('doPost routes by action and always answers JSON', () => {
        const { api } = loadAppsScript(keys);
        expect(JSON.parse(api.doPost({ postData: { contents: '{"action":"nope"}' } }).text)).toMatchObject({ ok: false, status: 400, error: 'unknown_action' });
        expect(JSON.parse(api.doPost({ postData: { contents: 'not json' } }).text)).toMatchObject({ ok: false, status: 400 });
    });
});

describe('local test server (scripts/razorpay-dev-server.mjs) uses the same rules', () => {
    it('signatureOk / toPaise agree with the Apps Script', async () => {
        const dev = await import('../../scripts/razorpay-dev-server.mjs');
        expect(dev.signatureOk('order_A', 'pay_B', sign('order_A', 'pay_B'), SECRET)).toBe(true);
        expect(dev.signatureOk('order_A', 'pay_B', 'x', SECRET)).toBe(false);
        expect(dev.toPaise('99')).toBe(9900);
        expect(dev.toPaise('20000')).toBe(0);
    });
});

describe('razorpay.js switches', () => {
    const paid = (r) => ({ freeSignup: { enabled: false }, razorpay: r });
    it('endpoint: Apps Script /exec anywhere, /api/razorpay only on localhost', () => {
        expect(R.isEndpoint(EP, 'www.superlearneracademy.in')).toBe(true);
        expect(R.isEndpoint('https://evil.example/exec', 'x')).toBe(false);
        expect(R.isEndpoint('/api/razorpay', 'localhost')).toBe(true);
        expect(R.isEndpoint('/api/razorpay', 'www.superlearneracademy.in')).toBe(false);
    });
    it('on only in paid mode with enabled + endpoint; ?razorpay=1 tries it, ?razorpay=0 turns it off', () => {
        const h = 'www.superlearneracademy.in';
        expect(R.isActive(paid({ enabled: true, endpoint: EP }), '', h)).toBe(true);
        expect(R.isActive(paid({ enabled: false, endpoint: EP }), '', h)).toBe(false);
        expect(R.isActive(paid({ enabled: false, endpoint: EP }), '?razorpay=1', h)).toBe(true);
        expect(R.isActive(paid({ enabled: true, endpoint: EP }), '?razorpay=0', h)).toBe(false);
        expect(R.isActive(paid({ enabled: true, endpoint: '' }), '', h)).toBe(false);
        expect(R.isActive({ freeSignup: { enabled: true }, razorpay: { enabled: true, endpoint: EP } }, '', h)).toBe(false);
    });
    it('script.js isRazorpayActive agrees with razorpay.js', () => {
        const cases = [
            [{ enabled: true, endpoint: EP }, '', 'a.in'], [{ enabled: false, endpoint: EP }, '?razorpay=1', 'a.in'],
            [{ enabled: true, endpoint: EP }, '?razorpay=0', 'a.in'], [{ enabled: true, endpoint: '/api/razorpay' }, '', 'localhost'],
            [{ enabled: true, endpoint: '/api/razorpay' }, '', 'a.in'], [{ enabled: true, endpoint: 'https://x.in/exec' }, '', 'a.in']
        ];
        for (const [r, q, h] of cases) expect(S.isRazorpayActive(paid(r), q, h), JSON.stringify([r, q, h])).toBe(R.isActive(paid(r), q, h));
    });
});

describe('razorpay.js pay()', () => {
    let opened, instance;
    beforeEach(() => {
        opened = null;
        window.Razorpay = class {
            constructor(o) { this.o = o; this.h = {}; instance = this; }
            on(ev, fn) { this.h[ev] = fn; }
            open() { opened = this.o; }
        };
    });
    const mockFetch = (...answers) => {
        const calls = [];
        global.fetch = vi.fn((url, o) => { calls.push(JSON.parse(o.body)); const a = answers.shift(); return Promise.resolve({ status: 200, json: () => Promise.resolve(a) }); });
        return calls;
    };
    const tick = () => new Promise((r) => setTimeout(r, 0));

    it('creates the order, opens the modal with key/order/prefill, verifies, resolves paid', async () => {
        const calls = mockFetch({ ok: true, order_id: 'order_A', amount: 9900, currency: 'INR', key_id: 'rzp_test_abc' }, { ok: true });
        const p = R.pay({ endpoint: EP, name: 'Asha', phone: '9876543210', email: 'a@b.in' });
        await tick(); await tick();
        expect(calls[0]).toMatchObject({ action: 'create-order', name: 'Asha', phone: '9876543210' });
        expect(calls[0]).not.toHaveProperty('amount');
        expect(opened).toMatchObject({ key: 'rzp_test_abc', order_id: 'order_A', amount: 9900, currency: 'INR', prefill: { name: 'Asha', contact: '+919876543210', email: 'a@b.in' } });
        opened.handler({ razorpay_order_id: 'order_A', razorpay_payment_id: 'pay_B', razorpay_signature: 'sig' });
        await expect(p).resolves.toEqual({ state: 'paid', paymentId: 'pay_B', orderId: 'order_A', amount: 9900, currency: 'INR' }); // amount/currency: 2026-12-26, for the thank-you value
        expect(calls[1]).toEqual({ action: 'verify-payment', razorpay_order_id: 'order_A', razorpay_payment_id: 'pay_B', razorpay_signature: 'sig' });
    });

    it('closing the modal = dismissed; a failed attempt then close = failed with the reason', async () => {
        mockFetch({ ok: true, order_id: 'o', amount: 9900, currency: 'INR', key_id: 'k' });
        const p1 = R.pay({ endpoint: EP });
        await tick(); await tick();
        opened.modal.ondismiss();
        await expect(p1).resolves.toEqual({ state: 'dismissed' });

        mockFetch({ ok: true, order_id: 'o', amount: 9900, currency: 'INR', key_id: 'k' });
        const p2 = R.pay({ endpoint: EP });
        await tick(); await tick();
        instance.h['payment.failed']({ error: { description: 'Card declined' } });
        opened.modal.ondismiss();
        await expect(p2).resolves.toEqual({ state: 'failed', message: 'Card declined' });
    });

    it('signature refused by the backend = unverified (never "paid"); order error and network error = error', async () => {
        mockFetch({ ok: true, order_id: 'o', amount: 9900, currency: 'INR', key_id: 'k' }, { ok: false, status: 400, error: 'signature_mismatch' });
        const p = R.pay({ endpoint: EP });
        await tick(); await tick();
        opened.handler({ razorpay_order_id: 'o', razorpay_payment_id: 'pay_X', razorpay_signature: 'bad' });
        await expect(p).resolves.toMatchObject({ state: 'unverified', paymentId: 'pay_X', orderId: 'o', error: 'signature_mismatch', rejected: true });

        mockFetch({ ok: false, status: 401, error: 'auth' });
        await expect(R.pay({ endpoint: EP })).resolves.toMatchObject({ state: 'error', error: 'auth', status: 401 });

        global.fetch = vi.fn(() => Promise.reject(new Error('offline')));
        await expect(R.pay({ endpoint: EP })).resolves.toMatchObject({ state: 'error', error: 'network' });
        await expect(R.pay({ endpoint: 'https://evil.example/' })).resolves.toMatchObject({ state: 'error', error: 'no_endpoint' });
    });
});

describe('razorpay.js verification retries + WhatsApp help', () => {
    let opened;
    beforeEach(() => {
        window.Razorpay = class { constructor(o) { opened = o; } on() {} open() {} };
    });
    const tick = () => new Promise((r) => setTimeout(r, 0));
    const order = { ok: true, order_id: 'order_A', amount: 9900, currency: 'INR', key_id: 'k' };
    const resp = { razorpay_order_id: 'order_A', razorpay_payment_id: 'pay_B', razorpay_signature: 'sig' };

    it('network / server errors are retried until verified; "received" comes first, with the ids', async () => {
        const answers = [order, null, { ok: false, status: 500, error: 'server_error' }, { ok: true }];
        let verifies = 0;
        global.fetch = vi.fn((u, o) => {
            const a = answers.shift();
            if (JSON.parse(o.body).action === 'verify-payment') verifies++;
            return a === null ? Promise.reject(new Error('offline')) : Promise.resolve({ status: 200, json: () => Promise.resolve(a) });
        });
        const seen = [];
        const p = R.pay({ endpoint: EP, retryDelays: [0, 0, 0], onStatus: (s, i) => seen.push([s, i]) });
        await tick(); await tick();
        opened.handler(resp);
        await expect(p).resolves.toEqual({ state: 'paid', paymentId: 'pay_B', orderId: 'order_A', amount: 9900, currency: 'INR' }); // amount/currency: 2026-12-26, for the thank-you value
        expect(verifies).toBe(3);
        expect(seen).toContainEqual(['received', { paymentId: 'pay_B', orderId: 'order_A' }]);
        expect(seen.filter((x) => x[0] === 'verifying').map((x) => x[1])).toEqual([1, 2, 3]);
    });

    it('gives up after 4 tries = unverified (not rejected); a fake signature is never retried', async () => {
        let verifies = 0;
        global.fetch = vi.fn((u, o) => {
            if (JSON.parse(o.body).action === 'create-order') return Promise.resolve({ status: 200, json: () => Promise.resolve(order) });
            verifies++;
            return Promise.reject(new Error('offline'));
        });
        const p = R.pay({ endpoint: EP, retryDelays: [0, 0, 0] });
        await tick(); await tick();
        opened.handler(resp);
        await expect(p).resolves.toMatchObject({ state: 'unverified', paymentId: 'pay_B', orderId: 'order_A', error: 'network', rejected: false });
        expect(verifies).toBe(4);

        verifies = 0;
        global.fetch = vi.fn((u, o) => {
            if (JSON.parse(o.body).action === 'create-order') return Promise.resolve({ status: 200, json: () => Promise.resolve(order) });
            verifies++;
            return Promise.resolve({ status: 200, json: () => Promise.resolve({ ok: false, status: 400, error: 'signature_mismatch' }) });
        });
        const p2 = R.pay({ endpoint: EP, retryDelays: [0, 0, 0] });
        await tick(); await tick();
        opened.handler(resp);
        await expect(p2).resolves.toMatchObject({ state: 'unverified', rejected: true });
        expect(verifies).toBe(1);
    });

    it('asks "Leave this page?" only while confirming', async () => {
        let release;
        global.fetch = vi.fn((u, o) => JSON.parse(o.body).action === 'create-order'
            ? Promise.resolve({ status: 200, json: () => Promise.resolve(order) })
            : new Promise((res) => { release = () => res({ status: 200, json: () => Promise.resolve({ ok: true }) }); }));
        const p = R.pay({ endpoint: EP });
        await tick(); await tick();
        const leave = () => { const e = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(e); return e.defaultPrevented; };
        expect(leave()).toBe(false);
        opened.handler(resp);
        await tick();
        expect(leave()).toBe(true);
        release();
        await p;
        expect(leave()).toBe(false);
    });

    it('helpLink: wa.me with the message encoded; no number = no link', () => {
        expect(R.helpLink('+91 89860 58408', 'Payment ID: pay_B\nName: A&B')).toBe('https://wa.me/918986058408?text=Payment%20ID%3A%20pay_B%0AName%3A%20A%26B');
        expect(R.helpLink('', 'x')).toBe('');
    });

    it('help message has the payment ID, order ID, name and number in every language; help number is set', () => {
        const d = JSON.parse(read('data.json'));
        expect(d.razorpay.helpWhatsapp).toMatch(/^91\d{10}$/);
        for (const lang of ['en', 'hinglish', 'hi']) {
            const m = d.razorpay.copy[lang].rzpHelpMsg;
            for (const ph of ['{id}', '{order}', '{name}', '{phone}']) expect(m, lang + ' ' + ph).toContain(ph);
        }
    });
});

describe('settings, wording, secrets', () => {
    const data = JSON.parse(read('data.json'));
    const settings = JSON.parse(read('site-settings.json'));
    const yml = read('.pages.yml');

    it('site-settings: gateway + endpoint fields exist; the live site stays on SuperProfile until switched', () => {
        expect(['superprofile', 'razorpay']).toContain(settings.paymentGateway);
        expect(settings.razorpayEndpoint === '' || /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(settings.razorpayEndpoint)).toBe(true);
        expect(yml).toMatch(/name: paymentGateway[\s\S]*values: \[superprofile, razorpay\]/);
        expect(yml).toMatch(/name: razorpayEndpoint/);
    });

    it('applySiteSettings maps paymentGateway + razorpayEndpoint and ignores other URLs', () => {
        const d = {};
        S.applySiteSettings(d, { paymentGateway: 'razorpay', razorpayEndpoint: EP });
        expect(d.razorpay).toEqual({ enabled: true, endpoint: EP });
        const d2 = {};
        S.applySiteSettings(d2, { paymentGateway: 'stripe', razorpayEndpoint: 'https://evil.example/exec' });
        expect(d2.razorpay).toBeUndefined();
    });

    it('Razorpay wording exists in all 3 languages and never mentions SuperProfile', () => {
        const keys = ['sub', 'submit', 'payNote', 'rzpOpening', 'rzpWaiting', 'rzpVerifying', 'rzpPaid', 'rzpCancelled', 'rzpFailed', 'rzpUnverified', 'rzpError',
            'rzpReceived', 'rzpStill', 'rzpDontClose', 'rzpIdLabel', 'rzpHelpTitle', 'rzpHelpBtn', 'rzpHelpMsg'];
        for (const lang of ['en', 'hinglish', 'hi']) {
            const c = data.razorpay.copy[lang];
            for (const k of keys) expect(c[k], `${lang}.${k}`).toBeTruthy();
            expect(JSON.stringify(c)).not.toMatch(/SuperProfile/);
            expect(c.rzpHelpMsg).toContain('{id}');   // the payment ID travels in the WhatsApp message
        }
        expect(data.razorpay.enabled).toBe(false);
    });

    it('no key secret anywhere in the site files; .env is git-ignored', () => {
        expect(read('.gitignore')).toMatch(/^\.env$/m);
        for (const f of ['razorpay.js', 'script.js', 'lead-form.js', 'data.json', 'site-settings.json', 'google-apps-script-razorpay.js', 'scripts/razorpay-dev-server.mjs']) {
            const t = read(f);
            expect(t, f).not.toMatch(/rzp_(test|live)_[A-Za-z0-9]{10,}/);
            expect(t, f).not.toMatch(/KEY_SECRET\s*[:=]\s*["'][A-Za-z0-9]{16,}/);
        }
    });

    it('lead-form.js: Razorpay copy is laid over the paid copy per language; rows are tagged', () => {
        new Function(read('lead-form.js'))();
        const LF = window.SLALeadForm;
        const m = LF.mergeCopy({ en: { a: 1, b: 1 }, hi: { a: 1 } }, { en: { b: 2 } });
        expect(m).toEqual({ en: { a: 1, b: 2 }, hi: { a: 1 } });
        expect(LF.razorpayTag('99', '₹')).toBe('[paid99-razorpay ₹99]');
        const cfg = LF.paidConfig({ leadForm: {}, paidLeadForm: { copy: { en: { submit: 'old', title: 'T' } } }, razorpay: { copy: { en: { submit: 'new' } } }, registration: { price: '99' } }, true);
        expect(cfg.paidCopy.en).toEqual({ submit: 'new', title: 'T' });
    });

    it('Google Ads uses the verified Razorpay payment id as transaction id when there is one', () => {
        sessionStorage.setItem('sla_payment_id', 'pay_ABC123');
        expect(S.paymentIdForConversion()).toBe('pay_ABC123');
        sessionStorage.setItem('sla_payment_id', '<script>');
        expect(S.paymentIdForConversion()).toBe('');
        sessionStorage.removeItem('sla_payment_id');
    });
});
