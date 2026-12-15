/**
 * Google review link (2026-11-28): every page with the hamburger menu shows "Review us on Google"
 * (.site-nav-review, site-nav.js adds a copy button), and every footer links it too.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'fs';
import { resolve } from 'path';

const root = resolve(__dirname, '..', '..');
const REVIEW = 'https://g.page/r/CaHWZVTPGzDFEAE/review';
const TRUSTPILOT = 'https://www.trustpilot.com/evaluate/superlearneracademy.in';
const pages = readdirSync(root, { recursive: true }).map(String)
    .filter((f) => f.endsWith('.html') && !/node_modules|(^|[\/])\./.test(f) && !/Favicon SLA|Resources-pdf|QuizQuestions/.test(f));
const read = (f) => readFileSync(resolve(root, f), 'utf-8');

describe('Google review link', () => {
    it('data.json has the review URL', () => {
        const data = JSON.parse(read('data.json'));
        expect(data.contact.googleReview).toBe(REVIEW);
        expect(data.contact.trustpilotReview).toBe(TRUSTPILOT);
    });

    it('every menu has the review link, opening in a new tab', () => {
        const withMenu = pages.filter((f) => read(f).includes('id="site-nav-panel"'));
        expect(withMenu.length).toBeGreaterThan(30);
        for (const f of withMenu) {
            const m = read(f).match(/<p class="site-nav-review"><a href="([^"]+)" target="_blank" rel="noopener noreferrer">/);
            expect(m && m[1], f).toBe(REVIEW);
        }
    });

    it('every footer links the review page', () => {
        for (const f of pages) {
            const html = read(f);
            const foot = html.slice(html.lastIndexOf('<footer'));
            if (!/class="(?:sla-follow|b-foot-head)"/.test(html)) continue; // site footers only (not the mind-map editor's status bar)
            expect(foot, f).toContain(`href="${REVIEW}"`);
            expect(foot, f).toContain(`href="${TRUSTPILOT}"`);   // footer review line: Google + Trustpilot (2026-12-11)
            expect(foot, f).toMatch(/class="sla-review"/);
        }
    });

    it('every footer links the free e-book on Scribd (2026-12-15; was the syllabus 2026-12-14), in a new tab', () => {
        const SYLLABUS = 'https://www.scribd.com/document/1107430710/Remember-What-You-Read-Memory-Focus-Guide-Free';
        for (const f of pages) {
            const html = read(f);
            const foot = html.slice(html.lastIndexOf('<footer'));
            if (!/class="(?:sla-follow|b-foot-head)"/.test(html)) continue;
            expect(foot, f).toContain(`<p class="sla-review sla-syllabus"><a class="sla-rv" href="${SYLLABUS}" target="_blank" rel="noopener noreferrer">`);
        }
    });

    it('every footer that links Facebook links Reddit too (2026-12-15), in a new tab', () => {
        const REDDIT = 'https://www.reddit.com/user/superlearneracademy/';
        const FB = 'href="https://www.facebook.com/superlearneracademy"';
        expect(JSON.parse(read('data.json')).contact.reddit).toBe(REDDIT);
        let n = 0;
        for (const f of pages) {
            const html = read(f);
            const foot = html.slice(html.lastIndexOf('<footer'));
            if (!foot.includes(FB)) continue;
            n++;
            expect(foot.split(FB).length, f).toBe(foot.split(`href="${REDDIT}"`).length);
            expect(foot, f).toContain(`<a href="${REDDIT}" data-bind-href="contact.reddit" target="_blank" rel="noopener noreferrer">`);
        }
        expect(n).toBeGreaterThan(30);
    });

    it('site-nav.js gives the review link a copy button', () => {
        const js = read('site-nav.js');
        expect(js).toMatch(/\.site-nav-review a\[href\]/);
        expect(js).toMatch(/copyButton\(a\.href/);
    });
});
