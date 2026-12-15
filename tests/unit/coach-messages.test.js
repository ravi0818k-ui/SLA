/**
 * Coach class messages (2026-12-14): coach-messages.html + coach-messages.js (fixed WhatsApp templates from the Batch 2
 * messages) and the "rewrite" action in google-apps-script-ai.js (coach PIN, masked text only).
 */
import { describe, it, expect, beforeAll, vi } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { loadAiScript } from '../../scripts/gas-ai-sandbox.mjs';

const root = resolve(__dirname, '../..');
const read = (f) => readFileSync(resolve(root, f), 'utf-8');
const html = read('coach-messages.html');

let C;
beforeAll(() => {
    document.body.innerHTML = '';
    new Function(read('coach-messages.js'))();
    C = window.SLACoachMessages;
});

// Fake invite (not a real meeting).
const INVITE = 'Abhishek is inviting you to a scheduled Zoom meeting.\n\nJoin Zoom Meeting\nhttps://us06web.zoom.us/j/81234567890?pwd=AbCdEf123.1\n\nMeeting ID: 812 3456 7890\nPasscode: 424242\n';
const today = (extra = {}) => ({ zoom: C.parseZoomInvite(INVITE), rec: C.parseRecording(''), cert: '', ...extra });
const ids = (msgs) => msgs.map((m) => m.id);

describe('Zoom parsing', () => {
    it('reads the join link, Meeting ID, passcode and builds the meeting chat link', () => {
        expect(C.parseZoomInvite(INVITE)).toEqual({
            join: 'https://us06web.zoom.us/j/81234567890?pwd=AbCdEf123.1',
            chat: 'https://us06web.zoom.us/launch/jc/81234567890',
            id: '812 3456 7890',
            passcode: '424242'
        });
    });
    it('works with just the link', () => {
        const z = C.parseZoomInvite('https://us06web.zoom.us/j/81234567890?pwd=x');
        expect(z.id).toBe('812 3456 7890');
        expect(z.passcode).toBe('');
    });
    it('reads a recording share text', () => {
        expect(C.parseRecording('Day 2 Recording: https://us06web.zoom.us/rec/share/abc.DEF?from=hub\nPasscode: 1a=b')).toEqual({
            url: 'https://us06web.zoom.us/rec/share/abc.DEF?from=hub', passcode: '1a=b'
        });
    });
});

describe('dates and times', () => {
    it('formats days, ranges and times like the Batch 2 messages', () => {
        expect(C.fmtDay('2026-12-20')).toBe('Sun 20 Dec');
        expect(C.fmtDateRange(['2026-12-20', '2026-12-21', '2026-12-23'])).toBe('Sun 20, Mon 21 & Wed 23 Dec 2026');
        expect(C.fmtDateRange(['2026-12-27', '2026-12-28', '2026-12-30'])).toBe('Sun 27, Mon 28 & Wed 30 Dec 2026');
        expect(C.fmtTime(19 * 60)).toBe('7 PM');
        expect(C.fmtTime(18 * 60 + 45)).toBe('6:45 PM');
        expect(C.fmtSpan(19 * 60, 20 * 60)).toBe('7:00–8:00 PM');
        expect(C.addDays('2026-12-20', 3)).toBe('2026-12-23');
    });
    it('opens the right day', () => {
        const d = ['2026-12-20', '2026-12-21', '2026-12-23'];
        expect(C.pickDay(d, '2026-12-15')).toBe(0);
        expect(C.pickDay(d, '2026-12-20')).toBe(1);
        expect(C.pickDay(d, '2026-12-22')).toBe(3);
        expect(C.pickDay(d, '2026-12-30')).toBe(3);
    });
});

