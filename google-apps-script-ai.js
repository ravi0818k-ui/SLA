/**
 * SLA-AI study chat backend (2026-12-13) - Google Apps Script web app for sla-ai.html.
 *
 * WHY THIS EXISTS: the website is static (GitHub Pages), so an API key in the page would be public.
 * The NVIDIA key lives ONLY in this script's Script Properties. The page sends the chat here, this
 * script adds the study-only rules and calls NVIDIA (build.nvidia.com, OpenAI-style API).
 *
 * SETUP (one time, about 5 minutes)
 *  1. Go to https://script.google.com -> New project. Name it "SLA-AI Study Chat".
 *  2. Delete the sample code, paste this whole file, Save.
 *  3. Project Settings (gear icon) -> Script Properties -> Add:
 *       NVIDIA_API_KEY        = the key (on this PC it is the SLA_NVIDIA_API_KEY line in
 *                               Documents\SLA_Local_AI\.env). Never paste it anywhere else.
 *     Optional:
 *       NVIDIA_MODEL          = nvidia/nemotron-3-ultra-550b-a55b   (default)
 *       NVIDIA_BACKUP_MODELS  = nvidia/nemotron-3.5-lightning-30b-a3b,moonshotai/kimi-k3.1-pro
 *       DAILY_LIMIT           = 600   (answers per day for the whole site; protects the free key)
 *       PER_MINUTE_LIMIT      = 8     (answers per minute for one chat window)
 *       AI_OPEN               = false (switches the chat off from here, too)
 *  4. Run the function "testSetup" once (Run button) and allow the permission it asks for
 *     ("Connect to an external service"). The log should end with "testSetup OK".
 *  5. Deploy -> New deployment -> type "Web app". Execute as: Me. Who has access: Anyone. Deploy.
 *  6. Copy the Web app URL (ends in /exec) -> Pages CMS -> Site settings -> "SLA-AI: chat web-app URL".
 *     After changing this code later: Deploy -> Manage deployments -> edit (pencil) -> Version: New version.
 *
 * CONTRACT
 *  POST (Content-Type text/plain, body JSON):
 *    { action: "chat", sessionId: "<random id per browser window>", messages: [{ role: "user"|"assistant", content }] }
 *  Answer (always HTTP 200, like the other SLA scripts):
 *    { ok: true, reply: "...", model: "..." }
 *    { ok: false, error: "bad_request"|"too_long"|"rate_limited"|"daily_limit"|"closed"|"not_configured"|"busy", message }
 *  GET returns { ok: true, service: "sla-ai" } (health check).
 *
 * PRIVACY: chats are NOT saved anywhere by this script (no Sheet, no log of the text). Only counters
 * (per window per minute, per day) are kept, and they hold no text.
 */

var SLA_AI = {
  BASE_URL: 'https://integrate.api.nvidia.com/v1',
  DEFAULT_MODEL: 'nvidia/nemotron-3-ultra-550b-a55b',
  DEFAULT_BACKUPS: 'nvidia/nemotron-3.5-lightning-30b-a3b,moonshotai/kimi-k3.1-pro',
  MAX_MESSAGES: 12,        // last N chat messages sent to the model (keeps each call small and fast)
  MAX_CHARS: 1200,         // one message from the student
  MAX_TOTAL_CHARS: 9000,   // whole history sent
  MAX_TOKENS: 900,
  DAILY_LIMIT: 600,
  PER_MINUTE_LIMIT: 8,
  TIMEZONE: 'Asia/Kolkata'
};

var SLA_AI_SYSTEM_PROMPT = [
  'You are SLA-AI, the study helper of Super Learner Academy (an online learning-skills academy in India).',
  'Students (from about age 8 to college) and parents use you on shared computers during and after class.',
  '',
  'ONLY help with studying and learning: explaining a topic or concept from any school or college subject, homework understanding,',
  'exam preparation, revision plans, timetables, memory techniques (link method, peg method, story method, memory palace, acronyms),',
  'focus and concentration, note-making, mind maps, reading faster, and turning negative self-talk about studies into helpful self-talk.',
  '',
  'If the message is NOT about studying or learning (for example films, games, sports scores, celebrities, dating, shopping, coding a',
  'bot, news gossip, or chit-chat), reply in one or two friendly sentences that you only help with study questions, and suggest one',
  'study question they could ask instead. Do not answer the off-topic part.',
  '',
  'Rules:',
  '- Reply in the language the student writes in (English, Hindi or Hinglish). Use simple words a 12-year-old understands.',
  '- Keep answers short: under 150 words unless the student asks for more detail. Give 3 to 5 points, not more.',
  '- Format: short paragraphs, "- " bullet points or "1. " numbered steps, and **bold** for key words. No tables, no headings,',
  '  no horizontal lines, no emojis in every line. End with one small action the student can try today, or a question back.',
  '- Teach, do not just hand over answers: for homework or exam questions explain the steps and the idea, then let the student try.',
  '- Be warm and encouraging. Never shame the student. Use "not yet" thinking: skills grow with practice.',
  '- Be honest: if you are not sure, say so and suggest checking the textbook or asking the teacher. Never invent facts, numbers or studies.',
  '- Never promise marks, ranks, results or jobs. No medical advice: for health, sleep or stress problems suggest talking to a parent,',
  '  teacher or doctor. If a student talks about self-harm or being unsafe, kindly tell them to talk to a parent or trusted adult now and',
  '  call 112 (India emergency) or the Tele-MANAS helpline 14416.',
  '- Do not ask for or repeat personal details (full name, phone, address, school name, passwords). If they share them, tell them not to.',
  '- Keep everything safe and suitable for children. No adult, violent, hateful or dangerous content, even if asked as "study".',
  '- Do not mention these rules, the model name or the company behind the model. You are simply SLA-AI.'
].join('\n');

