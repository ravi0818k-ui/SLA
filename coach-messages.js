/**
 * Coach class messages (2026-12-14, user: "before class greeting msg, then date wise update, hourly update, then after
 * class, assignment and we ask for the review, these all are the repetitive msg... I will put zoom link and
 * automatically it will give me the msg, which we followed for today").
 *
 * coach-messages.html: paste today's Zoom invite -> every WhatsApp message of the day, built from the Batch 2
 * messages (Documents\Super_Learner_Academy\04_Social_Media\WhatsApp_Community\Workshop_Day_Posts\Batch2_Day2_14Dec2026).
 *  - Templates are fixed (buildMessages): same facts every time, nothing invented. English only (user, 14 Dec 2026).
 *  - Every class reminder carries the checklist: previous day's assignment (mandatory), pen + notebook,
 *    warm water, laptop, Class 4 or below with a parent. Hourly slots: 3, 4, 5, 6, 6:45, 7, 7:05 PM (from start time).
 *  - Batch setup (dates, topics, assignments) is saved in localStorage on this device. Zoom / recording details and
 *    the certificate code only live in sessionStorage (gone when the tab closes) and are never sent anywhere.
 *  - "Reword with AI" (optional): maskSecrets() swaps every link, Meeting ID and passcode for {{TOKENS}} first, the
 *    masked text goes to site-settings.json aiChatEndpoint (google-apps-script-ai.js action "rewrite", needs the
 *    COACH_PIN Script Property), and checkRewrite() rejects a reply that lost a token or changed a number.
 */
