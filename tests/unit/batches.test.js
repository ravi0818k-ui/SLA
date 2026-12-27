/**
 * Pages CMS "batches" (2026-12-13): one row per batch (date, time, switch time, WhatsApp link).
 * Only ONE batch is on at a time: the earliest whose switch moment (default 6:00 PM IST on its start day, since 2026-12-19) is
 * still ahead. It drives "Next batch starts", both countdowns, the abroad bar and the thank-you WhatsApp button.
 */
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';

const root = resolve(__dirname, '..', '..');
const read = (f) => readFileSync(resolve(root, f), 'utf-8');
const IST = (s) => Date.parse(s + '+05:30');
const WA1 = 'https://chat.whatsapp.com/BATCHTWO';
const WA2 = 'https://chat.whatsapp.com/BATCHTHREE';
const WA_DEFAULT = 'https://chat.whatsapp.com/DEFAULT';
const weekly = { day: 0, time: '19:00' };
const rows = () => [
    { name: 'Batch 3', startDate: '2026-12-20', startTime: '19:00', switchAt: '18:30', whatsappGroupLink: WA2 },
    { name: 'Batch 2', startDate: '2026-12-13', startTime: '19:00', switchAt: '', whatsappGroupLink: WA1 }
];

beforeAll(() => { new Function(read('script.js'))(); });

describe('getActiveBatch', () => {
    it('picks the earliest batch still open, whatever the row order', () => {
        const b = window.SLA.getActiveBatch({ batches: rows() }, IST('2026-12-13T10:00:00'));
        expect(b.name).toBe('Batch 2');
        expect(b.start).toBe('2026-12-13T19:00:00+05:30');
        expect(b.whatsapp).toBe(WA1);
    });
    it('switches at 6 PM IST on the start day (empty switchAt = 18:00)', () => {
        expect(window.SLA.getActiveBatch({ batches: rows() }, IST('2026-12-13T17:59:59')).name).toBe('Batch 2');
        const b = window.SLA.getActiveBatch({ batches: rows() }, IST('2026-12-13T18:00:00'));
        expect(b.name).toBe('Batch 3');
        expect(b.whatsapp).toBe(WA2);
    });
    it('returns null when every batch has switched off, or there are none', () => {
        expect(window.SLA.getActiveBatch({ batches: rows() }, IST('2026-12-20T18:30:00'))).toBeNull();
        expect(window.SLA.getActiveBatch({ batches: [] })).toBeNull();
        expect(window.SLA.getActiveBatch({})).toBeNull();
    });
    it('skips bad rows; a switch time after the start is capped at the start', () => {
        const now = IST('2026-12-13T10:00:00');
        const bad = [{ startDate: '2026-02-31', whatsappGroupLink: WA1 }, { startDate: '20-12-2026' }, null, 'x'];
        expect(window.SLA.getActiveBatch({ batches: bad }, now)).toBeNull();
        const late = window.SLA.getActiveBatch({ batches: [{ startDate: '2026-12-13', startTime: '7:00', switchAt: '23:00', whatsappGroupLink: 'https://wa.me/1' }] }, now);
        expect(late.start).toBe('2026-12-13T19:00:00+05:30'); // invalid time -> 19:00
        expect(late.switchMs).toBe(IST('2026-12-13T19:00:00'));
        expect(late.whatsapp).toBe(''); // not a WhatsApp group link
    });
});

describe('nextBatchStart', () => {
    it('uses the active batch, else the weekly Sunday slot', () => {
        const d = { batches: rows(), countdown: { weekly } };
        expect(window.SLA.nextBatchStart(d, IST('2026-12-13T18:45:00'))).toBe('2026-12-20T19:00:00+05:30');
        // a batch on a non-Sunday day: on only after the weekly Sunday before it has switched (2026-12-27)
        const tue = { batches: [{ startDate: '2026-12-29', startTime: '18:00', whatsappGroupLink: WA1 }], countdown: { weekly } };
        expect(window.SLA.nextBatchStart(tue, IST('2026-12-21T10:00:00'))).toBe('2026-12-27T19:00:00+05:30');
        expect(window.SLA.nextBatchStart(tue, IST('2026-12-27T18:00:00'))).toBe('2026-12-29T18:00:00+05:30');
        // all batches over -> weekly
        expect(window.SLA.nextBatchStart(d, IST('2026-12-21T10:00:00'))).toBe('2026-12-27T19:00:00+05:30');
        expect(window.SLA.nextBatchStart({}, IST('2026-12-21T10:00:00'))).toBeNull();
    });
});