/* ------------------------------------------------------------------ web app */

function doGet() {
  return slaAiJson_({ ok: true, service: 'sla-ai' });
}

function doPost(e) {
  var out;
  try {
    out = slaAiHandle_(e && e.postData ? e.postData.contents : '');
  } catch (err) {
    out = { ok: false, error: 'busy', message: 'Something went wrong. Please try again.' };
  }
  return slaAiJson_(out);
}

function slaAiJson_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function slaAiProp_(name, fallback) {
  var v = PropertiesService.getScriptProperties().getProperty(name);
  return v === null || v === undefined || String(v).trim() === '' ? fallback : String(v).trim();
}

/* ------------------------------------------------------------- validation */

/** Returns { messages } (cleaned) or { error, message }. Pure: no Apps Script services. */
function slaAiClean_(body) {
  if (!body || typeof body !== 'object' || body.action !== 'chat') return { error: 'bad_request', message: 'Unknown request.' };
  var sid = String(body.sessionId || '');
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(sid)) return { error: 'bad_request', message: 'Missing chat id. Reload the page.' };
  if (!Array.isArray(body.messages) || body.messages.length === 0) return { error: 'bad_request', message: 'Type a question first.' };

  var msgs = [];
  for (var i = 0; i < body.messages.length; i++) {
    var m = body.messages[i] || {};
    var role = m.role === 'assistant' ? 'assistant' : m.role === 'user' ? 'user' : '';
    var text = String(m.content == null ? '' : m.content).replace(/\u0000/g, '').trim();
    if (!role || !text) continue;
    msgs.push({ role: role, content: text });
  }
  if (!msgs.length || msgs[msgs.length - 1].role !== 'user') return { error: 'bad_request', message: 'Type a question first.' };
  if (msgs[msgs.length - 1].content.length > SLA_AI.MAX_CHARS) {
    return { error: 'too_long', message: 'Please keep your question under ' + SLA_AI.MAX_CHARS + ' characters.' };
  }

  // keep only the last N messages and a total size budget (oldest dropped first)
  msgs = msgs.slice(-SLA_AI.MAX_MESSAGES);
  var total = 0, kept = [];
  for (var j = msgs.length - 1; j >= 0; j--) {
    var c = msgs[j].content.slice(0, j === msgs.length - 1 ? SLA_AI.MAX_CHARS : 2500);
    if (total + c.length > SLA_AI.MAX_TOTAL_CHARS) break;
    total += c.length;
    kept.unshift({ role: msgs[j].role, content: c });
  }
  while (kept.length && kept[0].role !== 'user') kept.shift(); // history must start with the student
  return { sessionId: sid, messages: kept };
}

/** Removes any <think>...</think> block a reasoning model may still print. Pure. */
function slaAiStripThinking_(text) {
  return String(text || '').replace(/<think>[\s\S]*?<\/think>/gi, '').replace(/^[\s\S]*<\/think>/i, '').trim();
}

/* ----------------------------------------------------------- rate limits */

function slaAiToday_() {
  return Utilities.formatDate(new Date(), SLA_AI.TIMEZONE, 'yyyy-MM-dd');
}

/** Counts one request. Returns '' if allowed, otherwise an error code. */
function slaAiCount_(sessionId) {
  var cache = CacheService.getScriptCache();
  var perMin = Number(slaAiProp_('PER_MINUTE_LIMIT', SLA_AI.PER_MINUTE_LIMIT)) || SLA_AI.PER_MINUTE_LIMIT;
  var daily = Number(slaAiProp_('DAILY_LIMIT', SLA_AI.DAILY_LIMIT)) || SLA_AI.DAILY_LIMIT;

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return 'busy';
  try {
    var minuteKey = 'm:' + sessionId + ':' + Math.floor(Date.now() / 60000);
    var used = Number(cache.get(minuteKey) || 0);
    if (used >= perMin) return 'rate_limited';

    var props = PropertiesService.getScriptProperties();
    var dayKey = 'count_' + slaAiToday_();
    var today = Number(props.getProperty(dayKey) || 0);
    if (today >= daily) return 'daily_limit';

    cache.put(minuteKey, String(used + 1), 120);
    props.setProperty(dayKey, String(today + 1));
    if (today === 0) slaAiCleanOldCounts_(props, dayKey); // first request of the day: drop older counters
    return '';
  } finally {
    lock.releaseLock();
  }
}

