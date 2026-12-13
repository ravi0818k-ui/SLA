// Local SLA-AI test server (2026-12-13): `npm run ai:dev`, then open http://localhost:8791/sla-ai.html
//
// The live chat backend is the Google Apps Script google-apps-script-ai.js. This server runs THAT SAME FILE in Node
// (scripts/gas-ai-sandbox.mjs fakes the Apps Script services) so you can try the page with real answers before deploying:
//   - serves the site files from this folder (blocks /.env);
//   - serves site-settings.json with aiChatOpen true + aiChatEndpoint "/api/sla-ai" (the real file is not changed);
//   - POST /api/sla-ai -> the Apps Script doPost().
// The NVIDIA key is read from (first found): env NVIDIA_API_KEY, the git-ignored .env (NVIDIA_API_KEY=...), or the file in
// env SLA_AI_ENV_FILE (line SLA_NVIDIA_API_KEY=...). It is never printed or sent to the browser.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { loadAiScript } from './gas-ai-sandbox.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.PORT) || 8791;

function loadEnv(file) {
    const out = {};
    if (!file || !fs.existsSync(file)) return out;
    for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
        const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
        if (m) out[m[1]] = m[2].replace(/^["']|["']$/g, '');
    }
    return out;
}

const local = loadEnv(path.join(ROOT, '.env'));
const extra = loadEnv(process.env.SLA_AI_ENV_FILE);
const props = {
    NVIDIA_API_KEY: process.env.NVIDIA_API_KEY || local.NVIDIA_API_KEY || extra.SLA_NVIDIA_API_KEY || '',
    NVIDIA_MODEL: process.env.NVIDIA_MODEL || local.NVIDIA_MODEL || '',
    NVIDIA_BACKUP_MODELS: process.env.NVIDIA_BACKUP_MODELS || local.NVIDIA_BACKUP_MODELS || ''
};

// UrlFetchApp.fetch is synchronous; do the same with a short child process (dev only).
function syncFetch(url, opts) {
    const child = `let d='';process.stdin.on('data',c=>d+=c).on('end',async()=>{const o=JSON.parse(d);try{const r=await fetch(o.url,{method:'POST',headers:{...o.headers,'Content-Type':o.contentType},body:o.payload,signal:AbortSignal.timeout(90000)});process.stdout.write(JSON.stringify({code:r.status,text:await r.text()}));}catch(e){process.stdout.write(JSON.stringify({code:599,text:String(e.message)}));}});`;
    const r = spawnSync(process.execPath, ['-e', child], { input: JSON.stringify({ url, ...opts }), maxBuffer: 8 << 20 });
    try { return JSON.parse(String(r.stdout)); } catch { return { code: 599, text: 'child failed' }; }
}

const { api } = loadAiScript({ props, fetch: syncFetch });

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
    '.ico': 'image/x-icon', '.pdf': 'application/pdf', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8' };

const server = http.createServer((req, res) => {
    const url = new URL(req.url, `http://localhost:${PORT}`);
    if (req.method === 'POST' && url.pathname === '/api/sla-ai') {
        let body = '';
        req.on('data', (c) => { body += c; if (body.length > 70000) req.destroy(); });
        req.on('end', () => {
            const t = Date.now();
            const out = api.doPost({ postData: { contents: body } }).getContent();
            const o = JSON.parse(out);
            console.log(`${new Date().toLocaleTimeString()} /api/sla-ai ${o.ok ? 'ok ' + o.model : 'error ' + o.error} ${Date.now() - t} ms`);
            res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
            res.end(out);
        });
        return;
    }
    let p = decodeURIComponent(url.pathname);
    if (p.endsWith('/')) p += 'index.html';
    if (/(^|\/)\.(env|git)/.test(p)) { res.writeHead(404); return res.end('Not found'); }
    if (p === '/site-settings.json') {
        let s = {};
        try { s = JSON.parse(fs.readFileSync(path.join(ROOT, 'site-settings.json'), 'utf8')); } catch { /* empty */ }
        s.aiChatOpen = true; s.aiChatEndpoint = '/api/sla-ai';
        res.writeHead(200, { 'Content-Type': TYPES['.json'], 'Cache-Control': 'no-store' });
        return res.end(JSON.stringify(s));
    }
    const file = path.join(ROOT, p);
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
});

server.listen(PORT, () => {
    console.log(`SLA-AI dev server: http://localhost:${PORT}/sla-ai.html`);
    console.log(props.NVIDIA_API_KEY ? 'NVIDIA key: found (not shown)' : 'NVIDIA key: MISSING (set NVIDIA_API_KEY, .env, or SLA_AI_ENV_FILE) - chat will say "not set up"');
});
