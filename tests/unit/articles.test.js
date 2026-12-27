/**
 * Free articles (2026-12-27, owner: "give them some free resource to read ... in each article write want to
 * improve your learning, join our 3 day workshop. link at bottom"). Static pages in articles/.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'fs';
import { resolve } from 'path';

const root = resolve(__dirname, '..', '..');
const read = (f) => readFileSync(resolve(root, f), 'utf-8');
const SITE = 'https://www.superlearneracademy.in/';
const ARTICLES = ['brain-waves-and-learning.html', 'fluency-illusion.html', 'usa-memory-championship.html'];

describe('free articles', () => {
    it('every article is indexable, canonical, in the sitemap and in the menu', () => {
        const sitemap = read('sitemap.xml');
        const nav = read('site-nav.js');
        for (const f of ['index.html', ...ARTICLES]) {
            const html = read(`articles/${f}`);
            const url = `${SITE}articles/${f === 'index.html' ? '' : f}`;
            expect(html, f).toContain(`<link rel="canonical" href="${url}">`);
            expect(html, f).not.toMatch(/noindex/);
            expect(sitemap, f).toContain(`<loc>${url}</loc>`);
            expect(nav, f).toContain(`path: 'articles/${f}'`);
        }
    });

    it('every article ends with the workshop invite linking to the workshop page', () => {
        for (const f of ARTICLES) {
            const html = read(`articles/${f}`);
            const cta = html.slice(html.indexOf('id="workshop"'));
            expect(cta, f).toContain('Want to improve your learning? Join our 3-day workshop.');
            expect(cta, f).toMatch(/<a href="\.\.\/" class="b-btn[^"]*">See the 3-day workshop/);
            expect(cta, f).toMatch(/taught in Hinglish/);   // the class language is always stated
            expect(html.indexOf('id="workshop"'), f).toBeGreaterThan(html.indexOf('class="ar-sources"'));
        }
    });

    it('articles carry Article structured data, sources and no promise words', () => {
        for (const f of ARTICLES) {
            const html = read(`articles/${f}`);
            const text = html.replace(/<!--[\s\S]*?-->/g, '');   // the page comment lists the banned words
            const ld = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
            expect(ld['@type'], f).toBe('Article');
            expect(ld.mainEntityOfPage, f).toBe(`${SITE}articles/${f}`);
            expect(html, f).toContain('class="ar-sources"');
            expect(text, f).not.toMatch(/\b10x\b|100% of your brain|guarantee|\bmaths?\b|physics|chemistry/i);
        }
    });

    it('relative links and images resolve from the articles folder', () => {
        for (const f of ['index.html', ...ARTICLES]) {
            const html = read(`articles/${f}`);
            for (const m of html.matchAll(/(?:href|src)="(\.\.\/[^"#?]*|[a-z][\w-]*\.(?:html|css))(?:[?#][^"]*)?"/g)) {
                let p = resolve(root, 'articles', m[1]);
                if (m[1].endsWith('/')) p = resolve(p, 'index.html');
                expect(existsSync(p), `${f}: ${m[1]}`).toBe(true);
            }
        }
    });
});
