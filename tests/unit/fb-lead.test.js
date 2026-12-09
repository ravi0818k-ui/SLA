/**
 * Meta (Facebook/Instagram) "Lead" event on the thank-you page (2026-11-27): lets Meta ads optimise for real sign-ups.
 * Off when data.json analytics.fbPixel is empty (SLA-Website dataset set 29 Nov 2026); fires once per tab.
 * Paid mode (6 Dec 2026): Lead = paid seat (value = price), sent only to visitors who came back from the
 * SuperProfile checkout (?via=superprofile, a superprofile.bio/cosmofeed referrer, or a Register click < 3 h ago).
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { JSDOM } from 'jsdom';

const read = (f) => readFileSync(resolve(__dirname, '../..', f), 'utf-8');
const data = JSON.parse(read('data.json'));
const paid = { ...data, freeSignup: { ...data.freeSignup, enabled: false } };
const free = { ...data, freeSignup: { ...data.freeSignup, enabled: true } };
const HOUR = 60 * 60 * 1000;

describe('Meta Lead event', () => {
    beforeEach(() => {
        delete window.SLA; delete window.fbq; delete window.gtag;
        sessionStorage.clear(); localStorage.clear();
        document.body.innerHTML = ''; document.body.setAttribute('data-page', 'thank-you');
        new Function(read('script.js'))();
    });

    it('is off when the pixel ID is empty', () => {
        const noPixel = { ...data, analytics: { ...data.analytics, fbPixel: '' } };
        window.fbq = vi.fn();
        window.SLA.initAnalytics(noPixel);
        expect(window.fbq).not.toHaveBeenCalled();
    });

    it('uses the SLA-Website dataset (29 Nov 2026), a numeric ID', () => {
        expect(data.analytics.fbPixel).toMatch(/^\d{15,16}$/);
    });

    it('sends one Lead with value 0 in free mode, and not again on reload in the same tab', () => {
        window.fbq = vi.fn();
        expect(window.SLA.trackFBLead(free)).toBe(true);
        expect(window.fbq).toHaveBeenCalledWith('track', 'Lead', expect.objectContaining({ value: 0, currency: 'INR' }));
        expect(window.SLA.trackFBLead(free)).toBe(false);
        expect(window.fbq).toHaveBeenCalledTimes(1);
    });

    it('in paid mode sends one Lead worth the price after a checkout visit', () => {
        window.fbq = vi.fn();
        localStorage.setItem('sla_checkout_at', String(Date.now()));
        expect(window.SLA.trackFBLead(paid)).toBe(true);
        expect(window.fbq).toHaveBeenCalledWith('track', 'Lead', expect.objectContaining({ value: Number(paid.registration.price), currency: 'INR' }));
        expect(window.SLA.trackFBLead(paid)).toBe(false);
        expect(window.fbq).toHaveBeenCalledTimes(1);
    });

    it('in paid mode sends no Lead to someone who opened the thank-you page directly', () => {
        window.fbq = vi.fn();
        expect(window.SLA.trackFBLead(paid)).toBe(false);
        expect(window.fbq).not.toHaveBeenCalled();
    });

    it('does nothing when the pixel is not loaded', () => {
        localStorage.setItem('sla_checkout_at', String(Date.now()));
        expect(window.SLA.trackFBLead(data)).toBe(false);
    });
});

describe('cameFromCheckout', () => {
    beforeEach(() => {
        delete window.SLA; localStorage.clear();
        new Function(read('script.js'))();
    });

    it('is true for the SuperProfile redirect parameter', () => {
        expect(window.SLA.cameFromCheckout('?via=superprofile', '')).toBe(true);
        expect(window.SLA.cameFromCheckout('?utm_source=x&via=superprofile', '')).toBe(true);
    });

    it('is true for a SuperProfile or Cosmofeed referrer', () => {
        expect(window.SLA.cameFromCheckout('', 'https://superprofile.bio/e/XPYcKtFY')).toBe(true);
        expect(window.SLA.cameFromCheckout('', 'https://pay.cosmofeed.com/x')).toBe(true);
    });

    it('is false for look-alike domains and other parameters', () => {
        expect(window.SLA.cameFromCheckout('?via=superprofilex', '')).toBe(false);
        expect(window.SLA.cameFromCheckout('', 'https://notsuperprofile.bio.example.com/')).toBe(false);
    });

    it('is true within 3 hours of a Register click, false after', () => {
        const now = 1_800_000_000_000;
        localStorage.setItem('sla_checkout_at', String(now - 2 * HOUR));
        expect(window.SLA.cameFromCheckout('', '', now)).toBe(true);
        localStorage.setItem('sla_checkout_at', String(now - 4 * HOUR));
        expect(window.SLA.cameFromCheckout('', '', now)).toBe(false);
    });

    it('is false for a direct visit', () => {
        expect(window.SLA.cameFromCheckout('', '')).toBe(false);
    });
});

describe('initPaidCheckoutTracking', () => {
    beforeEach(() => {
        delete window.SLA; delete window.fbq; delete window.gtag; localStorage.clear();
        document.body.innerHTML = '<a class="cta-button" href="#">Register</a><a id="other" href="#">Other</a>';
        new Function(read('script.js'))();
    });

    it('is off in free mode', () => {
        expect(window.SLA.initPaidCheckoutTracking(free)).toBe(false);
    });

    it('marks the checkout visit and reports the click on a Register button (no paid lead form)', () => {
        window.fbq = vi.fn(); window.gtag = vi.fn();
        const direct = { ...paid, paidLeadForm: { ...paid.paidLeadForm, enabled: false } };
        expect(window.SLA.initPaidCheckoutTracking(direct)).toBe(true);
        document.getElementById('other').click();
        expect(localStorage.getItem('sla_checkout_at')).toBeNull();
        document.querySelector('.cta-button').click();
        expect(Number(localStorage.getItem('sla_checkout_at'))).toBeGreaterThan(0);
        const value = Number(paid.registration.price);
        expect(window.gtag).toHaveBeenCalledWith('event', 'begin_checkout', { currency: 'INR', value });
        expect(window.fbq).toHaveBeenCalledWith('trackCustom', 'RegisterClick', { currency: 'INR', value });
    });
});

describe('paid lead form (2026-12-09): checkout tracking moves from the click to the form submit', () => {
    beforeEach(() => {
        delete window.SLA; delete window.fbq; delete window.gtag; localStorage.clear();
        document.body.innerHTML = '<a class="cta-button" href="#">Register</a>';
        new Function(read('script.js'))();
    });

    it('a Register click only opens the form: no begin_checkout / RegisterClick yet', () => {
        // fresh window: the earlier tests' document click listeners would otherwise still fire
        const dom = new JSDOM('<!doctype html><html><body><a class="cta-button" href="#">Register</a></body></html>', { runScripts: 'outside-only', url: 'https://www.superlearneracademy.in/' });
        const w = dom.window;
        w.eval(read('script.js'));
        w.fbq = vi.fn(); w.gtag = vi.fn();
        const withForm = { ...paid, paidLeadForm: { ...paid.paidLeadForm, enabled: true, endpoint: 'https://script.google.com/macros/s/ABC/exec' } };
        expect(w.SLA.isPaidLeadFormActive(withForm, '')).toBe(true);
        w.SLA.initPaidCheckoutTracking(withForm);
        w.document.querySelector('.cta-button').click();
        expect(w.localStorage.getItem('sla_checkout_at')).toBeNull();
        expect(w.fbq).not.toHaveBeenCalled();
        expect(w.gtag).not.toHaveBeenCalled();
    });

    it('trackCheckoutStart (run when the form opens the checkout) marks the visit and reports it, no Lead', () => {
        window.fbq = vi.fn(); window.gtag = vi.fn();
        window.SLA.trackCheckoutStart(paid);
        const value = Number(paid.registration.price);
        expect(Number(localStorage.getItem('sla_checkout_at'))).toBeGreaterThan(0);
        expect(window.gtag).toHaveBeenCalledWith('event', 'begin_checkout', { currency: 'INR', value });
        expect(window.fbq).toHaveBeenCalledWith('trackCustom', 'RegisterClick', { currency: 'INR', value });
        expect(window.fbq).not.toHaveBeenCalledWith('track', 'Lead', expect.anything());
    });
});
