/**
 * Get Certificate page (get-certificate.html + certificate.js + data.json -> certificate), 2026-12-01.
 * Frontend-only: session code checked by SHA-256 hash, random certificate number, PDF built in the browser.
 */
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync, existsSync } from 'fs';
import { resolve } from 'path';
import { createHash } from 'crypto';

const root = resolve(__dirname, '../..');
const read = (f) => readFileSync(resolve(root, f), 'utf-8');
const html = read('get-certificate.html');
const data = JSON.parse(read('data.json'));
const nodeHash = (s) => createHash('sha256').update(s, 'utf8').digest('hex');
const doc = () => new DOMParser().parseFromString(html, 'text/html');

let C;
beforeAll(() => {
    document.body.innerHTML = '';
    new Function(read('certificate.js'))();
    C = window.SLACert;
});

describe('certificate.js helpers', () => {
    it('sha256 matches Node crypto (ASCII, empty, long, Hindi)', () => {
        for (const s of ['abc', '', 'sla-cert:TEST1234', 'x'.repeat(300), 'नमस्ते दुनिया']) expect(C.sha256(s)).toBe(nodeHash(s));
    });

    it('codes are normalised: case, spaces and dashes do not matter', () => {
        expect(C.normalizeCode(' ab-cd 12 34 ')).toBe('ABCD1234');
        expect(C.codeHash('abcd-1234')).toBe(nodeHash('sla-cert:ABCD1234'));
    });

    it('findSession: match, wrong code, before the session, after openUntil, disabled', () => {
        const s = { codeHash: nodeHash('sla-cert:TEST1234'), workshop: 'W', date: '2026-12-05', openUntil: '2027-01-31' };
        expect(C.findSession('test-1234', [s], '2026-12-05').session).toBe(s);
        expect(C.findSession('WRONG999', [s], '2026-12-05').error).toBe('nomatch');
        expect(C.findSession('TEST1234', [s], '2026-12-04').error).toBe('early');
        expect(C.findSession('TEST1234', [s], '2027-02-01').error).toBe('closed');
        expect(C.findSession('TEST1234', [{ ...s, enabled: false }], '2026-12-10').error).toBe('closed');
        expect(C.findSession('   ', [s], '2026-12-10').error).toBe('empty');
    });

    it('names: cleaned, Title Case for all-lower/upper Latin, Hindi kept, validated', () => {
        expect(C.cleanName('  priya   sharma ')).toBe('Priya Sharma');
        expect(C.cleanName('RAHUL KUMAR')).toBe('Rahul Kumar');
        expect(C.cleanName('McDonald O\'Neil')).toBe('McDonald O\'Neil');
        expect(C.cleanName('<b>Anu</b>')).toBe('bAnu/b'.replace(/[<>]/g, ''));
        expect(C.cleanName('प्रिया शर्मा')).toBe('प्रिया शर्मा');
        expect(C.nameError('')).not.toBe('');
        expect(C.nameError('A')).not.toBe('');
        expect(C.nameError('x'.repeat(61))).not.toBe('');
        expect(C.nameError('Priya Sharma')).toBe('');
        expect(C.nameError('प्रिया')).toBe('');
    });

    it('certificate numbers look like SLA-YYMMDD-XXXXXX and are random', () => {
        const a = C.makeCertNo('2026-12-05'), b = C.makeCertNo('2026-12-05');
        expect(a).toMatch(/^SLA-261205-[A-HJKMNP-Z2-9]{6}$/);
        expect(a).not.toBe(b);
    });

    it('the same code + name on the same device keeps its number', () => {
        localStorage.clear();
        const s = { codeHash: nodeHash('sla-cert:TEST1234'), date: '2026-12-05' };
        const first = C.certNoFor(s, 'Priya Sharma');
        expect(C.certNoFor(s, 'Priya Sharma')).toBe(first);
        expect(C.certNoFor(s, 'Rahul Kumar')).not.toBe(first);
    });

    it('dates are written out in English', () => {
        expect(C.formatDate('2026-12-05', true)).toBe('Saturday, 5 December 2026');
        expect(C.formatDate('2027-01-24', false)).toBe('24 January 2027');
    });

    it('file names are safe', () => {
        expect(C.fileBase('Priya Sharma')).toBe('SLA-Certificate-Priya-Sharma');
        expect(C.fileBase('../')).toBe('SLA-Certificate-Learner');
    });

    it('jpegToPdf builds a valid one-page A4 landscape PDF with correct xref offsets', () => {
        const jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 0xff, 0xd9]);
        const pdf = C.jpegToPdf(jpg, 3508, 2480);
        const text = Array.from(pdf, (b) => String.fromCharCode(b)).join('');
        expect(text.startsWith('%PDF-1.4')).toBe(true);
        expect(text).toContain('/MediaBox [0 0 841.89 595.28]');
        expect(text).toContain('/Width 3508 /Height 2480');
        expect(text).toContain('/Filter /DCTDecode /Length 9');
        expect(text.trimEnd().endsWith('%%EOF')).toBe(true);
        const startxref = Number(text.match(/startxref\n(\d+)/)[1]);
        expect(text.slice(startxref, startxref + 4)).toBe('xref');
        const offs = text.slice(startxref).match(/(\d{10}) 00000 n/g).map((l) => Number(l.slice(0, 10)));
        offs.forEach((o, i) => expect(text.slice(o, o + 8)).toBe(`${i + 1} 0 obj\n`));
    });
});

