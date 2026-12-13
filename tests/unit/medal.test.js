/**
 * Get Medal page (get-medal.html + medal.js) and the certificate/medal download log (2026-12-13).
 * Medal codes use their own hash prefix ("sla-medal:"), so a certificate code never opens a medal.
 */
import { describe, it, expect, beforeAll, vi } from 'vitest';
import { readFileSync, existsSync } from 'fs';
import { resolve } from 'path';
import { createHash } from 'crypto';

const root = resolve(__dirname, '../..');
const read = (f) => readFileSync(resolve(root, f), 'utf-8');
const html = read('get-medal.html');
const nodeHash = (s) => createHash('sha256').update(s, 'utf8').digest('hex');
const doc = (h) => new DOMParser().parseFromString(h || html, 'text/html');

let C, M;
beforeAll(() => {
    document.body.innerHTML = '';
    new Function(read('certificate.js'))();
    new Function(read('medal.js'))();
    C = window.SLACert;
    M = window.SLAMedal;
});

describe('medal.js helpers', () => {
    it('medal hash = SHA-256 of "sla-medal:" + normalised code, different from the certificate hash', () => {
        expect(M.medalHash('champ-7341')).toBe(nodeHash('sla-medal:CHAMP7341'));
        expect(M.medalHash('CHAMP7341')).not.toBe(C.codeHash('CHAMP7341'));
    });

    it('findBatch: match, certificate code refused, before the date, after openUntil', () => {
        const batches = [{ codeHash: M.medalHash('CHAMP7341'), date: '2026-12-13', openUntil: '2027-01-31', title: 'Super Memory Champion' }];
        expect(M.findBatch('champ 7341', batches, '2026-12-14').batch).toBeTruthy();
        expect(M.findBatch('', batches, '2026-12-14').error).toBe('empty');
        expect(M.findBatch('WRONG123', batches, '2026-12-14').error).toBe('nomatch');
        expect(M.findBatch('CHAMP7341', [{ ...batches[0], codeHash: C.codeHash('CHAMP7341') }], '2026-12-14').error).toBe('nomatch');
        expect(M.findBatch('CHAMP7341', batches, '2026-12-12').error).toBe('early');
        expect(M.findBatch('CHAMP7341', batches, '2027-02-01').error).toBe('closed');
    });

    it('title lines: last word on line 2, | chooses the split, one word = one line, default title', () => {
        expect(M.titleLines('Super Memory Champion')).toEqual(['SUPER MEMORY', 'CHAMPION']);
        expect(M.titleLines('Most Active|Learner')).toEqual(['MOST ACTIVE', 'LEARNER']);
        expect(M.titleLines('Champion')).toEqual(['CHAMPION']);
        expect(M.titleLines('')).toEqual(['SUPER MEMORY', 'CHAMPION']);
    });

    it('footer line shows the batch month, or the custom footer', () => {
        expect(M.footerLine({ date: '2026-12-13' })).toBe('Super Learner Academy · December 2026');
        expect(M.footerLine({ date: '2026-12-13', footer: 'Batch 3' })).toBe('Batch 3');
    });

    it('settings: off unless medalPageOpen is true; bad batches skipped; no settings = closed', () => {
        expect(M.applyMedalSettings(null).enabled).toBe(false);
        expect(M.applyMedalSettings({}).enabled).toBe(false);
        const out = M.applyMedalSettings({ medalPageOpen: true, medalBatches: [
            { codeHash: 'a'.repeat(64), date: '2026-12-13', openUntil: '2027-01-31' },
            { codeHash: 'CHAMP7341', date: '2026-12-13' },
            { codeHash: 'b'.repeat(64), date: '13-12-2026' }] });
        expect(out.enabled).toBe(true);
        expect(out.batches).toHaveLength(1);
        expect(out.batches[0].title).toBe('Super Memory Champion');
    });

    it('the text stays inside the cream disc (centre 1080,1580, radius 368 at 2x)', () => {
        const S = M.MEDAL_SPEC;
        for (const k of ['title1', 'title2', 'title1Only', 'name', 'footer']) {
            const f = S[k];
            const top = f.y - f.size * 0.75; // roughly the cap height above the baseline
            for (const y of [top, f.y]) {
                const dy = Math.abs(y - 1580), half = Math.sqrt(368 * 368 - dy * dy);
                expect(f.maxW / 2, k).toBeLessThan(half);
            }
        }
    });

    it('file names are safe', () => {
        expect(M.fileBase('Aashna Singh Shekhawat')).toBe('SLA-Medal-Aashna-Singh-Shekhawat');
        expect(M.fileBase('../..')).toBe('SLA-Medal-Champion');
    });
});

