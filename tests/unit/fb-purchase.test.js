/**
 * Meta "Purchase" + "InitiateCheckout" (2026-12-14). Purchase is sent ONLY on thank-you.html?paid=1 after a payment
 * our backend verified (razorpay.js saves sessionStorage.sla_payment_id), never on a button click; value = site price,
 * eventID = payment id, once per payment. A Register / checkout start sends InitiateCheckout (+ the old RegisterClick).
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';

const read = (f) => readFileSync(resolve(__dirname, '../..', f), 'utf-8');
const data = JSON.parse(read('data.json'));
const paid = { ...data, freeSignup: { ...data.freeSignup, enabled: false }, registration: { ...data.registration, price: '51' } };
const free = { ...data, freeSignup: { ...data.freeSignup, enabled: true } };

describe('Meta Purchase after a verified payment', () => {
    beforeEach(() => {
        delete window.SLA; delete window.fbq; delete window.gtag;
        sessionStorage.clear(); localStorage.clear();
        document.body.innerHTML = ''; document.body.setAttribute('data-page', 'thank-you');
        new Function(read('script.js'))();
        window.fbq = vi.fn();
    });

    it('sends one Purchase worth the price, with the payment id as eventID', () => {
        sessionStorage.setItem('sla_payment_id', 'pay_ABC123');
        expect(window.SLA.trackFBPurchase(paid, '?paid=1')).toBe(true);
        expect(window.fbq).toHaveBeenCalledWith('track', 'Purchase', expect.objectContaining({ value: 51, currency: 'INR' }), { eventID: 'pay_ABC123' });
        expect(window.SLA.trackFBPurchase(paid, '?paid=1')).toBe(false); // reload: not again
        expect(window.fbq).toHaveBeenCalledTimes(1);
    });
    it('sends nothing without a verified payment id, without ?paid=1, or in free mode', () => {
        expect(window.SLA.trackFBPurchase(paid, '?paid=1')).toBe(false);
        sessionStorage.setItem('sla_payment_id', 'not-a-payment');
        expect(window.SLA.trackFBPurchase(paid, '?paid=1')).toBe(false);
        sessionStorage.setItem('sla_payment_id', 'pay_ABC123');
        expect(window.SLA.trackFBPurchase(paid, '')).toBe(false);
        expect(window.SLA.trackFBPurchase(free, '?paid=1')).toBe(false);
        expect(window.fbq).not.toHaveBeenCalled();
    });
    it('a Register click sends InitiateCheckout, never Purchase', () => {
        document.body.innerHTML = '<a class="cta-button" href="#x">Book</a>';
        document.body.removeAttribute('data-page');
        const sp = { ...paid, razorpay: { enabled: false }, paidLeadForm: { enabled: false } };
        window.SLA.initPaidCheckoutTracking(sp);
        document.querySelector('a').dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
        const names = window.fbq.mock.calls.map((c) => c[1]);
        expect(names).toContain('InitiateCheckout');
        expect(names).not.toContain('Purchase');
        expect(window.fbq).toHaveBeenCalledWith('track', 'InitiateCheckout', expect.objectContaining({ value: 51, currency: 'INR' }));
    });
});
