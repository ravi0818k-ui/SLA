/**
 * Pages CMS (2026-12-12): home page headline + line under it, "First 10 seats FREE · after that ₹199" line,
 * countdown to the next batch above the price, and the short hold timer (on/off + minutes).
 */
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';

const root = resolve(__dirname, '..', '..');
const read = (f) => readFileSync(resolve(root, f), 'utf-8');
const settings = JSON.parse(read('site-settings.json'));

beforeAll(() => { new Function(read('script.js'))(); });

const HERO = '<section class="b-hero"><div class="b-action">x</div>' +
    '<p class="b-price" data-paid>₹99</p><p class="b-price" data-free><strong>FREE</strong></p></section>' +
    '<div class="b-price-right"><p class="b-now" data-free>FREE</p><p class="b-once" data-free>No payment</p></div>';
const weekly = { day: 0, time: '19:00' };

describe('applySiteSettings: hero text, seat offer, countdown, hold timer', () => {
    it('applies the values saved in site-settings.json', () => {
        const d = {};
        const done = window.SLA.applySiteSettings(d, settings);
        expect(done).toEqual(expect.arrayContaining(['master.heroTitle', 'master.heroSub', 'heroCountdown.enabled',
            'seatOffer.enabled', 'seatOffer.seats', 'seatOffer.price', 'holdTimer.enabled', 'holdTimer.minutes', 'urgency.enabled', 'urgency.text', 'master.heroBullets']));
    });
    it('the default headline in the CMS gives the same HTML as data.json', () => {
        const data = JSON.parse(read('data.json'));
        expect(window.SLA.heroTitleHtml('Learn how to *remember what you study,* stay focused & read faster in 3 days'))
            .toBe(data.master.heroTitle);
    });
    it('escapes HTML typed in the CMS and only turns *stars* into the blue highlight', () => {
        const h = window.SLA.heroTitleHtml('<img src=x onerror=alert(1)> *Focus* {{registration.price}} a*b');
        expect(h).not.toContain('<img');
        expect(h).toContain('&lt;img');
        expect(h).toContain('<span class="hl">Focus</span>');
        expect(h).not.toContain('{{');
        expect(h).not.toContain('*');
    });
    it('empty / invalid values keep data.json and the page defaults', () => {
        const d = {};
        const done = window.SLA.applySiteSettings(d, { heroTitle: '  ', heroDescription: '', seatOffer: 'yes', seatOfferSeats: '0',
            seatOfferPrice: '₹199', batchCountdown: 1, holdTimer: null, holdTimerMinutes: '90' });
        expect(done).toEqual([]);
        expect(d).toEqual({});
    });
    it('every new field is in the Pages CMS form', () => {
        const yml = read('.pages.yml');
        for (const k of ['heroBullets', 'urgencyLine', 'urgencyText', 'seatOffer', 'seatOfferSeats', 'seatOfferPrice', 'batchCountdown', 'holdTimer', 'holdTimerMinutes', 'heroTitle', 'heroDescription'])
            expect(yml).toMatch(new RegExp('^      - name: ' + k + '$', 'm'));
    });
});

describe('initHoldTimer config', () => {
    beforeEach(() => {
        sessionStorage.clear();
        document.body.innerHTML = '<div data-hold-timer data-hold-sec="240"><small data-hold-label>Book your seat in</small><strong data-hold-clock>04:00</strong></div>';
    });
    it('OFF removes the timer', () => {
        expect(window.SLA.initHoldTimer({ config: { enabled: false }, noInterval: true })).toBe(-1);
        expect(document.querySelector('[data-hold-timer]')).toBeNull();
    });
    it('minutes replace the page default', () => {
        expect(window.SLA.initHoldTimer({ config: { enabled: true, minutes: 10 }, now: () => 5000, noInterval: true })).toBe(600);
        expect(document.querySelector('[data-hold-clock]').textContent).toBe('10:00');
    });
    it('missing config keeps 4 minutes', () => {
        expect(window.SLA.initHoldTimer({ now: () => 5000, noInterval: true })).toBe(240);
    });
});

