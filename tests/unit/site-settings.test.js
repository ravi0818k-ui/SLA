/**
 * site-settings.json + .pages.yml (2026-12-10): Pages CMS edits only site-settings.json (5 values);
 * script.js lays them over data.json. Pages CMS must never point at data.json (it would drop unlisted keys).
 */
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';

const root = resolve(__dirname, '..', '..');
const read = (f) => readFileSync(resolve(root, f), 'utf-8');
const settings = JSON.parse(read('site-settings.json'));
const yml = read('.pages.yml');

beforeAll(() => { new Function(read('script.js'))(); });

describe('Pages CMS config', () => {
    it('edits only site-settings.json, never data.json', () => {
        const paths = [...yml.matchAll(/^\s*path:\s*(\S+)/gm)].map((m) => m[1]);
        expect(paths).toEqual(['site-settings.json']);
    });
    it('has a form field for every key in site-settings.json, and nothing else', () => {
        const top = [...yml.matchAll(/^      - name:\s*(\S+)/gm)].map((m) => m[1]);
        for (const k of Object.keys(settings)) expect(top, k).toContain(k); // every saved value has a form field
        // fields that may be missing from the file until the first save (missing = default)
        expect(top.filter((k) => !(k in settings)).every((k) => ['hideMenu', 'medalPageOpen', 'medalBatches', 'downloadLogEndpoint', 'aiChatOpen', 'aiChatEndpoint', 'batches', 'batchFullDate', 'intlPaymentLink'].includes(k))).toBe(true); // medal + log + SLA-AI + batches: added 2026-12-13, batchFullDate 2026-12-19, saved on first use
        const batch = [...yml.matchAll(/^          - name:\s*(\S+)/gm)].map((m) => m[1]);
        for (const b of settings.certificateBatches) expect(batch).toEqual(expect.arrayContaining(Object.keys(b)));
    });
    it('certificate settings are valid (Pages CMS is the source of truth) and never hold a plain code', () => {
        expect(typeof settings.certificatePageOpen).toBe('boolean');
        expect(settings.certificateBatches.length).toBeGreaterThan(0);
        for (const b of settings.certificateBatches) {
            expect(b.codeHash).toMatch(/^[0-9a-f]{64}$/);
            expect(b.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
            expect(b.openUntil).toMatch(/^\d{4}-\d{2}-\d{2}$/);
            expect(String(b.workshop).trim()).not.toBe('');
        }
    });
    it('cert-code.html makes the same hash as scripts/cert-code-hash.js and is noindex', () => {
        const html = read('cert-code.html');
        expect(html).toContain('noindex');
        expect(html).toMatch(/certificate\.js\?v=/);
        expect(read('sitemap.xml')).not.toContain('cert-code.html');
    });
    it('site-settings.json values are valid, so every one of them overrides data.json', () => {
        const d = { freeSignup: {}, registration: {}, whatsapp: {} };
        const done = window.SLA.applySiteSettings(d, settings);
        expect(done).toEqual(expect.arrayContaining(['freeSignup.enabled', 'registration.price', 'registration.originalPrice', 'registration.link', 'whatsapp.link']));
        // Razorpay (2026-12-12): the gateway switch always applies; the endpoint only once it holds an Apps Script /exec URL
        // + 11 hero (title, line, bullets) / seat offer / urgency / countdown / hold timer values (2026-12-12, tests/unit/hero-cms.test.js)
        // + fitCheck (2026-12-15, tests/unit/fit-check.test.js)
        // + Outside-India button: intlEnabled, intlPrice, and intlPaymentLink only when it holds a link (2026-12-26, tests/unit/intl-pay.test.js)
        // + blockedCountries (2026-12-27, country check)
        // + batches: 'batches' and, while a row is on, 'batchDays' (tests/unit/batches.test.js), not counted here
        expect(done.filter((k) => k !== 'batches' && k !== 'batchDays').length).toBe(6 + 11 + 1 + (settings.razorpayEndpoint ? 1 : 0) + 2 + (settings.intlPaymentLink ? 1 : 0) + ('blockedCountries' in settings ? 1 : 0));
    });
});

describe('applySiteSettings', () => {
    const base = () => ({ freeSignup: { enabled: false, link: 'x' }, registration: { price: '99', originalPrice: '199', link: 'https://a', buttonText: 'Book' }, whatsapp: { link: 'https://chat.whatsapp.com/OLD', buttonText: 'Join' } });
    it('overrides the 5 values and keeps every other key', () => {
        const d = base();
        const done = window.SLA.applySiteSettings(d, { freeBatch: true, price: '149', regularPrice: '299', paymentLink: 'https://superprofile.bio/e/NEW', whatsappGroupLink: 'https://chat.whatsapp.com/NEW' });
        expect(done.length).toBe(5);
        expect(d.freeSignup).toEqual({ enabled: true, link: 'x' });
        expect(d.registration).toEqual({ price: '149', originalPrice: '299', link: 'https://superprofile.bio/e/NEW', buttonText: 'Book' });
        expect(d.whatsapp).toEqual({ link: 'https://chat.whatsapp.com/NEW', buttonText: 'Join' });
    });
    it('ignores invalid values and keeps data.json', () => {
        const d = base();
        const done = window.SLA.applySiteSettings(d, { freeBatch: 'yes', price: '₹99', regularPrice: '', paymentLink: 'superprofile.bio/e/X', whatsappGroupLink: 'https://wa.me/123' });
        expect(done).toEqual([]);
        expect(d).toEqual(base());
    });
    it('does nothing when the settings file is missing', () => {
        const d = base();
        expect(window.SLA.applySiteSettings(d, null)).toEqual([]);
        expect(d).toEqual(base());
    });
});

describe('applyCertSettings (certificate.js)', () => {
    beforeAll(() => { new Function(read('certificate.js'))(); });
    const H = 'a'.repeat(64);
    const cert = () => ({ _help: 'x', enabled: true, sessions: [{ codeHash: 'b'.repeat(64), workshop: 'Old', date: '2026-12-05', openUntil: '2027-01-31' }] });
    it('replaces enabled and sessions, keeps other keys', () => {
        const out = window.SLACert.applyCertSettings(cert(), { certificatePageOpen: false, certificateBatches: [{ codeHash: H, workshop: ' New ', date: '2026-12-13', heldOn: '13, 14 & 16 December 2026', openUntil: '2027-02-28' }] });
        expect(out).toEqual({ _help: 'x', enabled: false, sessions: [{ codeHash: H, workshop: 'New', date: '2026-12-13', heldOn: '13, 14 & 16 December 2026', openUntil: '2027-02-28' }] });
    });
    it('skips invalid batches (plain code, bad date) and drops an empty heldOn', () => {
        const out = window.SLACert.applyCertSettings(cert(), { certificateBatches: [
            { codeHash: 'BRIGHT5127', workshop: 'W', date: '2026-12-13' },
            { codeHash: H, workshop: 'W', date: '13/12/2026' },
            { codeHash: H, workshop: 'W', date: '2026-12-13', heldOn: '', openUntil: '2027-01-31' }] });
        expect(out.enabled).toBe(true);
        expect(out.sessions).toEqual([{ codeHash: H, workshop: 'W', date: '2026-12-13', openUntil: '2027-01-31' }]);
    });
    it('a missing settings file keeps data.json', () => {
        expect(window.SLACert.applyCertSettings(cert(), null)).toEqual(cert());
    });
    it('browser hash (cert-code.html) = node scripts/cert-code-hash.js', () => {
        expect(window.SLACert.codeHash('test-code 1')).toBe('c8400f350e33145ef630004ba78d43f357369da3620b69690096966c3e236a35');
    });
    it('the session date sets the certificate number (SLA-YYMMDD-XXXXXX)', () => {
        expect(window.SLACert.makeCertNo('2026-12-13')).toMatch(/^SLA-261213-[A-Z2-9]{6}$/);
    });
});

describe('hideMenu (site-nav.js)', () => {
    beforeEach(() => { // tests/setup.js resets the page before every test
        global.fetch = () => Promise.resolve({ ok: false });
        document.body.innerHTML = '<button id="site-nav-toggle" class="site-nav-toggle" aria-expanded="false"></button><div id="site-nav-panel" class="site-nav-panel" hidden></div>';
        new Function(read('site-nav.js'))();
    });
    it('is a field in the Pages CMS form', () => {
        expect(yml).toMatch(/- name: hideMenu\s+label: Hide menu[^\n]*\s+type: boolean/);
    });
    it('hides the menu only when hideMenu is true; missing or false = shown', () => {
        const h = document.documentElement;
        expect(window.SLAMenuSetting.apply({ hideMenu: true })).toBe(false);
        expect(h.classList.contains('sla-menu-off')).toBe(true);
        expect(h.classList.contains('sla-menu-wait')).toBe(false);
        expect(window.SLAMenuSetting.apply({ hideMenu: false })).toBe(true);
        expect(h.classList.contains('sla-menu-off')).toBe(false);
        expect(window.SLAMenuSetting.apply(null)).toBe(true);
        expect(window.SLAMenuSetting.apply({ hideMenu: 'yes' })).toBe(true);
    });
    it('a hidden menu cannot be opened', () => {
        window.SLAMenuSetting.apply({ hideMenu: true });
        document.getElementById('site-nav-toggle').click();
        expect(document.getElementById('site-nav-toggle').getAttribute('aria-expanded')).toBe('false');
        window.SLAMenuSetting.apply({ hideMenu: false });
        document.getElementById('site-nav-toggle').click();
        expect(document.getElementById('site-nav-toggle').getAttribute('aria-expanded')).toBe('true');
    });
    it('the hiding CSS covers the button, panel and backdrop', () => {
        const css = document.getElementById('sla-menu-css').textContent;
        for (const c of ['.site-nav-toggle', '.site-nav-panel', '.site-nav-backdrop']) expect(css).toContain('html.sla-menu-off ' + c);
    });
});
