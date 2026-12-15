// Runs google-apps-script-ai.js in Node with small fakes for the Apps Script services it uses (2026-12-13).
// Used by scripts/sla-ai-dev-server.mjs (real NVIDIA calls) and tests/unit/sla-ai.test.js (fake calls),
// so both exercise the exact code that is pasted into Apps Script.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/**
 * @param {object} o
 * @param {Record<string,string>} [o.props]  Script Properties
 * @param {(url:string, opts:object)=>{code:number,text:string}} o.fetch  synchronous HTTP (like UrlFetchApp)
 * @param {()=>number} [o.now]  clock for the per-minute limit
 */
export function loadAiScript({ props = {}, fetch, now } = {}) {
    const store = { ...props };
    const cache = new Map();
    const fakes = {
        PropertiesService: {
            getScriptProperties: () => ({
                getProperty: (k) => (k in store ? store[k] : null),
                setProperty: (k, v) => { store[k] = String(v); },
                deleteProperty: (k) => { delete store[k]; },
                getKeys: () => Object.keys(store)
            })
        },
        CacheService: { getScriptCache: () => ({ get: (k) => (cache.has(k) ? cache.get(k) : null), put: (k, v) => { cache.set(k, String(v)); } }) },
        LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} }) },
        Utilities: {
            formatDate: (d, tz) => new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d)
        },
        ContentService: {
            MimeType: { JSON: 'application/json' },
            createTextOutput: (s) => ({ text: s, setMimeType() { return this; }, getContent() { return this.text; } })
        },
        UrlFetchApp: {
            fetch: (url, opts) => {
                const r = fetch(url, opts);
                return { getResponseCode: () => r.code, getContentText: () => r.text };
            }
        },
        Logger: { log: () => {} },
        Date: now ? class extends Date { constructor(...a) { super(...(a.length ? a : [now()])); } static now() { return now(); } } : Date
    };
    const names = Object.keys(fakes);
    const src = fs.readFileSync(path.join(ROOT, 'google-apps-script-ai.js'), 'utf8');
    const api = new Function(...names, src +
        '\nreturn { SLA_AI, SLA_AI_SYSTEM_PROMPT, SLA_AI_REWRITE_PROMPT, slaAiClean_, slaAiStripThinking_, slaAiHandle_, slaAiModels_, doPost, doGet };')(...names.map((n) => fakes[n]));
    return { api, store, cache };
}
