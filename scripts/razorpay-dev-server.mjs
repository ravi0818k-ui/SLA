// Local Razorpay test server (2026-12-12): `npm run pay:dev`, then open http://localhost:8790/
//
// The live site is static (GitHub Pages) and its payment backend is the Google Apps Script google-apps-script-razorpay.js.
// This server lets you try the whole flow on your PC with the TEST keys before deploying that script:
//   - serves the site files from this folder;
//   - serves site-settings.json with freeBatch false + paymentGateway "razorpay" + razorpayEndpoint "/api/razorpay",
//     so every Book button opens the lead form -> Razorpay modal (nothing is written to the real site-settings.json);
//   - POST /api/razorpay { action: "create-order" | "verify-payment" }  (same contract as the Apps Script), plus the
//     aliases POST /api/create-order and POST /api/verify-payment. Real HTTP status codes here (400 / 401 / 500).
// Keys come from .env (git-ignored): RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET. The secret never leaves this process.
// No npm packages needed (Node 18+: fetch + crypto built in).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.PORT) || 8790;
const API = 'https://api.razorpay.com/v1';
const MIN_PAISE = 100;
const MAX_RUPEES = 10000;

export function loadEnv(file = path.join(ROOT, '.env')) {
    const out = {};
    if (!fs.existsSync(file)) return out;
    for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
        const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
        if (m) out[m[1]] = m[2].replace(/^["']|["']$/g, '');
    }
    return out;
}

export function toPaise(rupees) {
    const s = String(rupees ?? '').trim();
    if (!/^[0-9]{1,5}$/.test(s) || Number(s) > MAX_RUPEES) return 0;
    return Number(s) * 100;
}

export function signatureOk(orderId, paymentId, signature, secret) {
    if (!orderId || !paymentId || !signature || !secret) return false;
    const expected = crypto.createHmac('sha256', secret).update(`${orderId}|${paymentId}`).digest('hex');
    const got = String(signature).trim().toLowerCase();
    return expected.length === got.length && crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(got));
}

const env = { ...loadEnv(), ...process.env };
const KEY_ID = String(env.RAZORPAY_KEY_ID || '').trim();
const KEY_SECRET = String(env.RAZORPAY_KEY_SECRET || '').trim();
const auth = 'Basic ' + Buffer.from(`${KEY_ID}:${KEY_SECRET}`).toString('base64');

function readSettings() {
    try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'site-settings.json'), 'utf8')); } catch { return {}; }
}

async function createOrder(b) {
    if (!KEY_ID || !KEY_SECRET) return [500, { ok: false, status: 500, error: 'not_configured', message: 'RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET missing in .env' }];
    const amount = toPaise(process.env.PRICE_RUPEES || readSettings().price);
    if (!(amount >= MIN_PAISE)) return [400, { ok: false, status: 400, error: 'bad_amount', message: 'Amount must be at least 100 paise' }];
    const clip = (v, n) => String(v ?? '').trim().slice(0, n);
    const body = {
        amount, currency: 'INR',
        receipt: 'sla_dev_' + Date.now().toString(36),
        notes: { name: clip(b.name, 60), whatsapp: clip(b.phone, 10), email: clip(b.email, 80), page: clip(b.page, 120), lead_id: clip(b.leadId, 40) }
    };
    let r, res;
    try {
        r = await fetch(`${API}/orders`, { method: 'POST', headers: { Authorization: auth, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
        res = await r.json().catch(() => ({}));
    } catch (e) {
        return [500, { ok: false, status: 500, error: 'razorpay_unreachable', message: String(e.message || e) }];
    }
    if (r.status === 401) return [401, { ok: false, status: 401, error: 'auth', message: 'Razorpay rejected the API keys' }];
    if (!r.ok || !res.id) return [500, { ok: false, status: 500, error: 'razorpay_error', message: res?.error?.description || `HTTP ${r.status}` }];
    return [200, { ok: true, status: 200, order_id: res.id, amount: res.amount, currency: res.currency, key_id: KEY_ID }];
}

function verifyPayment(b) {
    const o = b.razorpay_order_id, p = b.razorpay_payment_id, s = b.razorpay_signature;
    if (!o || !p || !s) return [400, { ok: false, status: 400, error: 'missing_fields' }];
    if (!KEY_SECRET) return [500, { ok: false, status: 500, error: 'not_configured' }];
    if (!signatureOk(o, p, s, KEY_SECRET)) return [400, { ok: false, status: 400, error: 'signature_mismatch' }];
    console.log(`[pay:dev] VERIFIED payment ${p} for order ${o}`);
    return [200, { ok: true, status: 200, payment_id: p, order_id: o }];
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.mp4': 'video/mp4' };

function send(res, code, obj) {
    res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(obj));
}

function serveStatic(req, res) {
    const url = new URL(req.url, 'http://localhost');
    let rel = decodeURIComponent(url.pathname);
    if (rel === '/site-settings.json') {
        const s = { ...readSettings(), freeBatch: false, paymentGateway: 'razorpay', razorpayEndpoint: '/api/razorpay' };
        return send(res, 200, s);
    }
    if (rel.endsWith('/')) rel += 'index.html';
    const file = path.normalize(path.join(ROOT, rel));
    if (!file.startsWith(ROOT) || /[\\/]\.(env|git)/.test(file.slice(ROOT.length))) { res.writeHead(403); return res.end('Forbidden'); }
    fs.readFile(file, (err, buf) => {
        if (err) { res.writeHead(404); return res.end('Not found'); }
        res.writeHead(200, { 'Content-Type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store' });
        res.end(buf);
    });
}

export function createServer() {
    return http.createServer((req, res) => {
        const p = new URL(req.url, 'http://localhost').pathname;
        if (req.method === 'POST' && /^\/api\/(razorpay|create-order|verify-payment)$/.test(p)) {
            let raw = '';
            req.on('data', (c) => { raw += c; if (raw.length > 20000) req.destroy(); });
            req.on('end', async () => {
                let b = {};
                try { b = JSON.parse(raw || '{}'); } catch { return send(res, 400, { ok: false, status: 400, error: 'bad_json' }); }
                const action = p === '/api/create-order' ? 'create-order' : p === '/api/verify-payment' ? 'verify-payment' : b.action;
                const [code, out] = action === 'create-order' ? await createOrder(b)
                    : action === 'verify-payment' ? verifyPayment(b)
                        : [400, { ok: false, status: 400, error: 'unknown_action' }];
                send(res, code, out);
            });
            return;
        }
        if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }
        serveStatic(req, res);
    });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    if (!KEY_ID || !KEY_SECRET) console.warn('[pay:dev] .env has no RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET: orders will fail.');
    createServer().listen(PORT, () => {
        console.log(`[pay:dev] ${KEY_ID.startsWith('rzp_live_') ? 'LIVE' : 'TEST'} keys · http://localhost:${PORT}/  (paid mode + Razorpay forced on for this server only)`);
    });
}
