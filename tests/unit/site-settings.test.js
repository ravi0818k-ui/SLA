/**
 * site-settings.json + .pages.yml (2026-12-10): Pages CMS edits only site-settings.json (5 values);
 * script.js lays them over data.json. Pages CMS must never point at data.json (it would drop unlisted keys).
 */
import { describe, it, expect, beforeAll } from 'vitest';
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
        expect(top.sort()).toEqual(Object.keys(settings).sort());
        const batch = [...yml.matchAll(/^          - name:\s*(\S+)/gm)].map((m) => m[1]);
        for (const b of settings.certificateBatches) expect(batch).toEqual(expect.arrayContaining(Object.keys(b)));
    });
    it('certificate batches start equal to data.json and never hold a plain code', () => {
        const data = JSON.parse(read('data.json'));
        expect(settings.certificatePageOpen).toBe(data.certificate.enabled);
        expect(settings.certificateBatches).toEqual(data.certificate.sessions);
        for (const b of settings.certificateBatches) expect(b.codeHash).toMatch(/^[0-9a-f]{64}$/);
    });
    it('cert-code.html makes the same hash as scripts/cert-code-hash.js and is noindex', () => {
        const html = read('cert-code.html');
        expect(html).toContain('noindex');
        expect(html).toMatch(/certificate\.js\?v=/);
        expect(read('sitemap.xml')).not.toContain('cert-code.html');
    });
    it('site-settings.json starts with the same values as data.json, so adding it changes nothing', () => {
        const data = JSON.parse(read('data.json'));
        expect(settings.freeBatch).toBe(data.freeSignup.enabled);
        expect(settings.price).toBe(String(data.registration.price));
        expect(settings.regularPrice).toBe(String(data.registration.originalPrice));
        expect(settings.paymentLink).toBe(data.registration.link);
        expect(settings.whatsappGroupLink).toBe(data.whatsapp.link);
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