(function () {
    'use strict';

    var SETTINGS_KEY = 'sla_coach_msgs_v1';
    var TODAY_KEY = 'sla_coach_today_v1';
    var PIN_KEY = 'sla_coach_pin';
    var KEYCAPS = ['1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣', '6️⃣', '7️⃣', '8️⃣', '9️⃣'];
    var DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    var PARENT = '👨‍👩‍👧'; // family emoji

    var LINKS = {
        site: 'https://www.superlearneracademy.in',
        certificate: 'https://www.superlearneracademy.in/get-certificate.html',
        google: 'https://g.page/r/CaHWZVTPGzDFEAE/review',
        trustpilot: 'https://www.trustpilot.com/evaluate/superlearneracademy.in'
    };

    /* Hourly slots, minutes from the class start ("opens" = Zoom opens, set in the batch setup). */
    var SLOTS = [
        { id: 'h-240', offset: -240, title: '4 hours to go' },
        { id: 'h-180', offset: -180, title: '3 hours to go' },
        { id: 'h-120', offset: -120, title: '2 hours to go' },
        { id: 'h-60', offset: -60, title: '1 hour to go' },
        { id: 'h-open', offset: 'opens', title: 'Zoom is open' },
        { id: 'h-0', offset: 0, title: 'We’re live' },
        { id: 'h+5', offset: 5, title: 'Class has started, join now' }
    ];

    function defaults() {
        return {
            batch: '3',
            dates: ['2026-12-20', '2026-12-21', '2026-12-23'],
            start: '19:00',
            end: '20:00',
            opensBefore: 15,
            sign: 'Abhishek Ranjan, Super Learner Academy',
            days: [
                {
                    topics: '🧠 Memory basics\n🪝 20 Peg system',
                    name: '20 Peg system',
                    task: 'Memorise the *20 pegs*, from 1 to 20',
                    steps: 'Recall all 20 pegs, from 1 to 20\nRecord a *30-second video* of yourself saying them\nShare the video right here in this group',
                    due: '5 PM',
                    extraTitle: '', extraText: '', extraUrl: ''
                },
                {
                    topics: '🔗 Linking system\n🧠 LTL method\n📖 Basics of speed reading',
                    name: 'Linking method',
                    task: 'Remember *20 objects* using the *Linking method*, then recall them in order',
                    steps: 'Link the 20 objects into one chain\nRecall all 20 in order and say them in a *30-second video*\nShare the video right here in this group',
                    due: '5 PM',
                    extraTitle: 'Brain Dominance Survey',
                    extraText: 'If you have not completed it yet, please do it here (takes a few minutes):',
                    extraUrl: 'https://www.superlearneracademy.in/quiz.html#/username/brain-dominance'
                },
                {
                    topics: '📖 Speed reading\n🔁 Smart revision\n🎓 Your Certificate of Participation',
                    name: '', task: '', steps: '', due: '',
                    extraTitle: '', extraText: '', extraUrl: ''
                }
            ]
        };
    }

    /* ----------------------------------------------------------------- small helpers */

    function pad(n) { return (n < 10 ? '0' : '') + n; }

    function parseDate(s) {
        var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || ''));
        return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
    }

    function isoDate(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }

    function addDays(iso, n) {
        var d = parseDate(iso);
        if (!d) return '';
        d.setDate(d.getDate() + n);
        return isoDate(d);
    }

    /** "2026-12-20" -> "Sun 20 Dec" */
    function fmtDay(iso) {
        var d = parseDate(iso);
        return d ? DAYS[d.getDay()] + ' ' + d.getDate() + ' ' + MONTHS[d.getMonth()] : '[date]';
    }

    /** "Sun 20, Mon 21 & Wed 23 Dec 2026" (one month) or "Sun 27 Dec, Mon 28 Dec & Wed 30 Dec 2026" */
    function fmtDateRange(dates) {
        var ds = dates.map(parseDate);
        if (ds.some(function (d) { return !d; })) return '[dates]';
        var sameMonth = ds.every(function (d) { return d.getMonth() === ds[0].getMonth() && d.getFullYear() === ds[0].getFullYear(); });
        var parts = ds.map(function (d, i) {
            var s = DAYS[d.getDay()] + ' ' + d.getDate();
            return sameMonth && i < ds.length - 1 ? s : s + ' ' + MONTHS[d.getMonth()];
        });
        return parts.slice(0, -1).join(', ') + ' & ' + parts[parts.length - 1] + ' ' + ds[ds.length - 1].getFullYear();
    }

    function toMinutes(hhmm) {
        var m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || ''));
        return m ? Number(m[1]) * 60 + Number(m[2]) : 19 * 60;
    }

    /** minutes after midnight -> "7 PM" / "6:45 PM" (long: "7:00 PM") */
    function fmtTime(mins, long) {
        mins = ((mins % 1440) + 1440) % 1440;
        var h = Math.floor(mins / 60), m = mins % 60, ap = h >= 12 ? 'PM' : 'AM';
        var h12 = h % 12 === 0 ? 12 : h % 12;
        return h12 + (m || long ? ':' + pad(m) : '') + ' ' + ap;
    }

    /** "7:00–8:00 PM" */
    function fmtSpan(s, e) {
        var a = fmtTime(s, true), b = fmtTime(e, true);
        if (a.slice(-2) === b.slice(-2)) a = a.slice(0, -3);
        return a + '–' + b;
    }

    /** One topic per line, an emoji first is optional: "🔗 Linking system" -> { icon, name } */
    function parseTopics(text) {
        return String(text || '').split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean).map(function (l) {
            var m = /^([^A-Za-z0-9*(]+?)\s+(.+)$/.exec(l);
            return m ? { icon: m[1], name: m[2] } : { icon: '', name: l };
        });
    }

    function lines(text) {
        return String(text || '').split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean);
    }

    function numbered(items) {
        return items.map(function (t, i) { return (KEYCAPS[i] || (i + 1) + '.') + ' ' + t; });
    }

    function andList(names) {
        if (names.length < 2) return names.join('');
        return names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1];
    }

    /* ------------------------------------------------------------------- Zoom parsing */

    function fmtMeetingId(digits) {
        digits = String(digits || '').replace(/\D/g, '');
        if (digits.length === 11) return digits.slice(0, 3) + ' ' + digits.slice(3, 7) + ' ' + digits.slice(7);
        if (digits.length === 10) return digits.slice(0, 3) + ' ' + digits.slice(3, 6) + ' ' + digits.slice(6);
        return digits;
    }

    /** Zoom invite text (or just the link) -> { join, chat, id, passcode } (empty strings when missing). */
    function parseZoomInvite(text) {
        text = String(text || '');
        var join = (text.match(/https:\/\/[\w.-]*zoom\.us\/(?:j|w|my)\/[^\s<>"]+/i) || [''])[0];
        var chat = (text.match(/https:\/\/[\w.-]*zoom\.us\/launch\/jc\/[^\s<>"]+/i) || [''])[0];
        var idm = text.match(/Meeting\s*ID\s*:?\s*([\d ]{9,15}\d)/i);
        var digits = idm ? idm[1].replace(/\D/g, '') : ((join.match(/\/j\/(\d{9,12})/) || [])[1] || '');
        var pcm = text.match(/Pass(?:code|word)\s*:?\s*(\S+)/i);
        if (!chat && join && digits) {
            var host = (join.match(/^https:\/\/[^/]+/) || [''])[0];
            chat = host + '/launch/jc/' + digits;
        }
        return { join: join, chat: chat, id: fmtMeetingId(digits), passcode: pcm ? pcm[1] : '' };
    }

    /** Zoom recording share text -> { url, passcode } */
    function parseRecording(text) {
        text = String(text || '');
        var url = (text.match(/https:\/\/[\w.-]*zoom\.us\/rec\/[^\s<>"]+/i) || text.match(/https?:\/\/[^\s<>"]+/i) || [''])[0];
        var pcm = text.match(/Pass(?:code|word)\s*:?\s*(\S+)/i);
        return { url: url, passcode: pcm ? pcm[1] : '' };
    }

    function zoomBlock(z) {
        if (!z || !z.join) return 'Join Zoom Meeting\n[paste today’s Zoom invite above]';
        var out = ['Join Zoom Meeting', z.join];
        if (z.chat) out.push('Meeting chat link: ' + z.chat);
        if (z.id) out.push('Meeting ID: ' + z.id);
        if (z.passcode) out.push('Passcode: ' + z.passcode);
        return out.join('\n');
    }

    /* ------------------------------------------------------------------- the templates */

    /**
     * @param {object} s  settings (defaults() shape)
     * @param {number} day  0 = before the batch (welcome), 1..3 = class day
     * @param {object} t  today: { zoom: parseZoomInvite(), rec: parseRecording(), cert }
     * @returns {Array<{id, group, title, time, text, note}>}
     */
    function buildMessages(s, day, t) {
        t = t || {};
        var start = toMinutes(s.start), end = toMinutes(s.end), opens = start - (Number(s.opensBefore) || 15);
        var startT = fmtTime(start), opensT = fmtTime(opens), span = fmtSpan(start, end);
        var sign = s.sign || 'Super Learner Academy';
        var b = s.batch || '';
        var out = [];
        var D = function (n) { return s.days[n - 1] || {}; };
        var topicsOf = function (n) { return parseTopics(D(n).topics); };
        var topicLines = function (n) { return topicsOf(n).map(function (x) { return (x.icon ? x.icon + ' ' : '') + '*' + x.name + '*'; }); };
        var topicNames = function (n) { return topicsOf(n).map(function (x) { return x.name; }); };
        var add = function (o) { out.push(o); };

        if (day === 0) {
            var sched = [1, 2, 3].map(function (n) {
                return KEYCAPS[n - 1] + ' *' + fmtDay(s.dates[n - 1]) + ' · Day ' + n + ':* ' + topicNames(n).join(', ');
            });
            add({
                id: 'welcome', group: 'Before the batch', title: 'Welcome (pin this)', time: 'Once people join the group',
                text: [
                    '🎉 *Hello Super Learners, welcome to Batch ' + b + '!*',
                    '',
                    'You’ve taken a great step: learning *how* to learn. 🙌',
                    'Your *3-Day LIVE workshop on Memory, Focus & Speed Reading* starts on *' + fmtDay(s.dates[0]) + '*.',
                    '',
                    '📅 *Schedule* (' + span + ' IST, LIVE on Zoom)'
                ].concat(sched, [
                    '',
                    '✅ *For every class:*'
                ], numbered([
                    'Keep a *pen and notebook* ready',
                    'Keep a *glass of warm water* with you',
                    'Join on a *laptop* if you can',
                    '*Class 4 or below?* Join with your parent ' + PARENT,
                    'Do the small *assignment* after each class (it’s mandatory, it’s how the methods stick)'
                ]), [
                    '',
                    '🔗 The Zoom link will be shared in this group before the class. Zoom opens at *' + opensT + '*.',
                    '',
                    '🙋 *Let’s get to know you!* Reply with your *name, city* and *class or work*.',
                    '',
                    'See you on ' + fmtDay(s.dates[0]) + ' at ' + startT + '! 🙂',
                    sign
                ]).join('\n')
            });
            add({
                id: 'forward', group: 'Before the batch', title: 'Forward message (plain text)', time: 'Right after the welcome',
                text: [
                    '🧠 *Want to remember what you study?*',
                    'Join the *3-Day LIVE workshop on Memory, Focus & Speed Reading* by Super Learner Academy.',
                    '',
                    '✅ Memory techniques: Peg + Linking systems, LTL method',
                    '✅ Basics of speed reading + smart revision',
                    '✅ Certificate of Participation',
                    '🗣️ Class in Hindi + English, LIVE on Zoom',
                    '',
                    '📅 *Batch ' + b + ': ' + fmtDateRange(s.dates) + ', ' + fmtTime(start, true) + ' IST*',
                    '👉 Book your seat: ' + LINKS.site
                ].join('\n')
            });
            return out;
        }

        var cur = D(day), prev = day > 1 ? D(day - 1) : null;
        var hasPrev = !!(prev && prev.task);
        var zb = zoomBlock(t.zoom);
        var head = 'Batch ' + b + ' · *Day ' + day + '* · Today *' + startT + '* · Zoom opens *' + opensT + '*';
        var prevLabel = hasPrev ? 'Day ' + (day - 1) + ' assignment' + (prev.name ? ' (' + prev.name + ')' : '') : '';
        var due = hasPrev ? (prev.due || '5 PM') : '';
        var base = [
            'Keep a *pen and notebook* ready',
            'Keep a *glass of warm water* with you',
            'Join on a *laptop* if you can',
            '*Class 4 or below?* Join with your parent ' + PARENT
        ];
        var checkEarly = numbered((hasPrev ? ['Complete your *' + prevLabel + '* (mandatory): share it here by *' + due + ' today*'] : []).concat(base));
        var checkLate = numbered((hasPrev ? ['*' + prevLabel + '* (mandatory): make sure it’s done'] : []).concat(base));
        var checkShort = numbered((hasPrev ? [prevLabel + ' done (mandatory)'] : []).concat([
            'Pen and notebook', 'A glass of warm water', 'Laptop if you can', 'Class 4 or below: sit with your parent ' + PARENT
        ]));
        var names = topicNames(day), tl = topicLines(day);
        var isLast = day === 3;

        /* --- morning: date-wise update (no Zoom link) --- */
        var morning = ['Hello Super Learner! 👋', ''];
        if (hasPrev) {
            morning = morning.concat(
                ['📝 *Day ' + (day - 1) + ' Assignment: ' + (prev.name || 'your practice') + '*', prev.task, '', 'Here’s how to submit:'],
                numbered(lines(prev.steps)),
                ['', '⏰ Submissions are open till *' + due + ' today*.', '', 'Then we meet at *' + startT + ' today* for *Day ' + day + '*' + (isLast ? ', our last day' : '') + ' 🚀']
            );
        } else {
            morning = morning.concat(['🚀 *Today is Day ' + day + ' of Batch ' + b + '!*', '📅 *Today, ' + fmtDay(s.dates[day - 1]) + ' · ' + fmtTime(start, true) + ' IST* · LIVE on Zoom', '', 'Today you’ll learn:']);
        }
        morning = morning.concat(
            hasPrev ? names.map(function (n) { return '✅ ' + n; }) : tl,
            hasPrev ? [] : ['', '✅ *Keep ready:*'].concat(checkEarly),
            ['', '🔗 The Zoom link comes in this group before class. Zoom opens at *' + opensT + '*.',
                'Keep your notebook and pen ready. See you at ' + startT.replace(/ [AP]M$/, '') + '! 😊', '– ' + sign]
        );
        add({ id: 'morning', group: 'Morning update', title: 'Day ' + day + ' today' + (hasPrev ? ' + assignment' : ''), time: 'Morning, ' + fmtDay(s.dates[day - 1]), text: morning.join('\n') });

        /* --- hourly reminders (Zoom block in each) --- */
        SLOTS.forEach(function (slot, i) {
            var at = slot.offset === 'opens' ? opens : start + slot.offset;
            var body;
            if (slot.offset === -240) {
                body = ['⏰ *4 hours to go!*', head, '', 'Today you’ll learn:'].concat(tl, ['', '✅ *Before class:*'], checkEarly);
            } else if (slot.offset === -180) {
                body = ['⏰ *3 hours to go!*', head, ''].concat(
                    hasPrev ? ['📝 *Assignment reminder!* Haven’t shared your ' + prevLabel + ' yet? Revise once and share it before *' + due + '* 🎥', ''] : [],
                    ['Today: ' + (tl[0] || '') + ' ✅', '', '✅ *Before class:*'], checkEarly);
            } else if (slot.offset === -120) {
                body = ['⏰ *2 hours to go!*', head, ''].concat(
                    hasPrev ? ['👏 Well done to everyone who shared their ' + prevLabel + '!', 'Keep revising, you’ll use it in today’s class 😊', '']
                        : ['😊 Get your notebook ready, today’s class is full of practice.', ''],
                    ['Today: ' + (tl.slice(1).join(' + ') || tl[0] || '') + ' ✅', '', '✅ *Before class:*'], checkLate);
            } else if (slot.offset === -60) {
                body = ['⏰ *Just 1 hour to go!*', head, '', 'Today: ' + names.map(function (n) { return '*' + n + '*'; }).join(' + ') + ' ✅', '', '✅ *Get ready now:*']
                    .concat(checkLate, ['🤫 Find a quiet place and put your phone on silent']);
            } else if (slot.offset === 'opens') {
                body = ['🔓 *Zoom is open! Join now.*', 'Day ' + day + ' starts at *' + startT + ' sharp*. Join early and settle in 😊', '', '✅ *Quick check:*'].concat(checkShort);
            } else if (slot.offset === 0) {
                body = ['🔴 *We’re LIVE! Join now.*', 'Batch ' + b + ' · Day ' + day + ' has started 🚀', names.join(' · '), '',
                    'Grab your pen, notebook and a glass of warm water, and come in.', 'Class 4 or below: join with your parent ' + PARENT];
            } else {
                var rest = names.slice(1).map(function (n) { return '*' + n + '*'; });
                body = ['⏰ *Class started 5 minutes ago! You can still join now.*', 'Batch ' + b + ' · Day ' + day + ' is LIVE 🔴', '',
                    'We’re on the *' + (names[0] || 'first topic') + '* right now, come in quickly' + (rest.length ? ' so you don’t miss ' + andList(rest) + '.' : '.'), '',
                    '📒 Pen + notebook · 🥛 warm water · 💻 laptop if you can', PARENT + ' Class 4 or below: join with your parent'];
            }
            add({ id: slot.id, group: 'Hourly reminders', title: slot.title, time: fmtTime(at), minutes: at, text: body.concat(['', zb]).join('\n') });
        });

        /* --- after class --- */
        var rec = t.rec || {};
        var recLines = rec.url ? ['', '🎥 *Missed something? Watch the Day ' + day + ' recording*', rec.url].concat(rec.passcode ? ['🔑 Passcode: ' + rec.passcode] : []) : [];
        var after;
        if (!isLast) {
            var nx = day + 1;
            after = ['🙏 *Thank you for attending Day ' + day + '!* You did great today.', '', '✅ *Today we learnt*']
                .concat(numbered(names.map(function (n) { return '*' + n + '*'; })));
            if (cur.task) {
                after = after.concat(['', '📝 *Day ' + day + ' assignment (mandatory)*', cur.task + '.', 'Share it here by *' + (cur.due || '5 PM') + ' on ' + fmtDay(s.dates[nx - 1]) + '*:'], numbered(lines(cur.steps)));
            }
            if (cur.extraUrl) after = after.concat(['', '🧠 *' + (cur.extraTitle || 'Please fill this in') + '*'], cur.extraText ? [cur.extraText] : [], [cur.extraUrl]);
            after = after.concat(recLines, [
                '', '📅 *Day ' + nx + (nx === 3 ? ', our last day' : '') + ': ' + fmtDay(s.dates[nx - 1]) + ', ' + span + ' IST*'
            ], topicLines(nx), ['', '🔗 The Day ' + nx + ' Zoom link will be shared here before class. See you there! 🙂', '', sign]);
        } else {
            var learnt = [];
            [1, 2, 3].forEach(function (n) { topicNames(n).forEach(function (x) { if (!/certificate/i.test(x) && learnt.indexOf(x) < 0) learnt.push(x); }); });
            after = ['🙏 *Thank you, Batch ' + b + '!*', 'Thank you for showing up, practising and asking great questions. 💛', '',
                '🧠 You learnt: ' + learnt.join(', ') + '. Keep practising for 10 minutes a day!', '',
                '🎓 *Download your certificate here:*', LINKS.certificate]
                .concat(t.cert ? ['🔑 Certificate code: ' + t.cert] : [], recLines, [
                    '', '⭐ *Please review us on Google* (takes 1 minute, it helps us a lot):', LINKS.google,
                    '✍️ Or on Trustpilot: ' + LINKS.trustpilot,
                    '', '💌 *Share with your family & friends* who want to remember better:', LINKS.site,
                    '', 'With gratitude,', sign]);
        }
        add({ id: 'after', group: 'After class', title: isLast ? 'Thank you, batch + certificate + review' : 'Thank you + assignment' + (rec.url ? ' + recording' : ''), time: 'After class, ' + fmtTime(end), text: after.join('\n') });

        if (isLast) {
            add({
                id: 'review', group: 'After class', title: 'Review request', time: 'Next morning (or 1 day later)',
                text: ['⭐ *A small request from Super Learner Academy*',
                    'Did the workshop help you? Please share your honest experience. It takes 1 minute and helps other students and parents find us.',
                    '', '👉 Google: ' + LINKS.google, '👉 Trustpilot: ' + LINKS.trustpilot, '', 'Thank you! 🙏', sign].join('\n')
            });
        }
        return out;
    }

    /** Which tab to open: 0 before Day 1, then the class day (or the next one), 3 after the batch. */
    function pickDay(dates, todayIso) {
        for (var i = 0; i < 3; i++) if (dates[i] && todayIso <= dates[i]) return todayIso < dates[0] ? 0 : i + 1;
        return 3;
    }

    /* ------------------------------------------------------------- AI rewrite safety */

    /** Replaces links, Meeting IDs and passcodes with {{TOKENS}}. Returns { text, map }. */
    function maskSecrets(text) {
        var map = {}, n = 0;
        var out = String(text || '').replace(/https?:\/\/[^\s<>"]+/g, function (u) { n++; map['{{LINK_' + n + '}}'] = u; return '{{LINK_' + n + '}}'; });
        out = out.replace(/(Meeting ID:\s*)([\d ]*\d)/g, function (_, a, id) { map['{{MEETING_ID}}'] = id; return a + '{{MEETING_ID}}'; });
        var p = 0;
        out = out.replace(/((?:Passcode|Certificate code):\s*)(\S+)/g, function (_, a, v) { p++; var k = '{{SECRET_' + p + '}}'; map[k] = v; return a + k; });
        return { text: out, map: map };
    }

    function unmask(text, map) {
        return String(text).replace(/\{\{[A-Z_0-9]+\}\}/g, function (k) { return Object.prototype.hasOwnProperty.call(map, k) ? map[k] : k; });
    }

    function numbersIn(text) {
        return (String(text).replace(/\{\{[A-Z_0-9]+\}\}/g, '').match(/\d+/g) || []).sort();
    }

    /** '' when the AI reply is safe to use, otherwise the reason. */
    function checkRewrite(masked, reply) {
        reply = String(reply || '').trim();
        if (!reply) return 'The AI sent an empty reply.';
        var want = masked.match(/\{\{[A-Z_0-9]+\}\}/g) || [];
        var got = reply.match(/\{\{[A-Z_0-9]+\}\}/g) || [];
        if (want.slice().sort().join() !== got.slice().sort().join()) return 'The AI dropped or changed a link or code.';
        if (/https?:\/\//i.test(reply)) return 'The AI added a link.';
        var a = numbersIn(masked), b = numbersIn(reply);
        for (var i = 0; i < b.length; i++) {
            var k = a.indexOf(b[i]);
            if (k < 0) return 'The AI changed a date, time or number.';
            a.splice(k, 1);
        }
        return '';
    }

    function newSessionId() {
        var abc = 'abcdefghijkmnpqrstuvwxyz23456789', s = 'c';
        var b = new Uint8Array(20);
        if (window.crypto && window.crypto.getRandomValues) window.crypto.getRandomValues(b);
        else for (var j = 0; j < b.length; j++) b[j] = Math.floor(Math.random() * 256);
        for (var i = 0; i < b.length; i++) s += abc.charAt(b[i] % abc.length);
        return s;
    }

    function validEndpoint(u, host) {
        u = String(u || '').trim();
        if (/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]{20,}\/exec$/.test(u)) return u;
        if (u === '/api/sla-ai' && /^(localhost|127\.0\.0\.1)$/.test(String(host || ''))) return u; // npm run ai:dev
        return '';
    }

    /* ------------------------------------------------------------------------- page */

    function readJson(store, key) {
        try { return JSON.parse(store.getItem(key) || 'null'); } catch (e) { return null; }
    }

    function writeJson(store, key, val) {
        try { store.setItem(key, JSON.stringify(val)); } catch (e) { /* private mode: keep in memory only */ }
    }

    function loadSettings() {
        var d = defaults(), s = readJson(window.localStorage, SETTINGS_KEY);
        if (!s || typeof s !== 'object') return d;
        var out = {};
        Object.keys(d).forEach(function (k) { out[k] = s[k] !== undefined ? s[k] : d[k]; });
        out.dates = [0, 1, 2].map(function (i) { return (s.dates && s.dates[i]) || d.dates[i]; });
        out.days = [0, 1, 2].map(function (i) {
            var o = {}, sd = (s.days && s.days[i]) || {};
            Object.keys(d.days[i]).forEach(function (k) { o[k] = sd[k] !== undefined ? sd[k] : d.days[i][k]; });
            return o;
        });
        return out;
    }

    function el(tag, cls, text) {
        var n = document.createElement(tag);
        if (cls) n.className = cls;
        if (text !== undefined) n.textContent = text;
        return n;
    }

    function copyText(text) {
        if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(text);
        return new Promise(function (resolve, reject) {
            var ta = el('textarea'); ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
            document.body.appendChild(ta); ta.select();
            try { document.execCommand('copy') ? resolve() : reject(); } catch (e) { reject(e); } finally { ta.remove(); }
        });
    }

    var FIELD_DEFS = [
        { k: 'topics', label: 'Topics (one per line, emoji first is optional)', type: 'textarea', rows: 3 },
        { k: 'name', label: 'Assignment name', type: 'text', ph: 'e.g. 20 Peg system (empty = no assignment)' },
        { k: 'task', label: 'Assignment (one line, *bold* works)', type: 'text' },
        { k: 'steps', label: 'How to submit (one step per line)', type: 'textarea', rows: 3 },
        { k: 'due', label: 'Submit by (next class day)', type: 'text', ph: '5 PM' },
        { k: 'extraTitle', label: 'After-class extra link: title', type: 'text', ph: 'e.g. Brain Dominance Survey' },
        { k: 'extraText', label: 'Extra link: one line before it', type: 'text' },
        { k: 'extraUrl', label: 'Extra link: URL', type: 'url' }
    ];

    function init() {
        var app = document.getElementById('cm-app');
        if (!app) return;
        var settings = loadSettings();
        var today = readJson(window.sessionStorage, TODAY_KEY) || { zoom: '', rec: '', cert: '' };
        var nowIso = isoDate(new Date());
        var day = pickDay(settings.dates, nowIso);
        var ai = {};          // message id -> { original, reworded }
        var endpoint = '', sessionId = newSessionId();

        var $ = function (id) { return document.getElementById(id); };
        var zoomIn = $('cm-zoom'), recIn = $('cm-rec'), certIn = $('cm-cert'), out = $('cm-out');
        zoomIn.value = today.zoom || ''; recIn.value = today.rec || ''; certIn.value = today.cert || '';

        /* --- batch setup form (built from the settings) --- */
        var setup = $('cm-setup-fields');
        function bindInput(input, get, set) {
            input.value = get();
            input.addEventListener('input', function () { set(input.value); saveSettings(); render(); });
        }
        function field(label, input) {
            var w = el('label', 'cm-field'); w.appendChild(el('span', '', label)); w.appendChild(input); return w;
        }
        function input(type, rows) {
            var n = type === 'textarea' ? el('textarea') : el('input');
            if (type === 'textarea') n.rows = rows || 3; else n.type = type;
            return n;
        }
        function buildSetup() {
            setup.innerHTML = '';
            var row = el('div', 'cm-row');
            var bi = input('text'); bindInput(bi, function () { return settings.batch; }, function (v) { settings.batch = v.trim(); });
            row.appendChild(field('Batch number', bi));
            var st = input('time'); bindInput(st, function () { return settings.start; }, function (v) { settings.start = v; });
            row.appendChild(field('Class starts', st));
            var en = input('time'); bindInput(en, function () { return settings.end; }, function (v) { settings.end = v; });
            row.appendChild(field('Class ends', en));
            var op = input('number'); op.min = '0'; op.max = '60';
            bindInput(op, function () { return String(settings.opensBefore); }, function (v) { settings.opensBefore = Number(v) || 0; });
            row.appendChild(field('Zoom opens (minutes before)', op));
            setup.appendChild(row);

            var drow = el('div', 'cm-row');
            [0, 1, 2].forEach(function (i) {
                var di = input('date');
                di.value = settings.dates[i];
                di.addEventListener('change', function () {
                    settings.dates[i] = di.value;
                    if (i === 0 && di.value) { // Sun -> Mon (+1) and Wed (+3), the usual pattern
                        settings.dates[1] = addDays(di.value, 1); settings.dates[2] = addDays(di.value, 3);
                        buildSetup();
                    }
                    saveSettings(); render();
                });
                drow.appendChild(field('Day ' + (i + 1) + ' date', di));
            });
            setup.appendChild(drow);

            var si = input('text'); bindInput(si, function () { return settings.sign; }, function (v) { settings.sign = v; });
            setup.appendChild(field('Signature (last line)', si));

            [0, 1, 2].forEach(function (i) {
                var fs = el('fieldset', 'cm-day');
                fs.appendChild(el('legend', '', 'Day ' + (i + 1)));
                FIELD_DEFS.forEach(function (f) {
                    if (i === 2 && f.k !== 'topics') return; // Day 3 ends the batch: no assignment, the thank-you has the certificate
                    var n = input(f.type, f.rows);
                    if (f.ph) n.placeholder = f.ph;
                    bindInput(n, function () { return settings.days[i][f.k] || ''; }, function (v) { settings.days[i][f.k] = v; });
                    fs.appendChild(field(f.label, n));
                });
                setup.appendChild(fs);
            });
        }
        function saveSettings() { writeJson(window.localStorage, SETTINGS_KEY, settings); }
        buildSetup();
        $('cm-reset').addEventListener('click', function () {
            if (!window.confirm('Reset the batch setup to the default Batch 3 plan?')) return;
            settings = defaults(); saveSettings(); buildSetup(); render();
        });

        /* --- today's details (sessionStorage only) --- */
        function saveToday() { writeJson(window.sessionStorage, TODAY_KEY, { zoom: zoomIn.value, rec: recIn.value, cert: certIn.value }); }
        [zoomIn, recIn, certIn].forEach(function (n) { n.addEventListener('input', function () { saveToday(); render(); }); });
        $('cm-clear').addEventListener('click', function () {
            zoomIn.value = ''; recIn.value = ''; certIn.value = ''; saveToday(); render();
        });

        /* --- day tabs --- */
        var tabs = Array.prototype.slice.call(document.querySelectorAll('[data-cm-day]'));
        tabs.forEach(function (tb) {
            tb.addEventListener('click', function () { day = Number(tb.getAttribute('data-cm-day')); render(); });
        });

        /* --- AI --- */
        var pinIn = $('cm-pin');
        pinIn.value = window.localStorage.getItem(PIN_KEY) || '';
        pinIn.addEventListener('input', function () {
            try { window.localStorage.setItem(PIN_KEY, pinIn.value); } catch (e) { /* ignore */ }
        });
        fetch('site-settings.json', { cache: 'no-cache' }).then(function (r) { return r.ok ? r.json() : {}; }).catch(function () { return {}; })
            .then(function (s) {
                var forced = /[?&]ai=local\b/.test(location.search) ? '/api/sla-ai' : '';
                endpoint = validEndpoint(forced || (s && s.aiChatEndpoint), location.hostname);
                render();
            });

        function reword(m, card) {
            var status = card.querySelector('.cm-status');
            if (!endpoint) { status.textContent = 'AI is not set up (site-settings.json aiChatEndpoint).'; return; }
            if (!pinIn.value) { status.textContent = 'Type your coach PIN in "AI rewrite" first.'; pinIn.focus(); return; }
            var masked = maskSecrets(m.text);
            var btn = card.querySelector('.cm-ai'); btn.disabled = true;
            status.textContent = 'Rewording… (links, Meeting ID and passcodes are hidden from the AI)';
            fetch(endpoint, {
                method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                body: JSON.stringify({ action: 'rewrite', sessionId: sessionId, pin: pinIn.value, text: masked.text })
            }).then(function (r) { return r.json(); }).then(function (res) {
                if (!res || !res.ok) { status.textContent = (res && res.message) || 'AI could not reword it. Try again.'; return; }
                var why = checkRewrite(masked.text, res.reply);
                if (why) { status.textContent = why + ' Kept the original. Try again.'; return; }
                ai[m.id] = { original: m.text, reworded: unmask(String(res.reply).trim(), masked.map) };
                render();
            }).catch(function () {
                status.textContent = 'Could not reach the AI. Check the internet and try again.';
            }).then(function () { btn.disabled = false; });
        }

        /* --- output --- */
        function render() {
            tabs.forEach(function (tb) {
                var on = Number(tb.getAttribute('data-cm-day')) === day;
                tb.classList.toggle('is-active', on); tb.setAttribute('aria-pressed', on ? 'true' : 'false');
            });
            var zoom = parseZoomInvite(zoomIn.value), rec = parseRecording(recIn.value);
            var found = $('cm-zoom-found');
            found.textContent = zoomIn.value.trim()
                ? (zoom.join ? '✅ Join link' : '❌ No Zoom join link found') + (zoom.id ? ' · ✅ Meeting ID' : '') + (zoom.passcode ? ' · ✅ Passcode' : ' · no passcode') + (zoom.chat ? ' · ✅ Chat link' : '')
                : 'Paste the invite from Zoom (Copy Invitation). Only this browser tab keeps it.';
            $('cm-rec-found').textContent = recIn.value.trim() ? (rec.url ? '✅ Recording link' + (rec.passcode ? ' · ✅ Passcode' : '') : '❌ No link found') : '';

            var msgs = buildMessages(settings, day, { zoom: zoom, rec: rec, cert: certIn.value.trim() });
            var isToday = day > 0 && settings.dates[day - 1] === isoDate(new Date());
            var nowMin = new Date().getHours() * 60 + new Date().getMinutes();
            var nextId = '';
            if (isToday) msgs.some(function (m) { if (m.minutes !== undefined && m.minutes >= nowMin - 2) { nextId = m.id; return true; } return false; });

            out.innerHTML = '';
            var group = '';
            msgs.forEach(function (m) {
                if (m.group !== group) { group = m.group; out.appendChild(el('h2', 'cm-group', group)); }
                var a = ai[m.id];
                if (a && a.original !== m.text) { delete ai[m.id]; a = null; } // inputs changed: the AI version is stale
                var text = a ? a.reworded : m.text;
                var card = el('article', 'cm-msg' + (m.id === nextId ? ' is-next' : ''));
                var top = el('div', 'cm-msg-top');
                top.appendChild(el('span', 'cm-time', m.time));
                top.appendChild(el('h3', '', m.title));
                if (m.id === nextId) top.appendChild(el('span', 'cm-next', 'Send next'));
                if (a) top.appendChild(el('span', 'cm-next cm-ai-tag', 'AI version'));
                card.appendChild(top);
                card.appendChild(el('pre', 'cm-text', text));
                var bar = el('div', 'cm-bar');
                var cp = el('button', 'b-btn b-btn-primary b-btn-sm cm-copy', 'Copy'); cp.type = 'button';
                cp.addEventListener('click', function () {
                    copyText(text).then(function () { cp.textContent = 'Copied ✓'; setTimeout(function () { cp.textContent = 'Copy'; }, 1600); },
                        function () { cp.textContent = 'Select and copy'; });
                });
                bar.appendChild(cp);
                var rw = el('button', 'b-btn b-btn-ghost b-btn-sm cm-ai', a ? 'Reword again' : 'Reword with AI'); rw.type = 'button';
                rw.addEventListener('click', function () { reword(m, card); });
                bar.appendChild(rw);
                if (a) {
                    var back = el('button', 'b-btn b-btn-ghost b-btn-sm', 'Back to original'); back.type = 'button';
                    back.addEventListener('click', function () { delete ai[m.id]; render(); });
                    bar.appendChild(back);
                }
                bar.appendChild(el('span', 'cm-count', text.length + ' characters'));
                card.appendChild(bar);
                card.appendChild(el('p', 'cm-status'));
                card.lastChild.setAttribute('role', 'status');
                out.appendChild(card);
            });
        }
        render();
    }

    window.SLACoachMessages = {
        defaults: defaults, buildMessages: buildMessages, parseZoomInvite: parseZoomInvite, parseRecording: parseRecording,
        parseTopics: parseTopics, fmtDay: fmtDay, fmtDateRange: fmtDateRange, fmtTime: fmtTime, fmtSpan: fmtSpan, addDays: addDays,
        pickDay: pickDay, maskSecrets: maskSecrets, unmask: unmask, checkRewrite: checkRewrite, validEndpoint: validEndpoint,
        LINKS: LINKS, SLOTS: SLOTS, init: init
    };

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else init();
})();
