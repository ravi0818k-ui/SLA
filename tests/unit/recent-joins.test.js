/**
 * Recent-joins strip (2026-12-09): real people from past batches, first name only, real dates.
 * data.json -> recentJoins. The time label never says "just now".
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';

const root = resolve(__dirname, '..', '..');
const read = (f) => readFileSync(resolve(root, f), 'utf-8');
const scriptJs = read('script.js');
const data = JSON.parse(read('data.json'));

function openPage(file) {
    const html = read(file);
    document.documentElement.innerHTML = html;
    const m = /<html[^>]*\slang="([^"]*)"/.exec(html);
    if (m) document.documentElement.setAttribute('lang', m[1]);
    try { sessionStorage.clear(); } catch (e) { /* ignore */ }
    new Function(scriptJs)();
    return window.SLA;
}

afterEach(() => { vi.useRealTimers(); });

describe('recentJoins data', () => {
    it('is enabled, has items with first name, who and a real YYYY-MM-DD date, and no contact details', () => {
        const rj = data.recentJoins;
        expect(rj.enabled).toBe(true);
        expect(rj.items.length).toBeGreaterThan(0);
        for (const it of rj.items) {
            expect(it.name).toMatch(/^[A-Za-z]+$/); // first name only
            expect(it.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
            expect(Object.keys(it).sort()).toEqual(['date', 'name', 'who']);
        }
        expect(JSON.stringify(rj)).not.toMatch(/@|\d{10}/); // no email, no phone number
    });
});

describe('recentJoinTime', () => {
    it('labels today / yesterday / date, in each language, never "just now"', () => {
        const SLA = openPage('english-ads-1-students/index.html');
        const now = new Date(2026, 11, 9, 15, 0);
        expect(SLA.recentJoinTime('2026-12-09', now, 'en')).toBe('today');
        expect(SLA.recentJoinTime('2026-12-08', now, 'en')).toBe('yesterday');
        expect(SLA.recentJoinTime('2026-12-05', now, 'en')).toBe('5 Dec');
        expect(SLA.recentJoinTime('2026-12-09', now, 'hi-Latn')).toBe('aaj');
        expect(SLA.recentJoinTime('2026-12-08', now, 'hi')).toBe('कल');
        expect(SLA.recentJoinTime('bad', now, 'en')).toBe('');
    });
});

describe('initRecentJoins', () => {
    it('shows the first entry after the delay and can be closed for the session', () => {
        vi.useFakeTimers();
        const SLA = openPage('english-ads-1-students/index.html');
        const box = SLA.initRecentJoins(data, { now: new Date(2026, 11, 9) });
        expect(box).not.toBeNull();
        expect(box.classList.contains('show')).toBe(false);
        vi.advanceTimersByTime(data.recentJoins.firstDelaySec * 1000 + 10);
        expect(box.classList.contains('show')).toBe(true);
        const first = data.recentJoins.items[0];
        expect(box.textContent).toContain(first.name);
        expect(box.textContent).toContain('joined the 3-Day LIVE workshop');
        expect(box.textContent).not.toMatch(/just now|min ago/i);
        box.querySelector('.sla-rj-x').click();
        expect(box.classList.contains('show')).toBe(false);
        expect(sessionStorage.getItem('sla_rj_off')).toBe('1');
    });

    it('stays off when disabled', () => {
        const SLA = openPage('english-ads-1-students/index.html');
        expect(SLA.initRecentJoins({ recentJoins: { ...data.recentJoins, enabled: false } })).toBeNull();
    });
});