describe('applySiteSettings with batches', () => {
    it('the active batch WhatsApp link replaces the default one', () => {
        const d = { whatsapp: {} };
        const done = window.SLA.applySiteSettings(d, { whatsappGroupLink: WA_DEFAULT, batches: rows() }, IST('2026-12-13T18:31:00'));
        expect(d.whatsapp.link).toBe(WA2);
        expect(done).toEqual(expect.arrayContaining(['batches', 'whatsapp.link']));
        expect(done.filter((x) => x === 'whatsapp.link').length).toBe(1);
    });
    it('no open batch -> the default link stays', () => {
        const d = { whatsapp: {} };
        window.SLA.applySiteSettings(d, { whatsappGroupLink: WA_DEFAULT, batches: rows() }, IST('2026-12-21T10:00:00'));
        expect(d.whatsapp.link).toBe(WA_DEFAULT);
    });
});

describe('class days from Pages CMS', () => {
    const fresh = () => JSON.parse(read('data.json'));
    const days = (d, startDate = '2026-12-20') => window.SLA.getActiveBatch({ batches: [{ startDate, days: d, whatsappGroupLink: WA2 }] }, IST('2026-12-14T10:00:00'));

    it('no days ticked -> data.json texts stay as they are', () => {
        const d = fresh(), before = JSON.stringify(d);
        expect(days([]).days).toBeNull();
        expect(window.SLA.applyBatchDays(d, days(undefined))).toBe(false);
        expect(JSON.stringify(d)).toBe(before);
    });
    it('Sun, Mon & Wed rebuilds exactly today\'s texts', () => {
        const d = fresh(), base = fresh();
        expect(window.SLA.applyBatchDays(d, days(['Wednesday', 'Sunday', 'Monday']))).toBe(true);
        for (const k of ['bright', 'hindi', 'board', 'board27', 'master', 'board27en', 'parents', 'pro']) {
            expect(d[k].dateRange, k).toBe(base[k].dateRange);
            expect(d[k].dateRangeShort, k).toBe(base[k].dateRangeShort);
        }
        expect(d.workshop.dateRange).toBe(base.workshop.dateRange);
        expect(d.workshop.schedule).toBe(base.workshop.schedule);
        expect(d.simple.heroEyebrow).toBe(base.simple.heroEyebrow);
        expect(d.workshop.dateRangeLong).toBe('on Sunday, Monday and Wednesday');
        expect(d.countdown.closesText).toBe('Sunday, 20 Dec at 7:00 PM IST');
    });
    it('other days show in every language, in class order from the start day', () => {
        const d = fresh();
        // starts Saturday 26 Dec: Sat, Sun & Tue (not Sun, Tue & Sat)
        window.SLA.applyBatchDays(d, days(['Sunday', 'Tuesday', 'Saturday'], '2026-12-26'));
        expect(d.master.dateRange).toBe('Saturday, Sunday & Tuesday');
        expect(d.master.dateRangeShort).toBe('Sat, Sun & Tue');
        expect(d.bright.dateRange).toBe('Shanivaar, Ravivaar aur Mangalvaar');
        expect(d.bright.dateRangeShort).toBe('Shani, Ravi & Mangal');
        expect(d.hindi.dateRange).toBe('शनिवार, रविवार और मंगलवार');
        expect(d.hindi.dateRangeShort).toBe('शनि, रवि और मंगल');
        expect(d.workshop.dateRange).toBe('Sat, Sun & Tue');
        expect(d.workshop.schedule).toBe('Sat, Sun & Tue • 7:00 PM–8:00 PM IST • Live on Zoom');
        expect(d.simple.heroEyebrow).toBe('3-Day LIVE Workshop · Sat, Sun & Tue');
        expect(d.countdown.closesText).toBe('Saturday, 26 Dec at 7:00 PM IST');
    });
    it('applySiteSettings applies the active batch days', () => {
        const d = fresh();
        const done = window.SLA.applySiteSettings(d, { batches: [{ startDate: '2026-12-20', days: ['Sunday', 'Tuesday', 'Thursday'], whatsappGroupLink: WA2 }] }, IST('2026-12-14T10:00:00'));
        expect(done).toContain('batchDays');
        expect(d.pro.dateRangeShort).toBe('Sun, Tue & Thu');
    });
});