describe('download log (certificate.js logDownload)', () => {
    it('accepts only an Apps Script /exec URL', () => {
        expect(C.validLogUrl('https://script.google.com/macros/s/AKfycbz1234567890abcdefghij/exec')).toBeTruthy();
        expect(C.validLogUrl('')).toBe('');
        expect(C.validLogUrl('https://evil.example.com/exec')).toBe('');
        expect(C.validLogUrl('http://script.google.com/macros/s/AKfycbz1234567890abcdefghij/exec')).toBe('');
    });

    it('sends name, typed name, batch and format as text/plain no-cors, never the code; nothing without a URL', () => {
        const calls = [];
        const orig = global.fetch;
        global.fetch = vi.fn((url, opts) => { calls.push([url, opts]); return Promise.resolve({}); });
        try {
            expect(C.logDownload('', { type: 'certificate', name: 'Priya Sharma' })).toBe(false);
            expect(calls).toHaveLength(0);
            const url = 'https://script.google.com/macros/s/AKfycbz1234567890abcdefghij/exec';
            expect(C.logDownload(url, { type: 'medal', name: 'Priya Sharma', typed: 'priya sharma', batch: 'Super Learner Academy · December 2026', date: '2026-12-13', format: 'png' })).toBe(true);
            expect(calls).toHaveLength(1);
            const [u, o] = calls[0];
            expect(u).toBe(url);
            expect(o.mode).toBe('no-cors');
            expect(o.headers['Content-Type']).toMatch(/^text\/plain/);
            const body = JSON.parse(o.body);
            expect(body).toMatchObject({ type: 'medal', name: 'Priya Sharma', typed: 'priya sharma', format: 'png' });
            expect(Object.keys(body).some((k) => /code/i.test(k))).toBe(false);
        } finally { global.fetch = orig; }
    });

    it('certificate.js and medal.js log every download', () => {
        expect(read('certificate.js')).toMatch(/logDownload\(logUrl, \{ type: 'certificate'/);
        expect(read('medal.js')).toMatch(/logDownload\(logUrl, \{ type: 'medal'/);
    });

    it('the Apps Script writes Name printed + Name as typed and guards against formulas', () => {
        const gs = read('google-apps-script-downloads.js');
        expect(gs).toMatch(/"Name printed"/);
        expect(gs).toMatch(/"Name as typed"/);
        expect(gs).toMatch(/\^\[=\+\\-@\]/);
        expect(gs).toMatch(/LockService/);
    });
});

describe('get-medal.html and settings', () => {
    it('has the form, the result area, PNG + JPG downloads and loads certificate.js before medal.js', () => {
        const d = doc();
        expect(d.querySelector('#medal-form #medal-code')).not.toBeNull();
        expect(d.querySelector('#medal-form #medal-name')).not.toBeNull();
        expect(d.querySelector('#medal-result').hasAttribute('hidden')).toBe(true);
        expect(Array.from(d.querySelectorAll('[data-medal-download]')).map((b) => b.getAttribute('data-medal-download'))).toEqual(['png', 'jpg']);
        expect(html.indexOf('certificate.js?v=')).toBeLessThan(html.indexOf('medal.js?v='));
        for (const f of ['medal.js', 'Images/medal/medal-bg.jpg', 'Images/medal/medal-sample.webp']) expect(existsSync(resolve(root, f)), f).toBe(true);
    });

    it('is noindex, honest about what the medal is, and tells people their name is saved', () => {
        expect(html).toMatch(/<meta name="robots" content="noindex/);
        expect(html).toMatch(/not a school, board or university award/);
        expect(doc().querySelector('main').textContent).not.toMatch(/accredited|guarantee|marks|rank/i);
        expect(doc().querySelector('.cert-privacy').textContent).toMatch(/save the name you typed/);
        expect(doc(read('get-certificate.html')).querySelector('.cert-privacy').textContent).toMatch(/save the name you typed/);
        expect(read('get-certificate.html')).toMatch(/href="get-medal\.html"/);
    });

    it('privacy policy (page and its build script) explains the download log', () => {
        expect(read('privacy-policy.html')).toMatch(/When you download a certificate or medal/);
        expect(read('scripts/build-legal-pages.py')).toMatch(/When you download a certificate or medal/);
    });

    it('site-settings.json never holds a plain medal code; Pages CMS has the medal + log fields', () => {
        const s = JSON.parse(read('site-settings.json'));
        for (const b of s.medalBatches || []) {
            expect(b.codeHash).toMatch(/^[0-9a-f]{64}$/);
            expect(Object.keys(b).some((k) => /^code$/i.test(k))).toBe(false);
        }
        const y = read('.pages.yml');
        for (const n of ['medalPageOpen', 'medalBatches', 'downloadLogEndpoint']) expect(y).toMatch(new RegExp('- name: ' + n));
    });
});