describe('templates', () => {
    it('welcome day: greeting + forward message, no Zoom link', () => {
        const m = C.buildMessages(C.defaults(), 0, today());
        expect(ids(m)).toEqual(['welcome', 'forward']);
        expect(m[0].text).toContain('welcome to Batch 3!');
        expect(m[0].text).toContain('*Sun 20 Dec · Day 1:*');
        expect(m[0].text).toContain('Zoom opens at *6:45 PM*');
        expect(m[1].text).toContain('Sun 20, Mon 21 & Wed 23 Dec 2026, 7:00 PM IST');
        expect(m.map((x) => x.text).join()).not.toMatch(/zoom\.us/);
    });

    it('each class day: morning update, the 7 hourly reminders (3 PM to 7:05 PM) and the after-class message', () => {
        for (const d of [1, 2, 3]) {
            const m = C.buildMessages(C.defaults(), d, today());
            expect(m.filter((x) => x.group === 'Hourly reminders').map((x) => x.time)).toEqual(['3 PM', '4 PM', '5 PM', '6 PM', '6:45 PM', '7 PM', '7:05 PM']);
            expect(ids(m)[0]).toBe('morning');
            expect(ids(m)).toContain('after');
            expect(m.find((x) => x.id === 'morning').text).not.toMatch(/zoom\.us/);
        }
    });

    it('every hourly reminder carries the full Zoom block and the checklist (user, 14 Dec 2026)', () => {
        const m = C.buildMessages(C.defaults(), 2, today()).filter((x) => x.group === 'Hourly reminders');
        for (const x of m) {
            expect(x.text, x.time).toContain('Join Zoom Meeting\nhttps://us06web.zoom.us/j/81234567890?pwd=AbCdEf123.1\nMeeting chat link: https://us06web.zoom.us/launch/jc/81234567890\nMeeting ID: 812 3456 7890\nPasscode: 424242');
            expect(x.text, x.time).toMatch(/pen.+notebook/i);
            expect(x.text, x.time).toMatch(/warm water/i);
            expect(x.text, x.time).toMatch(/Class 4 or below/);
        }
        for (const x of m.slice(0, 5)) {
            expect(x.text, x.time).toMatch(/Day 1 assignment \(20 Peg system\).*mandatory/);
            expect(x.text, x.time).toMatch(/laptop/i);
        }
        expect(m[0].text).toContain('share it here by *5 PM today*');
        expect(m[6].text).toContain('We’re on the *Linking system* right now');
    });

    it('Day 1 has no "previous assignment" line; Day 3 asks for the Day 2 Linking assignment', () => {
        const d1 = C.buildMessages(C.defaults(), 1, today()).filter((x) => x.id !== 'after').map((x) => x.text).join('\n');
        expect(d1).not.toMatch(/mandatory/);
        const d3 = C.buildMessages(C.defaults(), 3, today());
        expect(d3[0].text).toContain('*Day 2 Assignment: Linking method*');
        expect(d3[1].text).toContain('*Day 2 assignment (Linking method)* (mandatory)');
    });

    it('Day 2 after class = today\'s thank-you: assignment, Brain Dominance survey, recording, Day 3 date', () => {
        const rec = C.parseRecording('https://us06web.zoom.us/rec/share/XYZ?from=hub\nPasscode: 13ab=k');
        const after = C.buildMessages(C.defaults(), 2, today({ rec })).find((x) => x.id === 'after').text;
        expect(after).toContain('*Thank you for attending Day 2!*');
        expect(after).toContain('Remember *20 objects* using the *Linking method*');
        expect(after).toContain('Share it here by *5 PM on Wed 23 Dec*');
        expect(after).toContain('https://www.superlearneracademy.in/quiz.html#/username/brain-dominance');
        expect(after).toContain('https://us06web.zoom.us/rec/share/XYZ?from=hub\n🔑 Passcode: 13ab=k');
        expect(after).toContain('*Day 3, our last day: Wed 23 Dec, 7:00–8:00 PM IST*');
        expect(after).not.toMatch(/undefined|\[date\]/);
    });

    it('Day 3: batch thank-you with certificate + Google + Trustpilot, then a review request', () => {
        const m = C.buildMessages(C.defaults(), 3, today({ cert: 'ABC123' }));
        const after = m.find((x) => x.id === 'after').text;
        expect(after).toContain(C.LINKS.certificate);
        expect(after).toContain('Certificate code: ABC123');
        expect(after).toContain(C.LINKS.google);
        expect(after).toContain(C.LINKS.trustpilot);
        expect(after).not.toMatch(/Certificate of Participation,/);
        expect(ids(m)).toContain('review');
    });

    it('without an invite the reminders show a placeholder, never a broken block', () => {
        const m = C.buildMessages(C.defaults(), 2, { zoom: C.parseZoomInvite(''), rec: C.parseRecording('') });
        expect(m[1].text).toContain('[paste today’s Zoom invite above]');
        expect(m.map((x) => x.text).join()).not.toMatch(/undefined|NaN|\[date\]/);
    });

    it('follows the copy rules: English, no school subjects, no invented numbers, promises or urgency', () => {
        const all = [0, 1, 2, 3].map((d) => C.buildMessages(C.defaults(), d, today()).map((x) => x.text).join('\n')).join('\n');
        expect(all).not.toMatch(/\b(math|maths|mathematics|science|physics|chemistry|biology|history|geography|economics)\b/i);
        expect(all).not.toMatch(/10x|\d+\s?%|guarantee|marks|rank\b|limited seats|hurry/i);
        expect(all).not.toMatch(/[ऀ-ॿ]/); // no Devanagari: English only for now
    });
});