describe('the page shows the active batch', () => {
    beforeEach(() => {
        document.body.innerHTML = '<p data-next-batch-wrap hidden><span data-next-batch="en"></span></p>' +
            '<div class="b-hero"><div class="b-price">₹199</div></div>';
    });
    it('"Next batch starts" line', () => {
        const d = { batches: rows(), countdown: { weekly } };
        expect(window.SLA.initNextBatch(d, IST('2026-12-13T18:31:00'))).toBe('2026-12-20T19:00:00+05:30');
        expect(document.querySelector('[data-next-batch]').textContent).toBe('Sunday, 20 Dec · 7:00 PM IST');
    });
    it('hero countdown counts to the active batch and moves on at the switch time', () => {
        let now = IST('2026-12-13T17:00:00');
        const d = { heroCountdown: { enabled: true }, batches: rows(), countdown: { weekly } };
        expect(window.SLA.initHeroCountdown(d, { now: () => now, noInterval: true })).toEqual([0, 2, 0, 0]);
        now = IST('2026-12-13T18:30:00'); // Batch 2 off -> Batch 3 (20 Dec 7 PM) = 7 days 0 h 30 min
        document.querySelector('.sla-hcd').remove();
        expect(window.SLA.initHeroCountdown(d, { now: () => now, noInterval: true })).toEqual([7, 0, 30, 0]);
    });
});

// 2026-12-19 (coach): on the start day, until 6 PM IST: "New batch starting today in"; from 6 PM: "Next batch starting in"
// (counting to the following batch), and the thank-you WhatsApp button moves to the next batch's group.
describe('start day: "starting today" until 6 PM, then the next batch', () => {
    const wk = { countdown: { weekly } };
    beforeEach(() => {
        document.documentElement.setAttribute('lang', 'en');
        document.body.innerHTML = '<p data-next-batch-wrap hidden><span data-next-batch="en"></span></p>' +
            '<div class="b-hero"><div class="b-price">₹51</div></div>';
    });
    it('weekly slot: today until 17:59, next Sunday from 18:00', () => {
        expect(window.SLA.batchStartsToday(wk, IST('2026-12-20T17:59:59'))).toBe(true);
        expect(window.SLA.nextBatchStart(wk, IST('2026-12-20T17:59:59'))).toBe('2026-12-20T19:00:00+05:30');
        expect(window.SLA.batchStartsToday(wk, IST('2026-12-20T18:00:00'))).toBe(false);
        expect(window.SLA.nextBatchStart(wk, IST('2026-12-20T18:00:00'))).toBe('2026-12-27T19:00:00+05:30');
        expect(window.SLA.batchStartsToday(wk, IST('2026-12-19T23:00:00'))).toBe(false); // the day before
        expect(window.SLA.batchSwitchMs(wk, IST('2026-12-20T10:00:00'))).toBe(IST('2026-12-20T18:00:00'));
    });
    it('hero countdown title changes at 6 PM', () => {
        let now = IST('2026-12-20T12:00:00');
        const d = { heroCountdown: { enabled: true }, countdown: { weekly } };
        expect(window.SLA.initHeroCountdown(d, { now: () => now, noInterval: true })).toEqual([0, 7, 0, 0]);
        expect(document.querySelector('.sla-hcd-t').textContent).toMatch(/New batch starting today in/);
        document.querySelector('.sla-hcd').remove();
        now = IST('2026-12-20T18:00:00');
        expect(window.SLA.initHeroCountdown(d, { now: () => now, noInterval: true })).toEqual([7, 1, 0, 0]);
        expect(document.querySelector('.sla-hcd-t').textContent).toMatch(/Next batch starting in/);
    });
    it('Hinglish and Hindi "today" titles', () => {
        document.documentElement.setAttribute('lang', 'hi-Latn');
        window.SLA.initHeroCountdown({ heroCountdown: { enabled: true }, countdown: { weekly } }, { now: () => IST('2026-12-20T09:00:00'), noInterval: true });
        expect(document.querySelector('.sla-hcd-t').textContent).toMatch(/Naya batch aaj shuru hone mein/);
        document.querySelector('.sla-hcd').remove();
        document.documentElement.setAttribute('lang', 'hi');
        window.SLA.initHeroCountdown({ heroCountdown: { enabled: true }, countdown: { weekly } }, { now: () => IST('2026-12-20T09:00:00'), noInterval: true });
        expect(document.querySelector('.sla-hcd-t').textContent).toMatch(/नया बैच आज शुरू होने में/);
    });
    it('date line says Today on the start day', () => {
        window.SLA.initNextBatch(wk, IST('2026-12-20T10:00:00'));
        expect(document.querySelector('[data-next-batch]').textContent).toBe('Today (Sunday, 20 Dec) · 7:00 PM IST');
        window.SLA.initNextBatch(wk, IST('2026-12-20T18:05:00'));
        expect(document.querySelector('[data-next-batch]').textContent).toBe('Sunday, 27 Dec · 7:00 PM IST');
    });
    it('thank-you WhatsApp link moves to the next batch at 6 PM (empty switchAt)', () => {
        const two = [
            { name: 'Batch 3', startDate: '2026-12-20', switchAt: '', whatsappGroupLink: WA1 },
            { name: 'Batch 4', startDate: '2026-12-27', switchAt: '', whatsappGroupLink: WA2 }
        ];
        const a = { whatsapp: {} };
        window.SLA.applySiteSettings(a, { whatsappGroupLink: WA_DEFAULT, batches: two }, IST('2026-12-20T17:59:00'));
        expect(a.whatsapp.link).toBe(WA1);
        const b = { whatsapp: {} };
        window.SLA.applySiteSettings(b, { whatsappGroupLink: WA_DEFAULT, batches: two }, IST('2026-12-20T18:00:00'));
        expect(b.whatsapp.link).toBe(WA2);
    });
});

