/**
 * "Is this workshop right for you?" check (2026-12-15): fit-check.js, wired into lead-form.js (before the form) and
 * switched by site-settings.json fitCheck (Pages CMS). English + Hindi; soft stop when it isn't a fit.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { JSDOM } from 'jsdom';

const root = resolve(__dirname, '..', '..');
const read = (f) => readFileSync(resolve(root, f), 'utf-8');
const data = () => JSON.parse(read('data.json'));

function fitWin(lang = 'en', url = 'https://www.superlearneracademy.in/') {
    const dom = new JSDOM(`<!doctype html><html lang="${lang}"><body></body></html>`, { runScripts: 'outside-only', url });
    dom.window.eval(read('fit-check.js'));
    return dom.window;
}
const F = fitWin().SLAFitCheck;
const tap = (w, v) => { const b = w.document.querySelector(`.slaf-fit .slaf-fit-opt[data-v="${v}"]`); expect(b, v).not.toBeNull(); b.click(); };

describe('questions and wording', () => {
    it('has who + 5 questions for each audience, every text in English and Hindi', () => {
        expect(F.WHO.map((x) => x.v)).toEqual(['student', 'parent', 'pro']);
        for (const who of ['student', 'parent', 'pro']) {
            expect(F.Q[who]).toHaveLength(5);
            expect(F.Q[who].map((q) => q.id)).toContain('classLang');
            for (const q of F.Q[who]) {
                expect(q.en && q.hi, q.id).toBeTruthy();
                for (const o of q.opts) expect(o.en && o.hi, `${q.id}.${o.v}`).toBeTruthy();
            }
        }
        expect(Object.keys(F.UI.hi).sort()).toEqual(Object.keys(F.UI.en).sort());
        for (const k of Object.keys(F.LINES)) expect(F.LINES[k].en && F.LINES[k].hi, k).toBeTruthy();
        for (const k of Object.keys(F.UI.hi)) if (!['lang', 'langLabel'].includes(k)) expect(F.UI.hi[k], k).toMatch(/[ऀ-ॿ]/);
    });

    it('parents get questions about their child', () => {
        expect(F.Q.parent.map((q) => q.id)).toEqual(['klass', 'problem', 'classLang', 'live', 'practice']);
        expect(F.Q.parent.every((q) => /child/.test(q.en))).toBe(true);
    });

    it('follows the copy rules: no school subjects, no marks/rank promises, no invented numbers', () => {
        const txt = JSON.stringify([F.UI, F.WHO, F.Q, F.LINES]);
        expect(txt).not.toMatch(/\b(math|maths|science|physics|chemistry|biology|history|geography|economics)\b/i);
        expect(txt).not.toMatch(/marks|\brank|guarantee|10x|\d+\s?%|topper|अंक/i);
    });

    it('Hindi and Hinglish pages start in Hindi, others in English', () => {
        expect(F.langFor('hi')).toBe('hi');
        expect(F.langFor('hi-Latn')).toBe('hi');
        expect(F.langFor('en')).toBe('en');
        expect(F.langFor('')).toBe('en');
    });
});

describe('evaluate', () => {
    it('good fit: live all days + practice yes + a real problem', () => {
        const r = F.evaluate('student', { problem: 'forget', exam: 'yes', live: 'yes', practice: 'yes' });
        expect(r.result).toBe('good');
        expect(r.gains[0]).toBe('gMemory');
        expect(r.gains).toContain('gExam');
        expect(r.gains[r.gains.length - 1]).toBe('gCert');
    });
    it('notes for only some days, "I\'ll try" and Class 4-5 (with a parent)', () => {
        expect(F.evaluate('parent', { klass: 'c4_5', problem: 'focus', live: 'some', practice: 'maybe' })).toMatchObject({ result: 'note', notes: ['withParent', 'someDays', 'tryPractice'] });
    });
    it('not a fit: can\'t join live, won\'t practise, no problem we teach, or Class 1-3', () => {
        expect(F.evaluate('student', { problem: 'slow', live: 'no', practice: 'yes' }).reasons).toEqual(['time']);
        expect(F.evaluate('pro', { problem: 'none', live: 'yes', practice: 'no' }).reasons).toEqual(['need', 'practice']);
        expect(F.evaluate('parent', { klass: 'c1_3', problem: 'forget', live: 'yes', practice: 'yes' })).toMatchObject({ result: 'notfit', reasons: ['age'] });
    });
    it('class language: Hinglish is a plain fit; English-only or Hindi-only get an honest note, never a stop', () => {
        expect(F.evaluate('student', { problem: 'forget', classLang: 'both', live: 'yes', practice: 'yes' }).result).toBe('good');
        expect(F.evaluate('student', { problem: 'forget', classLang: 'english', live: 'yes', practice: 'yes' })).toMatchObject({ result: 'note', notes: ['langEn'] });
        expect(F.evaluate('pro', { problem: 'slow', classLang: 'hindi', live: 'yes', practice: 'yes' })).toMatchObject({ result: 'note', notes: ['langHi'] });
    });
    it('summary line for the sheet', () => {
        const a = { klass: 'c6_8', problem: 'forget', live: 'yes', practice: 'yes' };
        expect(F.summary('parent', a, F.evaluate('parent', a))).toBe('parent | klass:c6_8 | problem:forget | live:yes | practice:yes | good');
    });
});

describe('the check on screen', () => {
    it('parent path, Hindi toggle, then "Continue to register" hands over the answers', () => {
        const w = fitWin('en');
        let got = null; const ev = [];
        w.SLAFitCheck.run({ lang: 'en', track: (n) => ev.push(n), onContinue: (i) => { got = i; } });
        const d = w.document;
        expect(d.querySelector('.slaf-fit [role="dialog"]').getAttribute('aria-modal')).toBe('true');
        expect(d.querySelector('.slaf-fit .slaf-title').textContent).toBe('Is this workshop right for you?');
        d.querySelector('.slaf-fit-lang').click();
        expect(d.querySelector('.slaf-fit .slaf-title').textContent).toMatch(/[ऀ-ॿ]/);
        d.querySelector('.slaf-fit-lang').click();
        tap(w, 'parent');
        expect(d.querySelector('.slaf-fit-q').textContent).toBe('Which class is your child in?');
        expect(d.querySelector('.slaf-fit-step').textContent).toBe('Question 2 of 6');
        tap(w, 'c6_8'); tap(w, 'forget'); tap(w, 'both'); tap(w, 'yes'); tap(w, 'yes');
        expect(d.querySelector('.slaf-fit .slaf-title').textContent).toMatch(/This workshop suits your child/);
        d.querySelector('.slaf-fit .slaf-submit').click();
        expect(d.querySelector('.slaf-fit')).toBeNull();
        expect(got).toMatchObject({ who: 'parent', result: 'good', summary: 'parent | klass:c6_8 | problem:forget | classLang:both | live:yes | practice:yes | good' });
        expect(ev).toEqual(expect.arrayContaining(['fit_check_start', 'fit_check_who', 'fit_check_result']));
    });

    it('not a fit: soft stop with the WhatsApp waitlist and a "Register anyway" link', () => {
        const w = fitWin('hi');
        let got = null;
        w.SLAFitCheck.run({ lang: 'en', onContinue: (i) => { got = i; } });
        tap(w, 'student'); tap(w, 'slow'); tap(w, 'no'); tap(w, 'both'); tap(w, 'no'); tap(w, 'no'); // exam, language, live, practice
        const d = w.document;
        expect(d.querySelector('.slaf-fit .slaf-title').textContent).toBe('This batch may not be right for you yet');
        const wa = d.querySelector('.slaf-fit a.slaf-fit-wa');
        expect(wa.getAttribute('href')).toMatch(/^https:\/\/wa\.me\/918986058408\?text=/);
        expect(wa.getAttribute('target')).toBe('_blank');
        d.querySelector('.slaf-fit-anyway').click();
        expect(got.result).toBe('notfit');
    });

    it('Back goes to the previous question', () => {
        const w = fitWin('en');
        w.SLAFitCheck.run({ lang: 'en' });
        tap(w, 'pro');
        tap(w, 'focus');
        w.document.querySelector('.slaf-fit-back').click();
        expect(w.document.querySelector('.slaf-fit-opt.is-on').getAttribute('data-v')).toBe('focus');
    });
});

describe('wired into the registration popup', () => {
    const URL_ = 'https://script.google.com/macros/s/ABC/exec';
    function popup(enabled) {
        const dom = new JSDOM('<!doctype html><html lang="en"><body></body></html>', { runScripts: 'outside-only', url: 'https://www.superlearneracademy.in/?utm_source=meta' });
        const w = dom.window;
        w.eval(read('fit-check.js'));
        w.eval(read('lead-form.js'));
        const d = data();
        d.freeSignup.enabled = false; d.leadForm.enabled = true; d.leadForm.endpoint = URL_;
        d.fitCheck = { enabled };
        w.SLA_DATA = d;
        const sent = [];
        w.fetch = (url, opts) => { sent.push({ url, body: JSON.parse(opts.body) }); return Promise.resolve({}); };
        w.open = () => ({ closed: false, opener: {}, location: { href: '' }, document: { title: '', body: { innerHTML: '' } } });
        return { w, sent };
    }
    const tick = () => new Promise((r) => setTimeout(r, 20));

    it('Register -> the check first -> the form with "who" filled in -> the answers saved with the lead', async () => {
        const { w, sent } = popup(true);
        w.SLALeadForm.open('https://superprofile.bio/e/X', { mode: 'paid' });
        await tick();
        const d = w.document;
        expect(d.querySelector('.slaf-fit')).not.toBeNull();
        expect(d.querySelector('.slaf-form')).toBeNull();
        tap(w, 'student'); tap(w, 'forget'); tap(w, 'yes'); tap(w, 'both'); tap(w, 'yes'); tap(w, 'yes');
        d.querySelector('.slaf-fit .slaf-submit').click();
        await tick();
        expect(d.querySelector('.slaf-form')).not.toBeNull();
        expect(d.querySelector('.slaf input[name="who"]:checked').value).toBe('Student');
        d.querySelector('#slaf-name').value = 'Asha Rao';
        d.querySelector('#slaf-phone').value = '9876543210';
        const k = d.querySelector('#slaf-klass'); if (k) k.value = '10';
        d.querySelector('.slaf-form').dispatchEvent(new w.Event('submit', { cancelable: true }));
        await tick();
        expect(sent[0].body.fit).toBe('student | problem:forget | exam:yes | classLang:both | live:yes | practice:yes | good');
        // a second Register click in the same visit goes straight to the form
        w.SLALeadForm.close();
        w.SLALeadForm.open('https://superprofile.bio/e/X', { mode: 'paid' });
        await tick();
        expect(d.querySelector('.slaf-fit')).toBeNull();
    });

    it('switched off: Register opens the form directly, no check', async () => {
        const { w } = popup(false);
        w.SLALeadForm.open('https://superprofile.bio/e/X', { mode: 'paid' });
        await tick();
        expect(w.document.querySelector('.slaf-fit')).toBeNull();
        expect(w.document.querySelector('.slaf-form')).not.toBeNull();
    });
});

describe('settings, sheet column and loading', () => {
    it('data.json has the switch off by default; site-settings.json + Pages CMS turn it on', () => {
        expect(data().fitCheck.enabled).toBe(false);
        expect(typeof JSON.parse(read('site-settings.json')).fitCheck).toBe('boolean');
        expect(read('.pages.yml')).toMatch(/- name: fitCheck\r?\n\s+label: .+\r?\n\s+type: boolean/);
    });
    it('applySiteSettings sets data.fitCheck.enabled', () => {
        const dom = new JSDOM('<!doctype html><html><body></body></html>', { runScripts: 'outside-only' });
        dom.window.eval(read('script.js'));
        const d = {};
        expect(dom.window.SLA.applySiteSettings(d, { fitCheck: true })).toContain('fitCheck.enabled');
        expect(d.fitCheck.enabled).toBe(true);
        expect(dom.window.SLA.applySiteSettings({}, { fitCheck: 'yes' })).not.toContain('fitCheck.enabled');
    });
    it('the leads sheet gets a "Fit check" column after Lead ID', () => {
        const gs = read('google-apps-script-leads.js');
        expect(gs).toMatch(/"Lead ID",\s*\n\s*"Fit check",/);
        expect(gs).toMatch(/"Fit check": clean_\(d\.fit, 200\)/);
    });
    it('lead-form.js loads fit-check.js next to itself, with the same ?v=', () => {
        expect(read('lead-form.js')).toMatch(/replace\(\/lead-form\\\.js\(\\\?\[\^#\]\*\)\?\$\/, 'fit-check\.js\$1'\)/);
    });
});

// 2026-12-27, user: "in lead status we should have info about our questionnaire: language, okay to attend all 3 days, etc."
describe('fit answers reach the lead sheet in plain English, one column each', () => {
    it('details(): English labels for every answer', () => {
        const a = { klass: 'c6_8', problem: 'forget', classLang: 'hindi', live: 'some', practice: 'maybe' };
        expect(F.details('parent', a, F.evaluate('parent', a))).toEqual({
            who: 'Parent', klass: 'Class 6–8', problem: 'Forgets what they studied', exam: '', classLang: 'Hindi',
            live: 'Only some days', practice: "I'll try", result: 'Fits, with a note'
        });
        const s = { problem: 'none', exam: 'yes', classLang: 'both', live: 'no', practice: 'no' };
        expect(F.details('student', s, F.evaluate('student', s))).toMatchObject({ who: 'Student', exam: 'Yes', classLang: 'Both: Hinglish (Hindi + English)', live: 'No', result: 'Not a fit (registered anyway)' });
    });
    it('the run() hand-off carries details, and lead-form.js sends them as fit_* fields', () => {
        const w = fitWin('en');
        let got = null;
        w.SLAFitCheck.run({ lang: 'en', onContinue: (i) => { got = i; } });
        tap(w, 'parent'); tap(w, 'c9_12'); tap(w, 'focus'); tap(w, 'english'); tap(w, 'yes'); tap(w, 'yes');
        w.document.querySelector('.slaf-fit .slaf-submit').click();
        expect(got.details).toMatchObject({ classLang: 'English', live: 'Yes, all 3 days', practice: 'Yes', result: 'Fits, with a note' }); // English adds the 'taught in Hindi + English' note
        const lf = read('lead-form.js');
        expect(lf).toContain("details: info.details || null");
        expect(lf).toMatch(/\['klass', 'problem', 'exam', 'classLang', 'live', 'practice', 'result'\]\.forEach[\s\S]{0,80}payload\['fit_' \+ k\]/);
    });
    it('the leads Apps Script has a column for each and adds missing headers to an old sheet', () => {
        const src = read('google-apps-script-leads.js');
        for (const h of ['Class language', 'All 3 days?', 'Daily practice?', 'Main problem', 'Big exam?', "Child's class", 'Fit result']) expect(src).toContain(`"${h}"`);
        for (const k of ['classLang', 'live', 'practice', 'problem', 'exam', 'klass', 'result']) expect(src).toContain(`d.fit_${k}`);
        let written = null;
        const sh = { getLastColumn: () => 23, getRange: (r, c, nr, nc) => ({ getValues: () => [['Registered (IST)']], setValues: (v) => { written = { c, v }; return { setFontWeight: () => ({ setBackground: () => ({ setFontColor: () => {} }) }) }; } }) };
        const api = new Function(src + '\nreturn { ensureHeaders_, HEADERS };')();
        api.ensureHeaders_(sh);
        expect(written.c).toBe(24);
        expect(written.v[0]).toEqual(['Class language', 'All 3 days?', 'Daily practice?', 'Main problem', 'Big exam?', "Child's class", 'Fit result']);
    });
});
