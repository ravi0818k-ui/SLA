/**
 * FREE VIDEO COURSE player (free-course/, 2026-12-27).
 * The YouTube iframe is in the HTML (so Google sees the video); this script puts our own controls on top of it
 * through the YouTube IFrame API: play/pause, seek bar, time, mute, CC, speed, fullscreen, copy link, open on YouTube.
 * Watch progress is saved in localStorage ("sla-course-progress") so the sidebar shows done/half-watched classes
 * and a class resumes where it stopped. If the API cannot start the video (some phones), the plain YouTube player
 * is shown instead (.is-native), so the video always plays.
 */
(function () {
    'use strict';

    var STORE = 'sla-course-progress';
    var THEME = 'sla-course-theme';

    function load() { try { return JSON.parse(localStorage.getItem(STORE)) || {}; } catch (e) { return {}; } }
    function save(all) { try { localStorage.setItem(STORE, JSON.stringify(all)); } catch (e) { /* private mode */ } }

    function fmt(s) {
        s = Math.max(0, Math.floor(s || 0));
        var h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
        return (h ? h + ':' + (m < 10 ? '0' : '') : '') + m + ':' + (x < 10 ? '0' : '') + x;
    }
    function track(name, params) { if (typeof window.gtag === 'function') window.gtag('event', name, params); }

    /* ---------- theme toggle (the head script applies the saved theme before paint) ---------- */
    var themeBtn = document.querySelector('.cp-theme');
    if (themeBtn) {
        var sync = function () {
            var light = document.documentElement.getAttribute('data-theme') === 'light';
            themeBtn.setAttribute('aria-label', light ? 'Switch to dark mode' : 'Switch to light mode');
        };
        sync();
        themeBtn.addEventListener('click', function () {
            var light = document.documentElement.getAttribute('data-theme') !== 'light';
            if (light) document.documentElement.setAttribute('data-theme', 'light');
            else document.documentElement.removeAttribute('data-theme');
            try { localStorage.setItem(THEME, light ? 'light' : 'dark'); } catch (e) { /* ignore */ }
            sync();
        });
    }

    /* ---------- sidebar: done / half-watched marks ---------- */
    function paintSidebar() {
        var all = load();
        Array.prototype.forEach.call(document.querySelectorAll('.cp-item[data-video-id]'), function (a) {
            var p = all[a.getAttribute('data-video-id')];
            if (!p) return;
            var pct = p.done ? 100 : Math.min(100, Math.round((p.t / (p.d || 1)) * 100));
            a.style.setProperty('--p', pct + '%');
            a.classList.toggle('is-done', !!p.done);
            var meta = a.querySelector('.cp-item-meta');
            if (meta && !meta.getAttribute('data-base')) meta.setAttribute('data-base', meta.textContent);
            if (meta) meta.textContent = meta.getAttribute('data-base') + (p.done ? ' · Watched' : pct >= 2 ? ' · ' + pct + '% watched' : '');
        });
    }
    paintSidebar();

    /* ---------- player ---------- */
    var el = document.querySelector('.cp-player');
    if (!el) return;
    var id = el.getAttribute('data-video-id');
    var lesson = el.getAttribute('data-lesson') || '';
    var canonical = (document.querySelector('link[rel="canonical"]') || {}).href || location.href.split(/[?#]/)[0];
    var $ = function (s) { return el.querySelector(s); };
    var iframe = $('iframe');
    var bigLabel = $('.cp-big-label');
    var timeEl = $('.cp-time');
    var eyebrowTime = document.querySelector('.cp-eyebrow-time');
    var prog = $('.cp-prog'), fill = $('.cp-prog-fill'), buf = $('.cp-prog-buf'), dot = $('.cp-prog-dot'), tip = $('.cp-prog-tip');
    var menu = $('.cp-menu'), toast = $('.cp-toast');
    var muteBtn = $('[data-act="mute"]'), ccBtn = $('[data-act="cc"]'), setBtn = $('[data-act="settings"]'), fsBtn = $('[data-act="fullscreen"]');
    var ytLink = $('.cp-yt');

    var yt = null, ready = false, wantPlay = false, started = false, playing = false, pendingSeek = 0;
    var dur = +el.getAttribute('data-duration') || 0;
    var cur = 0, ticker = null, idleTimer = null, lastSave = 0, startTracked = false;

    // Start time: ?t=123 (shared link) wins, else the saved position.
    var startAt = 0;
    var tq = /[?&]t=(\d+)/.exec(location.search);
    var saved = load()[id];
    if (tq) startAt = +tq[1];
    else if (saved && !saved.done && saved.t > 15 && (!dur || saved.t < dur - 20)) startAt = saved.t;
    if (startAt && bigLabel) bigLabel.textContent = (tq ? 'Start at ' : 'Resume from ') + fmt(startAt);
    cur = startAt;

    function paintTime() {
        var d = dur || 0;
        timeEl.textContent = fmt(cur) + ' / ' + fmt(d);
        if (eyebrowTime) eyebrowTime.textContent = fmt(cur);
        var f = d ? Math.min(1, cur / d) : 0;
        fill.style.width = (f * 100) + '%';
        dot.style.left = (f * 100) + '%';
        prog.setAttribute('aria-valuenow', Math.floor(cur));
        prog.setAttribute('aria-valuetext', fmt(cur) + ' of ' + fmt(d));
        if (yt && ready && yt.getVideoLoadedFraction) buf.style.width = (yt.getVideoLoadedFraction() * 100) + '%';
    }
    prog.setAttribute('aria-valuemax', Math.floor(dur));
    paintTime();

    function remember(force) {
        if (!dur || cur < 1) return;
        var now = Date.now();
        if (!force && now - lastSave < 4000) return;
        lastSave = now;
        var all = load(), p = all[id] || {};
        p.t = Math.floor(cur); p.d = Math.floor(dur);
        if (cur >= dur * 0.9) p.done = true;
        all[id] = p;
        save(all);
        paintSidebar();
    }

    function tick() {
        if (!yt || !ready) return;
        var t = yt.getCurrentTime();
        if (typeof t === 'number' && !isNaN(t)) cur = t;
        var d = yt.getDuration();
        if (d > 0 && Math.abs(d - dur) > 2) { dur = d; prog.setAttribute('aria-valuemax', Math.floor(dur)); }
        paintTime();
        remember(false);
    }

    function setState(s) {
        // -1 unstarted, 0 ended, 1 playing, 2 paused, 3 buffering, 5 cued
        playing = s === 1 || s === 3;
        el.setAttribute('data-state', s);
        el.classList.toggle('is-playing', s === 1 || s === 3);
        el.classList.toggle('is-buffering', s === 3);
        el.classList.toggle('is-ended', s === 0);
        if (s === 1 || s === 3) {
            started = true;
            el.classList.add('is-started');
            if (!startTracked) { startTracked = true; track('video_start', { video_title: lesson, video_provider: 'youtube', video_url: 'https://youtu.be/' + id }); }
        }
        if (s === 1 && pendingSeek) { var ps = pendingSeek; pendingSeek = 0; yt.seekTo(ps, true); }
        if (s === 1 && !ticker) ticker = setInterval(tick, 250);
        if (s !== 1 && s !== 3 && ticker) { clearInterval(ticker); ticker = null; tick(); }
        if (s === 0) {
            cur = dur; paintTime(); remember(true);
            track('video_complete', { video_title: lesson, video_provider: 'youtube', video_url: 'https://youtu.be/' + id });
        }
        if (s === 2 || s === 0) remember(true);
        wake();
    }

    function goNative() {
        // The API could not start playback (e.g. a phone that wants a direct tap): hand over to YouTube's own player.
        if (el.classList.contains('is-native')) return;
        el.classList.add('is-native');
        el.classList.remove('is-buffering');
        // YouTube's own controls from here on (the page started with controls=0 for our overlay)
        iframe = el.querySelector('iframe');
        if (iframe) iframe.src = iframe.src.replace('controls=0', 'controls=1').replace('fs=0', 'fs=1').replace('disablekb=1', 'disablekb=0');
    }

    function play() {
        el.classList.remove('is-ended');
        if (!ready) { wantPlay = true; el.classList.add('is-buffering'); return; }
        // seeking an unstarted video can leave it stuck, so start first and jump once it plays
        if (!started && startAt) pendingSeek = startAt;
        yt.playVideo();
        var check = Date.now();
        setTimeout(function () {
            if (!yt || el.classList.contains('is-native')) return;
            var s = yt.getPlayerState();
            if (s !== 1 && s !== 3 && !started && Date.now() - check >= 2400) goNative();
        }, 2500);
    }
    function pause() { if (ready) yt.pauseVideo(); }
    function toggle() { if (playing) pause(); else play(); }
    function seek(t) {
        t = Math.max(0, Math.min(dur || 0, t));
        cur = t;
        paintTime();
        if (!ready || !started) { startAt = t; if (bigLabel) bigLabel.textContent = t ? 'Start at ' + fmt(t) : ''; return; }
        yt.seekTo(t, true);
        remember(true);
    }

    /* idle: hide controls while playing and the mouse is still */
    function wake() {
        el.classList.remove('is-idle');
        clearTimeout(idleTimer);
        if (playing && menu.hidden) idleTimer = setTimeout(function () { el.classList.add('is-idle'); }, 2800);
    }
    el.addEventListener('mousemove', wake);
    el.addEventListener('touchstart', wake, { passive: true });
    el.addEventListener('mouseleave', function () { if (playing && menu.hidden) el.classList.add('is-idle'); });

    /* clicks */
    var clickTimer = null;
    $('.cp-hit').addEventListener('click', function () {
        // single click = play/pause, double click = fullscreen (wait briefly to tell them apart)
        if (clickTimer) { clearTimeout(clickTimer); clickTimer = null; fullscreen(); return; }
        clickTimer = setTimeout(function () { clickTimer = null; if (!menu.hidden) { closeMenu(); return; } toggle(); }, 220);
    });
    $('.cp-big').addEventListener('click', function (e) { e.stopPropagation(); play(); });

    muteBtn.addEventListener('click', function () {
        if (!ready) return;
        var m = !yt.isMuted();
        if (m) yt.mute(); else yt.unMute();
        muteBtn.setAttribute('aria-pressed', String(m));
        muteBtn.setAttribute('aria-label', m ? 'Unmute' : 'Mute');
        muteBtn.querySelector('.cp-vol-on').style.display = m ? 'none' : '';
        muteBtn.querySelector('.cp-vol-off').style.display = m ? '' : 'none';
    });

    ccBtn.addEventListener('click', function () {
        if (!ready) return;
        var on = ccBtn.getAttribute('aria-pressed') !== 'true';
        try {
            if (on) { yt.loadModule('captions'); yt.setOption('captions', 'track', { languageCode: 'hi' }); }
            else yt.unloadModule('captions');
        } catch (e) { /* captions module not available */ }
        ccBtn.setAttribute('aria-pressed', String(on));
        flash(on ? 'Auto-captions on (Hindi)' : 'Captions off');
    });

    function closeMenu() { menu.hidden = true; setBtn.setAttribute('aria-expanded', 'false'); wake(); }
    setBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        menu.hidden = !menu.hidden;
        setBtn.setAttribute('aria-expanded', String(!menu.hidden));
        if (!menu.hidden) { clearTimeout(idleTimer); var c = menu.querySelector('[aria-checked="true"]'); if (c) c.focus(); }
    });
    Array.prototype.forEach.call(menu.querySelectorAll('[data-rate]'), function (b) {
        b.addEventListener('click', function () {
            var r = +b.getAttribute('data-rate');
            if (ready) yt.setPlaybackRate(r);
            Array.prototype.forEach.call(menu.querySelectorAll('[data-rate]'), function (o) { o.setAttribute('aria-checked', String(o === b)); });
            closeMenu();
            setBtn.focus();
            flash('Speed ' + (r === 1 ? 'normal' : r + 'x'));
        });
    });
    document.addEventListener('click', function (e) { if (!menu.hidden && !menu.contains(e.target)) closeMenu(); });

    /* fullscreen on our frame, so our controls stay */
    var canFs = !!(el.requestFullscreen || el.webkitRequestFullscreen);
    if (!canFs) fsBtn.style.display = 'none';
    function fsEl() { return document.fullscreenElement || document.webkitFullscreenElement; }
    function fullscreen() {
        if (!canFs) return;
        if (fsEl()) (document.exitFullscreen || document.webkitExitFullscreen).call(document);
        else (el.requestFullscreen || el.webkitRequestFullscreen).call(el);
    }
    fsBtn.addEventListener('click', fullscreen);
    function fsChange() { fsBtn.setAttribute('aria-label', fsEl() ? 'Exit full screen' : 'Full screen'); }
    document.addEventListener('fullscreenchange', fsChange);
    document.addEventListener('webkitfullscreenchange', fsChange);

    /* copy a link that starts at the current time */
    var toastTimer = null;
    function flash(msg) {
        toast.textContent = msg;
        toast.hidden = false;
        clearTimeout(toastTimer);
        toastTimer = setTimeout(function () { toast.hidden = true; }, 1800);
    }
    $('[data-act="link"]').addEventListener('click', function () {
        var t = Math.floor(cur);
        var url = canonical + (t > 5 ? '?t=' + t : '');
        var done = function () { flash(t > 5 ? 'Link copied (starts at ' + fmt(t) + ')' : 'Link copied'); };
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(done, function () { window.prompt('Copy this link:', url); });
        else window.prompt('Copy this link:', url);
    });
    ytLink.addEventListener('click', function () {
        var t = Math.floor(cur);
        ytLink.href = 'https://www.youtube.com/watch?v=' + id + (t > 5 ? '&t=' + t + 's' : '');
        pause();
    });

    /* seek bar: click / drag / keyboard */
    function fracAt(x) { var r = prog.getBoundingClientRect(); return Math.max(0, Math.min(1, (x - r.left) / r.width)); }
    var dragging = false;
    prog.addEventListener('pointermove', function (e) {
        var f = fracAt(e.clientX);
        tip.textContent = fmt(f * dur);
        tip.style.left = (f * 100) + '%';
        if (dragging) { cur = f * dur; paintTime(); }
    });
    prog.addEventListener('pointerdown', function (e) {
        dragging = true;
        prog.classList.add('is-drag');
        if (prog.setPointerCapture) prog.setPointerCapture(e.pointerId);
        cur = fracAt(e.clientX) * dur;
        paintTime();
    });
    function endDrag(e) {
        if (!dragging) return;
        dragging = false;
        prog.classList.remove('is-drag');
        seek(fracAt(e.clientX) * dur);
    }
    prog.addEventListener('pointerup', endDrag);
    prog.addEventListener('pointercancel', function () { dragging = false; prog.classList.remove('is-drag'); });
    prog.addEventListener('keydown', function (e) {
        var k = e.key, step = e.shiftKey ? 30 : 5;
        if (k === 'ArrowLeft' || k === 'ArrowDown') seek(cur - step);
        else if (k === 'ArrowRight' || k === 'ArrowUp') seek(cur + step);
        else if (k === 'Home') seek(0);
        else if (k === 'End') seek(dur - 1);
        else if (k === 'PageUp') seek(cur + 60);
        else if (k === 'PageDown') seek(cur - 60);
        else return;
        e.preventDefault();
        e.stopPropagation();
    });

    /* keyboard shortcuts while the player has focus */
    el.addEventListener('keydown', function (e) {
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        var tag = e.target.tagName;
        var onButton = tag === 'BUTTON' || tag === 'A';
        var k = e.key.toLowerCase();
        if (k === 'escape' && !menu.hidden) { closeMenu(); setBtn.focus(); }
        else if ((k === ' ' && !onButton) || k === 'k') toggle();
        else if (k === 'arrowleft' && !onButton) seek(cur - 5);
        else if (k === 'arrowright' && !onButton) seek(cur + 5);
        else if (k === 'j') seek(cur - 10);
        else if (k === 'l') seek(cur + 10);
        else if (k === 'f') fullscreen();
        else if (k === 'm') muteBtn.click();
        else if (k === 'c') ccBtn.click();
        else return;
        e.preventDefault();
        wake();
    });

    window.addEventListener('pagehide', function () { if (started) remember(true); });

    /* ---------- YouTube IFrame API ---------- */
    function attach() {
        yt = new window.YT.Player(iframe, {
            events: {
                onReady: function () {
                    ready = true;
                    var d = yt.getDuration();
                    if (d > 0 && Math.abs(d - dur) > 2) dur = d;
                    paintTime();
                    if (wantPlay) { wantPlay = false; play(); }
                },
                onStateChange: function (ev) { setState(ev.data); },
                onError: function () { goNative(); }
            }
        });
    }
    if (window.YT && window.YT.Player) attach();
    else {
        var prev = window.onYouTubeIframeAPIReady;
        window.onYouTubeIframeAPIReady = function () { if (prev) prev(); attach(); };
        var s = document.createElement('script');
        s.src = 'https://www.youtube.com/iframe_api';
        s.async = true;
        s.onerror = goNative;
        document.head.appendChild(s);
    }
})();
