/**
 * Pay by UPI page (pay.html + pay.js + vendor/qrcode-generator.js + site-settings.json upi*), 2026-12-11.
 */
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';

const root = resolve(__dirname, '../..');
const read = (f) => readFileSync(resolve(root, f), 'utf-8');
const html = read('pay.html');
const settings = JSON.parse(read('site-settings.json'));
const doc = () => new DOMParser().parseFromString(html, 'text/html');

let P;
beforeAll(() => {
    document.body.innerHTML = '';
    new Function(read('vendor/qrcode-generator.js') + '\nwindow.qrcode = qrcode;')();
    new Function(read('pay.js'))();
    P = window.SLAPay;
});

describe('pay.js helpers', () => {
    it('UPI IDs: accepts real-looking IDs, rejects a bare mobile number and junk', () => {
        for (const ok of ['8210731080@ybl', 'name.surname@okhdfcbank', 'abc-12_x@paytm', 'x9@upi']) expect(P.isUpiId(ok), ok).toBe(true);
        for (const bad of ['8210731080', '@ybl', 'a@', 'a@1bank', 'a@b@ybl', '']) expect(P.isUpiId(bad), bad).toBe(false);
        expect(P.isUpiId(' 821 073 1080@ybl ')).toBe(true);   // spaces typed by mistake are removed
        expect(P.isMobileOnly('8210731080')).toBe(true);
        expect(P.isMobileOnly('+918210731080')).toBe(true);
        expect(P.validate({ upiId: '8210731080', name: 'X', amount: '' }).upiId).toMatch(/8210731080@ybl/);
    });

    it('amounts: empty = any amount, 2 decimals, no zero/negative/over 1 lakh', () => {
        expect(P.normAmount('')).toBe('');
        expect(P.normAmount('455')).toBe('455.00');
        expect(P.normAmount('₹1,999.5')).toBe('1999.50');
        for (const bad of ['0', '-5', 'abc', '100001', '1.234']) expect(P.normAmount(bad), bad).toBe(null);
    });

    it('builds the UPI link like the Python reference (pa, pn, am, cu, tn), with a plain @ in pa', () => {
        const link = P.buildUpiLink({ upiId: '8210731080@ybl', name: 'Super Learner Academy', amount: '455', note: 'Super Learner Academy Course' });
        expect(link).toBe('upi://pay?pa=8210731080@ybl&pn=Super%20Learner%20Academy&am=455.00&cu=INR&tn=Super%20Learner%20Academy%20Course');
        const any = P.buildUpiLink({ upiId: 'a@ybl', name: 'A', amount: '', note: '' });
        expect(any).toBe('upi://pay?pa=a@ybl&pn=A&cu=INR');
    });

    it('text is cleaned: no tags or control characters, max 50 characters', () => {
        expect(P.cleanText('<b>Hi</b>\n there', 50)).toBe('bHi/b there');
        expect(P.cleanText('x'.repeat(80), 50)).toHaveLength(50);
    });

    it('the page URL may change only the amount and note, never the UPI ID or name', () => {
        const saved = P.mergeSettings(P.PAY_DEFAULTS, settings);
        const q = P.applyQuery(saved, '?pa=thief@ybl&pn=Fake&am=99&tn=Day%203');
        expect(q.upiId).toBe(saved.upiId);
        expect(q.name).toBe(saved.name);
        expect(q.amount).toBe('99');
        expect(q.note).toBe('Day 3');
        expect(P.applyQuery(saved, '?am=abc').amount).toBe(saved.amount);
        expect(P.shareLink('https://x/pay.html', saved, { ...saved, amount: '99' })).toBe('https://x/pay.html?am=99');
        expect(P.shareLink('https://x/pay.html', saved, saved)).toBe('https://x/pay.html');
    });

    it('settings: valid values win, invalid ones fall back to the defaults', () => {
        const d = P.mergeSettings(P.PAY_DEFAULTS, { upiId: 'not an id', upiName: 'New Name', upiAmount: 'x', upiNote: 'N' });
        expect(d.upiId).toBe(P.PAY_DEFAULTS.upiId);
        expect(d.name).toBe('New Name');
        expect(d.amount).toBe(P.PAY_DEFAULTS.amount);
        expect(d.note).toBe('N');
    });

    it('the brand mark in the QR stays small: odd size, about 22% of the width (error correction H)', () => {
        for (const n of [37, 41, 45, 49, 53, 57]) {
            const k = P.logoModules(n);
            expect(k % 2).toBe(1);
            expect((k * k) / (n * n)).toBeLessThan(0.07);   // H recovers ~30%; the logo covers < 7%
        }
        expect(read('pay.js')).toContain("window.qrcode(0, 'H')");
    });

    it('the QR encodes the link (version grows with length, square matrix)', () => {
        const m = P.qrMatrix(P.buildUpiLink(P.mergeSettings(P.PAY_DEFAULTS, settings)));
        expect(m.length).toBeGreaterThanOrEqual(21);
        expect(m.every((row) => row.length === m.length)).toBe(true);
        expect(m[0][0] && m[0][6] && m[6][0]).toBe(true);   // finder pattern corner
    });
});