describe('initHeroCountdown', () => {
    beforeEach(() => { document.documentElement.setAttribute('lang', 'en'); document.body.innerHTML = HERO; });
    it('shows days/hours/min/sec to the next Sunday 7 PM IST, just above the hero price', () => {
        // Sat 12 Dec 2026 18:00 IST = 12:30 UTC -> 1 day 1 hour to go
        const now = Date.UTC(2026, 11, 12, 12, 30, 0);
        const v = window.SLA.initHeroCountdown({ heroCountdown: { enabled: true }, countdown: { weekly } }, { now: () => now, noInterval: true });
        expect(v).toEqual([1, 1, 0, 0]);
        const box = document.querySelector('.sla-hcd');
        expect(box.nextElementSibling.classList.contains('b-price')).toBe(true);
        expect(box.closest('.b-hero')).not.toBeNull();
        expect([...box.querySelectorAll('[data-hcd]')].map((b) => b.textContent)).toEqual(['01', '01', '00', '00']);
        expect(box.textContent).toMatch(/Next batch starting in.*Days.*Hrs.*Min.*Sec/);
    });
    it('rolls to next week once the batch has started', () => {
        const now = Date.UTC(2026, 11, 13, 13, 31, 0); // Sun 13 Dec 19:01 IST
        const v = window.SLA.initHeroCountdown({ heroCountdown: { enabled: true }, countdown: { weekly } }, { now: () => now, noInterval: true });
        expect(v[0]).toBe(6);
    });
    it('is hidden when switched off or missing', () => {
        expect(window.SLA.initHeroCountdown({ heroCountdown: { enabled: false }, countdown: { weekly } }, { noInterval: true })).toBeNull();
        expect(window.SLA.initHeroCountdown({ countdown: { weekly } }, { noInterval: true })).toBeNull();
        expect(document.querySelector('.sla-hcd')).toBeNull();
    });
    it('speaks Hindi on Hindi pages', () => {
        document.documentElement.setAttribute('lang', 'hi');
        window.SLA.initHeroCountdown({ heroCountdown: { enabled: true }, countdown: { weekly } }, { now: () => 0, noInterval: true });
        expect(document.querySelector('.sla-hcd').textContent).toMatch(/अगला बैच शुरू होने में.*दिन/);
    });
});

describe('initSeatOffer', () => {
    const data = (free, enabled = true) => ({ freeSignup: { enabled: free }, registration: { currency: '₹' }, seatOffer: { enabled, seats: '10', price: '199' } });
    beforeEach(() => { document.documentElement.setAttribute('lang', 'en'); document.body.innerHTML = HERO; });
    it('adds the line under FREE in the hero and the price card', () => {
        expect(window.SLA.initSeatOffer(data(true))).toBe(2);
        const lines = document.querySelectorAll('.sla-seat');
        expect(lines[0].previousElementSibling.matches('.b-price[data-free]')).toBe(true);
        expect(lines[0].textContent).toBe('🎁First 10 seats FREE · after that ₹199');
        expect(lines[0].hasAttribute('data-free')).toBe(true);
        expect(window.SLA.initSeatOffer(data(true))).toBe(0); // never twice
    });
    it('is not shown in the paid version or when switched off', () => {
        expect(window.SLA.initSeatOffer(data(false))).toBe(0);
        expect(window.SLA.initSeatOffer(data(true, false))).toBe(0);
        expect(document.querySelector('.sla-seat')).toBeNull();
    });
    it('Hinglish and Hindi wording', () => {
        document.documentElement.setAttribute('lang', 'hi-Latn');
        window.SLA.initSeatOffer(data(true));
        expect(document.querySelector('.sla-seat').textContent).toContain('Pehli 10 seats FREE · uske baad ₹199');
        document.body.innerHTML = HERO;
        document.documentElement.setAttribute('lang', 'hi');
        window.SLA.initSeatOffer(data(true));
        expect(document.querySelector('.sla-seat').textContent).toContain('पहली 10 सीटें मुफ़्त · उसके बाद ₹199');
    });
});