describe('AI rewrite safety', () => {
    const msg = 'Hi *all*\nJoin Zoom Meeting\nhttps://us06web.zoom.us/j/81234567890?pwd=x\nMeeting ID: 812 3456 7890\nPasscode: 424242\nSee you at 7 PM on Sun 20 Dec';

    it('masks every link, Meeting ID and passcode before anything is sent', () => {
        const m = C.maskSecrets(msg);
        expect(m.text).not.toMatch(/zoom\.us|424242|812 3456/);
        expect(m.text).toContain('{{LINK_1}}');
        expect(m.text).toContain('Meeting ID: {{MEETING_ID}}');
        expect(m.text).toContain('Passcode: {{SECRET_1}}');
        expect(C.unmask(m.text, m.map)).toBe(msg);
    });

    it('accepts a reworded reply, rejects lost tokens, new links and changed numbers', () => {
        const m = C.maskSecrets(msg).text;
        const good = 'Hello *everyone*\nJoin Zoom Meeting\n{{LINK_1}}\nMeeting ID: {{MEETING_ID}}\nPasscode: {{SECRET_1}}\nSee you on Sun 20 Dec at 7 PM';
        expect(C.checkRewrite(m, good)).toBe('');
        expect(C.checkRewrite(m, good.replace('{{SECRET_1}}', ''))).toMatch(/link or code/);
        expect(C.checkRewrite(m, good + '\nhttps://evil.example')).toMatch(/added a link/);
        expect(C.checkRewrite(m, good.replace('7 PM', '8 PM'))).toMatch(/date, time or number/);
        expect(C.checkRewrite(m, good.replace('20 Dec', '21 Dec'))).toMatch(/date, time or number/);
        expect(C.checkRewrite(m, '')).toMatch(/empty/);
    });

    it('only talks to an Apps Script /exec URL (or the local dev server)', () => {
        expect(C.validEndpoint('https://script.google.com/macros/s/AKfycbxxxxxxxxxxxxxxxxxxxxxxx/exec', 'x')).toBeTruthy();
        expect(C.validEndpoint('https://evil.example/exec', 'x')).toBe('');
        expect(C.validEndpoint('/api/sla-ai', 'www.superlearneracademy.in')).toBe('');
    });
});

describe('Apps Script "rewrite" action (coach PIN)', () => {
    const ok = (reply) => ({ code: 200, text: JSON.stringify({ choices: [{ message: { content: reply } }] }) });
    const post = (api, body) => JSON.parse(api.doPost({ postData: { contents: JSON.stringify(body) } }).getContent());
    const rw = (extra = {}) => ({ action: 'rewrite', sessionId: 'cabcdefgh12345', pin: '739215', text: 'Hi {{LINK_1}}', ...extra });

    it('rewords with its own prompt when the PIN is right, even if the students\' chat is closed', () => {
        const fetch = vi.fn(() => ok('Hello {{LINK_1}}'));
        const { api } = loadAiScript({ props: { NVIDIA_API_KEY: 'k', COACH_PIN: '739215', AI_OPEN: 'false' }, fetch });
        expect(post(api, rw())).toMatchObject({ ok: true, reply: 'Hello {{LINK_1}}' });
        const payload = JSON.parse(fetch.mock.calls[0][1].payload);
        expect(payload.messages[0].content).toBe(api.SLA_AI_REWRITE_PROMPT);
        expect(payload.messages[1]).toEqual({ role: 'user', content: 'Hi {{LINK_1}}' });
        expect(post(api, { action: 'chat', sessionId: 'wabcdefgh12345', messages: [{ role: 'user', content: 'x' }] }).error).toBe('closed');
    });

    it('is off without COACH_PIN, refuses a wrong PIN and locks after 10 wrong PINs a day', () => {
        const fetch = vi.fn(() => ok('x'));
        expect(post(loadAiScript({ props: { NVIDIA_API_KEY: 'k' }, fetch }).api, rw()).error).toBe('not_configured');
        const { api } = loadAiScript({ props: { NVIDIA_API_KEY: 'k', COACH_PIN: '739215' }, fetch });
        for (let i = 0; i < 10; i++) expect(post(api, rw({ pin: 'nope' })).error).toBe('bad_pin');
        expect(post(api, rw()).error).toBe('locked');
        expect(fetch).not.toHaveBeenCalled();
    });

    it('refuses empty or too-long text', () => {
        const { api } = loadAiScript({ props: { NVIDIA_API_KEY: 'k', COACH_PIN: '739215' }, fetch: () => ok('x') });
        expect(post(api, rw({ text: '' })).error).toBe('bad_request');
        expect(post(api, rw({ text: 'a'.repeat(4001) })).error).toBe('too_long');
    });
});

describe('page', () => {
    it('is hidden: noindex, not in the menu map or the sitemap', () => {
        expect(html).toMatch(/<meta name="robots" content="noindex, nofollow">/);
        expect(read('site-nav.js')).not.toContain('coach-messages');
        expect(read('sitemap.xml')).not.toContain('coach-messages');
        expect(html).toContain('coach-messages.js?v=1.0.0');
        expect(html).toContain('coach-messages.css?v=1.0.0');
    });

    it('keeps Zoom details in sessionStorage only (never localStorage)', () => {
        const js = read('coach-messages.js');
        expect(js).toMatch(/writeJson\(window\.sessionStorage, TODAY_KEY/);
        expect(js).not.toMatch(/writeJson\(window\.localStorage, TODAY_KEY/);
    });
});
