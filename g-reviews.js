/**
 * GOOGLE REVIEWS CAROUSEL (2026-12-11; user: "show the Google reviews… it should look authentic on mobile and desktop").
 *
 * Every element with [data-g-reviews] (attribute value = page language: "en", "hinglish" or "hi") is filled
 * from google-reviews.json: REAL reviews copied word for word from our Google Business Profile, with the
 * reviewer's Google avatar, name, review count, stars and month. Long reviews get "Read more"; reviews that
 * Google itself cut ("… More") end with "…" and link to Google for the full text. Nothing is invented here:
 * the summary line is counted from the JSON. No review schema/JSON-LD on purpose (Google ignores
 * self-serving review markup for a business's own site).
 *
 * Carousel: a CSS scroll-snap row (swipe on phones, 1 card + a peek; 2 on tablets; 3 on desktop) with
 * prev/next buttons and dots. Auto-advances every 5 s only while visible, pauses on hover / focus / touch,
 * and never moves with prefers-reduced-motion. If the JSON can't load, the block stays hidden.
 * Plain ES5, no dependencies; independent of script.js / bright.js so any page can use it.
 */
(function () {
    'use strict';

    var TEXT = {
        en: { eyebrow: 'Reviews on Google', title: 'What our learners say', count: '{n} reviews on Google', rated: 'Google rating',
            more: 'Read more', less: 'Show less', full: 'Read the full review on Google',
            all: 'See all reviews on Google', write: 'Write a review', prev: 'Previous review', next: 'Next review',
            slide: 'Review {i} of {n}', note: 'Real reviews from our Google profile, shown word for word.' },
        hinglish: { eyebrow: 'Google par reviews', title: 'Humare learners kya kehte hain', count: 'Google par {n} reviews', rated: 'Google rating',
            more: 'Aur padhein', less: 'Kam dikhayein', full: 'Poora review Google par padhein',
            all: 'Saare reviews Google par dekhein', write: 'Review likhein', prev: 'Pichhla review', next: 'Agla review',
            slide: 'Review {i} / {n}', note: 'Humare Google profile ke asli reviews, bina ek bhi shabd badle.' },
        hi: { eyebrow: 'Google पर रिव्यू', title: 'हमारे लर्नर्स क्या कहते हैं', count: 'Google पर {n} रिव्यू', rated: 'Google रेटिंग',
            more: 'और पढ़ें', less: 'कम दिखाएँ', full: 'पूरा रिव्यू Google पर पढ़ें',
            all: 'सारे रिव्यू Google पर देखें', write: 'रिव्यू लिखें', prev: 'पिछला रिव्यू', next: 'अगला रिव्यू',
            slide: 'रिव्यू {i} / {n}', note: 'हमारे Google प्रोफ़ाइल के असली रिव्यू, जैसे लिखे गए वैसे ही (अंग्रेज़ी में)।' }
    };
    var AUTO_MS = 5000, RESUME_MS = 9000;
    // Simple Icons "google" path (CC0-1.0), shown in Google blue like on the reviews themselves.
    var G_PATH = 'M12.48 10.92v3.28h7.84c-.24 1.84-.853 3.187-1.787 4.133-1.147 1.147-2.933 2.4-6.053 2.4-4.827 0-8.6-3.893-8.6-8.72s3.773-8.72 8.6-8.72c2.6 0 4.507 1.027 5.907 2.347l2.307-2.307C18.747 1.44 16.133 0 12.48 0 5.867 0 .307 5.387.307 12s5.56 12 12.173 12c3.573 0 6.267-1.173 8.373-3.36 2.16-2.16 2.84-5.213 2.84-7.667 0-.76-.053-1.467-.173-2.053H12.48z';
    var STAR_PATH = 'M12 2.6l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.4l-5.9 3.3 1.3-6.6-4.9-4.6 6.6-.8z';
    var SVGNS = 'http://www.w3.org/2000/svg';

    function fmt(s, o) { return String(s).replace(/\{(\w+)\}/g, function (m, k) { return o[k] != null ? o[k] : m; }); }
    function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
    function icon(path, cls, size, label) {
        var s = document.createElementNS(SVGNS, 'svg');
        s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('width', size); s.setAttribute('height', size); s.setAttribute('class', cls);
        if (label) { s.setAttribute('role', 'img'); s.setAttribute('aria-label', label); } else { s.setAttribute('aria-hidden', 'true'); }
        s.setAttribute('focusable', 'false');
        var p = document.createElementNS(SVGNS, 'path'); p.setAttribute('d', path); s.appendChild(p);
        return s;
    }
    function stars(n, size) {
        var w = el('span', 'g-stars'); w.setAttribute('role', 'img'); w.setAttribute('aria-label', n + ' out of 5 stars');
        for (var i = 1; i <= 5; i++) w.appendChild(icon(STAR_PATH, i <= n ? 'g-star' : 'g-star g-star-off', size));
        return w;
    }
    /** Only well-formed reviews with real text are shown. */
    function validReviews(list) {
        return (Array.isArray(list) ? list : []).filter(function (r) {
            return r && typeof r.name === 'string' && r.name.trim() && typeof r.text === 'string' && r.text.trim() &&
                r.rating >= 1 && r.rating <= 5 && /^[a-z0-9-]+$/.test(r.id || '');
        });
    }
    /** The rating Google shows for the whole profile (site-settings.json googleRating, Pages CMS), or null. */
    function profileRating(v) {
        var s = String(v == null ? '' : v).trim();
        if (!/^[1-5](\.[0-9])?$/.test(s)) return null;
        var n = Number(s); return n >= 1 && n <= 5 ? n : null;
    }
    /** Trust badges near the Book buttons: <a data-g-trust> with [data-g-trust-score]; static HTML shows the fallback. */
    function applyTrust(rating) {
        if (rating == null) return;
        var bs = document.querySelectorAll('[data-g-trust]');
        for (var i = 0; i < bs.length; i++) {
            var sc = bs[i].querySelector('[data-g-trust-score]'), st = bs[i].querySelector('.g-trust-stars');
            if (sc) sc.textContent = rating.toFixed(1);
            if (st) st.style.setProperty('--g-fill', (rating / 5 * 100) + '%');
            bs[i].setAttribute('aria-label', 'Google rating ' + rating.toFixed(1) + ' out of 5. See our Google reviews');
        }
    }
    function average(list) {
        if (!list.length) return 0;
        var s = 0; for (var i = 0; i < list.length; i++) s += Number(list[i].rating);
        return Math.round((s / list.length) * 10) / 10;
    }

    function card(r, i, n, t, root, link) {
        var li = el('li', 'g-card');
        li.setAttribute('role', 'group'); li.setAttribute('aria-roledescription', 'slide');
        li.setAttribute('aria-label', fmt(t.slide, { i: i + 1, n: n }));
        var head = el('div', 'g-card-head');
        var img = el('img', 'g-avatar'); img.src = root + 'Images/google-reviews/' + r.id + '.png'; img.alt = '';
        img.width = 40; img.height = 40; img.loading = 'lazy'; img.decoding = 'async';
        img.onerror = function () {   // no picture: Google-style letter avatar
            var l = el('span', 'g-avatar g-avatar-letter', r.name.trim().charAt(0).toUpperCase()); l.setAttribute('aria-hidden', 'true');
            if (img.parentNode) img.parentNode.replaceChild(l, img);
        };
        head.appendChild(img);
        var who = el('div', 'g-who');
        who.appendChild(el('p', 'g-name', r.name));
        if (r.meta) who.appendChild(el('p', 'g-meta' + (r.localGuide ? ' g-meta-lg' : ''), r.meta));
        head.appendChild(who);
        head.appendChild(icon(G_PATH, 'g-logo', 20, 'Google'));
        li.appendChild(head);
        var row = el('div', 'g-rating-row'); row.appendChild(stars(r.rating, 17));
        if (r.date) row.appendChild(el('span', 'g-date', r.date));
        li.appendChild(row);
        var p = el('p', 'g-text', r.text.trim() + (r.truncated ? ' …' : ''));
        li.appendChild(p);
        var actions = el('div', 'g-card-actions');
        var more = el('button', 'g-more', t.more); more.type = 'button'; more.hidden = true; more.setAttribute('aria-expanded', 'false');
        more.addEventListener('click', function () {
            var open = li.classList.toggle('is-open');
            more.textContent = open ? t.less : t.more; more.setAttribute('aria-expanded', String(open));
        });
        actions.appendChild(more);
        if (r.truncated) {
            var a = el('a', 'g-full', t.full); a.href = link; a.target = '_blank'; a.rel = 'noopener noreferrer';
            actions.appendChild(a);
        }
        li.appendChild(actions);
        return { li: li, text: p, more: more };
    }

    function build(box, data, root, rating) {
        var lang = TEXT[box.getAttribute('data-g-reviews')] ? box.getAttribute('data-g-reviews') : 'en', t = TEXT[lang];
        var list = validReviews(data && data.reviews), link = (data && data.profileLink) || 'https://g.page/r/CaHWZVTPGzDFEAE/review';
        if (!list.length) return null;
        box.textContent = '';
        box.setAttribute('aria-roledescription', 'carousel');
        var wrap = el('div', 'g-wrap'); box.appendChild(wrap);

        var head = el('div', 'g-head');
        var titles = el('div', 'g-titles');
        titles.appendChild(el('p', 'g-eyebrow', t.eyebrow));
        var h = el('h2', 'g-title', t.title); h.id = 'g-reviews-title-' + Math.random().toString(36).slice(2, 7);
        box.setAttribute('aria-labelledby', h.id);
        titles.appendChild(h);
        head.appendChild(titles);
        var sum = el('a', 'g-summary'); sum.href = link; sum.target = '_blank'; sum.rel = 'noopener noreferrer';
        sum.appendChild(icon(G_PATH, 'g-logo g-logo-lg', 28, 'Google'));
        var sumTxt = el('span', 'g-sum-text');
        // The profile's own Google rating when set (it counts every review on Google); otherwise the average of the cards.
        var shown = rating != null ? rating : average(list);
        sumTxt.appendChild(el('strong', 'g-avg', shown.toFixed(1)));
        sumTxt.appendChild(stars(Math.round(shown), 18));
        sumTxt.appendChild(el('span', 'g-count', rating != null ? t.rated : fmt(t.count, { n: list.length })));
        sum.appendChild(sumTxt);
        head.appendChild(sum);
        wrap.appendChild(head);

        var stage = el('div', 'g-stage');
        var prev = el('button', 'g-nav g-prev'); prev.type = 'button'; prev.setAttribute('aria-label', t.prev); prev.innerHTML = '<span aria-hidden="true">&#8249;</span>';
        var next = el('button', 'g-nav g-next'); next.type = 'button'; next.setAttribute('aria-label', t.next); next.innerHTML = '<span aria-hidden="true">&#8250;</span>';
        var track = el('ul', 'g-track'); track.setAttribute('aria-live', 'off'); track.tabIndex = 0;
        var cards = list.map(function (r, i) { var c = card(r, i, list.length, t, root, link); track.appendChild(c.li); return c; });
        stage.appendChild(prev); stage.appendChild(track); stage.appendChild(next);
        wrap.appendChild(stage);
        var dots = el('div', 'g-dots'); dots.setAttribute('role', 'tablist');
        var dotBtns = list.map(function (r, i) {
            var d = el('button', 'g-dot'); d.type = 'button'; d.setAttribute('aria-label', fmt(t.slide, { i: i + 1, n: list.length }));
            d.addEventListener('click', function () { userAct(); go(i); });
            dots.appendChild(d); return d;
        });
        wrap.appendChild(dots);
        var foot = el('p', 'g-foot');
        var all = el('a', 'g-all', t.all); all.href = link; all.target = '_blank'; all.rel = 'noopener noreferrer';
        foot.appendChild(all);
        foot.appendChild(el('span', 'g-note', t.note));
        wrap.appendChild(foot);
        box.hidden = false;

        // "Read more" only where the text really is clamped.
        function checkClamp() {
            cards.forEach(function (c) {
                if (c.li.classList.contains('is-open')) return;
                c.more.hidden = !(c.text.scrollHeight > c.text.clientHeight + 2);
            });
        }

        // ---- carousel ----
        function step() { var c = track.children[0]; if (!c) return 1; var g = parseFloat(getComputedStyle(track).columnGap || getComputedStyle(track).gap) || 0; return c.getBoundingClientRect().width + g; }
        function index() { return Math.round(track.scrollLeft / step()); }
        function maxIndex() { return Math.max(0, Math.round((track.scrollWidth - track.clientWidth) / step())); }
        function go(i) {
            var m = maxIndex(); if (i > m) i = 0; if (i < 0) i = m;
            var behavior = reduce ? 'auto' : 'smooth';
            if (track.scrollTo) track.scrollTo({ left: i * step(), behavior: behavior }); else track.scrollLeft = i * step();
        }
        function sync() {
            var i = index(), m = maxIndex();
            dotBtns.forEach(function (d, k) { d.setAttribute('aria-current', k === i ? 'true' : 'false'); d.hidden = k > m; });
            dots.hidden = m === 0; prev.hidden = next.hidden = m === 0;
        }
        var reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
        var timer = null, pausedUntil = 0, hovering = false, visible = false;
        function tick() {
            if (reduce || hovering || !visible || document.hidden || Date.now() < pausedUntil) return;
            if (cards.some(function (c) { return c.li.classList.contains('is-open'); })) return;
            go(index() + 1);
        }
        function userAct() { pausedUntil = Date.now() + RESUME_MS; }
        prev.addEventListener('click', function () { userAct(); go(index() - 1); });
        next.addEventListener('click', function () { userAct(); go(index() + 1); });
        var raf = 0;
        track.addEventListener('scroll', function () { cancelAnimationFrame(raf); raf = requestAnimationFrame(sync); }, { passive: true });
        track.addEventListener('touchstart', userAct, { passive: true });
        track.addEventListener('wheel', userAct, { passive: true });
        track.addEventListener('keydown', function (e) {
            if (e.key === 'ArrowRight') { e.preventDefault(); userAct(); go(index() + 1); }
            if (e.key === 'ArrowLeft') { e.preventDefault(); userAct(); go(index() - 1); }
        });
        box.addEventListener('mouseenter', function () { hovering = true; });
        box.addEventListener('mouseleave', function () { hovering = false; });
        box.addEventListener('focusin', function () { hovering = true; });
        box.addEventListener('focusout', function () { hovering = false; });
        if ('IntersectionObserver' in window) {
            new IntersectionObserver(function (es) { visible = es[0].isIntersecting; }, { threshold: 0.35 }).observe(box);
        } else { visible = true; }
        window.addEventListener('resize', function () { checkClamp(); sync(); });
        timer = setInterval(tick, AUTO_MS);
        checkClamp(); sync();
        if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { checkClamp(); sync(); });
        return { go: go, sync: sync, cards: cards, timer: timer };
    }

    function rootPrefix() {
        var s = document.querySelector('script[src*="g-reviews.js"]');
        return s ? s.getAttribute('src').replace(/g-reviews\.js.*$/, '') : '';
    }

    function getJSON(url) { return fetch(url).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }); }
    function init() {
        var boxes = document.querySelectorAll('[data-g-reviews]');
        if (!boxes.length && !document.querySelector('[data-g-trust]')) return;
        var root = rootPrefix(), v = '?v=' + Math.floor(Date.now() / 300000);
        Promise.all([getJSON(root + 'google-reviews.json' + v), getJSON(root + 'site-settings.json' + v)]).then(function (res) {
            var rating = profileRating(res[1] && res[1].googleRating);
            applyTrust(rating);
            for (var i = 0; i < boxes.length; i++) build(boxes[i], res[0], root, rating);
        });
    }

    window.SLAGReviews = { TEXT: TEXT, build: build, validReviews: validReviews, average: average, profileRating: profileRating, applyTrust: applyTrust };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
