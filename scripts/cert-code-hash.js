#!/usr/bin/env node
// Make the hash for a new certificate session code (get-certificate.html).
//   node scripts/cert-code-hash.js BRIGHT5127
// Paste the printed codeHash into data.json -> certificate.sessions[] with the workshop title and date.
// The code itself never goes into the repo: only this hash does. Letters and numbers only; case and dashes don't matter.
const crypto = require('crypto');
const raw = process.argv.slice(2).join(' ');
const code = raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
if (code.length < 6) {
    console.error('Usage: node scripts/cert-code-hash.js YOURCODE   (at least 6 letters/numbers, e.g. BRIGHT5127)');
    process.exit(1);
}
const hash = crypto.createHash('sha256').update('sla-cert:' + code, 'utf8').digest('hex');
console.log('code (normalised):', code);
console.log('codeHash:', hash);
console.log('\ndata.json example:\n' + JSON.stringify({ codeHash: hash, workshop: 'Memory, Focus & Smart Revision', date: 'YYYY-MM-DD', openUntil: 'YYYY-MM-DD' }, null, 4));
