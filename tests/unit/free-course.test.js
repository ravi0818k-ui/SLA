/**
 * Free video course (2026-12-27, owner: "create a page like this [NPTEL player], use our brand color ... your job to
 * make free courses. then after I will index it on google search console"). One watch page per class in free-course/.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'fs';
import { resolve } from 'path';

const root = resolve(__dirname, '..', '..');
const read = (f) => readFileSync(resolve(root, f), 'utf-8');
const SITE = 'https://www.superlearneracademy.in/';
const PAGES = [
    { file: 'index.html', url: `${SITE}free-course/`, vid: '7UTcuANmJ50' },
    { file: 'day-2.html', url: `${SITE}free-course/day-2.html`, vid: 'mmgechnxoLE' },
    { file: 'day-3.html', url: `${SITE}free-course/day-3.html`, vid: 'vVnT4Fhq9gQ' },
];
const ld = (html) => JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);

describe('free video course', () => {
    it('every class page is indexable, canonical, in the sitemap and in the menu', () => {
        const sitemap = read('sitemap.xml');
        const nav = read('site-nav.js');
        for (const p of PAGES) {
            const html = read(`free-course/${p.file}`);
            expect(html, p.file).toContain(`<link rel="canonical" href="${p.url}">`);
            expect(html, p.file).not.toMatch(/noindex/);
            expect(sitemap, p.file).toContain(`<loc>${p.url}</loc>`);
            expect(nav, p.file).toContain(`path: 'free-course/${p.file}'`);
        }
    });

    it('the YouTube iframe is in the HTML (so Google finds the video) with the JS API on', () => {
        for (const p of PAGES) {
            const html = read(`free-course/${p.file}`);
            expect(html, p.file).toMatch(new RegExp(`<iframe id="cp-yt" src="https://www\\.youtube\\.com/embed/${p.vid}\\?enablejsapi=1`));
            expect(html, p.file).toContain(`data-video-id="${p.vid}"`);
            expect(html, p.file).toMatch(/<script src="course\.js\?v=[\d.]+" defer><\/script>/);
        }
    });

    it('each page carries VideoObject structured data for its own video', () => {
        for (const p of PAGES) {
            const graph = ld(read(`free-course/${p.file}`))['@graph'];
            const v = graph.find((g) => g['@type'] === 'VideoObject');
            expect(v.embedUrl, p.file).toBe(`https://www.youtube.com/embed/${p.vid}`);
            expect(v.url, p.file).toBe(p.url);
            expect(v.thumbnailUrl[0], p.file).toContain(p.vid);
            expect(v.uploadDate, p.file).toMatch(/^2026-12-23T/);
            expect(v.duration, p.file).toMatch(/^PT1H\d+M\d+S$/);
            expect(graph.some((g) => g['@type'] === 'BreadcrumbList'), p.file).toBe(true);
        }
        const course = ld(read('free-course/index.html'))['@graph'].find((g) => g['@type'] === 'Course');
        expect(course.isAccessibleForFree).toBe(true);
        expect(course.provider.name).toBe('Super Learner Academy');
    });

    it('says the classes are in Hinglish, invites to the LIVE workshop and makes no promises', () => {
        for (const p of PAGES) {
            const html = read(`free-course/${p.file}`);
            const text = html.replace(/<!--[\s\S]*?-->/g, '');
            expect(text, p.file).toMatch(/Hinglish \(Hindi \+ English\)/);
            const cta = html.slice(html.indexOf('id="workshop"'));
            expect(cta, p.file).toContain('Want to improve your learning? Join our 3-day workshop.');
            expect(cta, p.file).toMatch(/<a href="\.\.\/" class="b-btn[^"]*">See the 3-day workshop/);
            expect(text, p.file).not.toMatch(/\b10x\b|guarantee|\bmaths?\b|physics|chemistry/i);
        }
        // the breathing exercise in Day 1 always comes with its safety note
        expect(read('free-course/index.html')).toMatch(/never in water or while driving/);
    });

    it('relative links and files resolve from the free-course folder', () => {
        for (const p of PAGES) {
            const html = read(`free-course/${p.file}`);
            for (const m of html.matchAll(/(?:href|src)="(\.\.\/[^"#?]*|\.\/|[a-z][\w-]*\.(?:html|css|js))(?:[?#][^"]*)?"/g)) {
                let f = resolve(root, 'free-course', m[1]);
                if (m[1].endsWith('/')) f = resolve(f, 'index.html');
                expect(existsSync(f), `${p.file}: ${m[1]}`).toBe(true);
            }
        }
    });
});
