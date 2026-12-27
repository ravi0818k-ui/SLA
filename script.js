/**
 * Super Learner Academy — Landing Page Script
 * Pure vanilla JS, no frameworks, no build tools.
 * All dynamic content sourced from data.json.
 */

// ========================
// CONTENT PROTECTION
// ========================

// Disable right-click context menu
document.addEventListener('contextmenu', function (e) {
    e.preventDefault();
    showProtectionAlert();
});

// Disable keyboard shortcuts for inspect/view-source
document.addEventListener('keydown', function (e) {
    // F12
    if (e.key === 'F12') {
        e.preventDefault();
        showProtectionAlert();
        return false;
    }
    // Ctrl+Shift+I (Inspect)
    if (e.ctrlKey && e.shiftKey && (e.key === 'I' || e.key === 'i')) {
        e.preventDefault();
        showProtectionAlert();
        return false;
    }
    // Ctrl+Shift+J (Console)
    if (e.ctrlKey && e.shiftKey && (e.key === 'J' || e.key === 'j')) {
        e.preventDefault();
        showProtectionAlert();
        return false;
    }
    // Ctrl+U (View Source)
    if (e.ctrlKey && (e.key === 'U' || e.key === 'u')) {
        e.preventDefault();
        showProtectionAlert();
        return false;
    }
    // Ctrl+S (Save page)
    if (e.ctrlKey && (e.key === 'S' || e.key === 's')) {
        e.preventDefault();
        return false;
    }
    // Ctrl+C (Copy) — optional, prevents text copying
    if (e.ctrlKey && (e.key === 'C' || e.key === 'c')) {
        e.preventDefault();
        showProtectionAlert();
        return false;
    }
});

// Show protection popup
function showProtectionAlert() {
    // Remove existing popup if any
    var existing = document.getElementById('protection-popup');
    if (existing) existing.remove();

    var popup = document.createElement('div');
    popup.id = 'protection-popup';
    popup.innerHTML = '<div class="protection-overlay"></div><div class="protection-modal"><div class="protection-icon"><i class="fas fa-shield-alt"></i></div><h3>Content Protected</h3><p>This content is protected. Copying or inspecting the source code is not permitted.</p><button onclick="this.parentElement.parentElement.remove()">OK, I Understand</button></div>';
    document.body.appendChild(popup);

    // Auto-dismiss after 4 seconds
    setTimeout(function () {
        if (popup.parentNode) popup.remove();
    }, 4000);
}