describe('site-settings.json + Pages CMS', () => {
    it('has a valid saved UPI ID, name and amount for the page', () => {
        expect(P.isUpiId(settings.upiId)).toBe(true);
        expect(settings.upiName).toBeTruthy();
        expect(P.normAmount(settings.upiAmount)).not.toBe(null);
    });
    it('.pages.yml has the 4 Payment QR fields', () => {
        const y = read('.pages.yml');
        for (const k of ['upiId', 'upiName', 'upiAmount', 'upiNote']) expect(y).toContain(`- name: ${k}`);
    });
});

describe('pay.html', () => {
    it('is noindex, has the QR canvas, the form and the scripts in order', () => {
        const d = doc();
        expect(d.querySelector('meta[name="robots"]').getAttribute('content')).toMatch(/noindex/);
        expect(d.getElementById('pay-qr')).not.toBeNull();
        for (const id of ['pay-f-upi', 'pay-f-name', 'pay-f-amount', 'pay-f-note', 'pay-app', 'pay-download', 'pay-share', 'pay-reset']) expect(d.getElementById(id), id).not.toBeNull();
        const srcs = Array.from(d.querySelectorAll('script[src]')).map((s) => s.getAttribute('src'));
        expect(srcs.findIndex((s) => s.startsWith('vendor/qrcode-generator.js'))).toBeLessThan(srcs.findIndex((s) => s.startsWith('pay.js')));
    });
    it('is in the menu site map and not in the sitemap', () => {
        expect(read('site-nav.js')).toContain("path: 'pay.html'");
        expect(read('sitemap.xml')).not.toContain('pay.html');
    });
});

describe('pay.html edit form (DOM)', () => {
    it('typing a new amount updates the card and the UPI link; a bare mobile number shows a hint and changes nothing', async () => {
        const body = html.slice(html.indexOf('<body'), html.lastIndexOf('</body>') + 7);
        document.body.outerHTML = body.replace(/<script[\s\S]*?<\/script>/g, '');
        new Function(read('pay.js'))();
        const $ = (id) => document.getElementById(id);
        await new Promise((r) => setTimeout(r, 20));
        const before = $('pay-app').getAttribute('href');
        expect(before).toMatch(/^upi:\/\/pay\?pa=[^&]+@[a-z]+&pn=/);

        $('pay-f-amount').value = '99';
        $('pay-form').dispatchEvent(new Event('input'));
        expect($('pay-amount').textContent).toBe('₹99');
        expect($('pay-app').getAttribute('href')).toContain('am=99.00');

        $('pay-f-upi').value = '9876543210';
        $('pay-form').dispatchEvent(new Event('input'));
        expect($('pay-err-upiId').hidden).toBe(false);
        expect($('pay-err-upiId').textContent).toMatch(/9876543210@ybl/);
        expect($('pay-app').getAttribute('href')).toContain('am=99.00');   // last valid QR kept

        document.querySelector('[data-upi-handle="@ybl"]').click();
        expect($('pay-f-upi').value).toBe('9876543210@ybl');
        expect($('pay-app').getAttribute('href')).toContain('pa=9876543210@ybl');
        expect($('pay-edited').hidden).toBe(false);   // differs from the saved UPI ID

        $('pay-reset').click();
        expect($('pay-app').getAttribute('href')).toBe(before);
        expect($('pay-edited').hidden).toBe(true);
    });
});
