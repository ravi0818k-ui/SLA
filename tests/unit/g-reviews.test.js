/**
 * Google reviews carousel (google-reviews.json + g-reviews.js + g-reviews.css), 2026-12-11.
 * Real reviews only, word for word; every landing page + About shows the block; no fake testimonials left.
 */
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync, existsSync } from 'fs';
import { resolve } from 'path';

const root = resolve(__dirname, '../..');
const read = (f) => readFileSync(resolve(root, f), 'utf-8');
const data = JSON.parse(read('google-reviews.json'));
const PAGES = { 'index-master.html': 'en', 'index-classic.html': 'en', 'index-hi.html': 'hi', 'index-home-hinglish.html': 'hinglish',
    'index-parents.html': 'hinglish', 'index-board.html': 'hinglish', 'index-board27.html': 'hinglish', 'index-board27-en.html': 'en',
    'index-pro.html': 'en', 'index-simple.html': 'en', 'about.html': 'en' };

let G;
beforeAll(() => { document.body.innerHTML = ''; new Function(read('g-reviews.js'))(); G = window.SLAGReviews; });

describe('google-reviews.json', () => {
    it('holds real-review records with an avatar file each and the Google link', () => {
        expect(data.profileLink).toBe('https://g.page/r/CaHWZVTPGzDFEAE/review');
        expect(data.reviews.length).toBeGreaterThanOrEqual(8);
        expect(G.validReviews(data.reviews)).toHaveLength(data.reviews.length);
        for (const r of data.reviews) {
            expect(existsSync(resolve(root, `Images/google-reviews/${r.id}.png`)), r.id).toBe(true);
            expect(r.text).not.toMatch(/…\s*$|More$/);   // Google's "… More" is shown via truncated: true, not typed into the text
        }
        expect(new Set(data.reviews.map((r) => r.id)).size).toBe(data.reviews.length);
    });
    it('the summary is the profile rating from Pages CMS, or counted from the list', () => {
        expect(G.average([{ rating: 5 }, { rating: 4 }])).toBe(4.5);
        expect(G.average([])).toBe(0);
        expect(read('g-reviews.js')).toContain('var shown = rating != null ? rating : average(list);');   // Google's profile rating, else the cards' average
    });
});

describe('carousel rendering', () => {
    it('renders every review with name, stars, text, Google mark and a link for cut reviews', () => {
        document.body.innerHTML = '<section class="g-reviews" data-g-reviews="hi" hidden></section>';
        const box = document.querySelector('[data-g-reviews]');
        G.build(box, data, '');
        expect(box.hidden).toBe(false);
        const cards = box.querySelectorAll('.g-card');
        expect(cards).toHaveLength(data.reviews.length);
        expect(box.querySelector('.g-title').textContent).toBe(G.TEXT.hi.title);
        expect(box.querySelector('.g-count').textContent).toBe(`Google पर ${data.reviews.length} रिव्यू`);
        data.reviews.forEach((r, i) => {
            expect(cards[i].querySelector('.g-name').textContent).toBe(r.name);
            expect(cards[i].querySelector('.g-text').textContent.startsWith(r.text)).toBe(true);
            expect(cards[i].querySelector('.g-stars').getAttribute('aria-label')).toBe(`${r.rating} out of 5 stars`);
            expect(!!cards[i].querySelector('a.g-full'), r.id).toBe(!!r.truncated);
        });
        for (const a of box.querySelectorAll('a')) { expect(a.getAttribute('href')).toBe(data.profileLink); expect(a.rel).toMatch(/noopener/); }
    });
    it('stays hidden when there is nothing valid to show', () => {
        document.body.innerHTML = '<section data-g-reviews="en" hidden></section>';
        const box = document.querySelector('[data-g-reviews]');
        expect(G.build(box, { reviews: [{ name: '', text: 'x', rating: 5, id: 'a' }] }, '')).toBeNull();
        expect(box.hidden).toBe(true);
    });
});

describe('pages', () => {
    it('every landing source + About has one block in the right language and loads the files', () => {
        for (const [f, lang] of Object.entries(PAGES)) {
            const html = read(f);
            expect((html.match(/data-g-reviews="/g) || []).length, f).toBe(1);
            expect(html, f).toContain(`data-g-reviews="${lang}"`);
            expect(html, f).toMatch(/g-reviews\.css\?v=/);
            expect(html, f).toMatch(/g-reviews\.js\?v=/);
        }
    });
    it('no placeholder or invented testimonials are left', () => {
        for (const f of Object.keys(PAGES)) {
            const html = read(f);
            expect(html, f).not.toMatch(/Priya S\.|Rahul M\.|Sneha K\.|यहाँ असली/);
            expect(html, f).not.toMatch(/testimonials-grid/);
        }
    });
});

describe('Google rating badge near the Book buttons (2026-12-11)', () => {
    it('Pages CMS holds the rating; the script reads it and rejects junk', () => {
        const s = JSON.parse(read('site-settings.json'));
        expect(G.profileRating(s.googleRating)).not.toBeNull();
        expect(read('.pages.yml')).toContain('- name: googleRating');
        for (const bad of ['5.5', '0.9', 'abc', '', '4.95']) expect(G.profileRating(bad), bad).toBeNull();
        expect(G.profileRating('4.9')).toBe(4.9);
    });
    it('every landing source has the badge next to its buttons, linking to the reviews on the same page', () => {
        for (const f of Object.keys(PAGES).filter((f) => f !== 'about.html')) {
            const html = read(f);
            const n = (html.match(/data-g-trust>/g) || []).length;
            expect(n, f).toBeGreaterThanOrEqual(2);
            expect(html, f).toContain('<a class="g-trust" href="#google-reviews" data-g-trust>');
            expect(html, f).toContain('id="google-reviews"');
        }
    });
    it('applyTrust writes the number, star fill and label', () => {
        document.body.innerHTML = '<a data-g-trust><span data-g-trust-score>0</span><span class="g-trust-stars"></span></a>';
        G.applyTrust(4.7);
        expect(document.querySelector('[data-g-trust-score]').textContent).toBe('4.7');
        expect(document.querySelector('.g-trust-stars').style.getPropertyValue('--g-fill')).toBe('94%');
        expect(document.querySelector('[data-g-trust]').getAttribute('aria-label')).toMatch(/4\.7 out of 5/);
    });
    it('the carousel pill shows the profile rating when set', () => {
        document.body.innerHTML = '<section data-g-reviews="en" hidden></section>';
        const box = document.querySelector('[data-g-reviews]');
        G.build(box, data, '', 4.9);
        expect(box.querySelector('.g-avg').textContent).toBe('4.9');
        expect(box.querySelector('.g-count').textContent).toBe('Google rating');
    });
});
