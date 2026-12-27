/**
 * "Is this workshop right for you?" check (2026-12-15, user: "the moment user click on register button, I want to give
 * questionaries, that this workshop will suit for you or not... if parent, questions should be for parent... hindi and
 * english both speaking audience... the purpose is that we can get right people only").
 *
 * Loaded by lead-form.js when data.fitCheck.enabled (site-settings.json "fitCheck", Pages CMS switch). Runs BEFORE the
 * name/WhatsApp form: Who (student / parent / professional) + 5 tap-only questions (incl. class language), English + Hindi (toggle; the page's
 * <html lang> picks the start language). Result:
 *   good   -> "Congratulations! This workshop is for you" + what they will learn -> Continue to register
 *   note   -> the same, plus honest notes (only some days, "I'll try" practice, Class 4-5 with a parent)
 *   notfit -> soft stop (user choice): why, main button = next batch dates on WhatsApp, small "Register anyway" link.
 * Not fit = can't join live, won't practise, none of the problems we teach, or Class 1-3.
 * The answers go to the lead row ("Fit check" column) via lead-form.js; GA4 gets only the result (no personal data).
 * Copy rules: no school subjects, no marks/rank promises, no invented numbers.
 */
(function () {
    'use strict';

    var WA = 'https://wa.me/918986058408?text=' + encodeURIComponent('Hi! Please send me the next batch dates for the 3-day workshop.');

    var UI = {
        en: {
            chip: 'Quick check · 30 seconds', title: 'Is this workshop right for you?', step: 'Question {n} of {t}', back: '← Back',
            lang: 'हिंदी', langLabel: 'Switch to Hindi', close: 'Close',
            who: 'Who is this for?',
            goodTitle: 'Congratulations! This workshop is for you 🎉', goodTitleParent: 'Congratulations! This workshop suits your child 🎉',
            gainsHead: 'In 3 LIVE classes you’ll learn:', notesHead: 'Good to know:', cont: 'Continue to register →',
            notTitle: 'This batch may not be right for you yet', notHead: 'Why:', wait: 'Get next batch dates on WhatsApp', anyway: 'Register anyway'
        },
        hi: {
            chip: 'छोटा सा चेक · 30 सेकंड', title: 'क्या यह वर्कशॉप आपके लिए सही है?',
            step: 'सवाल {n} / {t}', back: '← पीछे', lang: 'English', langLabel: 'Switch to English', close: 'बंद करें',
            who: 'यह किसके लिए है?',
            goodTitle: 'बधाई हो! यह वर्कशॉप आपके लिए है 🎉',
            goodTitleParent: 'बधाई हो! यह वर्कशॉप आपके बच्चे के लिए सही है 🎉',
            gainsHead: '3 LIVE क्लास में आप सीखेंगे:', notesHead: 'ध्यान दें:',
            cont: 'रजिस्टर करने के लिए आगे बढ़ें →',
            notTitle: 'शायद यह बैच अभी आपके लिए सही नहीं है', notHead: 'क्यों:',
            wait: 'अगले बैच की तारीखें WhatsApp पर पाएँ', anyway: 'फिर भी रजिस्टर करें'
        }
    };

    var WHO = [
        { v: 'student', icon: '🎒', en: 'I’m a student', hi: 'मैं विद्यार्थी हूँ' },
        { v: 'parent', icon: '👨‍👧', en: 'I’m a parent (for my child)', hi: 'मैं अभिभावक हूँ (बच्चे के लिए)' },
        { v: 'pro', icon: '💼', en: 'I’m a working professional', hi: 'मैं वर्किंग प्रोफेशनल हूँ' }
    ];

    var YES = { v: 'yes', en: 'Yes', hi: 'हाँ' }, NO = { v: 'no', en: 'No', hi: 'नहीं' };
    var LIVE_OPTS = [{ v: 'yes', en: 'Yes, all 3 days', hi: 'हाँ, तीनों दिन' }, { v: 'some', en: 'Only some days', hi: 'कुछ ही दिन' }, NO];
    var PRACTICE_OPTS = [YES, { v: 'maybe', en: 'I’ll try', hi: 'कोशिश करेंगे' }, NO];
    var NONE = { v: 'none', en: 'None of these', hi: 'इनमें से कोई नहीं' };
    // Class language (2026-12-15, user: "also ask in which language you will prefer to join the class hindi, english, or both Hinglish").
    var LANG_OPTS = [{ v: 'hindi', en: 'Hindi', hi: 'हिंदी' }, { v: 'english', en: 'English', hi: 'अंग्रेज़ी' }, { v: 'both', en: 'Both: Hinglish (Hindi + English)', hi: 'दोनों: हिंग्लिश (हिंदी + अंग्रेज़ी)' }];
    var LANG_Q = { id: 'classLang', en: 'Which language do you prefer for the class?', hi: 'क्लास किस भाषा में आपको पसंद है?', opts: LANG_OPTS };
    var LANG_Q_PARENT = { id: 'classLang', en: 'Which language does your child prefer for the class?', hi: 'बच्चे को क्लास किस भाषा में पसंद है?', opts: LANG_OPTS };

    var Q = {
        student: [
            { id: 'problem', en: 'When you study, what happens most?', hi: 'पढ़ाई करते समय सबसे ज़्यादा क्या होता है?', opts: [
                { v: 'forget', en: 'I forget what I studied', hi: 'पढ़ा हुआ याद नहीं रहता' },
                { v: 'slow', en: 'Reading takes me too long', hi: 'पढ़ने में बहुत समय लगता है' },
                { v: 'focus', en: 'I lose focus easily', hi: 'ध्यान जल्दी भटक जाता है' }, NONE] },
            { id: 'exam', en: 'Do you have a big exam in the next few months (like boards in March)?', hi: 'क्या अगले कुछ महीनों में कोई बड़ी परीक्षा है (जैसे मार्च में बोर्ड)?', opts: [YES, NO] },
            LANG_Q,
            { id: 'live', en: 'Can you join LIVE on Zoom on Sun, Mon and Wed, 7–8 PM IST?', hi: 'क्या आप रवि, सोम और बुध, शाम 7–8 बजे (IST) Zoom पर LIVE जुड़ सकते हैं?', opts: LIVE_OPTS },
            { id: 'practice', en: 'Will you practise 10–15 minutes a day and do the small assignments?', hi: 'क्या आप रोज़ 10–15 मिनट अभ्यास करेंगे और छोटे असाइनमेंट करेंगे?', opts: PRACTICE_OPTS }
        ],
        parent: [
            { id: 'klass', en: 'Which class is your child in?', hi: 'आपका बच्चा किस कक्षा में है?', opts: [
                { v: 'c1_3', en: 'Class 1–3', hi: 'कक्षा 1–3' }, { v: 'c4_5', en: 'Class 4–5', hi: 'कक्षा 4–5' },
                { v: 'c6_8', en: 'Class 6–8', hi: 'कक्षा 6–8' }, { v: 'c9_12', en: 'Class 9–12', hi: 'कक्षा 9–12' },
                { v: 'college', en: 'College', hi: 'कॉलेज' }] },
            { id: 'problem', en: 'What do you notice most when your child studies?', hi: 'पढ़ाई के समय आप बच्चे में सबसे ज़्यादा क्या देखते हैं?', opts: [
                { v: 'forget', en: 'Forgets what they studied', hi: 'पढ़ा हुआ याद नहीं रहता' },
                { v: 'slow', en: 'Takes too long to read', hi: 'पढ़ने में बहुत समय लगता है' },
                { v: 'focus', en: 'Gets distracted easily', hi: 'ध्यान जल्दी भटकता है' }, NONE] },
            LANG_Q_PARENT,
            { id: 'live', en: 'Can your child join LIVE on Zoom on Sun, Mon and Wed, 7–8 PM IST?', hi: 'क्या बच्चा रवि, सोम और बुध, शाम 7–8 बजे (IST) Zoom पर LIVE जुड़ सकता है?', opts: LIVE_OPTS },
            { id: 'practice', en: 'Can you help your child practise 10–15 minutes a day?', hi: 'क्या आप बच्चे को रोज़ 10–15 मिनट अभ्यास करवा सकते हैं?', opts: PRACTICE_OPTS }
        ],
        pro: [
            { id: 'problem', en: 'What would help you most?', hi: 'आपके लिए सबसे ज़्यादा क्या मददगार होगा?', opts: [
                { v: 'forget', en: 'Remembering what I read or hear', hi: 'जो पढ़ूँ या सुनूँ, वो याद रहे' },
                { v: 'slow', en: 'Reading faster with understanding', hi: 'समझ के साथ तेज़ पढ़ना' },
                { v: 'focus', en: 'Staying focused at work', hi: 'काम पर ध्यान बना रहे' }, NONE] },
            { id: 'exam', en: 'Are you preparing for an exam or learning a new skill?', hi: 'क्या आप किसी परीक्षा या नई स्किल की तैयारी कर रहे हैं?', opts: [YES, NO] },
            LANG_Q,
            { id: 'live', en: 'Can you join LIVE on Zoom on Sun, Mon and Wed, 7–8 PM IST?', hi: 'क्या आप रवि, सोम और बुध, शाम 7–8 बजे (IST) Zoom पर LIVE जुड़ सकते हैं?', opts: LIVE_OPTS },
            { id: 'practice', en: 'Will you practise 10–15 minutes a day and do the small assignments?', hi: 'क्या आप रोज़ 10–15 मिनट अभ्यास करेंगे और छोटे असाइनमेंट करेंगे?', opts: PRACTICE_OPTS }
        ]
    };

    var LINES = {
        gMemory: { en: 'Memory methods: Peg + Link systems, LTL', hi: 'याद रखने के तरीके: पेग + लिंक सिस्टम, LTL' },
        gReading: { en: 'Basics of speed reading + smart revision', hi: 'स्पीड रीडिंग की बेसिक्स + स्मार्ट रिवीज़न' },
        gFocus: { en: 'Simple focus habits for study time', hi: 'पढ़ाई के समय ध्यान लगाने की आसान आदतें' },
        gExam: { en: 'A revision plan you can use for your exam', hi: 'परीक्षा के लिए रिवीज़न प्लान' },
        gCert: { en: 'A Certificate of Participation', hi: 'पार्टिसिपेशन सर्टिफिकेट' },
        someDays: { en: 'Try to join all 3 days: each class builds on the one before.', hi: 'तीनों दिन जुड़ने की कोशिश करें: हर क्लास पिछली क्लास पर आगे बढ़ती है।' },
        tryPractice: { en: 'The methods work with practice: 10–15 minutes a day is enough.', hi: 'ये तरीके अभ्यास से काम करते हैं: रोज़ 10–15 मिनट काफ़ी हैं।' },
        withParent: { en: 'Class 4–5: please sit with your child during the class.', hi: 'कक्षा 4–5: क्लास के समय बच्चे के साथ बैठें।' },
        time: { en: 'The classes are LIVE on Zoom on Sun, Mon and Wed, 7–8 PM IST, and each day builds on the one before.', hi: 'क्लास रवि, सोम और बुध, शाम 7–8 बजे (IST) Zoom पर LIVE होती हैं, और हर दिन पिछले दिन पर आगे बढ़ता है।' },
        practice: { en: 'The methods only work with a little daily practice and the small assignments.', hi: 'ये तरीके रोज़ थोड़े अभ्यास और छोटे असाइनमेंट से ही काम करते हैं।' },
        need: { en: 'This workshop is about memory, focus and reading. If none of these is a problem, you may not need it.', hi: 'यह वर्कशॉप याददाश्त, ध्यान और पढ़ने के बारे में है। अगर इनमें से कोई दिक्कत नहीं है, तो शायद आपको इसकी ज़रूरत नहीं।' },
        langEn: { en: 'The class is taught in Hindi + English. Key terms and slides are in English, and some explanations are in Hindi.', hi: 'क्लास हिंदी + अंग्रेज़ी में होती है। मुख्य शब्द और स्लाइड अंग्रेज़ी में हैं, और कुछ बातें हिंदी में समझाई जाती हैं।' },
        langHi: { en: 'The class is taught in Hindi + English. Everything is explained in simple Hindi too; slides use some English words.', hi: 'क्लास हिंदी + अंग्रेज़ी में होती है। हर बात आसान हिंदी में भी समझाई जाती है; स्लाइड में कुछ अंग्रेज़ी शब्द होते हैं।' },
        age: { en: 'The workshop is for Class 4 and above. Younger children may find it hard to follow.', hi: 'यह वर्कशॉप कक्षा 4 और उससे ऊपर के लिए है। छोटे बच्चों को इसे समझना मुश्किल हो सकता है।' }
    };

    /** 'hi' for Hindi and Hinglish pages (user choice: English + Hindi), else 'en'. */
    function langFor(htmlLang) { return /^hi/i.test(String(htmlLang || '')) ? 'hi' : 'en'; }

    /** answers = { problem, exam, klass, classLang, live, practice } -> { result, reasons, notes, gains } (keys into LINES). */
    function evaluate(who, a) {
        a = a || {};
        var reasons = [], notes = [], gains = [];
        if (a.klass === 'c1_3') reasons.push('age');
        if (a.problem === 'none') reasons.push('need');
        if (a.live === 'no') reasons.push('time');
        if (a.practice === 'no') reasons.push('practice');
        if (a.klass === 'c4_5') notes.push('withParent');
        if (a.live === 'some') notes.push('someDays');
        if (a.practice === 'maybe') notes.push('tryPractice');
        if (a.classLang === 'english') notes.push('langEn');
        if (a.classLang === 'hindi') notes.push('langHi');
        var order = { forget: ['gMemory', 'gReading', 'gFocus'], slow: ['gReading', 'gMemory', 'gFocus'], focus: ['gFocus', 'gMemory', 'gReading'] };
        gains = (order[a.problem] || ['gMemory', 'gReading', 'gFocus']).slice();
        if (a.exam === 'yes') gains.push('gExam');
        gains.push('gCert');
        return { result: reasons.length ? 'notfit' : notes.length ? 'note' : 'good', reasons: reasons, notes: notes, gains: gains };
    }

    /** One line for the lead sheet's "Fit check" column, e.g. "parent | klass:c6_8 | problem:forget | live:yes | practice:yes | good". */
    function summary(who, a, res) {
        var parts = [who];
        (Q[who] || []).forEach(function (q) { if (a[q.id]) parts.push(q.id + ':' + a[q.id]); });
        parts.push(res.result);
        return parts.join(' | ');
    }

    /**
     * The answers in plain English, one value per sheet column (2026-12-27, user: "in lead status we should have info
     * about our questionnaire: language, okay to attend all 3 days, etc."). Keys = the lead sheet's Fit columns.
     */
    var WHO_EN = { student: 'Student', parent: 'Parent', pro: 'Working professional' };
    var RESULT_EN = { good: 'Good fit', note: 'Fits, with a note', notfit: 'Not a fit (registered anyway)' };
    function details(who, a, res) {
        a = a || {};
        var out = { who: WHO_EN[who] || String(who || ''), klass: '', problem: '', exam: '', classLang: '', live: '', practice: '', result: RESULT_EN[res && res.result] || '' };
        (Q[who] || []).forEach(function (q) {
            var o = q.opts.filter(function (x) { return x.v === a[q.id]; })[0];
            if (o) out[q.id] = String(o.en).replace(/[\u2018\u2019]/g, "'");
        });
        return out;
    }

    function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; }

    /**
     * Shows the check in its own popup (same .slaf look as the form).
     * opts: { lang, track(name, params), onContinue({ who, answers, result, summary }) }
     */
    function run(opts) {
        opts = opts || {};
        var lang = opts.lang === 'hi' ? 'hi' : 'en';
        try { var saved = sessionStorage.getItem('sla_fit_lang'); if (saved === 'hi' || saved === 'en') lang = saved; } catch (e) { /* storage off */ }
        var track = opts.track || function () {};
        var who = '', answers = {}, step = 0, lastFocus = document.activeElement;

        var root = el('div', 'slaf slaf-fit');
        var back = el('div', 'slaf-back'); root.appendChild(back);
        var panel = el('div', 'slaf-panel'); panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-modal', 'true'); panel.setAttribute('aria-labelledby', 'slaf-fit-title');
        root.appendChild(panel);
        document.body.appendChild(root);
        document.documentElement.classList.add('slaf-open');

        function close() {
            if (root.parentNode) root.parentNode.removeChild(root);
            document.documentElement.classList.remove('slaf-open');
            document.removeEventListener('keydown', onKey);
            if (lastFocus && lastFocus.focus) lastFocus.focus();
        }
        function onKey(e) { if (e.key === 'Escape') { track('fit_check_close', { step: step }); close(); } }
        document.addEventListener('keydown', onKey);
        back.addEventListener('click', function () { track('fit_check_close', { step: step }); close(); });

        function questions() { return Q[who] || []; }
        function T(k) { return UI[lang][k]; }

        function frame(titleText) {
            panel.innerHTML = '';
            var x = el('button', 'slaf-x'); x.type = 'button'; x.setAttribute('aria-label', T('close'));
            x.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>';
            x.addEventListener('click', function () { track('fit_check_close', { step: step }); close(); });
            panel.appendChild(x);
            var head = el('div', 'slaf-head');
            var top = el('div', 'slaf-fit-top');
            top.appendChild(el('p', 'slaf-chip', T('chip')));
            var lb = el('button', 'slaf-fit-lang', T('lang')); lb.type = 'button'; lb.setAttribute('aria-label', T('langLabel'));
            lb.setAttribute('lang', lang === 'en' ? 'hi' : 'en');
            lb.addEventListener('click', function () {
                lang = lang === 'en' ? 'hi' : 'en';
                try { sessionStorage.setItem('sla_fit_lang', lang); } catch (e) { /* storage off */ }
                render();
            });
            top.appendChild(lb);
            head.appendChild(top);
            var h = el('h2', 'slaf-title', titleText); h.id = 'slaf-fit-title'; head.appendChild(h);
            panel.appendChild(head);
            panel.setAttribute('lang', lang);
            return head;
        }

        function choice(list, onPick, current) {
            var box = el('div', 'slaf-fit-opts');
            list.forEach(function (o) {
                var b = el('button', 'slaf-fit-opt' + (current === o.v ? ' is-on' : '')); b.type = 'button';
                if (o.icon) b.appendChild(el('span', 'slaf-emoji', o.icon));
                b.appendChild(el('span', '', o[lang]));
                b.setAttribute('data-v', o.v);
                b.addEventListener('click', function () { onPick(o.v); });
                box.appendChild(b);
            });
            return box;
        }

        function progress(n, t) {
            var p = el('div', 'slaf-fit-prog');
            p.appendChild(el('span', 'slaf-fit-step', T('step').replace('{n}', n).replace('{t}', t)));
            var bar = el('span', 'slaf-fit-bar'); var fill = el('span', 'slaf-fit-fill'); fill.style.width = Math.round(n / t * 100) + '%';
            bar.appendChild(fill); p.appendChild(bar);
            return p;
        }

        function render() {
            var total = 1 + (questions().length || 4);
            if (step === 0) {
                frame(T('title'));
                panel.appendChild(progress(1, total));
                panel.appendChild(el('p', 'slaf-fit-q', T('who')));
                panel.appendChild(choice(WHO, function (v) {
                    if (v !== who) answers = {};
                    who = v; step = 1; track('fit_check_who', { who: v }); render();
                }, who));
            } else if (step <= questions().length) {
                var q = questions()[step - 1];
                frame(T('title'));
                panel.appendChild(progress(step + 1, total));
                panel.appendChild(el('p', 'slaf-fit-q', q[lang]));
                panel.appendChild(choice(q.opts, function (v) { answers[q.id] = v; step++; render(); }, answers[q.id]));
                var bk = el('button', 'slaf-fit-back', T('back')); bk.type = 'button';
                bk.addEventListener('click', function () { step--; render(); });
                panel.appendChild(bk);
            } else {
                result();
            }
            var f = panel.querySelector('.slaf-fit-opt.is-on') || panel.querySelector('.slaf-fit-opt, .slaf-submit');
            if (f) setTimeout(function () { f.focus(); }, 20);
        }

        function list(cls, head, keys) {
            var box = el('div', cls);
            box.appendChild(el('p', 'slaf-fit-lh', head));
            var ul = el('ul', '');
            keys.forEach(function (k) { ul.appendChild(el('li', '', LINES[k][lang])); });
            box.appendChild(ul);
            return box;
        }

        function result() {
            var res = evaluate(who, answers);
            var info = { who: who, answers: answers, result: res.result, summary: summary(who, answers, res), details: details(who, answers, res) };
            if (!result.tracked) { track('fit_check_result', { result: res.result, who: who }); result.tracked = true; }
            if (res.result === 'notfit') {
                frame(T('notTitle'));
                panel.appendChild(list('slaf-fit-why', T('notHead'), res.reasons));
                var wa = el('a', 'slaf-submit slaf-fit-wa', T('wait'));
                wa.href = WA; wa.target = '_blank'; wa.rel = 'noopener';
                wa.addEventListener('click', function () { track('fit_check_waitlist', { who: who }); });
                panel.appendChild(wa);
                var any = el('button', 'slaf-fit-anyway', T('anyway')); any.type = 'button';
                any.addEventListener('click', function () { track('fit_check_register_anyway', { who: who }); close(); if (opts.onContinue) opts.onContinue(info); });
                panel.appendChild(any);
            } else {
                frame(who === 'parent' ? T('goodTitleParent') : T('goodTitle'));
                panel.appendChild(list('slaf-fit-gains', T('gainsHead'), res.gains));
                if (res.notes.length) panel.appendChild(list('slaf-fit-notes', T('notesHead'), res.notes));
                var go = el('button', 'slaf-submit', T('cont')); go.type = 'button';
                go.addEventListener('click', function () { close(); if (opts.onContinue) opts.onContinue(info); });
                panel.appendChild(go);
            }
            var bk = el('button', 'slaf-fit-back', T('back')); bk.type = 'button';
            bk.addEventListener('click', function () { step = questions().length; render(); });
            panel.appendChild(bk);
        }

        track('fit_check_start', {});
        render();
        return { close: close };
    }

    window.SLAFitCheck = { UI: UI, WHO: WHO, Q: Q, LINES: LINES, WA: WA, langFor: langFor, evaluate: evaluate, summary: summary, details: details, run: run };
})();