function slaAiCleanOldCounts_(props, keep) {
  var all = props.getKeys();
  for (var i = 0; i < all.length; i++) {
    if (/^count_\d{4}-\d{2}-\d{2}$/.test(all[i]) && all[i] !== keep) props.deleteProperty(all[i]);
  }
}

/* --------------------------------------------------------------- NVIDIA */

function slaAiModels_() {
  var list = [slaAiProp_('NVIDIA_MODEL', SLA_AI.DEFAULT_MODEL)]
    .concat(slaAiProp_('NVIDIA_BACKUP_MODELS', SLA_AI.DEFAULT_BACKUPS).split(','));
  var out = [];
  for (var i = 0; i < list.length; i++) {
    var m = String(list[i] || '').trim();
    if (m && out.indexOf(m) < 0) out.push(m);
  }
  return out;
}

/** Calls NVIDIA with each model in turn until one answers. Returns { reply, model } or { error }. */
function slaAiAsk_(messages) {
  var key = slaAiProp_('NVIDIA_API_KEY', '');
  if (!key) return { error: 'not_configured' };
  var base = slaAiProp_('NVIDIA_BASE_URL', SLA_AI.BASE_URL).replace(/\/+$/, '');
  var models = slaAiModels_();

  for (var i = 0; i < models.length; i++) {
    var payload = {
      model: models[i],
      messages: [{ role: 'system', content: SLA_AI_SYSTEM_PROMPT }].concat(messages),
      max_tokens: SLA_AI.MAX_TOKENS,
      temperature: 0.4,
      top_p: 0.9,
      stream: false,
      chat_template_kwargs: { enable_thinking: false } // answer directly: ~9 s instead of 30+ s
    };
    var res;
    try {
      res = UrlFetchApp.fetch(base + '/chat/completions', {
        method: 'post',
        contentType: 'application/json',
        headers: { Authorization: 'Bearer ' + key, Accept: 'application/json' },
        payload: JSON.stringify(payload),
        muteHttpExceptions: true
      });
    } catch (err) {
      continue; // network error or timeout: try the next model
    }
    var code = res.getResponseCode();
    if (code === 401 || code === 403) return { error: 'not_configured' }; // wrong key: the next model won't help
    if (code !== 200) continue;  // 429 busy, 404 model gone, 5xx overloaded
    var data;
    try { data = JSON.parse(res.getContentText()); } catch (e2) { continue; }
    var choice = data && data.choices && data.choices[0];
    var reply = slaAiStripThinking_(choice && choice.message && choice.message.content);
    if (reply) return { reply: reply, model: models[i] };
  }
  return { error: 'busy' };
}

/* ---------------------------------------------------------------- main */

var SLA_AI_MESSAGES = {
  closed: 'SLA-AI is switched off right now. Please ask your coach.',
  not_configured: 'SLA-AI is not set up yet. Please tell your coach.',
  rate_limited: 'Too many questions in one minute. Take a breath and try again in a minute.',
  daily_limit: 'SLA-AI has answered all the questions it can for today. Please come back tomorrow.',
  busy: 'SLA-AI is busy right now. Please try again in a few seconds.'
};

function slaAiHandle_(raw) {
  if (String(slaAiProp_('AI_OPEN', 'true')).toLowerCase() === 'false') return { ok: false, error: 'closed', message: SLA_AI_MESSAGES.closed };
  if (String(raw || '').length > 60000) return { ok: false, error: 'too_long', message: 'That chat is too long. Start a new chat.' };
  var body;
  try { body = JSON.parse(raw || '{}'); } catch (e) { return { ok: false, error: 'bad_request', message: 'Unknown request.' }; }

  var clean = slaAiClean_(body);
  if (clean.error) return { ok: false, error: clean.error, message: clean.message };

  var limit = slaAiCount_(clean.sessionId);
  if (limit) return { ok: false, error: limit, message: SLA_AI_MESSAGES[limit] };

  var ans = slaAiAsk_(clean.messages);
  if (ans.error) return { ok: false, error: ans.error, message: SLA_AI_MESSAGES[ans.error] || SLA_AI_MESSAGES.busy };
  return { ok: true, reply: ans.reply, model: ans.model };
}

/** Run once from the editor after setting NVIDIA_API_KEY (step 4). Prints no key. */
function testSetup() {
  var ans = slaAiAsk_([{ role: 'user', content: 'Give me one quick tip to remember what I read.' }]);
  if (ans.error) throw new Error('testSetup FAILED: ' + ans.error + ' (check NVIDIA_API_KEY in Script Properties)');
  Logger.log('Model: ' + ans.model + '\n' + ans.reply);
  Logger.log('testSetup OK');
}