(function () {
    'use strict';

    // ========================
    // HELPER: Resolve nested object path
    // ========================

    /**
     * Traverses an object by a dot-separated path string.
     * e.g., getNestedValue(data, "registration.buttonText") → data.registration.buttonText
     */
    function getNestedValue(obj, path) {
        return path.split('.').reduce(function (current, key) {
            return current && current[key] !== undefined ? current[key] : undefined;
        }, obj);
    }

    /**
     * Replaces {{path.to.value}} placeholders in a string with values from data,
     * so copy in data.json (e.g. FAQ answers) can reuse the price/dates defined once.
     * Unknown paths are left as-is. When escape is true (HTML injection), the
     * substituted values are HTML-escaped; the surrounding template is not.
     */
    function fillTemplate(value, data, escape) {
        if (typeof value !== 'string') return value;
        return value.replace(/\{\{\s*([\w.]+)\s*\}\}/g, function (match, path) {
            var resolved = getNestedValue(data, path);
            if (resolved === undefined || typeof resolved === 'object') return match;
            resolved = String(resolved);
            return escape ? escapeHTML(resolved) : resolved;
        });
    }

    function escapeHTML(str) {
        return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }

    // ========================
    // DATA LOADING
    // ========================

    /**
     * Path prefix to the site root. Ad landing pages live one folder deep (/ads-1/, /ads-2/ ...)
     * and carry <html data-root="../">, so their JSON fetches still reach the root files.
     */
    /**
     * Cache-friendly version number for data.json / quotes.json: it changes every 5 minutes instead of on
     * every visit. A brand-new number on every page view (Date.now()) made GitHub Pages skip its CDN cache
     * for every visitor (x-cache: MISS, found in the 2026-11-24 k6 load test). With 5-minute steps, most
     * visitors get the cached copy, the head script on index.html and script.js ask for the same URL (so the
     * browser reuses the first download), and a data.json edit still shows within about 10 minutes
     * (GitHub Pages caches files for up to 600 s anyway). The inline head script on index.html /
     * index-classic.html uses the same formula: keep them in step.
     */
    function cacheBucket() {
        return Math.floor(Date.now() / 300000);
    }

    function siteRoot() {
        var r = document.documentElement.getAttribute('data-root');
        return r && /^(\.\.\/)+$/.test(r) ? r : '';
    }

    /** Razorpay backend URL: the Apps Script web app (or /api/razorpay on a local test server). Same rule as razorpay.js. */
    var RAZORPAY_ENDPOINT = /^(https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec|\/api\/razorpay)$/;

    /**
     * site-settings.json (2026-12-10): the 5 values edited in Pages CMS (.pages.yml) are laid over data.json.
     * Pages CMS only ever writes site-settings.json, so data.json can't be damaged from the form.
     * Each value is checked; a missing file or an invalid value keeps the data.json value.
     * @param {number} [now] - epoch ms (tests); picks the active batch
     * @returns {string[]} the data.json paths that were overridden
     */
    function applySiteSettings(data, s, now) {
        var done = [];
        if (!data || !s || typeof s !== 'object') return done;
        var price = /^[0-9]{1,5}$/;
        if (typeof s.freeBatch === 'boolean') { setNestedValue(data, 'freeSignup.enabled', s.freeBatch); done.push('freeSignup.enabled'); }
        if (price.test(String(s.price == null ? '' : s.price).trim())) { setNestedValue(data, 'registration.price', String(s.price).trim()); done.push('registration.price'); }
        if (price.test(String(s.regularPrice == null ? '' : s.regularPrice).trim())) { setNestedValue(data, 'registration.originalPrice', String(s.regularPrice).trim()); done.push('registration.originalPrice'); }
        if (/^https:\/\/\S+$/.test(String(s.paymentLink || '').trim())) { setNestedValue(data, 'registration.link', String(s.paymentLink).trim()); done.push('registration.link'); }
        if (/^https:\/\/chat\.whatsapp\.com\/\S+$/.test(String(s.whatsappGroupLink || '').trim())) { setNestedValue(data, 'whatsapp.link', String(s.whatsappGroupLink).trim()); done.push('whatsapp.link'); }
        // Batch full (2026-12-19): start date of a full batch; the site skips it and points to the next batch until its switch time.
        var full = String(s.batchFullDate == null ? '' : s.batchFullDate).trim();
        if (/^\d{4}-\d{2}-\d{2}$/.test(full)) { setNestedValue(data, 'batchFull.date', full); done.push('batchFull.date'); }
        // Batches (2026-12-13): only the active batch (see getActiveBatch) counts; its WhatsApp link replaces the one above and its class days replace the day texts.
        if (Array.isArray(s.batches)) {
            data.batches = s.batches; done.push('batches');
            var active = getActiveBatch(data, skipFullNow(data, now));
            if (active && active.whatsapp) { setNestedValue(data, 'whatsapp.link', active.whatsapp); if (done.indexOf('whatsapp.link') < 0) done.push('whatsapp.link'); }
            if (applyBatchDays(data, active)) done.push('batchDays');
        }
        // Razorpay (2026-12-12): paymentGateway "razorpay" | "superprofile", razorpayEndpoint = the Apps Script /exec URL.
        if (s.paymentGateway === 'razorpay' || s.paymentGateway === 'superprofile') { setNestedValue(data, 'razorpay.enabled', s.paymentGateway === 'razorpay'); done.push('razorpay.enabled'); }
        if (RAZORPAY_ENDPOINT.test(String(s.razorpayEndpoint || '').trim())) { setNestedValue(data, 'razorpay.endpoint', String(s.razorpayEndpoint).trim()); done.push('razorpay.endpoint'); }
        // Hero text, seat offer, batch countdown and the 4-minute timer (2026-12-12). Empty/invalid = data.json / page default.
        var title = String(s.heroTitle == null ? '' : s.heroTitle).trim();
        if (title && title.length <= 200) { setNestedValue(data, 'master.heroTitle', heroTitleHtml(title)); done.push('master.heroTitle'); }
        var sub = String(s.heroDescription == null ? '' : s.heroDescription).trim();
        if (sub && sub.length <= 400) { setNestedValue(data, 'master.heroSub', sub.replace(/\{\{/g, '{ {')); done.push('master.heroSub'); }
        if (Array.isArray(s.heroBullets)) {
            var pts = s.heroBullets.map(function (x) { return String(x == null ? '' : x).trim(); })
                .filter(function (x) { return x && x.length <= 100; }).slice(0, 6);
            setNestedValue(data, 'master.heroBullets', pts); done.push('master.heroBullets');
        }
        if (typeof s.batchCountdown === 'boolean') { setNestedValue(data, 'heroCountdown.enabled', s.batchCountdown); done.push('heroCountdown.enabled'); }
        if (typeof s.seatOffer === 'boolean') { setNestedValue(data, 'seatOffer.enabled', s.seatOffer); done.push('seatOffer.enabled'); }
        var seats = String(s.seatOfferSeats == null ? '' : s.seatOfferSeats).trim();
        if (/^[0-9]{1,4}$/.test(seats) && +seats > 0) { setNestedValue(data, 'seatOffer.seats', String(+seats)); done.push('seatOffer.seats'); }
        if (price.test(String(s.seatOfferPrice == null ? '' : s.seatOfferPrice).trim())) { setNestedValue(data, 'seatOffer.price', String(s.seatOfferPrice).trim()); done.push('seatOffer.price'); }
        if (typeof s.holdTimer === 'boolean') { setNestedValue(data, 'holdTimer.enabled', s.holdTimer); done.push('holdTimer.enabled'); }
        var mins = String(s.holdTimerMinutes == null ? '' : s.holdTimerMinutes).trim();
        if (/^[0-9]{1,2}$/.test(mins) && +mins >= 1 && +mins <= 60) { setNestedValue(data, 'holdTimer.minutes', +mins); done.push('holdTimer.minutes'); }
        // Fit check before the registration form (2026-12-15): fit-check.js via lead-form.js.
        if (typeof s.fitCheck === 'boolean') { setNestedValue(data, 'fitCheck.enabled', s.fitCheck); done.push('fitCheck.enabled'); }
        if (typeof s.urgencyLine === 'boolean') { setNestedValue(data, 'urgency.enabled', s.urgencyLine); done.push('urgency.enabled'); }
        var urg = String(s.urgencyText == null ? '' : s.urgencyText).trim();
        if (urg && urg.length <= 120) { setNestedValue(data, 'urgency.text', urg); done.push('urgency.text'); }
        // Outside India (2026-12-26): a second button "Outside India? Join for $20 (USD)" next to the ₹ button.
        if (typeof s.intlEnabled === 'boolean') { setNestedValue(data, 'intl.enabled', s.intlEnabled); done.push('intl.enabled'); }
        var usd = String(s.intlPrice == null ? '' : s.intlPrice).trim();
        if (/^[0-9]{1,3}$/.test(usd) && +usd >= 1 && +usd <= 500) { setNestedValue(data, 'intl.price', String(+usd)); done.push('intl.price'); }
        var il = String(s.intlPaymentLink == null ? '' : s.intlPaymentLink).trim();
        if (/^https:\/\/\S+$/.test(il)) { setNestedValue(data, 'intl.link', il); done.push('intl.link'); }
        // blockedCountries (2026-12-27): "PK" or "PK, XX"; empty = nobody blocked. Missing/invalid = data.json geo.blocked.
        if (s.blockedCountries != null) {
            var bc = String(s.blockedCountries).toUpperCase().trim();
            if (/^([A-Z]{2}(\s*,\s*[A-Z]{2})*)?$/.test(bc)) { setNestedValue(data, 'geo.blocked', bc ? bc.split(/\s*,\s*/) : []); done.push('geo.blocked'); }
        }
        return done;
    }

    /**
     * Pages CMS headline -> safe HTML: everything is escaped, and words between *stars* get the blue
     * highlight (<span class="hl">), e.g. "Learn how to *remember what you study,* stay focused".
     */
    function heroTitleHtml(text) {
        var esc = String(text || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;').replace(/'/g, '&#39;').replace(/\{\{/g, '{ {');
        return esc.replace(/\*([^*]+)\*/g, '<span class="hl">$1</span>').replace(/\*/g, '');
    }

    function loadSiteSettings() {
        return fetch(siteRoot() + 'site-settings.json?v=' + cacheBucket())
            .then(function (r) { return r.ok ? r.json() : null; })
            .catch(function () { return null; });
    }

    /**
     * Fetches data.json (+ site-settings.json on top), parses it, and injects content into the DOM.
     * Returns the parsed data object on success, or undefined on failure.
     */
    async function loadData() {
        try {
            var settingsP = loadSiteSettings();
            var response = await fetch(siteRoot() + 'data.json?v=' + cacheBucket());
            if (!response.ok) {
                throw new Error('HTTP ' + response.status);
            }
            var data = await response.json();
            applySiteSettings(data, await settingsP);
            applyFreeSignup(data);
            injectContent(data);
            return data;
        } catch (error) {
            console.error('[SLA] Failed to load data.json:', error.message);
            document.documentElement.classList.remove('sla-wait');
            hideDynamicElements();
            return undefined;
        }
    }

    // ========================
    // FREE SIGNUP MODE (data.json -> freeSignup.enabled)
    // ========================

    /** True when data.json switches the site to free registration (no payment). */
    function isFreeSignup(data) {
        return !!(data && data.freeSignup && data.freeSignup.enabled === true);
    }

    /** Sets obj[a][b][c] for the path "a.b.c", creating missing objects on the way. */
    function setNestedValue(obj, path, value) {
        var keys = path.split('.');
        var last = keys.pop();
        var target = keys.reduce(function (current, key) {
            if (!current[key] || typeof current[key] !== 'object') current[key] = {};
            return current[key];
        }, obj);
        target[last] = value;
    }

    /**
     * Free signup mode. When data.json freeSignup.enabled is true:
     * - every registration button points at freeSignup.link instead of registration.link,
     * - each data.json path listed in freeSignup.copy is replaced by its free wording (buttons, promise lines, FAQ),
     * - <html> gets class "sla-free": the inline style in each page's <head> hides [data-paid] blocks
     *   (price, payment, refund) and shows the [data-free] blocks instead.
     * Either way it removes "sla-wait", which kept price text hidden until the mode was known,
     * so visitors never see the paid price flash before the free version.
     */
    function applyFreeSignup(data) {
        var root = document.documentElement;
        var free = isFreeSignup(data);
        if (free) {
            var fs = data.freeSignup;
            var copy = fs.copy || {};
            Object.keys(copy).forEach(function (path) {
                if (path.charAt(0) !== '_') setNestedValue(data, path, copy[path]);
            });
            if (fs.link) setNestedValue(data, 'registration.link', fs.link);
            root.classList.add('sla-free');
        } else {
            root.classList.remove('sla-free');
        }
        root.classList.remove('sla-wait');
        return free;
    }

    /** In free mode, count clicks on registration buttons as a GA4 "sign_up" event (mark it as a key event / import it to Google Ads). */
    function initFreeSignupTracking(data) {
        if (!isFreeSignup(data)) return;
        if (isLeadFormActive(data)) return; // the popup sends sign_up itself, after the form is filled
        document.addEventListener('click', function (e) {
            var a = e.target.closest && e.target.closest('a.cta-button, a[data-bind-href="registration.link"]');
            if (a && typeof window.gtag === 'function') window.gtag('event', 'sign_up', { method: 'free_signup' });
        });
    }

    // ========================
    // PAID MODE: SUPERPROFILE CHECKOUT (2026-12-06)
    // ========================
    // Register button -> SuperProfile checkout (registration.link) -> pays -> SuperProfile redirects to
    // thank-you.html?via=superprofile. SuperProfile fires its own Meta Pixel events on the checkout (Page Views,
    // Initiate Payment, Payment Complete). Our site adds: GA4 begin_checkout + Meta custom "RegisterClick" on the
    // button, and on the thank-you page the Google Ads conversion + Meta "Lead" (value = price) ONLY when the visit
    // really came from the checkout, because SuperProfile's redirect carries no payment proof.

    var CHECKOUT_WINDOW_MS = 3 * 60 * 60 * 1000; // a Register click counts for 3 hours (UPI apps can take a while)

    /**
     * True when this thank-you visit plausibly follows a payment: the SuperProfile redirect parameter
     * (?via=superprofile), a referrer from superprofile.bio / cosmofeed.com, or a Register click in this
     * browser within the last 3 hours. Opening thank-you.html directly gives false.
     */
    function cameFromCheckout(search, referrer, now) {
        var q = String(search === undefined ? window.location.search : search);
        var ref = String(referrer === undefined ? document.referrer : referrer);
        if (/[?&]via=superprofile(&|$)/.test(q)) return true;
        if (/(^|\/\/|\.)(superprofile\.bio|cosmofeed\.com)(\/|:|$)/i.test(ref)) return true;
        var at = 0;
        try { at = Number(localStorage.getItem('sla_checkout_at')) || 0; } catch (e) { /* storage blocked */ }
        var t = now === undefined ? Date.now() : now;
        return at > 0 && t - at >= 0 && t - at < CHECKOUT_WINDOW_MS;
    }

    /** The visitor is going to the checkout: remember it (thank-you gate) + GA4 begin_checkout + Meta "RegisterClick". */
    function trackCheckoutStart(data, intl) {
        var value = Number(intl ? intl.price : (data && data.registration && data.registration.price)) || 0;
        var currency = intl ? 'USD' : 'INR';
        try { localStorage.setItem('sla_checkout_at', String(Date.now())); } catch (err) { /* storage blocked */ }
        if (typeof window.gtag === 'function') window.gtag('event', 'begin_checkout', { currency: currency, value: value });
        if (typeof window.fbq === 'function') {
            window.fbq('trackCustom', 'RegisterClick', { currency: currency, value: value });
            window.fbq('track', 'InitiateCheckout', { content_name: 'Super Learner Academy 3-day workshop', currency: currency, value: value }); // 2026-12-14: standard event; Purchase only after payment
        }
    }

    /**
     * Paid mode: a click on any registration button = trackCheckoutStart. When the paid lead form is on
     * (paidLeadForm), the click only opens the form, so this runs on form submit instead (initPaidLeadForm).
     */
    function initPaidCheckoutTracking(data) {
        if (isFreeSignup(data)) return false;
        var viaForm = isPaidLeadFormActive(data) || isRazorpayActive(data);
        document.addEventListener('click', function (e) {
            var a = e.target.closest && e.target.closest('a.cta-button, a[data-bind-href="registration.link"]');
            if (!a || viaForm) return;
            trackCheckoutStart(data);
        });
        return true;
    }

    // ========================
    // FREE REGISTRATION POPUP (data.json -> leadForm, 2026-11-28)
    // ========================

    /**
     * True when Book/Register buttons should open the registration popup (lead-form.js) instead of going straight
     * to the thank-you page: free mode + leadForm.enabled + an endpoint (the Google Sheet web app).
     * ?leadform=1 previews it without an endpoint (nothing is saved); ?leadform=0 turns it off for a test.
     */
    function isLeadFormActive(data, search) {
        if (!isFreeSignup(data)) return false;
        var lf = data.leadForm;
        if (!lf || lf.enabled !== true) return false;
        var q = String(search === undefined ? window.location.search : search);
        if (/[?&]leadform=0(&|$)/.test(q)) return false;
        return !!lf.endpoint || /[?&]leadform=1(&|$)/.test(q);
    }

    // ========================
    // PAID MODE: LEAD FORM BEFORE CHECKOUT (data.json -> paidLeadForm, 2026-12-09)
    // ========================
    // Separate from free mode (freeSignup + leadForm, untouched): only when freeSignup.enabled is false.
    // Register button -> the same popup (lead-form.js, paid wording) -> row saved to the same Google Sheet, tagged
    // "[paid99-form ₹99]" in its Page column -> SuperProfile checkout (registration.link) opens in a NEW tab.

    /** True when paid-mode Register buttons should open the lead form first. ?leadform=1 previews, ?leadform=0 = off. */
    function isPaidLeadFormActive(data, search) {
        if (!data || isFreeSignup(data)) return false;
        var p = data.paidLeadForm;
        if (!p || p.enabled !== true) return false;
        var q = String(search === undefined ? window.location.search : search);
        if (/[?&]leadform=0(&|$)/.test(q)) return false;
        var endpoint = p.endpoint || (data.leadForm && data.leadForm.endpoint) || '';
        return !!endpoint || /[?&]leadform=1(&|$)/.test(q);
    }

    /**
     * RAZORPAY (2026-12-12): paid mode + razorpay.enabled (site-settings paymentGateway "razorpay") + a valid endpoint.
     * ?razorpay=1 tries it before flipping the setting; ?razorpay=0 = off. /api/razorpay only counts on localhost.
     * Mirrors razorpay.js isActive() (tests check both agree).
     */
    function isRazorpayActive(data, search, host) {
        if (!data || isFreeSignup(data)) return false;
        var r = data.razorpay || {};
        var ep = String(r.endpoint || '').trim();
        var h = host === undefined ? window.location.hostname : host;
        if (!RAZORPAY_ENDPOINT.test(ep)) return false;
        if (ep.charAt(0) === '/' && !/^(localhost|127\.0\.0\.1|\[::1\])$/.test(String(h))) return false;
        var q = String(search === undefined ? window.location.search : search);
        if (/[?&]razorpay=0(&|$)/.test(q)) return false;
        return r.enabled === true || /[?&]razorpay=1(&|$)/.test(q);
    }

    var RAZORPAY_VERSION = '1.2.0';
    var razorpayLoading = null;

    /** Loads razorpay.js once (it loads Razorpay's checkout.js itself). */
    function loadRazorpay() {
        if (window.SLARazorpay) return Promise.resolve(window.SLARazorpay);
        if (razorpayLoading) return razorpayLoading;
        razorpayLoading = new Promise(function (resolve, reject) {
            var js = document.createElement('script');
            js.src = siteRoot() + 'razorpay.js?v=' + RAZORPAY_VERSION;
            js.async = true;
            js.onload = function () { if (window.SLARazorpay) resolve(window.SLARazorpay); else reject(new Error('razorpay missing')); };
            js.onerror = function () { razorpayLoading = null; reject(new Error('razorpay failed to load')); };
            document.head.appendChild(js);
        });
        return razorpayLoading;
    }

    /**
     * Paid mode: Register buttons open the popup; on submit the checkout opens in a new tab (SuperProfile) or, with
     * Razorpay on, the Razorpay modal opens on the page. No popup = straight to checkout.
     */
    function initPaidLeadForm(data) {
        var rzp = isRazorpayActive(data);
        if (!isPaidLeadFormActive(data) && !rzp) return false;
        var rzOpts = rzp ? { endpoint: String(data.razorpay.endpoint).trim(), load: loadRazorpay } : null;
        document.addEventListener('click', function (e) {
            if (e.defaultPrevented || e.button > 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
            var a = e.target.closest && e.target.closest('a.cta-button, a[data-bind-href="registration.link"]');
            if (!a || !a.href) return;
            e.preventDefault();
            var href = a.href;
            loadLeadForm()
                .then(function (lf) { lf.open(href, { mode: 'paid', razorpay: rzOpts, onCheckout: function () { trackCheckoutStart(data); } }); })
                .catch(function () { trackCheckoutStart(data); window.location.href = href; });
        });
        var warm = function () {
            loadLeadForm().catch(function () { /* the click handler falls back */ });
            if (rzp) loadRazorpay().then(function (r) { return r.loadCheckout(); }).catch(function () { /* loaded again on submit */ });
        };
        if ('requestIdleCallback' in window) window.requestIdleCallback(warm, { timeout: 3000 });
        else setTimeout(warm, 1500);
        return true;
    }

    // ========================
    // OUTSIDE INDIA BUTTON (2026-12-26, site-settings.json intlEnabled / intlPrice / intlPaymentLink)
    // ========================
    // "Lots of international visitors land on our page": next to every big ₹ Book button (paid mode only) a second
    // button "Outside India? Join for $20 (USD)" is added. Both are always visible; for a visitor whose browser
    // timezone is outside India the $ button gets the filled style. Click -> the same paid popup in Outside-India mode
    // (country-code WhatsApp number, $ price) -> Razorpay in USD (region "intl"), or intlPaymentLink in a new tab when set.
    // Free mode, or no way to take the payment (no Razorpay and no link), = no button.

    var INTL_TEXT = {
        en: { btn: 'Outside India? Join for {price} (USD)', note: 'International cards · charged in US dollars' },
        hinglish: { btn: 'India ke bahar ho? {price} (USD) mein join karo', note: 'International card se · US dollar mein payment' },
        hi: { btn: 'भारत से बाहर हैं? {price} (USD) में जुड़ें', note: 'इंटरनेशनल कार्ड से · US डॉलर में भुगतान' }
    };

    /** { price, currency, code, link } when the Outside-India button should show, else null. */
    function intlOffer(data, search, host) {
        if (!data || isFreeSignup(data)) return null;
        var i = data.intl || {};
        var price = String(i.price || '').trim();
        if (i.enabled !== true || !/^[0-9]{1,3}$/.test(price) || +price < 1) return null;
        var link = /^https:\/\/\S+$/.test(String(i.link || '').trim()) ? String(i.link).trim() : '';
        if (!link && !isRazorpayActive(data, search, host)) return null; // nothing could take the payment
        return { price: price, currency: i.currency || '$', code: 'USD', link: link, blockedDial: blockedDial(data) };
    }

    /** Which big buttons get a twin: not the small header button, not the sticky phone bar, not inside nav. */
    function intlAnchorTargets() {
        return Array.prototype.filter.call(document.querySelectorAll('a.cta-button, a[data-bind-href="registration.link"]'), function (a) {
            return !a.classList.contains('b-header-cta') && !a.classList.contains('sticky-cta-button') &&
                !(a.closest && a.closest('header, nav, .sticky-cta, .site-nav, .slaf'));
        });
    }

    /** Same shape as its ₹ button: full width under a full-width button, otherwise lined up with it (text-align). */
    function fitIntl(wrap) {
        var a = wrap && wrap.slaFor;
        if (!a || !a.offsetWidth || !wrap.offsetWidth) return;
        wrap.classList.toggle('is-block', a.offsetWidth >= wrap.offsetWidth * 0.9);
    }

    function addIntlStyle() {
        if (document.getElementById('sla-intl-style')) return;
        var s = document.createElement('style');
        s.id = 'sla-intl-style';
        s.textContent =
            '.sla-intl{display:block;margin:12px 0 0;text-align:inherit}' +
            '.sla-intl-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:46px;padding:10px 20px;' +
            'border-radius:999px;border:2px solid #141A3A;background:#fff;color:#141A3A;font-weight:700;font-size:15px;' +
            'line-height:1.25;text-decoration:none;cursor:pointer;max-width:100%;box-shadow:0 3px 0 #141A3A}' +
            '.sla-intl-btn:hover,.sla-intl-btn:focus-visible{background:#E4E8FF;color:#141A3A}' +
            '.sla-intl.is-abroad .sla-intl-btn{background:#2ED3A0}' +
            '.sla-intl.is-block .sla-intl-btn{display:flex;width:100%;box-sizing:border-box}' +
            '.sla-intl-note{margin:5px 0 0;font-size:12px;opacity:.8}';
        document.head.appendChild(s);
    }

    /**
     * Adds the Outside-India button under each big Book button. Returns the number of buttons added.
     * @param {object} [opts] - { tz, search, host } for tests
     */
    function initIntlButtons(data, opts) {
        opts = opts || {};
        var offer = intlOffer(data, opts.search, opts.host);
        if (!offer || document.querySelector('.sla-intl')) return 0;
        var lang = String(document.documentElement.getAttribute('lang') || '').toLowerCase();
        var txt = lang === 'hi' ? INTL_TEXT.hi : (lang.indexOf('hi') === 0 ? INTL_TEXT.hinglish : INTL_TEXT.en);
        var tz = opts.tz;
        if (tz === undefined) { try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone; } catch (e) { tz = ''; } }
        var abroad = isOutsideIndia(tz) || /[?&]abroad=1\b/.test(opts.search !== undefined ? opts.search : location.search);
        var priceText = offer.currency + offer.price;
        var count = 0;
        intlAnchorTargets().forEach(function (a) {
            var wrap = document.createElement('div');
            wrap.className = 'sla-intl' + (abroad ? ' is-abroad' : '');
            var b = document.createElement('a');
            b.className = 'sla-intl-btn';
            b.href = offer.link || '#outside-india';
            b.setAttribute('data-intl', '');
            b.textContent = '🌍 ' + txt.btn.replace('{price}', priceText);
            var note = document.createElement('p');
            note.className = 'sla-intl-note';
            note.textContent = txt.note;
            wrap.appendChild(b);
            wrap.appendChild(note);
            // A button inside a short line (e.g. <p class="b-who-cta">) gets its twin after that line.
            // A button alone in a short line (<p class="b-who-cta">) or in a row of buttons (.b-ctas, flex) gets its
            // twin after that line/row, so the ₹ and WhatsApp buttons stay side by side.
            var par = a.parentElement;
            var disp = '';
            try { disp = par ? window.getComputedStyle(par).display : ''; } catch (e) { disp = ''; }
            var anchor = par && ((par.children.length === 1 && /^(P|SPAN)$/.test(par.tagName)) || (/flex|grid/.test(disp) && !par.matches('section, main, body, header, nav, footer'))) ? par : a;
            anchor.parentNode.insertBefore(wrap, anchor.nextSibling);
            wrap.slaFor = a;
            fitIntl(wrap);
            count++;
        });
        if (!count) return 0;
        addIntlStyle();
        // Widths change once fonts/CSS finish loading and when a hidden button is shown (country check): measure again.
        var refit = function () { Array.prototype.forEach.call(document.querySelectorAll('.sla-intl'), fitIntl); };
        if (document.readyState !== 'complete') window.addEventListener('load', refit);
        var rt = null;
        window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(refit, 150); });
        var rzOpts = !offer.link && isRazorpayActive(data, opts.search, opts.host) ? { endpoint: String(data.razorpay.endpoint).trim(), load: loadRazorpay } : null;
        document.addEventListener('click', function (e) {
            if (e.defaultPrevented || e.button > 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
            var b = e.target.closest && e.target.closest('a[data-intl]');
            if (!b) return;
            e.preventDefault();
            var href = offer.link || 'thank-you.html';
            if (typeof window.gtag === 'function') window.gtag('event', 'intl_button_click', { value: Number(offer.price), currency: 'USD' });
            loadLeadForm()
                .then(function (lf) { lf.open(href, { mode: 'paid', razorpay: rzOpts, intl: offer, onCheckout: function () { trackCheckoutStart(data, offer); } }); })
                .catch(function () { if (offer.link) { trackCheckoutStart(data, offer); window.location.href = offer.link; } });
        });
        return count;
    }

    // ========================
    // COUNTRY CHECK (2026-12-27, user: "location wise: except India, block Pakistan; if any user comes, give the USD button")
    // ========================
    // Decides one of 4 states and puts it on <html> as a class; CSS does the rest, so a late answer just swaps the class:
    //   sla-geo-india   -> only the ₹ buttons (the $ buttons are hidden)
    //   sla-geo-abroad  -> the $ buttons (green) and the ₹ buttons (Indians abroad can still pay in ₹ by UPI)
    //   sla-geo-both    -> both, plain style (signals disagree, e.g. Indian time zone + foreign internet address, or unknown)
    //   sla-geo-blocked -> a country in geo.blocked (site-settings.json blockedCountries, default PK): every Book / Pay
    //                      button hidden, a polite "not available in your region" line instead, clicks stopped.
    // Signals: the device time zone (instant, no network; Asia/Karachi = PK) and, ONLY when the time zone is not India,
    // the internet address's country from api.country.is (free, no key, CORS; 2.5 s limit; cached per tab). Indian
    // visitors never contact that service. Preview: ?country=PK / ?country=US / ?country=IN, or ?abroad=1.
    // Server-side too: the $ form and the Razorpay Apps Script refuse +92 numbers while PK is blocked.

    var GEO_TZ = { 'Asia/Kolkata': 'IN', 'Asia/Calcutta': 'IN', 'Asia/Karachi': 'PK' };
    var GEO_DIAL = { PK: '92' }; // blocked country -> WhatsApp country code refused in the $ form / Apps Script
    var GEO_TEXT = {
        en: 'Sorry, registration for this workshop is not available in your region.',
        hinglish: 'Sorry, aapke region mein is workshop ka registration available nahi hai.',
        hi: 'क्षमा करें, आपके क्षेत्र में इस वर्कशॉप का रजिस्ट्रेशन उपलब्ध नहीं है।'
    };
    var GEO_STATES = ['india', 'abroad', 'both', 'blocked'];

    /** ['PK'] from data.geo.blocked (array or "PK, XX"). */
    function blockedCountries(data) {
        var b = data && data.geo ? data.geo.blocked : null;
        if (typeof b === 'string') b = b.split(',');
        if (!Array.isArray(b)) return [];
        return b.map(function (c) { return String(c || '').trim().toUpperCase(); }).filter(function (c) { return /^[A-Z]{2}$/.test(c); });
    }

    /** ['92'] = country codes the $ form refuses. */
    function blockedDial(data) {
        return blockedCountries(data).map(function (c) { return GEO_DIAL[c]; }).filter(Boolean);
    }

    /**
     * ipCountry: 'IN' / 'US' / '' (unknown); tz: IANA time zone or ''; blocked: ['PK'].
     * Returns 'india' | 'abroad' | 'both' | 'blocked'.
     */
    function geoDecide(ipCountry, tz, blocked) {
        var ip = /^[A-Z]{2}$/.test(String(ipCountry || '')) ? String(ipCountry) : '';
        var tzC = tz ? (GEO_TZ[tz] || 'XX') : '';
        blocked = blocked || [];
        if ((ip && blocked.indexOf(ip) !== -1) || (tzC && tzC !== 'XX' && blocked.indexOf(tzC) !== -1)) return 'blocked';
        if (ip) {
            if (ip === 'IN') return !tzC || tzC === 'IN' ? 'india' : 'both';
            return tzC === 'IN' ? 'both' : 'abroad';
        }
        if (tzC === 'IN') return 'india';
        return tzC ? 'abroad' : 'both';
    }

    /** Country of the visitor's internet address ('' when unknown), from api.country.is; cached for the tab. */
    function fetchCountry(timeoutMs) {
        try { var c = sessionStorage.getItem('sla_country'); if (c !== null) return Promise.resolve(c); } catch (e) { /* storage off */ }
        if (typeof fetch !== 'function') return Promise.resolve('');
        var ctrl = typeof AbortController === 'function' ? new AbortController() : null;
        var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, timeoutMs || 2500);
        return fetch('https://api.country.is/', { cache: 'no-store', credentials: 'omit', signal: ctrl ? ctrl.signal : undefined })
            .then(function (r) { return r.ok ? r.json() : {}; })
            .then(function (j) {
                var cc = j && /^[A-Za-z]{2}$/.test(String(j.country || '')) ? String(j.country).toUpperCase() : '';
                try { sessionStorage.setItem('sla_country', cc); } catch (e) { /* storage off */ }
                return cc;
            })
            .catch(function () { return ''; })
            .then(function (cc) { clearTimeout(timer); return cc; });
    }

    function addGeoStyle() {
        if (document.getElementById('sla-geo-style')) return;
        var s = document.createElement('style');
        s.id = 'sla-geo-style';
        s.textContent =
            'html.sla-geo-india .sla-intl{display:none!important}' +
            'html.sla-geo-blocked a.cta-button,html.sla-geo-blocked a[data-bind-href="registration.link"],' +
            'html.sla-geo-blocked .sla-intl,html.sla-geo-blocked .sticky-cta,html.sla-geo-blocked [data-geo-hide]{display:none!important}' +
            '.sla-geo-note{display:none}' +
            'html.sla-geo-blocked .sla-geo-note{display:block;margin:12px 0 0;padding:10px 14px;border-radius:12px;' +
            'background:#FFF1F1;border:1.5px solid #E5484D;color:#7A1C1F;font-weight:600;font-size:15px;line-height:1.4}';
        document.head.appendChild(s);
    }

    function setGeoState(state) {
        var html = document.documentElement;
        GEO_STATES.forEach(function (g) { html.classList.remove('sla-geo-' + g); });
        html.classList.add('sla-geo-' + state);
        // The $ button is green only for a visitor we believe is outside India.
        Array.prototype.forEach.call(document.querySelectorAll('.sla-intl'), function (w) { w.classList.toggle('is-abroad', state === 'abroad'); fitIntl(w); });
        if (state === 'blocked' && !setGeoState.told) {
            setGeoState.told = true;
            if (typeof window.gtag === 'function') window.gtag('event', 'geo_blocked', {});
        }
        return state;
    }

    /**
     * Runs the country check. Returns a Promise of the final state.
     * @param {object} [opts] - { tz, search, fetchCountry } for tests
     */
    function initGeo(data, opts) {
        opts = opts || {};
        var blocked = blockedCountries(data);
        var search = opts.search !== undefined ? opts.search : location.search;
        var tz = opts.tz;
        if (tz === undefined) { try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) { tz = ''; } }
        addGeoStyle();
        // The "not available" line sits after each big Book button (shown only in the blocked state).
        if (blocked.length && !document.querySelector('.sla-geo-note')) {
            var lang = String(document.documentElement.getAttribute('lang') || '').toLowerCase();
            var msg = lang === 'hi' ? GEO_TEXT.hi : (lang.indexOf('hi') === 0 ? GEO_TEXT.hinglish : GEO_TEXT.en);
            intlAnchorTargets().forEach(function (a) {
                var p = document.createElement('p');
                p.className = 'sla-geo-note';
                p.setAttribute('role', 'status');
                p.textContent = msg;
                a.parentNode.insertBefore(p, a.nextSibling);
            });
            // Any Book / Pay link still reachable (keyboard, an old cached page) does nothing in the blocked state.
            document.addEventListener('click', function (e) {
                if (!document.documentElement.classList.contains('sla-geo-blocked')) return;
                var b = e.target.closest && e.target.closest('a.cta-button, a[data-bind-href="registration.link"], a[data-intl], [data-geo-hide]');
                if (!b) return;
                e.preventDefault();
                e.stopImmediatePropagation();
            }, true);
        }
        var force = (/[?&]country=([A-Za-z]{2})\b/.exec(search) || [])[1];
        if (force) return Promise.resolve(setGeoState(geoDecide(force.toUpperCase(), '', blocked)));
        if (/[?&]abroad=1\b/.test(search)) return Promise.resolve(setGeoState('abroad'));
        var first = setGeoState(geoDecide('', tz, blocked));
        if (first === 'india' || first === 'blocked') return Promise.resolve(first); // Indian time zone: no outside call
        return (opts.fetchCountry || fetchCountry)(2500).then(function (cc) { return setGeoState(geoDecide(cc, tz, blocked)); });
    }

    var LEAD_FORM_VERSION = '1.8.0';
    var leadFormLoading = null;

    /** Loads lead-form.css + lead-form.js once (only pages that need the popup download it). */
    function loadLeadForm() {
        if (window.SLALeadForm) return Promise.resolve(window.SLALeadForm);
        if (leadFormLoading) return leadFormLoading;
        leadFormLoading = new Promise(function (resolve, reject) {
            var root = siteRoot();
            var css = document.createElement('link');
            css.rel = 'stylesheet';
            css.href = root + 'lead-form.css?v=' + LEAD_FORM_VERSION;
            document.head.appendChild(css);
            var js = document.createElement('script');
            js.src = root + 'lead-form.js?v=' + LEAD_FORM_VERSION;
            js.async = true;
            js.onload = function () { if (window.SLALeadForm) resolve(window.SLALeadForm); else reject(new Error('lead form missing')); };
            js.onerror = function () { leadFormLoading = null; reject(new Error('lead form failed to load')); };
            document.head.appendChild(js);
        });
        return leadFormLoading;
    }

    /** Book buttons open the popup. If the popup can't load, the button works as before (straight to its link). */
    function initLeadForm(data) {
        if (!isLeadFormActive(data)) return false;
        document.addEventListener('click', function (e) {
            if (e.defaultPrevented || e.button > 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
            var a = e.target.closest && e.target.closest('a.cta-button, a[data-bind-href="registration.link"]');
            if (!a || !a.href) return;
            e.preventDefault();
            var href = a.href;
            loadLeadForm().then(function (lf) { lf.open(href); }).catch(function () { window.location.href = href; });
        });
        var warm = function () { loadLeadForm().catch(function () { /* the click handler falls back */ }); };
        if ('requestIdleCallback' in window) window.requestIdleCallback(warm, { timeout: 3000 });
        else setTimeout(warm, 1500);
        return true;
    }

    // ========================
    // DOM INJECTION
    // ========================

    /**
     * Injects dynamic content from data into DOM placeholders.
     * - Elements with [data-bind] get their textContent set.
     * - Elements with [data-bind-href] get their href set.
     * - CTA links with empty/invalid hrefs get click prevention.
     */
    function injectContent(data) {
        // Inject text content
        var textElements = document.querySelectorAll('[data-bind]');
        textElements.forEach(function (element) {
            var path = element.getAttribute('data-bind');
            var value = getNestedValue(data, path);
            if (value !== undefined) {
                element.textContent = fillTemplate(value, data, false);
            }
        });

        // Inject HTML content (for copy that needs <strong> etc., e.g. FAQ answers)
        var htmlElements = document.querySelectorAll('[data-bind-html]');
        htmlElements.forEach(function (element) {
            var path = element.getAttribute('data-bind-html');
            var value = getNestedValue(data, path);
            if (value !== undefined) {
                element.innerHTML = fillTemplate(value, data, true);
            }
        });

        // Inject href attributes
        var hrefElements = document.querySelectorAll('[data-bind-href]');
        hrefElements.forEach(function (element) {
            var path = element.getAttribute('data-bind-href');
            var value = getNestedValue(data, path);
            if (value !== undefined) {
                element.href = value;
            }
        });

        syncOfferPrice(data);

        // CTA link handling (Requirement 4.5):
        // If href is empty or not a valid URL, prevent navigation on click
        handleInvalidCTALinks();
    }

    /**
     * Checks all CTA buttons with data-bind-href.
     * If the resolved href is empty or not a valid URL, prevents navigation.
     */
    function handleInvalidCTALinks() {
        var ctaLinks = document.querySelectorAll('[data-bind-href]');
        ctaLinks.forEach(function (element) {
            var href = element.href || '';
            if (!isValidURL(href)) {
                element.addEventListener('click', function (e) {
                    e.preventDefault();
                });
            }
        });
    }

    /**
     * Checks if a string is a valid URL.
     */
    function isValidURL(str) {
        if (!str || str === '#' || str.trim() === '') {
            return false;
        }
        try {
            var url = new URL(str);
            return url.protocol === 'http:' || url.protocol === 'https:';
        } catch (e) {
            return false;
        }
    }

    // ========================
    // FALLBACK: Hide dynamic-only elements
    // ========================

    /**
     * Hides all elements marked with [data-dynamic-only] attribute.
     * These are elements that only make sense with dynamic data loaded.
     */
    function hideDynamicElements() {
        var dynamicElements = document.querySelectorAll('[data-dynamic-only]');
        dynamicElements.forEach(function (element) {
            element.style.display = 'none';
        });
    }

    // ========================
    // COUNTDOWN TIMER
    // ========================

    var countdownIntervalId = null;
    var countdownEndDate = null;
    var countdownData = null;

    /**
     * Calculates time remaining between now and the end date.
     * Returns { days, hours, minutes, seconds } or null if expired.
     */
    function calculateTimeRemaining(endDate) {
        var now = new Date().getTime();
        var end = new Date(endDate).getTime();

        // Check for invalid date
        if (isNaN(end)) {
            return null;
        }

        var diff = end - now;

        if (diff <= 0) {
            return null;
        }

        return {
            days: Math.floor(diff / 86400000),
            hours: Math.floor((diff % 86400000) / 3600000),
            minutes: Math.floor((diff % 3600000) / 60000),
            seconds: Math.floor((diff % 60000) / 1000)
        };
    }

    /**
     * Updates the countdown display DOM elements.
     * Pads numbers with leading zeros (2 digits minimum).
     * Shows expired message if time has run out.
     */
    function updateCountdownDisplay() {
        var remaining = calculateTimeRemaining(countdownEndDate);

        // Next batch (Pages CMS batch or the weekly slot): when the active batch switches off or this week's
        // slot passes, move on to the next one.
        var next = nextBatchStart(countdownData);
        if (next && next !== countdownEndDate) { // moves on at the switch time (6 PM on the start day), not only at the start
            countdownEndDate = next;
            remaining = calculateTimeRemaining(countdownEndDate);
        }

        if (remaining === null) {
            showExpiredMessage();
            return;
        }

        var daysEl = document.getElementById('countdown-days');
        var hoursEl = document.getElementById('countdown-hours');
        var minutesEl = document.getElementById('countdown-minutes');
        var secondsEl = document.getElementById('countdown-seconds');

        // Simple design top bar: "New batch / starting today in" on the start day until the switch, else "Next batch / starting in".
        var label = document.querySelector('.s-count > p:first-child');
        if (label && nextBatchStart(countdownData)) {
            var ct = HERO_CD_TEXT[pageLang()];
            var lt = batchStartsToday(countdownData) ? ct.today : ct.title;
            var w = lt.split(' '); // "New batch" <br> "starting today in"
            label.innerHTML = '';
            label.appendChild(document.createTextNode(w.slice(0, 2).join(' ')));
            label.appendChild(document.createElement('br'));
            label.appendChild(document.createTextNode(w.slice(2).join(' ')));
        }

        if (daysEl) daysEl.textContent = String(remaining.days).padStart(2, '0');
        if (hoursEl) hoursEl.textContent = String(remaining.hours).padStart(2, '0');
        if (minutesEl) minutesEl.textContent = String(remaining.minutes).padStart(2, '0');
        if (secondsEl) secondsEl.textContent = String(remaining.seconds).padStart(2, '0');
    }

    /**
     * Shows the expired message and hides the countdown timer boxes.
     * Clears the interval to stop further updates.
     */
    function showExpiredMessage() {
        if (countdownIntervalId !== null) {
            clearInterval(countdownIntervalId);
            countdownIntervalId = null;
        }

        var timerEl = document.getElementById('countdown-timer');
        var expiredEl = document.getElementById('countdown-expired');

        if (timerEl) {
            timerEl.style.display = 'none';
        }

        if (expiredEl) {
            expiredEl.style.display = 'block';
            if (countdownData && countdownData.countdown && countdownData.countdown.expiredMessage) {
                expiredEl.textContent = countdownData.countdown.expiredMessage;
            } else {
                expiredEl.textContent = 'Registration Closed!';
            }
        }
    }

    /**
     * Initializes the countdown timer.
     * - Reads endDate and timezone from data.countdown
     * - Syncs with localStorage (Data_Store takes precedence if different)
     * - Starts the 1-second interval to update the display
     * - Handles edge cases: past dates, invalid dates, corrupted localStorage
     */
    /**
     * Returns the next occurrence (strictly after `now`) of a weekly IST slot
     * as an ISO string with a +05:30 offset, e.g. "2026-11-21T19:00:00+05:30".
     * @param {number} day - 0 = Sunday ... 6 = Saturday (IST)
     * @param {string} time - "HH:MM" in IST
     * @param {number} [now] - epoch ms, defaults to Date.now()
     */
    function getNextWeeklyOccurrence(day, time, now) {
        var IST_OFFSET_MS = 330 * 60000;
        var parts = String(time || '00:00').split(':');
        var hh = parseInt(parts[0], 10) || 0;
        var mm = parseInt(parts[1], 10) || 0;
        var nowMs = typeof now === 'number' ? now : Date.now();

        // Shift into IST "wall clock" and read it with UTC getters.
        var ist = new Date(nowMs + IST_OFFSET_MS);
        var target = Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate(), hh, mm, 0);
        target += ((day - ist.getUTCDay() + 7) % 7) * 86400000;
        if (target - IST_OFFSET_MS <= nowMs) target += 7 * 86400000;

        var t = new Date(target);
        function pad(n) { return String(n).padStart(2, '0'); }
        return t.getUTCFullYear() + '-' + pad(t.getUTCMonth() + 1) + '-' + pad(t.getUTCDate()) +
            'T' + pad(t.getUTCHours()) + ':' + pad(t.getUTCMinutes()) + ':00+05:30';
    }

    var BATCH_TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
    // 2026-12-19 (coach): on the start day the site says "New batch starting today" until 6 PM IST, then it moves on
    // to the next batch (countdowns, date line, thank-you WhatsApp link). Used for batch rows and the weekly slot.
    var DEFAULT_SWITCH = '18:00';
    function hhmm(t) { var p = String(t).split(':'); return (parseInt(p[0], 10) || 0) * 60 + (parseInt(p[1], 10) || 0); }

    /**
     * Pages CMS "batches" (2026-12-13): [{ name, startDate 'YYYY-MM-DD', startTime 'HH:MM', switchAt 'HH:MM', whatsappGroupLink }].
     * A row turns on only when the batch before it (the weekly slot or an earlier row) has switched (2026-12-27).
     * Only ONE batch is on at a time: the earliest one whose switch moment (switchAt on its start day, IST; default
     * 18:00 since 2026-12-19, never later than the start) is still ahead. At that moment it turns off by itself and the next batch
     * takes over (date line, countdowns, thank-you WhatsApp button). Invalid rows are skipped.
     * @returns {{name: string, start: string, switchMs: number, whatsapp: string}|null} null = no upcoming batch
     */
    function getActiveBatch(data, now) {
        var list = data && data.batches;
        if (!Array.isArray(list)) return null;
        var nowMs = typeof now === 'number' ? now : Date.now();
        var rows = [];
        for (var i = 0; i < list.length; i++) {
            var b = list[i];
            if (!b || typeof b !== 'object') continue;
            var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(b.startDate || '').trim());
            if (!m) continue;
            var real = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
            if (real.getUTCMonth() !== +m[2] - 1 || real.getUTCDate() !== +m[3]) continue; // e.g. 2026-02-31
            var time = String(b.startTime || '').trim();
            if (!BATCH_TIME.test(time)) time = '19:00';
            var sw = String(b.switchAt || '').trim();
            if (!BATCH_TIME.test(sw)) sw = DEFAULT_SWITCH;
            var start = m[0] + 'T' + time + ':00+05:30';
            var wa = String(b.whatsappGroupLink || '').trim();
            rows.push({ name: String(b.name || '').trim(), start: start,
                switchMs: Math.min(Date.parse(m[0] + 'T' + sw + ':00+05:30'), Date.parse(start)),
                whatsapp: /^https:\/\/chat\.whatsapp\.com\/\S+$/.test(wa) ? wa : '',
                days: parseBatchDays(b.days, real.getUTCDay()) });
        }
        // 2026-12-27 (owner): a row takes over only when the batch before it switches (the weekly slot or an earlier row,
        // e.g. today 6 PM), never earlier: until then the weekly default (its date + the main WhatsApp link) stays on.
        var weekly = data.countdown && data.countdown.weekly;
        var hasWeekly = weekly && typeof weekly.day === 'number';
        var best = null;
        for (var r = 0; r < rows.length; r++) {
            var row = rows[r];
            if (!(row.switchMs > nowMs)) continue;
            if (best && row.switchMs >= best.switchMs) continue;
            var prev = -Infinity;
            if (hasWeekly) {
                var lead = weeklyLeadMs(weekly), from = row.switchMs - 7 * 86400000;
                var w = Date.parse(getNextWeeklyOccurrence(weekly.day, weekly.time, from + lead)) - lead; // first weekly switch after `from`
                prev = w >= row.switchMs ? w - 7 * 86400000 : w;
            }
            for (var o = 0; o < rows.length; o++) {
                if (rows[o].switchMs < row.switchMs && rows[o].switchMs > prev) prev = rows[o].switchMs;
            }
            if (prev > nowMs) continue; // the batch before this row has not switched yet
            best = row;
        }
        return best;
    }

    var WEEKDAY_NAMES = {
        en: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
        enShort: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
        hl: ['Ravivaar', 'Somvaar', 'Mangalvaar', 'Budhvaar', 'Guruvaar', 'Shukravaar', 'Shanivaar'],
        hlShort: ['Ravi', 'Som', 'Mangal', 'Budh', 'Guru', 'Shukra', 'Shani'],
        hi: ['रविवार', 'सोमवार', 'मंगलवार', 'बुधवार', 'गुरुवार', 'शुक्रवार', 'शनिवार'],
        hiShort: ['रवि', 'सोम', 'मंगल', 'बुध', 'गुरु', 'शुक्र', 'शनि']
    };

    /**
     * Pages CMS class days (["Sunday", "Monday", "Wednesday"] or "Sun, Mon, Wed") -> day numbers in class order,
     * counted from the start day (a Saturday batch on Sat, Sun & Tue stays in that order). null = empty/invalid.
     */
    function parseBatchDays(value, startDay) {
        var list = Array.isArray(value) ? value : String(value == null ? '' : value).split(/[,&]|\band\b/);
        var seen = {}, out = [];
        for (var i = 0; i < list.length; i++) {
            var key = String(list[i] == null ? '' : list[i]).trim().slice(0, 3).toLowerCase();
            var d = WEEKDAY_NAMES.enShort.map(function (x) { return x.toLowerCase(); }).indexOf(key);
            if (d >= 0 && !seen[d]) { seen[d] = true; out.push(d); }
        }
        if (!out.length) return null;
        return out.sort(function (a, b) { return ((a - startDay + 7) % 7) - ((b - startDay + 7) % 7); });
    }

    /** ["Sunday", "Monday", "Wednesday"] + "&" -> "Sunday, Monday & Wednesday" */
    function joinDays(names, last) {
        return names.length < 2 ? names.join('') : names.slice(0, -1).join(', ') + ' ' + last + ' ' + names[names.length - 1];
    }

    /**
     * Writes the active batch's class days over every day text from data.json, in the same language and length
     * it already has: *.dateRange / *.dateRangeShort (English, Hinglish "Ravivaar…", Hindi "रविवार…"),
     * workshop.dateRangeLong, workshop.schedule, simple.heroEyebrow and countdown.closesText (start day + time).
     * @returns {boolean} true when the days were applied
     */
    function applyBatchDays(data, batch) {
        if (!data || !batch || !batch.days) return false;
        function names(set) { return batch.days.map(function (d) { return WEEKDAY_NAMES[set][d]; }); }
        function daysLike(old) {
            old = String(old);
            if (/[ऀ-ॿ]/.test(old)) return joinDays(names(/वार/.test(old) ? 'hi' : 'hiShort'), 'और');
            if (/vaar|\b(Ravi|Som|Budh|Mangal|Guru|Shukra|Shani)\b/i.test(old)) return joinDays(names(/vaar/i.test(old) ? 'hl' : 'hlShort'), /\baur\b/.test(old) ? 'aur' : '&');
            return joinDays(names(/day\b/i.test(old) ? 'en' : 'enShort'), '&');
        }
        var oldShort = data.workshop && typeof data.workshop.dateRange === 'string' ? data.workshop.dateRange : 'Sun, Mon & Wed';
        Object.keys(data).forEach(function (k) {
            var o = data[k];
            if (!o || typeof o !== 'object' || Array.isArray(o)) return;
            if (typeof o.dateRange === 'string') o.dateRange = daysLike(o.dateRange);
            if (typeof o.dateRangeShort === 'string') o.dateRangeShort = daysLike(o.dateRangeShort);
        });
        var en = names('en'), enShort = joinDays(names('enShort'), '&');
        setNestedValue(data, 'workshop.dateRangeLong', 'on ' + joinDays(en, 'and'));
        if (data.workshop && typeof data.workshop.schedule === 'string') {
            data.workshop.schedule = data.workshop.schedule.replace(/^[^•]*?(\s*•)/, enShort + '$1');
        }
        if (data.simple && typeof data.simple.heroEyebrow === 'string') {
            data.simple.heroEyebrow = data.simple.heroEyebrow.split(oldShort).join(enShort);
        }
        setNestedValue(data, 'countdown.closesText', formatNextBatch(batch.start, 'en').replace(' · ', ' at '));
        return true;
    }

    /** Next batch start (ISO, +05:30): the active Pages CMS batch, else the weekly slot in data.json; null = none. Ignores "batch full". */
    function rawNextBatchStart(data, now) {
        var b = getActiveBatch(data, now);
        if (b) return b.start;
        var weekly = data && data.countdown && data.countdown.weekly;
        if (!weekly || typeof weekly.day !== 'number') return null;
        var nowMs = typeof now === 'number' ? now : Date.now();
        return getNextWeeklyOccurrence(weekly.day, weekly.time, nowMs + weeklyLeadMs(weekly));
    }

    /** Weekly slot: how long before the start it switches to next week (start 19:00, switch 18:00 = 1 hour). */
    function weeklyLeadMs(weekly) {
        var sw = BATCH_TIME.test(String(weekly.switchAt || '')) ? weekly.switchAt : DEFAULT_SWITCH;
        return Math.max(0, hhmm(weekly.time || '00:00') - hhmm(sw)) * 60000;
    }

    /** Moment (ms) when the current next batch switches off and the following one takes over; null = none. Ignores "batch full". */
    function rawBatchSwitchMs(data, now) {
        var b = getActiveBatch(data, now);
        if (b) return b.switchMs;
        var iso = rawNextBatchStart(data, now);
        return iso ? Date.parse(iso) - weeklyLeadMs(data.countdown.weekly) : null;
    }

    /**
     * Pages CMS batchFullDate (2026-12-19): while the batch starting on that date is the next one, it is full: the site
     * acts as if its switch time had passed (countdowns, date line, days, WhatsApp = the following batch).
     * @returns {number|null} the full batch's switch moment (ms), or null when no full batch is next
     */
    function fullBatchSwitchMs(data, now) {
        var d = data && data.batchFull && data.batchFull.date;
        if (!d) return null;
        var nowMs = typeof now === 'number' ? now : Date.now();
        var iso = rawNextBatchStart(data, nowMs);
        return iso && iso.slice(0, 10) === d ? rawBatchSwitchMs(data, nowMs) : null;
    }
    function skipFullNow(data, now) {
        var nowMs = typeof now === 'number' ? now : Date.now();
        var sw = fullBatchSwitchMs(data, nowMs);
        return sw ? Math.max(nowMs, sw + 1) : nowMs;
    }
    /** Next batch start (ISO, +05:30), skipping a full batch; null = none. */
    function nextBatchStart(data, now) { return rawNextBatchStart(data, skipFullNow(data, now)); }
    /** Switch moment (ms) of the batch shown as next (a full batch is skipped); null = none. */
    function batchSwitchMs(data, now) { return rawBatchSwitchMs(data, skipFullNow(data, now)); }

    /** True when the next batch starts TODAY (IST date), i.e. it is the start day and the switch time has not come yet. */
    function batchStartsToday(data, now) {
        var nowMs = typeof now === 'number' ? now : Date.now();
        var iso = nextBatchStart(data, nowMs);
        if (!iso) return false;
        var today = new Date(nowMs + 330 * 60000).toISOString().slice(0, 10);
        return iso.slice(0, 10) === today;
    }

    var TODAY_WORD = { en: 'Today', hi: 'Aaj' };

    /**
     * "Shanivaar, 28 Nov · 7:00 PM IST" (lang 'hi', Hinglish) or "Saturday, 28 Nov · 7:00 PM IST" (lang 'en')
     * from an ISO string with a +05:30 offset (as returned by getNextWeeklyOccurrence).
     * Reads the IST wall-clock parts straight from the string, so the visitor's timezone never shifts the date.
     */
    function formatNextBatch(startIso, lang) {
        var m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(String(startIso || ''));
        if (!m) return '';
        var y = +m[1], mo = +m[2], d = +m[3], h = +m[4], mi = m[5];
        var DAYS = lang === 'en'
            ? ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
            : ['Ravivaar', 'Somvaar', 'Mangalvaar', 'Budhvaar', 'Guruvaar', 'Shukravaar', 'Shanivaar'];
        var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        var wd = new Date(Date.UTC(y, mo - 1, d)).getUTCDay();
        var h12 = h % 12 === 0 ? 12 : h % 12;
        return DAYS[wd] + ', ' + d + ' ' + MONTHS[mo - 1] + ' · ' + h12 + ':' + mi + ' ' + (h < 12 ? 'AM' : 'PM') + ' IST';
    }

    /**
     * Fills every [data-next-batch] element (value 'hi' or 'en') with the next weekly batch start
     * from data.countdown.weekly, and un-hides its [data-next-batch-wrap] container.
     * Static HTML keeps the wrapper hidden, so no wrong date shows without JS.
     * @returns {string|null} the ISO start used, or null when there is no weekly schedule
     */
    function initNextBatch(data, now) {
        var iso = nextBatchStart(data, now);
        if (!iso) return null;
        var els = document.querySelectorAll('[data-next-batch]');
        var today = batchStartsToday(data, typeof now === 'number' ? now : Date.now());
        for (var i = 0; i < els.length; i++) {
            var lang = els[i].getAttribute('data-next-batch');
            var txt = formatNextBatch(iso, lang);
            if (today) txt = txt.replace(/^([^·]+?) · /, (TODAY_WORD[lang] || TODAY_WORD.en) + ' ($1) · ');
            els[i].textContent = txt;
            var wrap = els[i].closest('[data-next-batch-wrap]');
            if (wrap) wrap.hidden = false;
        }
        // The batch (Pages CMS row or weekly slot) switches off at its switch time: show the next one then, without a reload.
        var switchAt = typeof now === 'number' ? null : batchSwitchMs(data);
        if (switchAt) {
            var wait = switchAt - Date.now() + 1000;
            if (wait > 0 && wait < 2147483647) setTimeout(function () { initNextBatch(data); }, wait);
        }
        return iso;
    }

    function initCountdown(data) {
        countdownData = data;

        var endDateFromData = null;

        try {
            var cd = data && data.countdown;
            var nextStart = nextBatchStart(data);
            if (nextStart) {
                // Pages CMS batch or recurring weekly slot: always count down to the next batch start.
                endDateFromData = nextStart;
            } else {
                endDateFromData = cd && cd.endDate ? cd.endDate : null;
            }
        } catch (e) {
            console.error('[SLA] Error reading countdown data:', e.message);
            showExpiredMessage();
            return;
        }

        if (!endDateFromData) {
            console.error('[SLA] No countdown end date provided in data.json');
            showExpiredMessage();
            return;
        }

        // Validate the date string
        var parsedDate = new Date(endDateFromData);
        if (isNaN(parsedDate.getTime())) {
            console.error('[SLA] Invalid countdown end date:', endDateFromData);
            showExpiredMessage();
            return;
        }

        // localStorage sync: Data_Store takes precedence if different
        var localStorageKey = 'sla_countdown_endDate';
        var storedEndDate = null;

        try {
            storedEndDate = localStorage.getItem(localStorageKey);
        } catch (e) {
            // Corrupted localStorage: ignore, use Data_Store value
            console.warn('[SLA] Could not read localStorage:', e.message);
        }

        if (storedEndDate !== endDateFromData) {
            // Data_Store differs from localStorage — prefer Data_Store and update localStorage
            try {
                localStorage.setItem(localStorageKey, endDateFromData);
            } catch (e) {
                console.warn('[SLA] Could not write to localStorage:', e.message);
            }
        }

        // Use the Data_Store end date as active end date
        countdownEndDate = endDateFromData;

        // Check if already expired before starting the interval
        var remaining = calculateTimeRemaining(countdownEndDate);
        if (remaining === null) {
            showExpiredMessage();
            return;
        }

        // Update display immediately
        updateCountdownDisplay();

        // Start the 1-second interval
        countdownIntervalId = setInterval(updateCountdownDisplay, 1000);
    }

    function initFAQ() {
        var questions = document.querySelectorAll('.faq-question');

        questions.forEach(function (question) {
            question.addEventListener('click', function () {
                toggleFAQ(question);
            });

            question.addEventListener('keydown', function (e) {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    toggleFAQ(question);
                }
            });
        });
    }

    /**
     * Toggles a FAQ item open/closed with single-open behavior.
     * If the item is already active, it collapses. Otherwise, collapses all others and expands this one.
     * @param {Element} question - The .faq-question element to toggle.
     */
    function toggleFAQ(question) {
        var parentItem = question.closest('.faq-item');
        if (!parentItem) return;

        var isActive = parentItem.classList.contains('active');

        if (isActive) {
            // Collapse the clicked item
            parentItem.classList.remove('active');
            question.setAttribute('aria-expanded', 'false');
        } else {
            // Collapse all currently active items
            var activeItems = document.querySelectorAll('.faq-item.active');
            activeItems.forEach(function (item) {
                item.classList.remove('active');
                var activeQuestion = item.querySelector('.faq-question');
                if (activeQuestion) {
                    activeQuestion.setAttribute('aria-expanded', 'false');
                }
            });

            // Expand the clicked item
            parentItem.classList.add('active');
            question.setAttribute('aria-expanded', 'true');
        }
    }

    function initStickyCTA() {
        var stickyCTA = document.querySelector('.sticky-cta');
        var scrollToTopBtn = document.getElementById('scroll-to-top');

        if (!stickyCTA && !scrollToTopBtn) return;

        var ticking = false;

        function onScroll() {
            if (!ticking) {
                window.requestAnimationFrame(function () {
                    var visible = getStickyVisibility(window.scrollY);
                    if (stickyCTA) {
                        if (visible) {
                            stickyCTA.classList.add('visible');
                        } else {
                            stickyCTA.classList.remove('visible');
                        }
                    }
                    if (scrollToTopBtn) {
                        if (visible) {
                            scrollToTopBtn.classList.add('visible');
                        } else {
                            scrollToTopBtn.classList.remove('visible');
                        }
                    }
                    ticking = false;
                });
                ticking = true;
            }
        }

        window.addEventListener('scroll', onScroll);

        // Scroll-to-top click handler
        if (scrollToTopBtn) {
            scrollToTopBtn.addEventListener('click', function () {
                window.scrollTo({ top: 0, behavior: 'smooth' });
            });
        }
    }

    /**
     * Pure function: determines sticky CTA / scroll-to-top visibility
     * based on a given scroll position.
     * @param {number} scrollY - the current scroll position
     * @returns {boolean} true if elements should be visible
     */
    function getStickyVisibility(scrollY) {
        return scrollY > 700;
    }

    function initScrollAnimations() {
        var revealElements = document.querySelectorAll('.scroll-reveal');

        // Reduced motion check: skip animations entirely
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            revealElements.forEach(function (el) {
                el.classList.add('visible');
            });
            return;
        }

        // IntersectionObserver setup with 20% threshold
        var observer = new IntersectionObserver(function (entries) {
            entries.forEach(function (entry) {
                if (entry.isIntersecting) {
                    entry.target.classList.add('visible');
                    observer.unobserve(entry.target);
                }
            });
        }, { threshold: 0.2 });

        // Stagger grid items: apply incremental transition delays
        var gridSelectors = ['.challenges-grid', '.included-grid', '.testimonials-grid', '.curriculum-grid'];
        gridSelectors.forEach(function (selector) {
            var grid = document.querySelector(selector);
            if (grid) {
                var items = grid.querySelectorAll('.scroll-reveal');
                items.forEach(function (item, index) {
                    item.style.transitionDelay = (index * 100) + 'ms';
                });
            }
        });

        // Observe all scroll-reveal elements
        revealElements.forEach(function (el) {
            observer.observe(el);
        });
    }

    function initAnalytics(data) {
        if (data.analytics && data.analytics.gtmId) {
            injectGTM(data.analytics.gtmId);
        }
        if (data.analytics && data.analytics.fbPixel) {
            injectFBPixel(data.analytics.fbPixel);
            if (document.body && document.body.getAttribute('data-page') === 'thank-you') { trackFBLead(data); trackFBPurchase(data); }
        }
    }

    /**
     * Meta (Facebook/Instagram) "Lead" event on the thank-you page, so Meta ads can optimise for real sign-ups
     * (2026-11-27). Runs only when data.analytics.fbPixel is set. Once per browser tab, like the Google Ads conversion.
     * Paid mode (2026-12-06): Lead = a paid seat (value = price), sent only when the visit came from the SuperProfile
     * checkout (cameFromCheckout), so the existing Leads campaign keeps optimising for paying buyers. SuperProfile's
     * own Pixel sends the separate Purchase event from the checkout.
     * @returns {boolean} true when the event was sent
     */
    function trackFBLead(data) {
        if (typeof window.fbq !== 'function') return false;
        if (!isFreeSignup(data) && !cameFromCheckout()) return false;
        try { if (sessionStorage.getItem('sla_fb_lead_fired') === 'true') return false; } catch (e) { /* storage blocked: send */ }
        window.fbq('track', 'Lead', { content_name: 'Super Learner Academy 3-day workshop', value: isFreeSignup(data) ? 0 : Number((data.registration && data.registration.price) || 0), currency: 'INR' });
        try { sessionStorage.setItem('sla_fb_lead_fired', 'true'); } catch (e) { /* ignore */ }
        return true;
    }

    /**
     * Meta "Purchase" (2026-12-14): sent ONLY on the thank-you page after a Razorpay payment that our backend verified
     * (razorpay.js saves sessionStorage.sla_payment_id, then opens thank-you.html?paid=1). Never on a button click:
     * a click is not a sale (that is InitiateCheckout, in trackCheckoutStart). value = the site price (Pages CMS),
     * eventID = the payment id so Meta never counts one payment twice; sent once per payment id.
     * @returns {boolean} true when the event was sent
     */
    function trackFBPurchase(data, search) {
        if (typeof window.fbq !== 'function' || isFreeSignup(data)) return false;
        if (!/[?&]paid=1(&|$)/.test(String(search === undefined ? window.location.search : search))) return false;
        var id = paymentIdForConversion();
        if (!id) return false;
        var key = 'sla_fb_purchase_' + id;
        try { if (sessionStorage.getItem(key) === 'true') return false; } catch (e) { /* storage blocked: send */ }
        var pv = paidValue();
        window.fbq('track', 'Purchase', { content_name: 'Super Learner Academy 3-day workshop', value: pv ? pv.value : Number((data.registration && data.registration.price) || 0), currency: pv ? pv.currency : 'INR' }, { eventID: id });
        try { sessionStorage.setItem(key, 'true'); } catch (e) { /* ignore */ }
        return true;
    }

    /**
     * Injects the standard Google Tag Manager snippet into <head>.
     * @param {string} gtmId - The GTM container ID (e.g., "GTM-XXXXXXX")
     */
    function injectGTM(gtmId) {
        (function (w, d, s, l, i) {
            w[l] = w[l] || []; w[l].push({ 'gtm.start': new Date().getTime(), event: 'gtm.js' });
            var f = d.getElementsByTagName(s)[0],
                j = d.createElement(s), dl = l != 'dataLayer' ? '&l=' + l : '';
            j.async = true; j.src = 'https://www.googletagmanager.com/gtm.js?id=' + i + dl;
            f.parentNode.insertBefore(j, f);
        })(window, document, 'script', 'dataLayer', gtmId);
    }

    /**
     * Injects the standard Facebook Pixel snippet into <head>.
     * @param {string} pixelId - The FB Pixel ID
     */
    function injectFBPixel(pixelId) {
        !function (f, b, e, v, n, t, s) {
            if (f.fbq) return; n = f.fbq = function () {
                n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments);
            }; if (!f._fbq) f._fbq = n;
            n.push = n; n.loaded = !0; n.version = '2.0'; n.queue = [];
            t = b.createElement(e); t.async = !0; t.src = v;
            s = b.getElementsByTagName(e)[0]; s.parentNode.insertBefore(t, s);
        }(window, document, 'script', 'https://connect.facebook.net/en_US/fbevents.js');
        fbq('init', pixelId);
        fbq('track', 'PageView');
    }

    // ========================
    // THANK-YOU PAGE: CONFETTI
    // ========================

    /**
     * Generates and animates confetti pieces inside #confetti-container.
     * Creates 100 random div elements with brand colors, animates them falling,
     * then cleans up after 5 seconds.
     */
    function playConfetti() {
        var container = document.getElementById('confetti-container');
        if (!container) return;

        var colors = ['#FF6B00', '#FFC107', '#34A853', '#1E5EFF', '#ff5e3a'];
        var pieces = [];

        for (var i = 0; i < 100; i++) {
            var piece = document.createElement('div');
            piece.className = 'confetti-piece';

            var size = Math.random() * 7 + 8; // 8–15px
            var left = Math.random() * 100; // 0–100%
            var color = colors[Math.floor(Math.random() * colors.length)];
            var delay = Math.random() * 2; // 0–2s
            var duration = Math.random() * 1.5 + 2.5; // 2.5–4s
            var borderRadius = Math.random() > 0.5 ? '50%' : '0';

            piece.style.position = 'absolute';
            piece.style.left = left + '%';
            piece.style.top = '-10px';
            piece.style.background = color;
            piece.style.width = size + 'px';
            piece.style.height = size + 'px';
            piece.style.borderRadius = borderRadius;
            piece.style.animationDelay = delay + 's';
            piece.style.animationDuration = duration + 's';

            container.appendChild(piece);
            pieces.push(piece);
        }

        // Cleanup after 5 seconds
        setTimeout(function () {
            pieces.forEach(function (piece) {
                if (piece.parentNode) {
                    piece.parentNode.removeChild(piece);
                }
            });
        }, 5000);
    }

    // ========================
    // THANK-YOU PAGE: DATE FORMATTING
    // ========================

    /**
     * Formats an ISO datetime string to a human-readable format in Asia/Kolkata timezone.
     * Example output: "21 July 2026, 7:00 PM IST"
     * @param {string} isoString - ISO 8601 datetime string
     * @returns {string} Formatted date string
     */
    function formatWorkshopDate(isoString) {
        var date = new Date(isoString);

        var formatted = new Intl.DateTimeFormat('en-IN', {
            day: 'numeric',
            month: 'long',
            year: 'numeric',
            hour: 'numeric',
            minute: '2-digit',
            hour12: true,
            timeZone: 'Asia/Kolkata'
        }).format(date);

        return formatted + ' IST';
    }

    // ========================
    // THANK-YOU PAGE: INITIALIZATION
    // ========================

    /**
     * Initializes Thank-You page specific functionality:
     * - Formats and injects workshop date
     * - Handles WhatsApp button visibility
     * - Starts auto-redirect progress bar
     * @param {Object} data - The parsed data.json object
     */
    function initThankYouPage(data) {
        var paidView = document.getElementById('thankyou-paid');
        var unpaidView = document.getElementById('thankyou-unpaid');

        // Always show paid view (no gate)
        if (paidView) paidView.style.display = '';
        if (unpaidView) unpaidView.style.display = 'none';

        trackPurchaseConversion(data);

        // Format and inject workshop date
        if (data.workshop && data.workshop.startDate) {
            var formattedDate = formatWorkshopDate(data.workshop.startDate);
            var dateEl = document.getElementById('workshop-date');
            var detailDateEl = document.getElementById('workshop-detail-date');

            if (dateEl) dateEl.textContent = formattedDate;
            if (detailDateEl) detailDateEl.textContent = formattedDate;
        }

        // Handle WhatsApp button visibility and auto-redirect
        var whatsappBtn = document.getElementById('whatsapp-btn');
        var whatsappLink = data.whatsapp && data.whatsapp.link ? data.whatsapp.link : '';

        if (whatsappBtn) {
            if (!whatsappLink || whatsappLink.trim() === '') {
                whatsappBtn.style.display = 'none';
            } else {
                whatsappBtn.style.display = '';
                whatsappBtn.href = whatsappLink;
            }
        }

        // TEMP: auto-redirect disabled for testing — user must click the WhatsApp
        // button themselves. To revert, delete the block below and restore:
        // if (whatsappLink && whatsappLink.trim() !== '') {
        //     startRedirectProgress(whatsappLink);
        // }
        var progressBlock = document.querySelector('.redirect-progress');
        var progressTrack = document.querySelector('.progress-bar-track');
        if (progressBlock) progressBlock.style.display = 'none';
        if (progressTrack) progressTrack.style.display = 'none';
    }

    /**
     * Keeps the structured-data offer price (Course JSON-LD) equal to data.json registration.price,
     * so the price only ever needs changing in data.json.
     */
    function syncOfferPrice(data) {
        var price = isFreeSignup(data) ? '0' : data && data.registration && data.registration.price;
        if (!price) return;
        document.querySelectorAll('script[type="application/ld+json"]').forEach(function (s) {
            try {
                var j = JSON.parse(s.textContent);
                if (j && j.offers && j.offers.price !== undefined && String(j.offers.price) !== String(price)) {
                    j.offers.price = String(price);
                    s.textContent = JSON.stringify(j, null, 2);
                }
            } catch (e) { /* leave malformed blocks alone */ }
        });
    }

    /**
     * Fires the Google Ads "Purchase" conversion event on the thank-you page.
     * Registration goes through SuperProfile, not Razorpay, so there's no
     * redirect query param or webhook to confirm payment — price is a static
     * value matching data.json's registration.price, and transaction_id is
     * the current timestamp (not a real payment reference) so each fire is
     * still distinguishable in Google Ads.
     * Guarded by sessionStorage so a refresh/reload of the thank-you page
     * doesn't double-fire the same conversion.
     */
    /** Razorpay payment id saved by razorpay.js after a verified payment: Google Ads de-duplicates on it. */
    /** What the verified Razorpay payment really charged ({ value, currency }), saved by razorpay.js; null if unknown. */
    function paidValue() {
        try {
            var v = JSON.parse(sessionStorage.getItem('sla_paid_value') || 'null');
            if (v && /^[A-Z]{3}$/.test(String(v.currency)) && Number(v.value) > 0) return { value: Number(v.value), currency: String(v.currency) };
        } catch (e) { /* storage blocked or bad JSON */ }
        return null;
    }

    function paymentIdForConversion() {
        try { var id = sessionStorage.getItem('sla_payment_id') || ''; return /^pay_[A-Za-z0-9]+$/.test(id) ? id : ''; } catch (e) { return ''; }
    }

    function trackPurchaseConversion(data) {
        if (typeof window.gtag !== 'function') return;
        if (!isFreeSignup(data) && !cameFromCheckout()) return; // paid mode: thank-you opened without the checkout

        var alreadyFired = false;
        try {
            alreadyFired = sessionStorage.getItem('sla_conversion_fired') === 'true';
        } catch (e) { /* private browsing / storage disabled — fall through and fire */ }
        if (alreadyFired) return;

        window.gtag('event', 'conversion', {
            'send_to': 'AW-18417193820/GmoECPGNmOocENymgM5E',
            'value': isFreeSignup(data) ? 0 : (paidValue() ? paidValue().value : (Number(data.registration && data.registration.price) || 0)), // free mode: a sign-up, not a sale
            'currency': !isFreeSignup(data) && paidValue() ? paidValue().currency : 'INR',
            'transaction_id': paymentIdForConversion() || String(Date.now())
        });

        try {
            sessionStorage.setItem('sla_conversion_fired', 'true');
        } catch (e) { /* private browsing / storage disabled — nothing to persist */ }
    }

    /**
     * Animates the progress bar and auto-redirects to WhatsApp after completion.
     * Uses window.location.href (same tab) to avoid popup blockers on iOS/mobile.
     * If redirect fails, highlights the manual button.
     * @param {string} url - The WhatsApp group URL to redirect to
     */
    function startRedirectProgress(url) {
        var progressFill = document.getElementById('progress-bar-fill');
        var percentText = document.getElementById('redirect-percent');
        if (!progressFill || !percentText) return;

        var progress = 0;
        var duration = 4000; // 4 seconds total
        var interval = 50; // update every 50ms
        var increment = 100 / (duration / interval);

        var timer = setInterval(function () {
            progress += increment;
            if (progress >= 100) {
                progress = 100;
                clearInterval(timer);

                progressFill.style.width = '100%';
                percentText.textContent = '100%';

                // Use location.href for same-tab redirect (works on iOS/mobile without popup block)
                window.location.href = url;
            }
            progressFill.style.width = Math.round(progress) + '%';
            percentText.textContent = Math.round(progress) + '%';
        }, interval);
    }

    function initCoachImageFallback() {
        var coachImages = document.querySelectorAll('.coach-img');

        coachImages.forEach(function (img) {
            // Attach JS-based onerror handler as backup for inline onerror
            img.addEventListener('error', function () {
                var fallbackEl = img.nextElementSibling;
                if (fallbackEl && fallbackEl.classList.contains('coach-fallback')) {
                    img.style.display = 'none';
                    fallbackEl.style.display = 'flex';
                }
            });

            // Handle images that already failed before JS ran (cached failures)
            if (img.complete && img.naturalWidth === 0) {
                var fallbackEl = img.nextElementSibling;
                if (fallbackEl && fallbackEl.classList.contains('coach-fallback')) {
                    img.style.display = 'none';
                    fallbackEl.style.display = 'flex';
                }
            }
        });
    }

    // ========================
    // QUOTES SLIDER
    // ========================

    var quotesData = [];
    var currentQuoteIndex = 0;
    var quotesIntervalId = null;

    /**
     * Loads quotes.json and initializes the auto-sliding quotes.
     */
    async function initQuotesSlider() {
        try {
            var response = await fetch(siteRoot() + 'quotes.json?v=' + cacheBucket());
            if (!response.ok) return;
            quotesData = await response.json();
            if (quotesData.length === 0) return;

            // Shuffle quotes for variety
            quotesData = quotesData.sort(function () { return Math.random() - 0.5; });

            // Show first quote immediately
            showQuote(0);

            // Auto-slide every 5 seconds
            quotesIntervalId = setInterval(nextQuote, 5000);
        } catch (e) {
            // Silently fail — quotes are non-critical
            console.warn('[SLA] Could not load quotes.json');
        }
    }

    function showQuote(index) {
        var quoteTextEl = document.getElementById('quote-text');
        var quoteAuthorEl = document.getElementById('quote-author');
        if (!quoteTextEl || !quoteAuthorEl || quotesData.length === 0) return;

        var quote = quotesData[index];
        quoteTextEl.textContent = '"' + quote.text + '"';
        quoteAuthorEl.textContent = '— ' + quote.author;
    }

    function nextQuote() {
        var quoteTextEl = document.getElementById('quote-text');
        if (!quoteTextEl) return;

        // Fade out
        quoteTextEl.classList.add('fade-out');
        quoteTextEl.classList.remove('fade-in');

        setTimeout(function () {
            currentQuoteIndex = (currentQuoteIndex + 1) % quotesData.length;
            showQuote(currentQuoteIndex);

            // Fade in
            quoteTextEl.classList.remove('fade-out');
            quoteTextEl.classList.add('fade-in');
        }, 500);
    }

    // ========================
    // HERO QUOTE ROTATOR
    // ========================

    /*
     * Rotates the Ramanujan quote under the hero photo. Separate from
     * initQuotesSlider (which drives #quotes-slider off quotes.json) on
     * purpose: this list is hero-specific, hardcoded so it costs no extra
     * request above the fold, and the first entry is already in the HTML so
     * the block renders identically with JS off.
     *
     * Every quote here is attributable to Ramanujan himself - the first from
     * his 1913 letter to G. H. Hardy, the third from Hardy's own account of
     * the 1729 taxicab exchange. Don't add unsourced "inspirational" lines.
     */
    var HERO_QUOTES = [
        {
            text: 'I have not trodden through a conventional university course, but I am striking out a new path for myself.',
            author: 'Srinivasa Ramanujan, letter to G. H. Hardy, 1913'
        },
        {
            text: 'An equation means nothing to me unless it expresses a thought of God.',
            author: 'Srinivasa Ramanujan'
        },
        {
            text: 'It is a very interesting number; it is the smallest number expressible as the sum of two cubes in two different ways.',
            author: 'Srinivasa Ramanujan, on 1729'
        }
    ];

    var heroQuoteIndex = 0;
    var heroQuoteIntervalId = null;

    /**
     * Returns the index that follows `index` in a list of `length` items,
     * wrapping back to 0 at the end.
     * @param {number} index - Current 0-based index
     * @param {number} length - Number of items in the list
     * @returns {number} The next index, or 0 if the list is empty
     */
    function getNextQuoteIndex(index, length) {
        if (!length || length <= 0) return 0;
        return (index + 1) % length;
    }

    function showHeroQuote(index) {
        var textEl = document.getElementById('hero-quote-text');
        var authorEl = document.getElementById('hero-quote-author');
        if (!textEl || !authorEl) return;

        var quote = HERO_QUOTES[index];
        if (!quote) return;

        textEl.textContent = '“' + quote.text + '”';
        authorEl.textContent = '— ' + quote.author;
    }

    function initHeroQuotes() {
        var wrapper = document.querySelector('.hero-quote');
        if (!wrapper || HERO_QUOTES.length < 2) return;

        // Respect the OS "reduce motion" setting: leave the static first
        // quote in place rather than cross-fading text above the fold.
        if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

        heroQuoteIntervalId = setInterval(function () {
            wrapper.classList.add('is-fading');
            setTimeout(function () {
                heroQuoteIndex = getNextQuoteIndex(heroQuoteIndex, HERO_QUOTES.length);
                showHeroQuote(heroQuoteIndex);
                wrapper.classList.remove('is-fading');
            }, 500);
        }, 8000);
    }

    // ========================
    // GOOGLE SHEETS INTEGRATION (DISABLED — causes slow page load)
    // Uncomment loadGoogleSheetContent() call in DOMContentLoaded and the
    // GOOGLE_SHEET_API_URL below when ready to use.
    // ========================

    /*
    var GOOGLE_SHEET_API_URL = 'https://script.google.com/macros/s/AKfycbxAqNv8lyeqji2f7kG8XNxAoUWg4zWVzfsN_go1KC8QwI0k20xAaGET2v9RpEjnXcu2Yw/exec';

    async function loadGoogleSheetContent(localData) {
        if (!GOOGLE_SHEET_API_URL || GOOGLE_SHEET_API_URL.trim() === '') {
            console.info('[SLA] Google Sheet API URL not set. Using data.json only.');
            return;
        }
        try {
            var response = await fetch(GOOGLE_SHEET_API_URL);
            if (!response.ok) throw new Error('HTTP ' + response.status);
            var result = await response.json();
            if (result.status !== 'success' || !result.content) throw new Error('Invalid response from Google Sheet API');
            applySheetContent(result.content, localData);
        } catch (error) {
            console.warn('[SLA] Could not load Google Sheet content:', error.message);
        }
    }

    function applySheetContent(content, localData) {
        if (content.pageTitle) { var heroH1 = document.querySelector('.hero-text h1'); if (heroH1) heroH1.innerHTML = content.pageTitle; }
        if (content.registration) {
            var reg = content.registration;
            if (reg.closeDate && localData && localData.countdown) localData.countdown.endDate = reg.closeDate;
            if (reg.buttonText) document.querySelectorAll('[data-bind="registration.buttonText"]').forEach(function (el) { el.textContent = reg.buttonText; });
            if (reg.price) document.querySelectorAll('[data-bind="registration.price"]').forEach(function (el) { el.textContent = reg.price; });
            if (reg.originalPrice) document.querySelectorAll('[data-bind="registration.originalPrice"]').forEach(function (el) { el.textContent = reg.originalPrice; });
            if (reg.currency) document.querySelectorAll('[data-bind="registration.currency"]').forEach(function (el) { el.textContent = reg.currency; });
            if (reg.paymentLink && reg.paymentLink !== '#') document.querySelectorAll('[data-bind-href="registration.link"]').forEach(function (el) { el.href = reg.paymentLink; });
        }
        if (content.curriculum) {
            var dayCards = document.querySelectorAll('.day-card');
            ['day1', 'day2', 'day3'].forEach(function (dayKey, index) {
                var dayData = content.curriculum[dayKey];
                if (!dayData || !dayCards[index]) return;
                var card = dayCards[index];
                if (dayData.title) { var titleEl = card.querySelector('.day-card-header h3'); if (titleEl) titleEl.textContent = dayData.title; }
                if (dayData.points && dayData.points.length > 0) {
                    var checklist = card.querySelector('.day-checklist');
                    if (checklist) { checklist.innerHTML = ''; dayData.points.forEach(function (point) { var li = document.createElement('li'); li.innerHTML = '<i class="fas fa-check"></i> ' + escapeHTML(point); checklist.appendChild(li); }); }
                }
            });
        }
    }

    function escapeHTML(str) { var div = document.createElement('div'); div.textContent = str; return div.innerHTML; }
    */

    // ========================
    // VISITORS OUTSIDE INDIA (2026-11-25)
    // ========================
    // GitHub Pages has no server-side geo lookup, and an auto-redirect would also send Googlebot
    // (which crawls from the US) away from the Hinglish pages. So: no redirect. If the browser's
    // timezone is outside India, a slim, dismissible bar shows the LIVE class time in the visitor's
    // own time and, on Hinglish/Hindi pages, a link to the English page. Copy: data.json -> abroad.
    // Preview anywhere with ?abroad=1 (force on) or ?abroad=0 (force off).

    var ABROAD_DISMISS_KEY = 'sla_abroad_dismissed';

    /** True when a valid IANA timezone is given and it is not India's. Unknown timezone -> false. */
    function isOutsideIndia(tz) {
        if (!tz || typeof tz !== 'string') return false;
        return !/^Asia\/(Kolkata|Calcutta)$/.test(tz);
    }

    /**
     * The weekly IST session in the visitor's own time, e.g. "Sun 8:30 AM – 9:30 AM EST".
     * @param {string} startIso - next session start, ISO with +05:30 (from getNextWeeklyOccurrence)
     * @param {number} minutes - session length
     * @param {string} tz - the visitor's IANA timezone
     */
    function formatLocalSession(startIso, minutes, tz) {
        var start = new Date(startIso);
        var end = new Date(start.getTime() + (minutes || 60) * 60000);
        if (isNaN(start.getTime())) return '';
        try {
            var a = new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'short', hour: 'numeric', minute: '2-digit' }).format(start);
            var b = new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: 'numeric', minute: '2-digit', timeZoneName: 'short' }).format(end);
            return a + ' – ' + b.replace(/GMT\+0$/, 'GMT');
        } catch (e) {
            return '';
        }
    }

    function abroadStyles() {
        if (document.getElementById('sla-abroad-style')) return;
        var s = document.createElement('style');
        s.id = 'sla-abroad-style';
        s.textContent =
            '.sla-abroad{display:flex;align-items:center;gap:8px 14px;flex-wrap:wrap;justify-content:center;' +
            'padding:10px 16px;background:#FFF7DD;border-bottom:1.5px solid #F2D27A;color:#141A3A;' +
            'font:500 14px/1.45 Poppins,Inter,-apple-system,"Segoe UI",sans-serif;text-align:center}' +
            '.sla-abroad strong{font-weight:700}' +
            '.sla-abroad-en{display:inline-flex;align-items:center;gap:6px;padding:5px 14px;border-radius:999px;background:#141A3A;color:#fff;' +
            'font-weight:600;text-decoration:none;white-space:nowrap}' +
            '.sla-abroad-en:hover,.sla-abroad-en:focus-visible{background:#3A5BFF;color:#fff}' +
            '.sla-abroad-x{flex:0 0 auto;width:32px;height:32px;border:0;border-radius:8px;' +
            'background:transparent;color:#141A3A;font-size:20px;line-height:1;cursor:pointer}' +
            '.sla-abroad-x:hover,.sla-abroad-x:focus-visible{background:rgba(20,26,58,.08)}';
        document.head.appendChild(s);
    }

    /**
     * Shows the "Outside India?" bar when it applies. Returns the bar element or null.
     * @param {object} data - data.json
     * @param {object} [opts] - { tz, now, search } for tests; defaults to the real browser values
     */
    function initAbroadBar(data, opts) {
        opts = opts || {};
        var cfg = data && data.abroad;
        if (!cfg || cfg.enabled === false || document.querySelector('.sla-abroad')) return null;

        var search = opts.search !== undefined ? opts.search : location.search;
        var force = /[?&]abroad=1\b/.test(search), off = /[?&]abroad=0\b/.test(search);
        var tz = opts.tz;
        if (tz === undefined) {
            try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone; } catch (e) { tz = ''; }
        }
        if (off || (!force && !isOutsideIndia(tz))) return null;
        if (!force) {
            try { if (localStorage.getItem(ABROAD_DISMISS_KEY) === '1') return null; } catch (e) { /* storage blocked: just show it */ }
        }

        var local = '';
        var startIso = nextBatchStart(data, opts.now);
        if (startIso) local = formatLocalSession(startIso, cfg.durationMinutes, tz || 'UTC');
        var ist = (data.workshop && data.workshop.sessionTime) || '7:00 PM – 8:00 PM IST';

        abroadStyles();
        var bar = document.createElement('div');
        bar.className = 'sla-abroad';
        bar.setAttribute('role', 'region');
        bar.setAttribute('aria-label', 'For visitors outside India');

        var p = document.createElement('span');
        var lead = document.createElement('strong');
        lead.textContent = '🌍 ' + (cfg.label || 'Outside India?') + ' ';
        p.appendChild(lead);
        p.appendChild(document.createTextNode(local
            ? (cfg.timePrefix || 'LIVE class:') + ' ' + local + ' ' + (cfg.yourTime || 'your time') + ' (' + ist + ')'
            : (cfg.timePrefix || 'LIVE class:') + ' ' + ist));
        bar.appendChild(p);

        var lang = (document.documentElement.getAttribute('lang') || '').toLowerCase();
        // A page can name its own English twin (<body data-english-path="...">), else the default English page.
        var enPath = (document.body && document.body.getAttribute('data-english-path')) || cfg.englishPath;
        if (enPath && lang.indexOf('en') !== 0) {
            var a = document.createElement('a');
            a.className = 'sla-abroad-en';
            a.href = siteRoot() + enPath + (search || '');
            a.textContent = (cfg.englishText || 'Read this page in English') + ' →';
            a.addEventListener('click', function () {
                if (typeof window.gtag === 'function') window.gtag('event', 'abroad_english_click', { tz: tz || '' });
            });
            bar.appendChild(a);
        }

        var x = document.createElement('button');
        x.type = 'button';
        x.className = 'sla-abroad-x';
        x.setAttribute('aria-label', 'Close');
        x.innerHTML = '&times;';
        x.addEventListener('click', function () {
            try { localStorage.setItem(ABROAD_DISMISS_KEY, '1'); } catch (e) { /* ignore */ }
            if (bar.parentNode) bar.parentNode.removeChild(bar);
        });
        bar.appendChild(x);

        // Top of the page content: inside <main> on the Bright/simple pages (under the sticky header),
        // before the first section on the classic page (which has a fixed top bar and no <main>).
        var main = document.querySelector('main');
        if (main) main.insertBefore(bar, main.firstChild);
        else {
            var first = document.querySelector('body > section, section');
            if (first && first.parentNode) first.parentNode.insertBefore(bar, first);
            else document.body.insertBefore(bar, document.body.firstChild);
        }
        return bar;
    }

    // ========================
    // RECENT JOINS STRIP (data.json -> recentJoins, 2026-12-09)
    // ========================
    // Real people from past batches, first name only. Time label is computed from the real date:
    // 'today' / 'yesterday' / '5 Dec', never an invented 'just now'.

    /** Pure: when-label for a YYYY-MM-DD date relative to `now`. */
    function recentJoinTime(dateStr, now, lang) {
        var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr || '');
        if (!m) return '';
        var d = new Date(+m[1], +m[2] - 1, +m[3]);
        var n = now || new Date();
        var t = new Date(n.getFullYear(), n.getMonth(), n.getDate());
        var days = Math.round((t - d) / 86400000);
        var hi = lang === 'hi', hl = lang === 'hi-Latn';
        if (days === 0) return hi ? 'आज' : (hl ? 'aaj' : 'today');
        if (days === 1) return hi ? 'कल' : (hl ? 'kal' : 'yesterday');
        var mon = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getMonth()];
        return d.getDate() + ' ' + mon;
    }

    /**
     * mm:ss for the hero timer, e.g. 240 -> "04:00", 5 -> "00:05", negative -> "00:00".
     */
    function formatHoldClock(sec) {
        sec = Math.max(0, Math.floor(sec || 0));
        var m = Math.floor(sec / 60), r = sec % 60;
        return (m < 10 ? '0' : '') + m + ':' + (r < 10 ? '0' : '') + r;
    }

    /**
     * Hero 4-minute timer (user, 2026-12-09) in [data-hold-timer], next to the Book button.
     * Starts once per browser tab (sessionStorage 'sla_hold_start'), so a refresh does not restart it.
     * At 00:00 it says the seat is still waiting: it never claims the price or the seat expires.
     * Pages CMS (2026-12-12): opts.config = data.holdTimer { enabled, minutes }. enabled false = the timer is removed;
     * minutes 1-60 replaces the page's data-hold-sec. Missing = the page default (4 minutes, shown).
     * @returns {number} seconds left when it started, or -1 when there is no timer on the page (or it is switched off)
     */
    function initHoldTimer(opts) {
        opts = opts || {};
        var el = document.querySelector('[data-hold-timer]');
        if (!el) return -1;
        var cfg = opts.config || {};
        if (cfg.enabled === false) { el.parentNode.removeChild(el); return -1; }
        var total = (cfg.minutes >= 1 && cfg.minutes <= 60 ? cfg.minutes * 60 : 0) ||
            parseInt(el.getAttribute('data-hold-sec'), 10) || 240;
        var clock = el.querySelector('[data-hold-clock]'), label = el.querySelector('[data-hold-label]');
        var now = typeof opts.now === 'function' ? opts.now : function () { return Date.now(); };
        var start = null;
        try { start = parseInt(sessionStorage.getItem('sla_hold_start'), 10) || null; } catch (e) {}
        if (!start) { start = now(); try { sessionStorage.setItem('sla_hold_start', String(start)); } catch (e) {} }
        var timerId = null;
        function tick() {
            var left = total - Math.floor((now() - start) / 1000);
            if (clock) clock.textContent = formatHoldClock(left);
            if (left <= 0) {
                el.classList.add('is-done');
                if (label) label.textContent = 'Still deciding? Your seat in the next batch is waiting.';
                if (timerId) clearInterval(timerId);
                return false;
            }
            return true;
        }
        var first = total - Math.floor((now() - start) / 1000);
        if (tick() && !opts.noInterval) timerId = setInterval(tick, 1000);
        return Math.max(0, first);
    }

    // ========================
    // HERO BATCH COUNTDOWN + SEAT OFFER (Pages CMS, 2026-12-12)
    // ========================

    /** 'en' | 'hi-Latn' (Hinglish) | 'hi' from <html lang>. */
    function pageLang() {
        var l = document.documentElement.getAttribute('lang') || 'en';
        return l === 'hi' ? 'hi' : (l.indexOf('hi') === 0 ? 'hi-Latn' : 'en');
    }

    var HERO_CD_TEXT = {
        en: { title: 'Next batch starting in', today: 'New batch starting today in', units: ['Days', 'Hrs', 'Min', 'Sec'] },
        'hi-Latn': { title: 'Agla batch shuru hone mein', today: 'Naya batch aaj shuru hone mein', units: ['Din', 'Ghante', 'Min', 'Sec'] },
        hi: { title: 'अगला बैच शुरू होने में', today: 'नया बैच आज शुरू होने में', units: ['दिन', 'घंटे', 'मिनट', 'सेकंड'] }
    };
    var SEAT_TEXT = {
        en: 'First {n} seats FREE · after that {c}{p}',
        'hi-Latn': 'Pehli {n} seats FREE · uske baad {c}{p}',
        hi: 'पहली {n} सीटें मुफ़्त · उसके बाद {c}{p}'
    };

    function injectHeroExtrasStyle() {
        if (document.getElementById('sla-hx-style')) return;
        var st = document.createElement('style');
        st.id = 'sla-hx-style';
        st.textContent =
            '.sla-hcd{margin:0 0 16px;padding:10px 12px 12px;max-width:440px;background:#fff;border:2px solid var(--ink,#141A3A);border-radius:14px;box-shadow:3px 3px 0 var(--ink,#141A3A)}' +
            '.sla-hcd-t{margin:0 0 8px;font-weight:700;font-size:.98rem;color:var(--ink,#141A3A)}' +
            '.sla-hcd-row{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}' +
            '.sla-hcd-row div{background:var(--blue,#3A5BFF);color:#fff;border-radius:10px;text-align:center;padding:6px 2px 5px}' +
            '.sla-hcd-row b{display:block;font-family:var(--fh,inherit);font-size:1.55rem;line-height:1.1;font-variant-numeric:tabular-nums}' +
            '.sla-hcd-row small{display:block;font-size:.74rem;opacity:.92}' +
            '.sla-seat{display:inline-flex;align-items:center;gap:8px;margin:-6px 0 16px;padding:6px 12px;background:#E9FBF3;color:var(--ink,#141A3A);' +
            'border:2px dashed #1B9E6B;border-radius:10px;font-weight:700;font-size:.98rem;line-height:1.3}' +
            '.b-price-right .sla-seat{margin:4px 0 14px}' +
            '.sla-urgent{display:inline-flex;align-items:center;gap:8px;margin:0 0 14px;padding:6px 14px;background:#FDECEA;color:#B3261E;' +
            'border:2px solid #B3261E;border-radius:999px;font-weight:700;font-size:.98rem;line-height:1.3;animation:sla-blink 1.1s ease-in-out infinite}' +
            '.sla-urgent-dot{width:10px;height:10px;border-radius:50%;background:#E53935;flex:0 0 10px}' +
            '.b-price-right .sla-urgent{background:#fff;margin:0 0 14px}' +
            '@keyframes sla-blink{0%,100%{opacity:1}50%{opacity:.35}}' +
            '@media (prefers-reduced-motion:reduce){.sla-urgent{animation:none}}';
        document.head.appendChild(st);
    }

    /**
     * Days / Hrs / Min / Sec to the next batch start (data.countdown.weekly, e.g. Sunday 7 PM IST), placed in the hero
     * just above the price. Shown only when Pages CMS "batchCountdown" is ON (data.heroCountdown.enabled).
     * When the start passes it rolls to the next week's start, like the "Next batch starts" date.
     * @returns {number[]|null} [days, hours, minutes, seconds] at start, or null when not shown
     */
    function initHeroCountdown(data, opts) {
        opts = opts || {};
        var cfg = data && data.heroCountdown;
        var now = typeof opts.now === 'function' ? opts.now : function () { return Date.now(); };
        if (!cfg || cfg.enabled !== true || !nextBatchStart(data, now())) return null;
        var anchor = document.querySelector('.b-hero .b-price') || document.querySelector('.b-price');
        if (!anchor || document.querySelector('.sla-hcd')) return null;
        var t = HERO_CD_TEXT[pageLang()];
        injectHeroExtrasStyle();
        var box = document.createElement('div');
        box.className = 'sla-hcd';
        box.setAttribute('role', 'timer');
        box.setAttribute('aria-live', 'off');
        var html = '<p class="sla-hcd-t"><span aria-hidden="true">⏳</span> <span data-hcd-title>' + t.title + '</span></p><div class="sla-hcd-row">';
        for (var i = 0; i < 4; i++) html += '<div><b data-hcd>00</b><small>' + t.units[i] + '</small></div>';
        box.innerHTML = html + '</div>';
        anchor.parentNode.insertBefore(box, anchor);
        var nums = box.querySelectorAll('[data-hcd]');
        var titleEl = box.querySelector('[data-hcd-title]');
        function tick() {
            var n = now();
            titleEl.textContent = batchStartsToday(data, n) ? t.today : t.title;
            var target = Date.parse(nextBatchStart(data, n)); // moves on when a batch switches off / the slot passes
            var s = Math.max(0, Math.floor((target - n) / 1000));
            var v = [Math.floor(s / 86400), Math.floor((s % 86400) / 3600), Math.floor((s % 3600) / 60), s % 60];
            for (var j = 0; j < 4; j++) nums[j].textContent = (v[j] < 10 ? '0' : '') + v[j];
            return v;
        }
        var first = tick();
        if (!opts.noInterval) setInterval(tick, 1000);
        return first;
    }

    /**
     * "🎁 First 10 seats FREE · after that ₹199" under the FREE price (hero + price card).
     * Shown only when Pages CMS "seatOffer" is ON *and* the free batch is ON: once the seats are filled,
     * the admin turns Free batch OFF and sets the price, and this line disappears.
     * @returns {number} how many lines were added
     */
    function initSeatOffer(data) {
        var cfg = data && data.seatOffer;
        if (!cfg || cfg.enabled !== true || !isFreeSignup(data) || !cfg.seats || !cfg.price) return 0;
        var cur = (data.registration && data.registration.currency) || '₹';
        var text = SEAT_TEXT[pageLang()].replace('{n}', cfg.seats).replace('{c}', cur).replace('{p}', cfg.price);
        var spots = document.querySelectorAll('.b-price[data-free], .b-once[data-free]');
        var added = 0;
        injectHeroExtrasStyle();
        for (var i = 0; i < spots.length; i++) {
            var next = spots[i].nextElementSibling;
            if (next && next.classList.contains('sla-seat')) continue;
            var p = document.createElement('p');
            p.className = 'sla-seat';
            p.setAttribute('data-free', '');
            var ic = document.createElement('span');
            ic.setAttribute('aria-hidden', 'true');
            ic.textContent = '🎁';
            p.appendChild(ic);
            p.appendChild(document.createTextNode(text));
            spots[i].parentNode.insertBefore(p, next);
            added++;
        }
        return added;
    }

    /**
     * Blinking "Seats are filling fast, hurry!" line (Pages CMS urgencyLine + urgencyText, 2026-12-12), in the hero just
     * above the price (under the batch countdown) and above the price-card button. Free and paid versions alike.
     * The text is the admin's own claim: the CMS asks to switch it on only while it is true. Blinking stops for
     * visitors who ask their device for reduced motion.
     * @returns {number} how many lines were added
     */
    var HI_MONTHS = ['जनवरी', 'फ़रवरी', 'मार्च', 'अप्रैल', 'मई', 'जून', 'जुलाई', 'अगस्त', 'सितंबर', 'अक्टूबर', 'नवंबर', 'दिसंबर'];
    /** ISO start -> { day: "Sun, 20 Dec" (per language), time: "7 PM IST" / "शाम 7 बजे" } */
    function shortBatchParts(iso, lang) {
        var m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(String(iso || ''));
        if (!m) return null;
        var wd = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).getUTCDay(), h = +m[4], h12 = h % 12 === 0 ? 12 : h % 12;
        var t = h12 + (m[5] === '00' ? '' : ':' + m[5]);
        var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        if (lang === 'hi') return { day: WEEKDAY_NAMES.hiShort[wd] + ', ' + (+m[3]) + ' ' + HI_MONTHS[+m[2] - 1], time: h >= 17 ? 'शाम ' + t + ' बजे' : t + (h < 12 ? ' AM' : ' PM') + ' IST' };
        return { day: WEEKDAY_NAMES[lang === 'hi-Latn' ? 'hlShort' : 'enShort'][wd] + ', ' + (+m[3]) + ' ' + MON[+m[2] - 1], time: t + (h < 12 ? ' AM' : ' PM') + ' IST' };
    }
    var FULL_TEXT = {
        en: { today: "Today's batch ({f}) is full.", tomorrow: "Tomorrow's batch ({f}) is full.", other: 'The {f} batch is full.', next: ' Register now for the next batch: {n}.' },
        'hi-Latn': { today: 'Aaj ka batch ({f}) full ho gaya hai.', tomorrow: 'Kal ka batch ({f}) full ho gaya hai.', other: '{f} ka batch full ho gaya hai.', next: ' Agle batch ke liye abhi register karein: {n}.' },
        hi: { today: 'आज का बैच ({f}) फुल हो गया है।', tomorrow: 'कल का बैच ({f}) फुल हो गया है।', other: '{f} का बैच फुल हो गया है।', next: ' अगले बैच के लिए अभी रजिस्टर करें: {n}।' }
    };
    /** "Tomorrow's batch (Sun, 20 Dec) is full. Register now for the next batch: Sun, 27 Dec, 7 PM IST." ('' = no full batch now) */
    function batchFullText(data, lang, now) {
        var nowMs = typeof now === 'number' ? now : Date.now();
        if (!fullBatchSwitchMs(data, nowMs)) return '';
        var t = FULL_TEXT[lang] || FULL_TEXT.en, f = shortBatchParts(rawNextBatchStart(data, nowMs), lang), n = shortBatchParts(nextBatchStart(data, nowMs), lang);
        if (!f || !n) return '';
        var today = Date.parse(new Date(nowMs + 330 * 60000).toISOString().slice(0, 10)), rel = Math.round((Date.parse(data.batchFull.date) - today) / 86400000);
        return (rel === 0 ? t.today : rel === 1 ? t.tomorrow : t.other).replace('{f}', f.day) + t.next.replace('{n}', n.day + ', ' + n.time);
    }

    /**
     * "Batch full" red line (Pages CMS batchFullDate, 2026-12-19) in the blinking line's spots (above the hero price and the
     * price-card button); it replaces the blinking line while the full batch is next and goes away at that batch's switch time.
     * @returns {number} how many lines were added
     */
    function initBatchFull(data, now) {
        var txt = batchFullText(data, pageLang(), now);
        if (!txt || document.querySelector('.sla-urgent')) return 0;
        injectHeroExtrasStyle();
        var spots = [document.querySelector('.b-hero .b-price') || document.querySelector('.b-price'),
            document.querySelector('.b-price-right .cta-button')];
        var added = 0;
        for (var i = 0; i < spots.length; i++) {
            if (!spots[i]) continue;
            var p = document.createElement('p');
            p.className = 'sla-urgent sla-full';
            var dot = document.createElement('span');
            dot.className = 'sla-urgent-dot';
            dot.setAttribute('aria-hidden', 'true');
            p.appendChild(dot);
            p.appendChild(document.createTextNode(txt));
            spots[i].parentNode.insertBefore(p, spots[i]);
            added++;
        }
        var sw = typeof now === 'number' ? null : fullBatchSwitchMs(data);
        if (added && sw) {
            var wait = sw - Date.now() + 1000;
            if (wait > 0 && wait < 2147483647) setTimeout(function () {
                var old = document.querySelectorAll('.sla-full');
                for (var j = 0; j < old.length; j++) old[j].parentNode.removeChild(old[j]);
                initUrgency(data);
            }, wait);
        }
        return added;
    }

    function initUrgency(data) {
        var cfg = data && data.urgency;
        if (!cfg || cfg.enabled !== true || !cfg.text || document.querySelector('.sla-urgent')) return 0;
        injectHeroExtrasStyle();
        var spots = [document.querySelector('.b-hero .b-price') || document.querySelector('.b-price'),
            document.querySelector('.b-price-right .cta-button')];
        var added = 0;
        for (var i = 0; i < spots.length; i++) {
            if (!spots[i]) continue;
            var p = document.createElement('p');
            p.className = 'sla-urgent';
            var dot = document.createElement('span');
            dot.className = 'sla-urgent-dot';
            dot.setAttribute('aria-hidden', 'true');
            p.appendChild(dot);
            p.appendChild(document.createTextNode(String(cfg.text)));
            spots[i].parentNode.insertBefore(p, spots[i]);
            added++;
        }
        return added;
    }

    /**
     * Home hero ✅ bullets ([data-hero-bullets]) from data.master.heroBullets (Pages CMS heroBullets, 2026-12-12).
     * Text only (never HTML). An empty list hides them; a missing list keeps the page's own bullets.
     * @returns {number} bullets shown, or -1 when the page has none / no list is set
     */
    function initHeroBullets(data) {
        var ul = document.querySelector('[data-hero-bullets]');
        var list = data && data.master && data.master.heroBullets;
        if (!ul || !Array.isArray(list)) return -1;
        while (ul.firstChild) ul.removeChild(ul.firstChild);
        for (var i = 0; i < list.length; i++) {
            var li = document.createElement('li'), ic = document.createElement('span'), tx = document.createElement('span');
            ic.setAttribute('aria-hidden', 'true');
            ic.textContent = '✅';
            tx.textContent = String(list[i]);
            li.appendChild(ic);
            li.appendChild(document.createTextNode(' '));
            li.appendChild(tx);
            ul.appendChild(li);
        }
        ul.hidden = list.length === 0;
        return list.length;
    }

    function initRecentJoins(data, opts) {
        var cfg = data && data.recentJoins;
        if (!cfg || cfg.enabled !== true || !cfg.items || !cfg.items.length) return null;
        // only on pages that sell the workshop
        if (!document.querySelector('[data-bind^="registration."], .sticky-cta')) return null;
        try { if (sessionStorage.getItem('sla_rj_off') === '1') return null; } catch (e) { /* storage blocked */ }
        opts = opts || {};
        var lang = (document.documentElement.getAttribute('lang') || 'en');
        lang = lang === 'hi' ? 'hi' : (lang.indexOf('hi') === 0 ? 'hi-Latn' : 'en');
        var verb = (cfg.verb && (cfg.verb[lang] || cfg.verb.en)) || 'joined the workshop';
        var items = cfg.items.filter(function (it) { return it && it.name; });
        var max = Math.min(cfg.maxPerVisit || 6, items.length);

        if (!document.getElementById('sla-rj-style')) {
            var st = document.createElement('style');
            st.id = 'sla-rj-style';
            st.textContent =
                '.sla-rj{position:fixed;left:16px;bottom:16px;z-index:9000;max-width:330px;display:flex;gap:10px;align-items:center;' +
                'background:#fff;color:#1b1f3b;border:2px solid #1b1f3b;border-radius:14px;box-shadow:4px 4px 0 #1b1f3b;padding:10px 34px 10px 12px;' +
                'font:500 14px/1.35 Poppins,system-ui,sans-serif;opacity:0;transform:translateY(20px);transition:opacity .35s,transform .35s;pointer-events:none}' +
                '.sla-rj.show{opacity:1;transform:none;pointer-events:auto}' +
                '.sla-rj-ic{flex:0 0 36px;height:36px;border-radius:50%;background:#e9fbf3;display:flex;align-items:center;justify-content:center;font-size:18px}' +
                '.sla-rj b{font-weight:700}.sla-rj small{display:block;color:#6b7090;font-size:12px;margin-top:2px}' +
                '.sla-rj-x{position:absolute;top:4px;right:6px;border:0;background:none;font-size:18px;line-height:1;color:#6b7090;cursor:pointer;padding:4px}' +
                '@media (max-width:640px){.sla-rj{left:10px;right:10px;max-width:none;bottom:86px;font-size:13px}}' +
                '@media (prefers-reduced-motion:reduce){.sla-rj{transition:none}}';
            document.head.appendChild(st);
        }
        var box = document.createElement('div');
        box.className = 'sla-rj';
        box.setAttribute('role', 'status');
        box.setAttribute('aria-live', 'polite');
        box.innerHTML = '<span class="sla-rj-ic" aria-hidden="true">\u2705</span><span class="sla-rj-tx"></span>' +
            '<button type="button" class="sla-rj-x" aria-label="Close">\u00D7</button>';
        document.body.appendChild(box);
        var tx = box.querySelector('.sla-rj-tx'), shown = 0, i = 0, timer = null, stopped = false;

        function esc(v) { return String(v).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
        function render(it) {
            var when = recentJoinTime(it.date, opts.now, lang);
            tx.innerHTML = '<b>' + esc(it.name) + '</b>' + (it.who ? ' \u00B7 ' + esc(it.who) : '') + '<br>' + esc(verb) +
                (when ? '<small>' + esc(when) + '</small>' : '');
        }
        function modalOpen() { return document.documentElement.classList.contains('slaf-open'); }
        function next() {
            if (stopped || shown >= max) return;
            if (modalOpen()) { timer = setTimeout(next, 3000); return; }
            render(items[i % items.length]); i++; shown++;
            box.classList.add('show');
            timer = setTimeout(function () {
                box.classList.remove('show');
                timer = setTimeout(next, (cfg.gapSec || 12) * 1000);
            }, (cfg.showSec || 6) * 1000);
        }
        box.querySelector('.sla-rj-x').addEventListener('click', function () {
            stopped = true; clearTimeout(timer); box.classList.remove('show');
            try { sessionStorage.setItem('sla_rj_off', '1'); } catch (e) { /* ignore */ }
        });
        timer = setTimeout(next, (cfg.firstDelaySec || 8) * 1000);
        return box;
    }

    // ========================
    // INITIALIZATION
    // ========================

    document.addEventListener('DOMContentLoaded', async function () {
        var isThankYouPage = document.body.getAttribute('data-page') === 'thank-you';
        var data = await loadData();
        // Shared with page-specific scripts (bright.js) so they don't fetch data.json again.
        window.SLA_DATA = data;
        try { document.dispatchEvent(new CustomEvent('sla:data', { detail: data || null })); } catch (e) { /* old browsers: no CustomEvent */ }

        if (data) {
            if (isThankYouPage) {
                playConfetti();
                initThankYouPage(data);
                initAnalytics(data);
            } else {
                // Google Sheet integration disabled for faster load.
                // To re-enable: uncomment the block above and add:
                // await loadGoogleSheetContent(data);

                initCountdown(data);
                initNextBatch(data);
                initFAQ();
                initStickyCTA();
                initScrollAnimations();
                initAnalytics(data);
                initFreeSignupTracking(data);
                initPaidCheckoutTracking(data);
                initLeadForm(data);
                initPaidLeadForm(data);
                initIntlButtons(data);
                initGeo(data);
                initCoachImageFallback();
                initQuotesSlider();
                initHeroQuotes();
                initAbroadBar(data);
                initRecentJoins(data);
                initHoldTimer({ config: data.holdTimer });
                initHeroCountdown(data);
                initSeatOffer(data);
                initBatchFull(data);
                initUrgency(data);
                initHeroBullets(data);
            }
        }
    });

    // ========================
    // EXPOSE FOR TESTING
    // ========================

    /**
     * Pure function: returns the stagger delay for a grid item at the given index.
     * Formula: index * 100 (milliseconds).
     * @param {number} index - The 0-based index of the grid item
     * @returns {number} Delay in milliseconds
     */
    function getStaggerDelay(index) {
        return index * 100;
    }

    window.SLA = {
        recentJoinTime: recentJoinTime,
        initRecentJoins: initRecentJoins,
        applySiteSettings: applySiteSettings,
        intlOffer: intlOffer,
        initIntlButtons: initIntlButtons,
        initGeo: initGeo,
        geoDecide: geoDecide,
        blockedCountries: blockedCountries,
        formatHoldClock: formatHoldClock,
        initHoldTimer: initHoldTimer,
        heroTitleHtml: heroTitleHtml,
        initHeroCountdown: initHeroCountdown,
        initSeatOffer: initSeatOffer,
        initUrgency: initUrgency,
        initBatchFull: initBatchFull,
        batchFullText: batchFullText,
        initHeroBullets: initHeroBullets,
        isOutsideIndia: isOutsideIndia,
        formatLocalSession: formatLocalSession,
        initAbroadBar: initAbroadBar,
        siteRoot: siteRoot,
        cacheBucket: cacheBucket,
        loadData: loadData,
        injectContent: injectContent,
        hideDynamicElements: hideDynamicElements,
        isFreeSignup: isFreeSignup,
        isLeadFormActive: isLeadFormActive,
        initLeadForm: initLeadForm,
        setNestedValue: setNestedValue,
        applyFreeSignup: applyFreeSignup,
        getNestedValue: getNestedValue,
        fillTemplate: fillTemplate,
        isValidURL: isValidURL,
        handleInvalidCTALinks: handleInvalidCTALinks,
        initCountdown: initCountdown,
        calculateTimeRemaining: calculateTimeRemaining,
        initFAQ: initFAQ,
        toggleFAQ: toggleFAQ,
        initStickyCTA: initStickyCTA,
        getStickyVisibility: getStickyVisibility,
        initScrollAnimations: initScrollAnimations,
        initAnalytics: initAnalytics,
        injectGTM: injectGTM,
        injectFBPixel: injectFBPixel,
        initCoachImageFallback: initCoachImageFallback,
        initHeroQuotes: initHeroQuotes,
        showHeroQuote: showHeroQuote,
        getNextQuoteIndex: getNextQuoteIndex,
        getStaggerDelay: getStaggerDelay,
        playConfetti: playConfetti,
        formatWorkshopDate: formatWorkshopDate,
        getNextWeeklyOccurrence: getNextWeeklyOccurrence,
        getActiveBatch: getActiveBatch,
        nextBatchStart: nextBatchStart,
        batchStartsToday: batchStartsToday,
        batchSwitchMs: batchSwitchMs,
        applyBatchDays: applyBatchDays,
        formatNextBatch: formatNextBatch,
        initNextBatch: initNextBatch,
        initThankYouPage: initThankYouPage,
        trackPurchaseConversion: trackPurchaseConversion,
        trackFBLead: trackFBLead,
        trackFBPurchase: trackFBPurchase,
        cameFromCheckout: cameFromCheckout,
        initPaidCheckoutTracking: initPaidCheckoutTracking,
        trackCheckoutStart: trackCheckoutStart,
        isPaidLeadFormActive: isPaidLeadFormActive,
        initPaidLeadForm: initPaidLeadForm,
        isRazorpayActive: isRazorpayActive,
        paymentIdForConversion: paymentIdForConversion
    };

})();