describe('data.json -> certificate', () => {
    it('is on, and every session has a SHA-256 hash, a workshop title and valid dates (never the code itself)', () => {
        const c = data.certificate;
        expect(c.enabled).toBe(true);
        expect(c.sessions.length).toBeGreaterThan(0);
        for (const s of c.sessions) {
            expect(s.codeHash).toMatch(/^[0-9a-f]{64}$/);
            expect(s.workshop.length).toBeGreaterThan(3);
            expect(s.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
            if (s.openUntil) expect(s.openUntil >= s.date).toBe(true);
            expect(Object.keys(s).sort()).toEqual(expect.arrayContaining(['codeHash', 'date', 'workshop']));
            expect(Object.keys(s).some((k) => /^code$/i.test(k))).toBe(false);
        }
    });

    it('workshop titles name techniques, never a school subject or a promise', () => {
        for (const s of data.certificate.sessions) expect(s.workshop).not.toMatch(/math|physics|chemistry|biology|marks|rank|topper|guarantee/i);
    });
});

describe('get-certificate.html', () => {
    it('has the form, the result area, three download formats and loads its files', () => {
        const d = doc();
        expect(d.querySelector('#cert-form #cert-code')).not.toBeNull();
        expect(d.querySelector('#cert-form #cert-name')).not.toBeNull();
        expect(d.querySelector('#cert-result').hasAttribute('hidden')).toBe(true);
        expect(Array.from(d.querySelectorAll('[data-cert-download]')).map((b) => b.getAttribute('data-cert-download'))).toEqual(['pdf', 'jpg', 'png']);
        expect(html).toMatch(/certificate\.js\?v=/);
        expect(html).toMatch(/certificate\.css\?v=/);
        for (const f of ['certificate.js', 'certificate.css', 'Images/certificate/certificate-bg.png', 'Images/certificate/certificate-sample.webp']) expect(existsSync(resolve(root, f)), f).toBe(true);
    });

    it('is noindex, says honestly what the certificate is, and does not promise anything', () => {
        expect(html).toMatch(/<meta name="robots" content="noindex/);
        expect(html).toMatch(/not a school, board or university qualification/);
        expect(doc().querySelector('main').textContent).not.toMatch(/accredited|guarantee|marks|rank/i); // the footer's "we don't promise marks" note is fine
    });

    it('is in the site menu (SITE_MAP) and in the page\'s own static menu', () => {
        expect(read('site-nav.js')).toMatch(/path: 'get-certificate\.html'/);
        expect(doc().querySelector('.site-nav-list a[href="get-certificate.html"]')).not.toBeNull();
    });

    it('the canvas positions stay inside the 3508 x 2480 background', () => {
        const S = C.SPEC;
        for (const k of ['name', 'workshop', 'date', 'certNo', 'issued']) {
            const f = S[k];
            expect(f.y).toBeLessThan(S.h);
            const left = f.align === 'center' ? f.x - f.maxW / 2 : f.x;
            expect(left).toBeGreaterThan(860); // right of the blue brand panel (430 px at 1x)
            expect(left + f.maxW).toBeLessThan(S.w);
        }
    });
});
