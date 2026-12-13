/**
 * SLA-AI page (sla-ai.html, 2026-12-13): window.SLAAI
 *
 * 1) Mindset Switch: 10 scenario questions. Each has 4 thoughts: one "growth" (the helpful "not yet" thought) and three
 *    traps: "fixed" (today's result = forever), "fake" (fake positive that skips the work) and "blame" (blame / avoid).
 *    Options are shuffled each time; feedback explains every pick. Runs fully in the browser, nothing is sent.
 *    Copy rules: no school subject names, no invented numbers or studies, no promises of marks.
 * 2) Ask SLA-AI: study-only chat. POSTs { action:"chat", sessionId, messages } as text/plain (no CORS pre-flight) to
 *    site-settings.json -> aiChatEndpoint (google-apps-script-ai.js, which holds the NVIDIA key and the study-only rules).
 *    One chat per browser window/tab: sessionStorage "sla_ai_chat" (a new window = a new chat; reload keeps it).
 *    aiChatOpen === false closes the chat. Local test: npm run ai:dev (endpoint /api/sla-ai, localhost only).
 * Answers are rendered with textContent only (a tiny **bold** / list / heading parser), never innerHTML.
 */
(function () {
    'use strict';

    var TRAPS = {
        fixed: { label: 'Fixed-mindset trap', why: 'It treats today as forever. Skills grow with practice, so "can\'t" is really "not yet".' },
        fake: { label: 'Fake-positive trap', why: 'It sounds confident but skips the work, so nothing actually gets better.' },
        blame: { label: 'Blame / avoid trap', why: 'It hands your power to someone or something else, so you stop trying.' }
    };

    var QUESTIONS = [
        {
            icon: '📉', title: 'The class test',
            situation: 'You got low marks in a class test.',
            voice: 'I\'m just not smart.',
            options: {
                growth: 'I\'m not good at this yet. I\'ll check my mistakes and practise those parts.',
                fixed: 'Some people are born smart. I\'m not one of them.',
                fake: 'Marks don\'t matter. I\'m already great, I don\'t need to practise.',
                blame: 'The test was unfair. Next time I just won\'t care.'
            },
            why: 'One small word, "yet", turns a full stop into a next step. Your mistakes show you exactly what to practise.'
        },
        {
            icon: '🧠', title: 'Forgot it all',
            situation: 'You read a chapter last night. This morning you remember almost nothing.',
            voice: 'I have a bad memory.',
            options: {
                growth: 'Memory is a skill. I\'ll turn the key points into pictures and revise them again tomorrow.',
                fixed: 'My memory is weak. That\'s just how my brain is.',
                fake: 'It will come back in the exam somehow. No need to revise.',
                blame: 'The book is boring, that\'s why. Not my problem.'
            },
            why: 'Everyone forgets without revision. A memory technique plus revising again makes it stick.'
        },
        {
            icon: '📱', title: 'The phone pull',
            situation: 'You sit down to study, but after five minutes you pick up your phone.',
            voice: 'I can\'t concentrate. I\'m just like this.',
            options: {
                growth: 'Focus can be trained. I\'ll keep my phone in another room and start with one short focus block.',
                fixed: 'Some people can focus. I never will.',
                fake: 'I can study and scroll at the same time. It\'s fine.',
                blame: 'My phone keeps distracting me. There\'s nothing I can do.'
            },
            why: 'Focus grows like a muscle: remove the distraction, start small, then make the blocks longer.'
        },
        {
            icon: '👥', title: 'The fast friend',
            situation: 'Your friend understood a topic in one go. You needed three tries.',
            voice: 'Everyone is better than me.',
            options: {
                growth: 'We all learn at different speeds. I\'ll compare myself with my yesterday, not with my friend.',
                fixed: 'I\'m slow. I\'ll always be behind.',
                fake: 'I understood it better than them anyway.',
                blame: 'They must have a tutor. That\'s the only reason.'
            },
            why: 'Your race is with yesterday\'s you. Needing three tries means you didn\'t give up.'
        },
        {
            icon: '📚', title: 'The huge syllabus',
            situation: 'Exams are close and the syllabus looks huge.',
            voice: 'It\'s too much. I can\'t finish.',
            options: {
                growth: 'I\'ll break it into small parts and finish one part today.',
                fixed: 'I\'ll fail anyway, so why even start?',
                fake: 'I\'ll do everything in the last two nights. Easy.',
                blame: 'They gave us too much. It\'s their fault if I can\'t do it.'
            },
            why: 'A big task becomes doable when you cut it into small daily steps and start with the first one.'
        },
        {
            icon: '✋', title: 'The wrong answer',
            situation: 'You gave a wrong answer in class and a few classmates laughed.',
            voice: 'I\'ll never raise my hand again.',
            options: {
                growth: 'Mistakes are how I learn. Asking and answering helps me learn faster.',
                fixed: 'I\'m the weak one in class. Better to stay quiet.',
                fake: 'I was actually right. They just didn\'t get it.',
                blame: 'This class is full of mean people. I won\'t take part any more.'
            },
            why: 'Every expert was once a beginner who asked questions. Speaking up is how you find and fix gaps.'
        },
        {
            icon: '🛠️', title: 'The new technique',
            situation: 'You tried a new memory technique once. It felt slow and confusing.',
            voice: 'These techniques don\'t work for me.',
            options: {
                growth: 'New skills feel slow at first. I\'ll practise it a few more times before I decide.',
                fixed: 'Techniques only work for clever people, not for me.',
                fake: 'I don\'t need techniques. My way is already perfect.',
                blame: 'It was explained badly, so it\'s useless.'
            },
            why: 'Like learning to ride a cycle, a technique feels clumsy before it feels easy. Practice makes it natural.'
        },
        {
            icon: '🧩', title: 'Stuck on a hard topic',
            situation: 'A chapter is really difficult and you are stuck.',
            voice: 'This is too hard for me.',
            options: {
                growth: 'This is hard right now. I\'ll try another way: draw it, watch an explanation, or ask for help.',
                fixed: 'My brain can\'t handle hard things.',
                fake: 'I\'ll skip it. It won\'t come in the exam anyway.',
                blame: 'Whoever wrote this chapter made it impossible.'
            },
            why: '"Hard" means you are learning something new. Changing the method often unlocks it.'
        },
        {
            icon: '💬', title: 'The feedback',
            situation: 'Your parent says your result could have been better.',
            voice: 'I\'m a failure.',
            options: {
                growth: 'One result is not who I am. What is one thing I can change next time?',
                fixed: 'I always disappoint everyone.',
                fake: 'My result was perfect. They just don\'t understand.',
                blame: 'They never understand me, so I\'ll stop trying.'
            },
            why: 'Feedback is information, not a label. Pick one thing to improve and start there.'
        },
        {
            icon: '😰', title: 'Exam morning',
            situation: 'It\'s exam morning and your heart is beating fast.',
            voice: 'I\'ll go blank.',
            options: {
                growth: 'Feeling nervous means I care. I\'ll take a few slow breaths and start with what I know.',
                fixed: 'I always go blank in exams. It will happen again.',
                fake: 'Nervous? Not me. I\'ll ignore it and rush through.',
                blame: 'The exam system is the problem. Nothing I do will help.'
            },
            why: 'Slow breathing calms your body, and starting with questions you know builds confidence for the rest.'
        }
    ];

    var KINDS = ['growth', 'fixed', 'fake', 'blame'];
    var LETTERS = ['A', 'B', 'C', 'D'];

    /** Fisher-Yates copy. rand() defaults to Math.random (tests pass their own). */
    function shuffle(list, rand) {
        var a = list.slice(), r = rand || Math.random;
        for (var i = a.length - 1; i > 0; i--) {
            var j = Math.floor(r() * (i + 1)), t = a[i];
            a[i] = a[j]; a[j] = t;
        }
        return a;
    }

    function scoreMessage(score, total) {
        total = total || QUESTIONS.length;
        if (score >= total) return { badge: '🏆', title: 'Mindset Master!', text: 'You picked the helpful thought every time. Now use these lines when your inner voice gets loud.' };
        if (score >= Math.ceil(total * 0.7)) return { badge: '🌟', title: 'Great switcher!', text: 'You already spot most traps. Read the lines below once more and keep them handy.' };
        if (score >= Math.ceil(total * 0.4)) return { badge: '🌱', title: 'Growing nicely!', text: 'You are learning to catch the traps. Try again tomorrow and watch your score grow.' };
        return { badge: '💪', title: 'Good start!', text: 'Switching thoughts is a skill too, and it gets easier with practice. Read the helpful lines below and try again.' };
    }

    // ------------------------------------------------------------------ answer formatting (no innerHTML)
    /** Splits an answer into blocks: { type: 'p'|'h'|'ul'|'ol', text?|items? }. Pure. */
    function parseBlocks(text) {
        var lines = String(text || '').replace(/\r\n?/g, '\n').split('\n'), out = [], cur = null, para = [];
        function flushPara() { if (para.length) { out.push({ type: 'p', text: para.join(' ') }); para = []; } }
        function flushList() { if (cur) { out.push(cur); cur = null; } }
        for (var i = 0; i < lines.length; i++) {
            var l = lines[i].trim().replace(/^>\s?/, ''), m;
            if (/^(?:-{3,}|\*{3,}|_{3,})$/.test(l) || /^\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?$/.test(l)) continue; // rules + table separators
            if (/^\|.*\|$/.test(l)) { // a table row becomes a bullet: "a | b" -> "a: b"
                var cells = l.slice(1, -1).split('|').map(function (c) { return c.trim(); }).filter(Boolean);
                flushPara(); if (!cur || cur.type !== 'ul') { flushList(); cur = { type: 'ul', items: [] }; } cur.items.push(cells.join(': ')); continue;
            }
            if (!l) { flushPara(); flushList(); continue; }
            if ((m = l.match(/^#{1,6}\s+(.*)$/))) { flushPara(); flushList(); out.push({ type: 'h', text: m[1] }); continue; }
            if ((m = l.match(/^(?:[-*•])\s+(.*)$/))) { flushPara(); if (!cur || cur.type !== 'ul') { flushList(); cur = { type: 'ul', items: [] }; } cur.items.push(m[1]); continue; }
            if ((m = l.match(/^\d{1,2}[.)]\s+(.*)$/))) { flushPara(); if (!cur || cur.type !== 'ol') { flushList(); cur = { type: 'ol', items: [] }; } cur.items.push(m[1]); continue; }
            flushList(); para.push(l);
        }
        flushPara(); flushList();
        return out;
    }

    /** "a **b** `c` *d*" -> [{text:'a '},{text:'b',bold:true},{text:' '},{text:'c',code:true},{text:' '},{text:'d',em:true}]. Pure. */
    function inlineParts(text) {
        var s = String(text || ''), out = [], re = /\*\*([^*]+)\*\*|`([^`]+)`|\*([^*\s](?:[^*]*[^*\s])?)\*/g, last = 0, m;
        while ((m = re.exec(s))) {
            if (m.index > last) out.push({ text: s.slice(last, m.index) });
            out.push(m[1] !== undefined ? { text: m[1], bold: true } : m[2] !== undefined ? { text: m[2], code: true } : { text: m[3], em: true });
            last = re.lastIndex;
        }
        if (last < s.length) out.push({ text: s.slice(last) });
        return out;
    }

    function inlineInto(el, text) {
        inlineParts(text).forEach(function (p) {
            var node = p.bold ? document.createElement('strong') : p.code ? document.createElement('code') : p.em ? document.createElement('em') : null;
            if (node) { node.textContent = p.text; el.appendChild(node); }
            else el.appendChild(document.createTextNode(p.text));
        });
        return el;
    }

    function renderAnswer(text) {
        var frag = document.createDocumentFragment();
        parseBlocks(text).forEach(function (b) {
            if (b.type === 'ul' || b.type === 'ol') {
                var list = document.createElement(b.type);
                b.items.forEach(function (it) { list.appendChild(inlineInto(document.createElement('li'), it)); });
                frag.appendChild(list);
            } else {
                frag.appendChild(inlineInto(document.createElement(b.type === 'h' ? 'h4' : 'p'), b.text));
            }
        });
        return frag;
    }

    // ------------------------------------------------------------------ chat helpers (pure)
    var MAX_QUESTIONS = 20, MAX_CHARS = 1200, SEND_LAST = 12, STORE = 'sla_ai_chat';

    function validEndpoint(u, host) {
        u = String(u || '').trim();
        if (/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]{20,}\/exec$/.test(u)) return u;
        if (u === '/api/sla-ai' && /^(localhost|127\.0\.0\.1)$/.test(String(host || ''))) return u; // npm run ai:dev
        return '';
    }

    function newSessionId(rand) {
        var r = rand || Math.random, abc = 'abcdefghijkmnpqrstuvwxyz23456789', s = 'w';
        try {
            if (!rand && window.crypto && window.crypto.getRandomValues) {
                var b = new Uint8Array(20); window.crypto.getRandomValues(b);
                for (var i = 0; i < b.length; i++) s += abc.charAt(b[i] % abc.length);
                return s;
            }
        } catch (e) { /* fall through */ }
        for (var k = 0; k < 20; k++) s += abc.charAt(Math.floor(r() * abc.length));
        return s;
    }

    /** What is sent: the last SEND_LAST messages, starting with a user message. Pure. */
    function historyToSend(messages) {
        var list = (messages || []).filter(function (m) { return m && (m.role === 'user' || m.role === 'assistant') && m.content; })
            .map(function (m) { return { role: m.role, content: String(m.content) }; }).slice(-SEND_LAST);
        while (list.length && list[0].role !== 'user') list.shift();
        return list;
    }

    function countQuestions(messages) {
        return (messages || []).filter(function (m) { return m && m.role === 'user'; }).length;
    }

    var STARTERS = [
        'Make me a 7-day revision plan for my exams',
        'Explain a topic in simple words (I\'ll type the topic)',
        'How can I remember a list of 10 points?',
        'I can\'t focus for long. What should I do?',
        'Quiz me with 5 questions on a topic I choose',
        'How do I make a mind map of a chapter?'
    ];

    function track(name, params) {
        try { if (typeof window.gtag === 'function') window.gtag('event', name, params || {}); } catch (e) { /* ignore */ }
    }

    // ------------------------------------------------------------------ UI
    function el(tag, cls, text) {
        var n = document.createElement(tag);
        if (cls) n.className = cls;
        if (text != null) n.textContent = text;
        return n;
    }

    function initTabs(root) {
        var tabs = root.querySelectorAll('[data-ai-tab]');
        function show(name, focus) {
            Array.prototype.forEach.call(tabs, function (t) {
                var on = t.getAttribute('data-ai-tab') === name;
                t.classList.toggle('is-active', on);
                t.setAttribute('aria-selected', on ? 'true' : 'false');
                t.tabIndex = on ? 0 : -1;
                document.getElementById(t.getAttribute('aria-controls')).hidden = !on;
                if (on && focus) t.focus();
            });
            if (name === 'chat') { var i = document.getElementById('ai-input'); if (i && !focus) setTimeout(function () { i.focus(); }, 50); }
        }
        Array.prototype.forEach.call(tabs, function (t, idx) {
            t.addEventListener('click', function () { show(t.getAttribute('data-ai-tab')); });
            t.addEventListener('keydown', function (e) {
                if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
                var next = tabs[(idx + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
                show(next.getAttribute('data-ai-tab'), true);
            });
        });
        if (location.hash === '#ask') show('chat');
        return show;
    }

    function initQuiz(showTab) {
        var start = document.getElementById('ai-quiz-start'), box = document.getElementById('ai-quiz-q'), done = document.getElementById('ai-quiz-done');
        var idx = 0, score = 0, order = [];

        function begin() {
            idx = 0; score = 0;
            order = QUESTIONS.map(function (q) { return shuffle(KINDS); });
            start.hidden = true; done.hidden = true; box.hidden = false;
            track('sla_ai_quiz_start');
            renderQ();
        }

        function renderQ() {
            var q = QUESTIONS[idx];
            box.textContent = '';
            var bar = el('div', 'ai-progress');
            bar.appendChild(el('span', 'ai-progress-text', 'Question ' + (idx + 1) + ' of ' + QUESTIONS.length));
            var track_ = el('span', 'ai-progress-bar'); var fill = el('span', 'ai-progress-fill');
            fill.style.width = Math.round((idx / QUESTIONS.length) * 100) + '%';
            track_.appendChild(fill); bar.appendChild(track_);
            bar.appendChild(el('span', 'ai-progress-score', '⭐ ' + score));
            box.appendChild(bar);

            var scene = el('div', 'ai-scene');
            scene.appendChild(el('span', 'ai-scene-icon', q.icon));
            var st = el('div');
            st.appendChild(el('p', 'ai-scene-title', q.title));
            st.appendChild(el('p', 'ai-scene-text', q.situation));
            var voice = el('p', 'ai-voice'); voice.appendChild(el('span', 'ai-voice-label', 'Your inner voice says: '));
            voice.appendChild(el('q', null, q.voice)); st.appendChild(voice);
            scene.appendChild(st); box.appendChild(scene);

            var ask = el('h2', 'ai-ask', 'Which thought will help you most?');
            ask.tabIndex = -1; box.appendChild(ask);
            var opts = el('div', 'ai-options'); opts.setAttribute('role', 'group'); opts.setAttribute('aria-label', 'Choose one thought');
            order[idx].forEach(function (kind, i) {
                var b = el('button', 'ai-option'); b.type = 'button'; b.setAttribute('data-kind', kind);
                b.appendChild(el('span', 'ai-option-letter', LETTERS[i]));
                b.appendChild(el('span', 'ai-option-text', q.options[kind]));
                b.addEventListener('click', function () { pick(kind, opts); });
                opts.appendChild(b);
            });
            box.appendChild(opts);
            box.appendChild(el('div', 'ai-feedback'));
            if (idx > 0) ask.focus();
        }

        function pick(kind, opts) {
            var q = QUESTIONS[idx], right = kind === 'growth';
            if (right) score++;
            Array.prototype.forEach.call(opts.children, function (b) {
                var k = b.getAttribute('data-kind');
                b.disabled = true;
                if (k === 'growth') b.classList.add('is-right');
                else if (k === kind) b.classList.add('is-wrong');
                b.appendChild(el('span', 'ai-option-tag', k === 'growth' ? 'Helpful thought' : TRAPS[k].label));
            });
            var fb = box.querySelector('.ai-feedback');
            fb.className = 'ai-feedback ' + (right ? 'is-right' : 'is-wrong');
            fb.setAttribute('role', 'status');
            fb.appendChild(el('p', 'ai-fb-head', right ? '✅ Great switch!' : '🔄 ' + TRAPS[kind].label));
            if (!right) fb.appendChild(el('p', null, TRAPS[kind].why));
            var help = el('p'); help.appendChild(el('strong', null, 'Helpful thought: ')); help.appendChild(document.createTextNode(q.options.growth)); fb.appendChild(help);
            fb.appendChild(el('p', 'ai-fb-why', q.why));
            var next = el('button', 'b-btn b-btn-primary ai-next', idx + 1 < QUESTIONS.length ? 'Next question →' : 'See my result →');
            next.type = 'button';
            next.addEventListener('click', function () { idx++; if (idx < QUESTIONS.length) renderQ(); else finish(); });
            fb.appendChild(next);
            var sc = box.querySelector('.ai-progress-score'); if (sc) sc.textContent = '⭐ ' + score;
            next.focus({ preventScroll: true });
            fb.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }

        function finish() {
            box.hidden = true; done.hidden = false; done.textContent = '';
            var msg = scoreMessage(score, QUESTIONS.length);
            track('sla_ai_quiz_done', { score: score });
            var head = el('div', 'ai-result');
            head.appendChild(el('span', 'ai-result-badge', msg.badge));
            var ht = el('div');
            var h = el('h2', null, msg.title); h.tabIndex = -1; ht.appendChild(h);
            ht.appendChild(el('p', 'ai-result-score', 'You picked the helpful thought ' + score + ' out of ' + QUESTIONS.length + ' times.'));
            ht.appendChild(el('p', null, msg.text));
            head.appendChild(ht); done.appendChild(head);

            done.appendChild(el('h3', 'ai-lines-title', 'My new self-talk ✨'));
            var ol = el('ol', 'ai-lines');
            QUESTIONS.forEach(function (q) {
                var li = el('li');
                li.appendChild(el('span', 'ai-line-old', q.voice));
                li.appendChild(el('span', 'ai-line-new', q.options.growth));
                ol.appendChild(li);
            });
            done.appendChild(ol);

            var row = el('div', 'ai-done-actions');
            var copy = el('button', 'b-btn b-btn-ghost', '📋 Copy my self-talk'); copy.type = 'button';
            copy.addEventListener('click', function () {
                var txt = 'My new self-talk (Super Learner Academy, Mindset Switch)\n\n' + QUESTIONS.map(function (q, i) { return (i + 1) + '. Instead of "' + q.voice + '" I say: ' + q.options.growth; }).join('\n');
                var ok = function () { copy.textContent = '✅ Copied'; setTimeout(function () { copy.textContent = '📋 Copy my self-talk'; }, 2000); };
                if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(ok, function () {});
            });
            var again = el('button', 'b-btn b-btn-ghost', '↻ Try again'); again.type = 'button';
            again.addEventListener('click', begin);
            var go = el('button', 'b-btn b-btn-primary', 'Ask SLA-AI a study question →'); go.type = 'button';
            go.addEventListener('click', function () { showTab('chat'); });
            row.appendChild(go); row.appendChild(again); row.appendChild(copy);
            done.appendChild(row);
            h.focus();
            done.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }

        document.getElementById('ai-quiz-go').addEventListener('click', begin);
    }

    function initChat() {
        var log = document.getElementById('ai-log'), form = document.getElementById('ai-form'), input = document.getElementById('ai-input');
        var send = document.getElementById('ai-send'), status = document.getElementById('ai-status'), count = document.getElementById('ai-count');
        var starters = document.getElementById('ai-starters'), newBtn = document.getElementById('ai-new-chat');
        var endpoint = '', closed = false, busy = false, settingsReady;
        var chat = load();

        function load() {
            try {
                var s = JSON.parse(sessionStorage.getItem(STORE) || 'null');
                if (s && /^[A-Za-z0-9_-]{8,64}$/.test(s.id) && Array.isArray(s.messages)) return s;
            } catch (e) { /* ignore */ }
            return { id: newSessionId(), messages: [] };
        }
        function save() { try { sessionStorage.setItem(STORE, JSON.stringify(chat)); } catch (e) { /* private mode */ } }

        function bubble(role, text, extraCls) {
            var b = el('div', 'ai-msg ai-msg-' + role + (extraCls ? ' ' + extraCls : ''));
            var who = el('span', 'ai-who', role === 'user' ? 'You' : role === 'assistant' ? 'SLA-AI' : '');
            if (role !== 'note') b.appendChild(who);
            var body = el('div', 'ai-msg-body');
            if (role === 'assistant') body.appendChild(renderAnswer(text)); else body.textContent = text;
            b.appendChild(body);
            log.appendChild(b);
            log.scrollTop = log.scrollHeight;
            return b;
        }

        function welcome() {
            bubble('assistant', 'Hi! I\'m **SLA-AI**, your study buddy. Ask me anything about your studies: explain a topic, make a revision plan, remember faster or stay focused. You can write in English, Hindi or Hinglish.');
        }

        function renderAll() {
            log.textContent = '';
            welcome();
            chat.messages.forEach(function (m) { bubble(m.role, m.content); });
            starters.hidden = chat.messages.length > 0;
            updateCount();
        }

        function updateCount() {
            var n = countQuestions(chat.messages);
            count.textContent = n ? n + ' of ' + MAX_QUESTIONS + ' questions in this chat' : '';
            var full = n >= MAX_QUESTIONS;
            input.disabled = full || closed; send.disabled = full || closed || busy;
            if (full) setStatus('This chat is full. Click "New chat" to keep going.');
        }

        function setStatus(t, isErr) { status.textContent = t || ''; status.className = isErr ? 'is-error' : ''; }

        STARTERS.forEach(function (s) {
            var b = el('button', 'ai-starter', s); b.type = 'button';
            b.addEventListener('click', function () {
                if (/\(I'll type the topic\)|a topic I choose/.test(s)) { input.value = s.replace(/ \(I'll type the topic\)/, ': ').replace(/ a topic I choose/, ': '); input.focus(); return; }
                input.value = s; form.requestSubmit ? form.requestSubmit() : submit();
            });
            starters.appendChild(b);
        });

        newBtn.addEventListener('click', function () {
            if (busy) return;
            chat = { id: newSessionId(), messages: [] }; save(); renderAll(); setStatus(''); input.value = ''; input.focus();
            track('sla_ai_new_chat');
        });

        input.addEventListener('keydown', function (e) {
            if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); submit(); }
        });
        form.addEventListener('submit', function (e) { e.preventDefault(); submit(); });

        function submit() {
            var text = String(input.value || '').trim();
            if (busy || closed || !text) return;
            if (text.length > MAX_CHARS) { setStatus('Please keep your question under ' + MAX_CHARS + ' characters.', true); return; }
            if (countQuestions(chat.messages) >= MAX_QUESTIONS) { updateCount(); return; }
            settingsReady.then(function () {
                if (closed) return;
                if (!endpoint) { setStatus('SLA-AI chat is being set up. Please try again later.', true); return; }
                chat.messages.push({ role: 'user', content: text }); save();
                bubble('user', text); input.value = ''; starters.hidden = true;
                ask();
            });
        }

        function ask() {
            busy = true; updateCount(); setStatus('');
            var thinking = bubble('assistant', '', 'is-thinking');
            thinking.querySelector('.ai-msg-body').appendChild(el('span', 'ai-dots', 'Thinking'));
            var ctrl = window.AbortController ? new AbortController() : null;
            var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, 75000);
            track('sla_ai_question', { n: countQuestions(chat.messages) });
            fetch(endpoint, {
                method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                body: JSON.stringify({ action: 'chat', sessionId: chat.id, messages: historyToSend(chat.messages) }),
                signal: ctrl ? ctrl.signal : undefined
            }).then(function (r) { return r.json(); }).then(function (res) {
                thinking.remove();
                if (res && res.ok && res.reply) {
                    chat.messages.push({ role: 'assistant', content: String(res.reply) }); save();
                    bubble('assistant', String(res.reply));
                } else {
                    failed((res && res.message) || 'SLA-AI could not answer. Please try again.', res && res.error);
                }
            }).catch(function () {
                thinking.remove();
                failed('Could not reach SLA-AI. Check the internet and try again.');
            }).then(function () {
                clearTimeout(timer); busy = false; updateCount(); input.focus();
            });
        }

        function failed(message, code) {
            if (code === 'closed') { closed = true; }
            // drop the unanswered question so a retry sends it again cleanly
            var last = chat.messages[chat.messages.length - 1];
            var retryText = last && last.role === 'user' ? last.content : '';
            if (retryText) { chat.messages.pop(); save(); }
            var n = bubble('note', message, 'is-error');
            if (retryText && code !== 'closed' && code !== 'daily_limit') {
                var again = el('button', 'ai-retry', 'Try again'); again.type = 'button';
                again.addEventListener('click', function () {
                    if (busy) return;
                    n.remove();
                    var userBubbles = log.querySelectorAll('.ai-msg-user'); var lastB = userBubbles[userBubbles.length - 1];
                    if (lastB) lastB.remove();
                    input.value = retryText; submit();
                });
                n.appendChild(again);
            }
        }

        settingsReady = fetch('site-settings.json', { cache: 'no-cache' }).then(function (r) { return r.ok ? r.json() : {}; }).catch(function () { return {}; })
            .then(function (s) {
                s = s || {};
                var forced = /[?&]ai=local\b/.test(location.search) ? '/api/sla-ai' : '';
                endpoint = validEndpoint(forced || s.aiChatEndpoint, location.hostname);
                closed = s.aiChatOpen === false;
                if (closed) setStatus('SLA-AI chat is switched off right now. The Mindset Switch still works.', true);
                else if (!endpoint) setStatus('SLA-AI chat is being set up. The Mindset Switch works now.', false);
                updateCount();
            });

        renderAll();
    }

    function init() {
        if (!document.getElementById('sla-ai-app')) return;
        var showTab = initTabs(document);
        initQuiz(showTab);
        initChat();
    }

    window.SLAAI = {
        QUESTIONS: QUESTIONS, TRAPS: TRAPS, KINDS: KINDS, STARTERS: STARTERS, MAX_QUESTIONS: MAX_QUESTIONS, MAX_CHARS: MAX_CHARS, SEND_LAST: SEND_LAST,
        shuffle: shuffle, scoreMessage: scoreMessage, parseBlocks: parseBlocks, inlineParts: inlineParts,
        validEndpoint: validEndpoint, newSessionId: newSessionId, historyToSend: historyToSend, countQuestions: countQuestions, init: init
    };

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else init();
})();