describe('batch full (Pages CMS batchFullDate, 2026-12-19)', () => {
    const full = () => ({ countdown: { weekly }, batchFull: { date: '2026-12-20' } });
    const PAGE = '<p data-next-batch-wrap hidden><span data-next-batch="en"></span></p>' +
        '<section class="b-hero"><p class="b-price">₹51</p></section>' +
        '<div class="b-price-right"><a class="cta-button">Book</a></div>';
    beforeEach(() => { document.documentElement.setAttribute('lang', 'en'); document.body.innerHTML = PAGE; });
    it('skips the full batch: next batch, switch time and "today" all move to the following Sunday', () => {
        expect(window.SLA.nextBatchStart(full(), IST('2026-12-19T20:00:00'))).toBe('2026-12-27T19:00:00+05:30');
        expect(window.SLA.batchSwitchMs(full(), IST('2026-12-19T20:00:00'))).toBe(IST('2026-12-27T18:00:00'));
        expect(window.SLA.batchStartsToday(full(), IST('2026-12-20T10:00:00'))).toBe(false);
        // after the full batch's 6 PM switch the date no longer matches: normal weekly behaviour
        expect(window.SLA.nextBatchStart(full(), IST('2026-12-20T18:00:00'))).toBe('2026-12-27T19:00:00+05:30');
        expect(window.SLA.batchStartsToday(full(), IST('2026-12-27T10:00:00'))).toBe(true);
    });
    it('a date that is not the next batch does nothing', () => {
        const d = { countdown: { weekly }, batchFull: { date: '2027-01-03' } };
        expect(window.SLA.nextBatchStart(d, IST('2026-12-19T20:00:00'))).toBe('2026-12-20T19:00:00+05:30');
        expect(window.SLA.batchFullText(d, 'en', IST('2026-12-19T20:00:00'))).toBe('');
    });
    it('red line text: tomorrow / today / other day, in 3 languages', () => {
        expect(window.SLA.batchFullText(full(), 'en', IST('2026-12-19T20:00:00'))).toBe("Tomorrow's batch (Sun, 20 Dec) is full. Register now for the next batch: Sun, 27 Dec, 7 PM IST.");
        expect(window.SLA.batchFullText(full(), 'en', IST('2026-12-20T09:00:00'))).toBe("Today's batch (Sun, 20 Dec) is full. Register now for the next batch: Sun, 27 Dec, 7 PM IST.");
        expect(window.SLA.batchFullText(full(), 'en', IST('2026-12-17T09:00:00'))).toBe('The Sun, 20 Dec batch is full. Register now for the next batch: Sun, 27 Dec, 7 PM IST.');
        expect(window.SLA.batchFullText(full(), 'hi-Latn', IST('2026-12-19T20:00:00'))).toBe('Kal ka batch (Ravi, 20 Dec) full ho gaya hai. Agle batch ke liye abhi register karein: Ravi, 27 Dec, 7 PM IST.');
        expect(window.SLA.batchFullText(full(), 'hi', IST('2026-12-19T20:00:00'))).toBe('कल का बैच (रवि, 20 दिसंबर) फुल हो गया है। अगले बैच के लिए अभी रजिस्टर करें: रवि, 27 दिसंबर, शाम 7 बजे।');
        expect(window.SLA.batchFullText(full(), 'en', IST('2026-12-20T18:00:00'))).toBe('');
    });
    it('shows the red line instead of the blinking line, and the date line shows the next batch', () => {
        const d = Object.assign(full(), { urgency: { enabled: true, text: 'Seats are filling fast, hurry!' } });
        expect(window.SLA.initBatchFull(d, IST('2026-12-19T20:00:00'))).toBe(2);
        expect(window.SLA.initUrgency(d)).toBe(0);
        const l = document.querySelectorAll('.sla-urgent');
        expect(l.length).toBe(2);
        expect(l[0].textContent).toMatch(/^Tomorrow's batch \(Sun, 20 Dec\) is full\./);
        window.SLA.initNextBatch(d, IST('2026-12-20T10:00:00'));
        expect(document.querySelector('[data-next-batch]').textContent).toBe('Sunday, 27 Dec · 7:00 PM IST');
    });
    it('applySiteSettings: valid date only; batch rows skip the full one', () => {
        const rows2 = [{ name: 'Batch 3', startDate: '2026-12-20' }, { name: 'Batch 4', startDate: '2026-12-27', days: ['Sunday', 'Tuesday', 'Thursday'] }];
        const a = { countdown: { weekly }, workshop: { dateRange: 'Sun, Mon & Wed' } };
        expect(window.SLA.applySiteSettings(a, { batchFullDate: '2026-12-20', batches: rows2 }, IST('2026-12-19T20:00:00'))).toEqual(expect.arrayContaining(['batchFull.date', 'batchDays']));
        expect(a.workshop.dateRange).toBe('Sun, Tue & Thu');
        const b = {};
        expect(window.SLA.applySiteSettings(b, { batchFullDate: '20-12-2026' })).not.toContain('batchFull.date');
        expect(b.batchFull).toBeUndefined();
    });
});

describe('Pages CMS: WhatsApp link per batch row (2026-12-27)', () => {
    it('the batches list has an optional whatsappGroupLink field that the code reads', () => {
        const y = read('.pages.yml');
        const rows = y.slice(y.indexOf('- name: batches'), y.indexOf('- name: upiId'));
        expect(rows).toMatch(/^          - name: whatsappGroupLink$/m);
        expect(rows).toContain("regex: '^(https://chat\\.whatsapp\\.com/\\S+)?$'");
        expect(rows).not.toMatch(/whatsappGroupLink[\s\S]*required: true/);
    });
});

describe('a batch row waits for the batch before it (owner, 2026-12-27)', () => {
    const B5 = [{ name: 'Batch 5', startDate: '2027-01-03', startTime: '19:00', switchAt: '18:00', days: ['Sunday', 'Monday', 'Wednesday'], whatsappGroupLink: WA2 }];
    const set = () => ({ whatsapp: {}, countdown: { weekly: { day: 0, time: '19:00' } } });
    it('only next week\'s row saved: today keeps the weekly batch and the main link until 6 PM, then Batch 5', () => {
        const a = set();
        window.SLA.applySiteSettings(a, { whatsappGroupLink: WA_DEFAULT, batches: B5 }, IST('2026-12-27T15:50:00'));
        expect(a.whatsapp.link).toBe(WA_DEFAULT);
        expect(window.SLA.nextBatchStart(a, IST('2026-12-27T15:50:00'))).toBe('2026-12-27T19:00:00+05:30');
        const b = set();
        window.SLA.applySiteSettings(b, { whatsappGroupLink: WA_DEFAULT, batches: B5 }, IST('2026-12-27T18:00:00'));
        expect(b.whatsapp.link).toBe(WA2);
        expect(window.SLA.nextBatchStart(b, IST('2026-12-27T18:00:00'))).toBe('2027-01-03T19:00:00+05:30');
    });
    it('a row two weeks ahead waits for both weekly Sundays before it', () => {
        const rows = [{ startDate: '2027-01-10', whatsappGroupLink: WA2 }];
        const d = set();
        window.SLA.applySiteSettings(d, { whatsappGroupLink: WA_DEFAULT, batches: rows }, IST('2026-12-28T10:00:00'));
        expect(d.whatsapp.link).toBe(WA_DEFAULT);
        const e = set();
        window.SLA.applySiteSettings(e, { whatsappGroupLink: WA_DEFAULT, batches: rows }, IST('2027-01-03T18:00:00'));
        expect(e.whatsapp.link).toBe(WA2);
    });
});
