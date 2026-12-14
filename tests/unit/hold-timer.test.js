/**
 * Hero 4-minute timer (user, 2026-12-09): replaces the hero "Ask us on WhatsApp" button on the master page.
 * The sticky-bar WhatsApp circle, the footer and the Book buttons stay. "Who it's for" comes right after the hero.
 */
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { JSDOM } from 'jsdom';

const root = resolve(__dirname, '..', '..');
const html = readFileSync(resolve(root, 'index-master.html'), 'utf-8');
const doc = new JSDOM(html).window.document;

beforeAll(() => {
    document.body.innerHTML = '';
    new Function(readFileSync(resolve(root, 'script.js'), 'utf-8'))();
});

describe('master page hero: one countdown only (2026-12-14)', () => {
    it('has the Book button in the hero buttons row, no second timer and no WhatsApp button there', () => {
        const row = doc.querySelector('#top .b-ctas');
        expect(row.querySelector('.b-wa')).toBeNull();
        expect(doc.querySelector('[data-hold-timer]')).toBeNull();
        expect(row.querySelector('.cta-button')).not.toBeNull();
    });
    it('shows the Google rating and the trust line under the price, before the Book button', () => {
        const hero = doc.querySelector('#top');
        const order = [...hero.querySelectorAll('.b-pay, .g-trust-row, .b-trust, .b-ctas, .b-survey-line')].map((e) => e.className.split(' ')[0]);
        expect(order).toEqual(['b-pay', 'g-trust-row', 'b-trust', 'b-ctas', 'b-survey-line']);
        expect(hero.querySelector('.b-survey-line [data-paid]').textContent).toMatch(/Not ready to pay\? Take the free 3-min survey/);
    });
    it('keeps the sticky Book button, the WhatsApp circle and the footer', () => {
        expect(doc.querySelector('.sticky-cta .sticky-cta-button')).not.toBeNull();
        expect(doc.querySelector('.sticky-cta .b-sticky-wa')).not.toBeNull();
        expect(doc.querySelector('footer.b-footer')).not.toBeNull();
    });
    it('shows "Who it\'s for" right after the hero', () => {
        const sections = [...doc.querySelectorAll('main > section')].map((s) => s.id);
        expect(sections[0]).toBe('top');
        expect(sections[1]).toBe('who-its-for');
    });
    it('the timer code never says the price or the seat expires', () => {
        const src = readFileSync(resolve(root, 'script.js'), 'utf-8');
        const fn = src.slice(src.indexOf('function initHoldTimer'), src.indexOf('function initRecentJoins'));
        expect(fn).not.toMatch(/expire|price ends|offer ends|last chance|seats left/i);
    });
});

describe('formatHoldClock / initHoldTimer', () => {
    beforeEach(() => { sessionStorage.clear(); });
    it('formats mm:ss', () => {
        const f = window.SLA.formatHoldClock;
        expect(f(240)).toBe('04:00');
        expect(f(65)).toBe('01:05');
        expect(f(0)).toBe('00:00');
        expect(f(-3)).toBe('00:00');
    });
    it('counts down from the stored start and switches to the waiting message at zero', () => {
        document.body.innerHTML = '<div data-hold-timer data-hold-sec="240"><small data-hold-label>Book your seat in</small><strong data-hold-clock>04:00</strong></div>';
        let t = 1_000_000;
        expect(window.SLA.initHoldTimer({ now: () => t, noInterval: true })).toBe(240);
        t += 90_000;
        expect(window.SLA.initHoldTimer({ now: () => t, noInterval: true })).toBe(150);
        expect(document.querySelector('[data-hold-clock]').textContent).toBe('02:30');
        t += 200_000;
        window.SLA.initHoldTimer({ now: () => t, noInterval: true });
        const el = document.querySelector('[data-hold-timer]');
        expect(el.classList.contains('is-done')).toBe(true);
        expect(el.textContent).toMatch(/seat in the next batch is waiting/);
    });
    it('does nothing on pages without the timer', () => {
        document.body.innerHTML = '<p>no timer</p>';
        expect(window.SLA.initHoldTimer({ noInterval: true })).toBe(-1);
    });
});