describe('initUrgency (blinking line)', () => {
    const HTML = '<section class="b-hero"><p class="b-price" data-free>FREE</p></section>' +
        '<div class="b-price-right"><p class="b-now">FREE</p><a class="cta-button">Book</a></div>';
    beforeEach(() => { document.body.innerHTML = HTML; });
    it('adds the CMS text above the hero price and the price-card button, as text (never HTML)', () => {
        expect(window.SLA.initUrgency({ urgency: { enabled: true, text: 'Seats are filling fast, hurry! <b>x</b>' } })).toBe(2);
        const l = document.querySelectorAll('.sla-urgent');
        expect(l[0].nextElementSibling.classList.contains('b-price')).toBe(true);
        expect(l[1].nextElementSibling.classList.contains('cta-button')).toBe(true);
        expect(l[0].textContent).toBe('Seats are filling fast, hurry! <b>x</b>');
        expect(l[0].querySelector('b')).toBeNull();
        expect(window.SLA.initUrgency({ urgency: { enabled: true, text: 'again' } })).toBe(0);
    });
    it('blinks, but not for visitors who ask for reduced motion', () => {
        window.SLA.initUrgency({ urgency: { enabled: true, text: 'Hurry' } });
        const css = [...document.querySelectorAll('style')].map((x) => x.textContent).join('');
        expect(css).toMatch(/\.sla-urgent\{[^}]*animation:sla-blink/);
        expect(css).toMatch(/prefers-reduced-motion:reduce\)\{\.sla-urgent\{animation:none/);
    });
    it('OFF, missing or empty text = nothing', () => {
        expect(window.SLA.initUrgency({ urgency: { enabled: false, text: 'x' } })).toBe(0);
        expect(window.SLA.initUrgency({ urgency: { enabled: true, text: '' } })).toBe(0);
        expect(window.SLA.initUrgency({})).toBe(0);
        expect(document.querySelector('.sla-urgent')).toBeNull();
    });
    it('the saved settings switch it on with the text', () => {
        const d = {};
        window.SLA.applySiteSettings(d, settings);
        expect(d.urgency).toEqual({ enabled: settings.urgencyLine, text: settings.urgencyText });
    });
});

describe('hero bullets (Pages CMS heroBullets)', () => {
    const page = () => { document.body.innerHTML = '<ul class="b-hero-points" data-hero-bullets><li>old</li></ul>'; };
    it('the home page source has the line and the 3 bullets, the same as data.json and the CMS', () => {
        const data = JSON.parse(read('data.json'));
        const html = read('index-master.html');
        expect(settings.heroDescription).toBe(data.master.heroSub);
        expect(settings.heroBullets).toEqual(data.master.heroBullets);
        expect(html).toContain('data-bind="master.heroSub">' + data.master.heroSub + '<');
        for (const b of data.master.heroBullets) expect(html).toContain('<span>' + b.replace(/&/g, '&amp;') + '</span>');
        // the generated home page matches its source
        expect(read('index.html')).toContain('data-hero-bullets');
    });
    it('replaces the bullets with the CMS list, as text', () => {
        page();
        const d = {};
        window.SLA.applySiteSettings(d, { heroBullets: [' Memory techniques ', '', '<b>Focus</b>', 'x'.repeat(101)] });
        expect(d.master.heroBullets).toEqual(['Memory techniques', '<b>Focus</b>']);
        expect(window.SLA.initHeroBullets(d)).toBe(2);
        const li = document.querySelectorAll('[data-hero-bullets] li');
        expect(li[0].textContent).toBe('✅ Memory techniques');
        expect(li[1].querySelector('b')).toBeNull();
    });
    it('an empty list hides them; no list keeps the page bullets', () => {
        page();
        expect(window.SLA.initHeroBullets({ master: {} })).toBe(-1);
        expect(document.querySelector('[data-hero-bullets]').textContent).toBe('old');
        expect(window.SLA.initHeroBullets({ master: { heroBullets: [] } })).toBe(0);
        expect(document.querySelector('[data-hero-bullets]').hidden).toBe(true);
    });
    it('copy rules: no school subjects, marks or rank promises', () => {
        const all = [settings.heroDescription, ...settings.heroBullets].join(' ');
        expect(all).not.toMatch(/math|science|physics|chemistry|biology|marks|rank|topper|10x|guarantee/i);
    });
});
