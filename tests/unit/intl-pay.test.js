/**
 * Outside-India button (2026-12-26, user: "for India use 51 rupee, outside India use 20$, both buttons should be visible,
 * and update the CMS as well... lots of international clients land on our page").
 * site-settings.json intlEnabled / intlPrice / intlPaymentLink -> script.js initIntlButtons -> lead-form.js intl mode
 * -> razorpay.js region "intl" -> google-apps-script-razorpay.js USD order. Leads backend accepts "+<country code>" numbers.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { JSDOM } from 'jsdom';

const root = resolve(__dirname, '..', '..');
const read = (f) => readFileSync(resolve(root, f), 'utf-8');
const data = () => JSON.parse(read('data.json'));
const EP = 'https://script.google.com/macros/s/AKfycbx_Test-123/exec';

function win(lang = 'en', body = '') {
    const dom = new JSDOM(`<!doctype html><html lang="${lang}"><head></head><body>${body}</body></html>`, { runScripts: 'outside-only', url: 'https://www.superlearneracademy.in/' });
    dom.window.eval(read('script.js'));
    dom.window.eval(read('lead-form.js'));
    dom.window.eval(read('razorpay.js'));
    return dom.window;
}

const paidData = (over = {}) => {
    const d = data();
    d.freeSignup.enabled = false;
    d.razorpay.enabled = true;
    d.razorpay.endpoint = EP;
    d.intl = Object.assign({}, d.intl, { enabled: true, price: '20' }, over);
    return d;
};

describe('site-settings.json + Pages CMS', () => {
    const s = JSON.parse(read('site-settings.json'));
    const yml = read('.pages.yml');
    it('has the three Outside-India fields, valid, with a form field each', () => {
        expect(typeof s.intlEnabled).toBe('boolean');
        expect(s.intlPrice).toMatch(/^[1-9][0-9]{0,2}$/);
        expect(s.intlPaymentLink === undefined || s.intlPaymentLink === '' || /^https:\/\/\S+$/.test(s.intlPaymentLink)).toBe(true); // Pages CMS drops an empty field on save
        for (const k of ['intlEnabled', 'intlPrice', 'intlPaymentLink']) expect(yml).toMatch(new RegExp('^      - name: ' + k + '$', 'm'));
    });
    it('applySiteSettings lays them over data.json and ignores bad values', () => {
        const w = win();
        const d = data();
        const done = w.SLA.applySiteSettings(d, { intlEnabled: true, intlPrice: '25', intlPaymentLink: 'https://pay.example.com/x' });
        expect(d.intl.enabled).toBe(true);
        expect(d.intl.price).toBe('25');
        expect(d.intl.link).toBe('https://pay.example.com/x');
        expect(done).toEqual(expect.arrayContaining(['intl.enabled', 'intl.price', 'intl.link']));
        const d2 = data();
        w.SLA.applySiteSettings(d2, { intlEnabled: 'yes', intlPrice: '0', intlPaymentLink: 'http://x' });
        expect(d2.intl.enabled).toBe(false);
        expect(d2.intl.price).toBe('20');
        expect(d2.intl.link).toBeUndefined();
        w.SLA.applySiteSettings(d2, { intlPrice: '9999' });
        expect(d2.intl.price).toBe('20');
    });
});

describe('script.js Outside-India button', () => {
    const page = '<header><a class="cta-button b-header-cta" href="https://x.example/" data-bind-href="registration.link">Book</a></header>' +
        '<section><a class="cta-button" href="https://x.example/" data-bind-href="registration.link">Book ₹51</a></section>' +
        '<p class="b-who-cta"><a class="cta-button" href="https://x.example/" data-bind-href="registration.link">Book ₹51</a></p>' +
        '<div class="sticky-cta"><a class="cta-button sticky-cta-button" href="https://x.example/">Book</a></div>';

    it('intlOffer: only in paid mode, switched on, with a valid price and a way to take the payment', () => {
        const w = win();
        expect(w.SLA.intlOffer(paidData(), '', 'www.superlearneracademy.in')).toMatchObject({ price: '20', currency: '$', code: 'USD', link: '' });
        const free = paidData(); free.freeSignup.enabled = true;
        expect(w.SLA.intlOffer(free, '', 'www.superlearneracademy.in')).toBeNull();
        expect(w.SLA.intlOffer(paidData({ enabled: false }), '', 'www.superlearneracademy.in')).toBeNull();
        expect(w.SLA.intlOffer(paidData({ price: '' }), '', 'www.superlearneracademy.in')).toBeNull();
        const noRzp = paidData(); noRzp.razorpay.enabled = false;
        expect(w.SLA.intlOffer(noRzp, '', 'www.superlearneracademy.in')).toBeNull();
        noRzp.intl.link = 'https://pay.example.com/usd';
        expect(w.SLA.intlOffer(noRzp, '', 'www.superlearneracademy.in').link).toBe('https://pay.example.com/usd');
    });

    it('adds a $ twin under every big Book button, not the header or sticky bar, and keeps the ₹ button', () => {
        const w = win('en', page);
        const n = w.SLA.initIntlButtons(paidData(), { tz: 'Asia/Kolkata', search: '', host: 'www.superlearneracademy.in' });
        expect(n).toBe(2);
        const btns = [...w.document.querySelectorAll('.sla-intl-btn')];
        expect(btns.map((b) => b.textContent)).toEqual(['🌍 Outside India? Join for $20 (USD)', '🌍 Outside India? Join for $20 (USD)']);
        expect(w.document.querySelectorAll('a.cta-button').length).toBe(4); // ₹ buttons untouched
        expect(w.document.querySelector('header .sla-intl')).toBeNull();
        expect(w.document.querySelector('.sticky-cta .sla-intl')).toBeNull();
        expect(w.document.querySelector('p.b-who-cta + .sla-intl')).not.toBeNull(); // after the line, not inside the <p>
        expect(w.document.querySelector('.sla-intl.is-abroad')).toBeNull();
        expect(w.SLA.initIntlButtons(paidData(), { tz: 'Asia/Kolkata', search: '', host: 'www.superlearneracademy.in' })).toBe(0); // only once
    });

    it('visitors outside India see the $ button highlighted; Hinglish and Hindi pages get their own words', () => {
        const w = win('hi-Latn', page);
        w.SLA.initIntlButtons(paidData(), { tz: 'America/New_York', search: '', host: 'www.superlearneracademy.in' });
        expect(w.document.querySelector('.sla-intl.is-abroad')).not.toBeNull();
        expect(w.document.querySelector('.sla-intl-btn').textContent).toContain('India ke bahar ho? $20 (USD)');
        const h = win('hi', page);
        h.SLA.initIntlButtons(paidData(), { tz: 'Europe/London', search: '', host: 'www.superlearneracademy.in' });
        expect(h.document.querySelector('.sla-intl-btn').textContent).toContain('भारत से बाहर हैं? $20 (USD)');
    });

    it('free mode: no $ button at all', () => {
        const w = win('en', page);
        const d = paidData(); d.freeSignup.enabled = true;
        expect(w.SLA.initIntlButtons(d, { tz: 'America/New_York', search: '', host: 'www.superlearneracademy.in' })).toBe(0);
        expect(w.document.querySelector('.sla-intl')).toBeNull();
    });
});

describe('lead-form.js Outside-India mode', () => {
    it('normalizeIntlPhone keeps the country code, 8-15 digits', () => {
        const L = win().SLALeadForm;
        expect(L.normalizeIntlPhone('+1 (415) 555-0123')).toBe('+14155550123');
        expect(L.normalizeIntlPhone('0044 7700 900123')).toBe('+447700900123');
        expect(L.normalizeIntlPhone('+971 50 123 4567')).toBe('+971501234567');
        for (const bad of ['', '12345', '0123456789', '+0 415 555 0123', '1234567890123456']) expect(L.normalizeIntlPhone(bad), bad).toBe('');
        expect(L.cleanIntlPhoneInput('+1 (415) 555-0123')).toBe('+1 415 555 0123');
    });
    it('validate uses the international rule only in intl mode', () => {
        const L = win().SLALeadForm;
        const set = { who: false, classInput: 'text' };
        const v = { name: 'Sam', phone: '+1 415 555 0123', email: '', klass: 'Class 8' };
        expect(L.validate(v, set, true)).toEqual({});
        expect(L.validate(v, set, false).phone).toBe('errPhone');
        expect(L.validate({ ...v, phone: '9876543210' }, set, false)).toEqual({});
    });
    it('paidConfig: US-dollar price and the intl wording on top', () => {
        const w = win();
        const cfg = w.SLALeadForm.paidConfig(paidData(), true, { price: '20', currency: '$', code: 'USD', link: '' });
        expect(cfg.priceText).toBe('$20');
        expect(cfg.price).toBe('20');
        expect(cfg.paidCopy.en.submit).toBe('Pay {price} (USD) securely');
        expect(cfg.paidCopy.en.rzpCancelled).toBeTruthy(); // Razorpay wording still there underneath
        const inr = w.SLALeadForm.paidConfig(paidData(), true);
        expect(inr.priceText).toMatch(/^₹\d+$/);
        expect(inr.intl).toBeUndefined();
    });
    it('the form opened from the $ button shows the $ price and a country-code phone box', () => {
        const w = win();
        w.SLA_DATA = paidData();
        w.SLA_DATA.fitCheck = { enabled: false };
        w.SLALeadForm.open('thank-you.html', { mode: 'paid', razorpay: { endpoint: EP, load: () => Promise.resolve() }, intl: { price: '20', currency: '$', code: 'USD', link: '' } });
        const root = w.document.querySelector('.slaf');
        expect(root.querySelector('.slaf-submit').textContent).toBe('Pay $20 (USD) securely');
        expect(root.querySelector('.slaf-prefix').textContent).toBe('🌍');
        expect(root.querySelector('input[name="phone"]').getAttribute('placeholder')).toContain('Country code');
        // opening the ₹ form afterwards rebuilds it in rupees with +91
        w.SLALeadForm.close();
        w.SLALeadForm.open('thank-you.html', { mode: 'paid', razorpay: { endpoint: EP, load: () => Promise.resolve() } });
        const r2 = w.document.querySelector('.slaf');
        expect(r2.querySelector('.slaf-prefix').textContent).toBe('+91');
        expect(r2.querySelector('.slaf-submit').textContent).toMatch(/₹\d+/);
    });
});

describe('data.json intl wording', () => {
    it('has the same keys in English, Hinglish and Hindi, no rupee sign, and states the IST class time', () => {
        const c = data().intl.copy;
        const keys = Object.keys(c.en).sort();
        expect(Object.keys(c.hinglish).sort()).toEqual(keys);
        expect(Object.keys(c.hi).sort()).toEqual(keys);
        for (const lang of ['en', 'hinglish', 'hi']) {
            expect(JSON.stringify(c[lang])).not.toContain('₹');
            expect(c[lang].sub).toContain('IST');
        }
    });
});

describe('razorpay.js', () => {
    it('contactFor: +country numbers as they are, Indian numbers with +91', () => {
        const R = win().SLARazorpay;
        expect(R.contactFor('+14155550123')).toBe('+14155550123');
        expect(R.contactFor('9876543210')).toBe('+919876543210');
        expect(R.contactFor('')).toBe('');
    });
    it('never opens a rupee order for the $ button', async () => {
        const w = win();
        w.Razorpay = function () { throw new Error('modal must not open'); };
        w.fetch = () => Promise.resolve({ status: 200, json: () => Promise.resolve({ ok: true, order_id: 'order_X', amount: 5100, currency: 'INR', key_id: 'rzp_test_abc' }) });
        const r = await w.SLARazorpay.pay({ endpoint: EP, region: 'intl', name: 'Sam', phone: '+14155550123' });
        expect(r).toEqual({ state: 'error', error: 'currency_mismatch' });
    });
    it('sends the region with create-order', () => {
        expect(read('razorpay.js')).toMatch(/action: 'create-order', region: opts\.region === 'intl' \? 'intl' : 'india'/);
    });
});

// ---------- Apps Script backends with small fakes ----------
function razorpayBackend(props, settings) {
    let sent = null;
    const fakes = {
        Utilities: { Charset: { UTF_8: 'utf8' }, computeHmacSha256Signature: () => [], base64Encode: (s) => Buffer.from(s).toString('base64'), formatDate: () => '' },
        PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => (k in props ? props[k] : null) }) },
        CacheService: { getScriptCache: () => ({ get: () => null, put: () => {} }) },
        UrlFetchApp: {
            fetch: (url, o) => {
                if (/site-settings\.json/.test(url)) return { getResponseCode: () => 200, getContentText: () => JSON.stringify(settings) };
                sent = JSON.parse(o.payload);
                return { getResponseCode: () => 200, getContentText: () => JSON.stringify({ id: 'order_1', amount: sent.amount, currency: sent.currency }) };
            }
        },
        LockService: { getScriptLock: () => ({ waitLock: () => {}, releaseLock: () => {} }) },
        SpreadsheetApp: {},
        ContentService: { MimeType: { JSON: 'json' }, createTextOutput: (t) => ({ setMimeType: () => ({ text: t }) }) },
        Logger: { log: () => {} }
    };
    const names = Object.keys(fakes);
    const api = new Function(...names, read('google-apps-script-razorpay.js') + '\nreturn { createOrder_, anyPhone_, toCents_ };')(...names.map((n) => fakes[n]));
    return { api, sent: () => sent };
}

describe('google-apps-script-razorpay.js Outside-India orders', () => {
    const keys = { RAZORPAY_KEY_ID: 'rzp_test_abc', RAZORPAY_KEY_SECRET: 'x' };
    const live = { price: '51', intlEnabled: true, intlPrice: '20' };

    it('region intl -> USD order for intlPrice; India stays INR', () => {
        const b = razorpayBackend(keys, live);
        const r = b.api.createOrder_({ region: 'intl', name: 'Sam', phone: '+14155550123' });
        expect(r).toMatchObject({ ok: true, amount: 2000, currency: 'USD' });
        expect(b.sent().notes).toMatchObject({ whatsapp: '+14155550123', region: 'outside_india' });
        const i = razorpayBackend(keys, live);
        expect(i.api.createOrder_({ name: 'Ravi', phone: '9876543210' })).toMatchObject({ ok: true, amount: 5100, currency: 'INR' });
        expect(i.sent().notes.whatsapp).toBe('9876543210');
    });
    it('refuses a USD order while the button is off; INTL_PRICE_USD overrides the site price', () => {
        expect(razorpayBackend(keys, { ...live, intlEnabled: false }).api.createOrder_({ region: 'intl' })).toMatchObject({ ok: false, error: 'intl_off' });
        expect(razorpayBackend({ ...keys, INTL_PRICE_USD: '25' }, live).api.createOrder_({ region: 'intl' })).toMatchObject({ ok: true, amount: 2500 });
    });
    it('toCents_ and anyPhone_', () => {
        const { api } = razorpayBackend(keys, live);
        expect(api.toCents_('20')).toBe(2000);
        for (const bad of ['', '0', '501', '2.5', 'abc']) expect(api.toCents_(bad), bad).toBe(0);
        expect(api.anyPhone_('9876543210')).toBe('9876543210');
        expect(api.anyPhone_('+919876543210')).toBe('9876543210');
        expect(api.anyPhone_('+447700900123')).toBe('+447700900123');
        expect(api.anyPhone_('12')).toBe('');
    });
});

describe('google-apps-script-leads.js accepts outside-India numbers', () => {
    const src = read('google-apps-script-leads.js');
    const api = new Function(src + '\nreturn { anyPhone_ };')();
    it('anyPhone_', () => {
        expect(api.anyPhone_('9876543210')).toBe('9876543210');
        expect(api.anyPhone_('+14155550123')).toBe('+14155550123');
        expect(api.anyPhone_('+91 98765 43210')).toBe('9876543210');
        expect(api.anyPhone_('abc')).toBe('');
    });
    it('chat link and sheet cell work for both', () => {
        expect(src).toContain('"https://wa.me/\' + waDigits');
        expect(src).toContain('phone.charAt(0) === "+" ? "\'" + phone : phone');
    });
});

// 2026-12-27, user: "location wise: except India, block Pakistan; if any user comes, give the USD button".
describe('country check: India = ₹ only, abroad = $ too, Pakistan blocked', () => {
    const page = '<main><section><a class="cta-button" href="#book">Book – ₹51</a></section></main><div class="sticky-cta"><a class="cta-button sticky-cta-button" href="#book">Book</a></div>';
    const host = 'www.superlearneracademy.in';

    it('geoDecide covers every case', () => {
        const g = win().SLA.geoDecide, B = ['PK'];
        expect(g('', 'Asia/Kolkata', B)).toBe('india');
        expect(g('', 'Asia/Karachi', B)).toBe('blocked');
        expect(g('PK', 'Asia/Dubai', B)).toBe('blocked');
        expect(g('PK', 'Asia/Kolkata', B)).toBe('blocked');
        expect(g('US', 'America/New_York', B)).toBe('abroad');
        expect(g('', 'Europe/London', B)).toBe('abroad');
        expect(g('IN', 'Asia/Kolkata', B)).toBe('india');
        expect(g('IN', 'Europe/London', B)).toBe('both');
        expect(g('GB', 'Asia/Kolkata', B)).toBe('both');
        expect(g('', '', B)).toBe('both');
        expect(g('PK', 'Asia/Karachi', [])).toBe('abroad'); // empty list = nobody blocked
    });

    it('Indian time zone: $ button hidden, no outside call', async () => {
        const w = win('en', page);
        const d = paidData();
        w.SLA.initIntlButtons(d, { tz: 'Asia/Kolkata', search: '', host });
        let called = 0;
        const st = await w.SLA.initGeo(d, { tz: 'Asia/Kolkata', search: '', fetchCountry: () => { called++; return Promise.resolve('IN'); } });
        expect(st).toBe('india');
        expect(called).toBe(0);
        expect(w.document.documentElement.classList.contains('sla-geo-india')).toBe(true);
        expect(w.document.getElementById('sla-geo-style').textContent).toContain('html.sla-geo-india .sla-intl{display:none!important}');
    });

    it('abroad: the internet-address country decides; $ button green', async () => {
        const w = win('en', page);
        const d = paidData();
        w.SLA.initIntlButtons(d, { tz: 'America/New_York', search: '', host });
        const st = await w.SLA.initGeo(d, { tz: 'America/New_York', search: '', fetchCountry: () => Promise.resolve('US') });
        expect(st).toBe('abroad');
        expect(w.document.querySelector('.sla-intl').classList.contains('is-abroad')).toBe(true);
        const w2 = win('en', page);
        w2.SLA.initIntlButtons(d, { tz: 'Asia/Dubai', search: '', host });
        expect(await w2.SLA.initGeo(d, { tz: 'Asia/Dubai', search: '', fetchCountry: () => Promise.resolve('PK') })).toBe('blocked');
    });

    it('blocked: notice in the page language, Book clicks stopped', async () => {
        const w = win('hi', page);
        const d = paidData();
        w.SLA.initIntlButtons(d, { tz: 'Asia/Karachi', search: '', host });
        expect(await w.SLA.initGeo(d, { tz: 'Asia/Karachi', search: '' })).toBe('blocked');
        const html = w.document.documentElement;
        expect(html.classList.contains('sla-geo-blocked')).toBe(true);
        const notes = w.document.querySelectorAll('.sla-geo-note');
        expect(notes).toHaveLength(1); // only after the big button, not the sticky bar
        expect(notes[0].textContent).toMatch(/[ऀ-ॿ]/);
        let reached = false;
        w.document.addEventListener('click', () => { reached = true; });
        const ev = new w.MouseEvent('click', { bubbles: true, cancelable: true });
        w.document.querySelector('main a.cta-button').dispatchEvent(ev);
        expect(ev.defaultPrevented).toBe(true);
        expect(reached).toBe(false);
        const css = w.document.getElementById('sla-geo-style').textContent;
        expect(css).toContain('html.sla-geo-blocked a.cta-button');
        expect(css).toContain('html.sla-geo-blocked .sticky-cta');
    });

    it('preview with ?country= and ?abroad=1', async () => {
        const d = paidData();
        expect(await win('en', page).SLA.initGeo(d, { tz: 'Asia/Kolkata', search: '?country=pk' })).toBe('blocked');
        expect(await win('en', page).SLA.initGeo(d, { tz: 'Asia/Kolkata', search: '?country=US' })).toBe('abroad');
        expect(await win('en', page).SLA.initGeo(d, { tz: 'Asia/Kolkata', search: '?abroad=1' })).toBe('abroad');
    });

    it('settings: blockedCountries in the CMS and site-settings, laid over data.json', () => {
        const s = JSON.parse(read('site-settings.json'));
        expect(s.blockedCountries).toBe('PK');
        expect(read('.pages.yml')).toMatch(/^      - name: blockedCountries$/m);
        expect(data().geo.blocked).toEqual(['PK']);
        const w = win();
        const d = data();
        w.SLA.applySiteSettings(d, { blockedCountries: 'pk, bd' });
        expect(w.SLA.blockedCountries(d)).toEqual(['PK', 'BD']);
        w.SLA.applySiteSettings(d, { blockedCountries: '' });
        expect(w.SLA.blockedCountries(d)).toEqual([]);
        const d2 = data();
        w.SLA.applySiteSettings(d2, { blockedCountries: 'Pakistan' });
        expect(w.SLA.blockedCountries(d2)).toEqual(['PK']);
    });

    it('the $ form refuses a +92 number while PK is blocked (copy in 3 languages)', () => {
        const w = win();
        const L = w.SLALeadForm;
        const set = { who: false, classInput: 'text' };
        const v = { name: 'Ali', phone: '+92 300 1234567', email: '', klass: 'Class 8' };
        expect(L.validate(v, set, true, ['92']).phone).toBe('errRegion');
        expect(L.validate(v, set, true, [])).toEqual({});
        expect(L.validate({ ...v, phone: '+1 415 555 0123' }, set, true, ['92'])).toEqual({});
        expect(w.SLA.intlOffer(paidData(), '', host).blockedDial).toEqual(['92']);
        for (const lang of ['en', 'hinglish', 'hi']) expect(data().intl.copy[lang].errRegion, lang).toBeTruthy();
    });

    it('the Razorpay Apps Script refuses a +92 USD order', () => {
        const keys = { RAZORPAY_KEY_ID: 'rzp_test_abc', RAZORPAY_KEY_SECRET: 'x' };
        const live = { price: '51', intlEnabled: true, intlPrice: '20', blockedCountries: 'PK' };
        expect(razorpayBackend(keys, live).api.createOrder_({ region: 'intl', name: 'Ali', phone: '+923001234567' })).toMatchObject({ ok: false, error: 'region_blocked' });
        expect(razorpayBackend(keys, { ...live, blockedCountries: '' }).api.createOrder_({ region: 'intl', name: 'Ali', phone: '+923001234567' })).toMatchObject({ ok: true });
        expect(razorpayBackend(keys, live).api.createOrder_({ region: 'intl', name: 'Sam', phone: '+14155550123' })).toMatchObject({ ok: true, currency: 'USD' });
    });

    it('privacy policy discloses the country lookup', () => {
        expect(read('privacy-policy.html')).toContain('country.is');
    });
});
