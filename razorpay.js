/**
 * Razorpay Standard Checkout (2026-12-12). Loaded on demand by script.js (paid mode + site-settings.json
 * paymentGateway "razorpay"); the paid lead form (lead-form.js) calls SLARazorpay.pay() on submit.
 *
 * Flow: create-order (backend) -> Razorpay modal (checkout.js) -> verify-payment (backend) -> thank-you page.
 * Backend = the Google Apps Script web app google-apps-script-razorpay.js (site-settings.json razorpayEndpoint), or on a
 * local test server the same-origin path /api/razorpay (scripts/razorpay-dev-server.mjs). Both take
 * { action: "create-order" | "verify-payment", ... } and answer { ok, status, error, ... }.
 * The browser never sees the key secret. The key id comes back from create-order, and so does the amount: the backend
 * decides the price, so editing the page can't change what is charged.
 */
(function () {
    'use strict';

    var CHECKOUT_SRC = 'https://checkout.razorpay.com/v1/checkout.js';
    var APPS_SCRIPT = /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/;
    var LOCAL_PATH = '/api/razorpay';
    var checkoutLoading = null;

    // ---------- pure helpers (tested) ----------

    function isLocalHost(host) {
        return /^(localhost|127\.0\.0\.1|\[::1\])$/.test(String(host || ''));
    }

    /** A usable backend URL: an Apps Script /exec URL, or /api/razorpay on a local test server. */
    function isEndpoint(url, host) {
        var u = String(url || '').trim();
        if (APPS_SCRIPT.test(u)) return true;
        return u === LOCAL_PATH && isLocalHost(host === undefined ? location.hostname : host);
    }

    /**
     * True when paid-mode payments go through Razorpay: data.razorpay.enabled (site-settings paymentGateway "razorpay")
     * and a valid endpoint. ?razorpay=1 tries it before switching the setting (endpoint still needed); ?razorpay=0 = off.
     * Free mode never uses it.
     */
    function isActive(data, search, host) {
        if (!data || (data.freeSignup && data.freeSignup.enabled === true)) return false;
        var r = data.razorpay || {};
        if (!isEndpoint(r.endpoint, host)) return false;
        var q = String(search === undefined ? location.search : search);
        if (/[?&]razorpay=0(&|$)/.test(q)) return false;
        return r.enabled === true || /[?&]razorpay=1(&|$)/.test(q);
    }

    // ---------- network ----------

    /** POSTs JSON as text/plain (a "simple" request: no CORS pre-flight, which Apps Script can't answer). Never rejects. */
    function call(endpoint, body, timeoutMs) {
        var ctrl = typeof AbortController === 'function' ? new AbortController() : null;
        var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, timeoutMs || 25000) : null;
        return fetch(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify(body),
            redirect: 'follow',
            signal: ctrl ? ctrl.signal : undefined
        })
            .then(function (r) { return r.json().catch(function () { return { ok: false, status: r.status, error: 'bad_response' }; }); })
            .then(function (j) { if (timer) clearTimeout(timer); return j && typeof j === 'object' ? j : { ok: false, error: 'bad_response' }; },
                function () { if (timer) clearTimeout(timer); return { ok: false, status: 0, error: 'network' }; });
    }

    function loadCheckout() {
        if (window.Razorpay) return Promise.resolve(window.Razorpay);
        if (checkoutLoading) return checkoutLoading;
        checkoutLoading = new Promise(function (resolve, reject) {
            var s = document.createElement('script');
            s.src = CHECKOUT_SRC;
            s.async = true;
            s.onload = function () { if (window.Razorpay) resolve(window.Razorpay); else { checkoutLoading = null; reject(new Error('checkout_missing')); } };
            s.onerror = function () { checkoutLoading = null; reject(new Error('checkout_load')); };
            document.head.appendChild(s);
        });
        return checkoutLoading;
    }

    function rootPrefix() {
        var r = document.documentElement.getAttribute('data-root');
        return r && /^(\.\.\/)+$/.test(r) ? r : '';
    }

    /** Square brand icon shown at the top of the Razorpay modal (absolute URL; ad folder pages sit one level down). */
    function logoUrl() {
        try { return new URL(rootPrefix() + 'Images/favicon/icon-192.png', location.href).href; } catch (e) { return ''; }
    }

    // ---------- checkout ----------

    /**
     * Opens the payment. opts: { endpoint, name, phone (10 digits), email, page, leadId, description, onStatus(key) }.
     * Resolves (never rejects) with one of:
     *   { state: 'paid', paymentId, orderId }        signature verified by the backend
     *   { state: 'dismissed' }                       closed the modal without paying
     *   { state: 'failed', message }                 a payment attempt failed and the modal was then closed
     *   { state: 'unverified', paymentId, error }    Razorpay says paid, but the backend could not confirm it
     *   { state: 'error', error, status }            the order could not be created or checkout.js didn't load
     */
    function pay(opts) {
        opts = opts || {};
        var status = typeof opts.onStatus === 'function' ? opts.onStatus : function () {};
        var endpoint = String(opts.endpoint || '').trim();
        if (!isEndpoint(endpoint)) return Promise.resolve({ state: 'error', error: 'no_endpoint' });
        status('creating');
        return Promise.all([
            loadCheckout().catch(function () { return null; }),
            call(endpoint, { action: 'create-order', name: opts.name || '', phone: opts.phone || '', email: opts.email || '', page: opts.page || location.pathname, leadId: opts.leadId || '' })
        ]).then(function (res) {
            var Rzp = res[0], order = res[1];
            if (!Rzp) return { state: 'error', error: 'checkout_load' };
            if (!order.ok || !order.order_id || !order.key_id) return { state: 'error', error: order.error || 'order', status: order.status || 0 };
            return new Promise(function (resolve) {
                var settled = false;
                var lastFailure = '';
                var done = function (r) { if (!settled) { settled = true; resolve(r); } };
                var rzp = new Rzp({
                    key: order.key_id,
                    order_id: order.order_id,
                    amount: order.amount,
                    currency: order.currency || 'INR',
                    name: 'Super Learner Academy',
                    description: opts.description || '3-Day LIVE Workshop',
                    image: logoUrl(),
                    prefill: {
                        name: opts.name || '',
                        email: opts.email || '',
                        contact: opts.phone ? '+91' + opts.phone : ''
                    },
                    notes: { page: String(opts.page || location.pathname).slice(0, 120) },
                    theme: { color: '#4262FF' },
                    retry: { enabled: true },
                    handler: function (resp) {
                        status('verifying');
                        call(endpoint, {
                            action: 'verify-payment',
                            razorpay_order_id: resp.razorpay_order_id,
                            razorpay_payment_id: resp.razorpay_payment_id,
                            razorpay_signature: resp.razorpay_signature
                        }).then(function (v) {
                            if (v.ok) done({ state: 'paid', paymentId: resp.razorpay_payment_id, orderId: resp.razorpay_order_id });
                            else done({ state: 'unverified', paymentId: resp.razorpay_payment_id, error: v.error || 'verify' });
                        });
                    },
                    modal: {
                        confirm_close: true,
                        ondismiss: function () { done(lastFailure ? { state: 'failed', message: lastFailure } : { state: 'dismissed' }); }
                    }
                });
                // With retry on, Razorpay keeps the modal open after a failed attempt so the visitor can try again.
                rzp.on('payment.failed', function (r) {
                    lastFailure = String((r && r.error && (r.error.description || r.error.reason)) || 'Payment failed').slice(0, 160);
                });
                status('open');
                rzp.open();
            });
        });
    }

    /** After a verified payment: remember the id (Google Ads transaction id) and go to the thank-you page. */
    function goToThankYou(result) {
        try { sessionStorage.setItem('sla_payment_id', String(result.paymentId || '')); } catch (e) { /* storage off */ }
        window.location.href = rootPrefix() + 'thank-you.html?paid=1';
    }

    window.SLARazorpay = {
        isEndpoint: isEndpoint,
        isActive: isActive,
        isLocalHost: isLocalHost,
        loadCheckout: loadCheckout,
        call: call,
        pay: pay,
        goToThankYou: goToThankYou
    };
    document.dispatchEvent(new Event('slarzp:ready'));
})();
