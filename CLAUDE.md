# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

A static (no build step) webinar registration landing page for Super Learner Academy — pure HTML/CSS/vanilla JS, deployed via GitHub Pages behind the custom domain in `CNAME` (`www.superlearneracademy.in`). Main pages: `index.html` (landing page), `thank-you.html` (post-payment page), `quiz.html` (the free "Know Yourself Better" assessment app) and `mindmap/` (the OpenMind mind-map editor) — the last two have their own sections below. All copy, prices, dates, and links are non-technical and driven from `data.json` so the page can be updated without editing HTML. See `theme.md` for the color/typography/spacing design system (source of truth is `style.css`'s `:root` tokens — `design-reference.md` describes an earlier/different project variant and should not be used for this site's actual styling).

Payment: **site-settings.json `paymentGateway` decides** (Pages CMS). It is **"razorpay" now** (live since 2026-12-12): Razorpay Standard Checkout opens on our page and only verified payments reach `thank-you.html?paid=1` (see the Razorpay section below). With "superprofile", the Book/Pay buttons go to the SuperProfile link (`paymentLink` → `data.json` `registration.link`), which redirects straight to `thank-you.html` with no query param, webhook or transaction id; `initThankYouPage` always shows the "paid" view (no gate). `razorpay.md` is the OLD Payment-Links plan.

**Most live values (free/paid, price, struck price, payment, WhatsApp link, batches, hero text, urgency/countdown, certificate/medal codes, SLA-AI) are NOT edited in data.json any more: they come from `site-settings.json` (Pages CMS). See "Pages CMS settings" below before changing any of them.**

## Pages CMS settings: `site-settings.json` (all fields, updated 2026-12-26)

The owner edits these in Pages CMS (https://app.pagescms.org, form defined in `.pages.yml`, "Site settings (free / paid, price, links)"). Each Save = one commit (`Update site-settings.json (via Pages CMS)`); live in about 5-7 minutes. `script.js applySiteSettings()` lays them over `data.json` after it loads (cache-bucketed fetch, max 3 s wait); a missing file or an invalid value keeps the `data.json` / page default. Rules:
- **Pages CMS rewrites the whole file from its form and drops keys that are not in the form.** So a new setting must be added to `.pages.yml` AND read in code, or the owner's next Save deletes it. Never point Pages CMS at `data.json`.
- A new key is not in `site-settings.json` until the owner first saves it (`tests/unit/site-settings.test.js` allows the keys listed there: hideMenu, medal*, downloadLogEndpoint, aiChat*, batches, batchFullDate).
- Never put secrets here (it is a public file): no Razorpay key secret, no certificate/medal code (only its SHA-256 hash from `cert-code.html`), no Zoom passcode, no NVIDIA key. The Apps Script `/exec` URLs are public by design.
- When you change what a field does, update its `description` in `.pages.yml` (that is what the owner reads), this table, and `Documents\Super_Learner_Academy\AGENTS.md` R6.

| Key (Pages CMS label) | Type | Read by → overrides | What it does |
|---|---|---|---|
| `freeBatch` (Free batch ON) | bool | script.js → `freeSignup.enabled` | ON = whole site free (lead form, no price). OFF = paid. |
| `hideMenu` (Hide menu ☰) | bool | site-nav.js `applyMenuSetting` (`html.sla-menu-off`) | ON = the ☰ button/panel hidden on every page; pages still open by URL. Button invisible while loading (`sla-menu-wait`) so it never flashes. |
| `price` | "1-5 digits" | → `registration.price` | Price on every page/button; Razorpay charges this (Apps Script reads the live file, cached 5 min). With SuperProfile the owner must change the product price too. |
| `regularPrice` | "1-5 digits" | → `registration.originalPrice` | Struck-out price, always LEFT of the offer price. Must be a genuine price. |
| `intlEnabled` (Outside India button ON) | bool | → `intl.enabled`, `initIntlButtons` | Paid mode only: under every big ₹ Book button (not the header or sticky bar) a second button "🌍 Outside India? Join for $20 (USD)" (Hinglish/Hindi wording too). Green for visitors whose timezone is outside India (`?abroad=1` to preview). Hidden when nothing can take the payment (no Razorpay and no `intlPaymentLink`). See "Outside India button" below. |
| `intlPrice` (US$, 1-500) | digits | → `intl.price` | Shown on the $ button/form; the Razorpay Apps Script charges it in USD (`INTL_PRICE_USD` Script Property overrides). |
| `intlPaymentLink` (https://… or empty) | text | → `intl.link` | Empty = Razorpay in USD on our page. Filled = after the form, that link opens in a new tab (e.g. PayPal / SuperProfile USD product): the fallback if Razorpay International is not approved. |
| `blockedCountries` ("PK", comma list; empty = none) | text | → `geo.blocked`, `initGeo` | Country check (2026-12-27): those visitors see no Book/Pay buttons, only "Sorry, registration for this workshop is not available in your region." The $ form and the Razorpay Apps Script also refuse their WhatsApp country code (PK → +92). See "Country check" below. |
| `seatOffer`, `seatOfferSeats`, `seatOfferPrice` | bool, digits | → `seatOffer.*`, `initSeatOffer` | "🎁 First N seats FREE · after that ₹P", only while freeBatch is ON. |
| `urgencyLine`, `urgencyText` (≤120) | bool, text | → `urgency.*`, `initUrgency` | Blinking red pill above the hero price and the price-card button. Only while true (honesty rule); the owner switches it. |
| `batchFullDate` (YYYY-MM-DD, empty = off) | text | → `batchFull.date`, `initBatchFull`, `skipFullNow` | That batch is full: countdowns, "next batch", thank-you move to the following batch, and a red "Tomorrow's batch (Sun, 20 Dec) is full. Register now for the next batch: …" line (en / Hinglish / Hindi) replaces the blinking line. Stops by itself at the full batch's switch time. |
| `batchCountdown` | bool | → `heroCountdown.enabled`, `initHeroCountdown` | Days/Hrs/Min/Sec box above the first hero price on every bright page, to the next batch start. |
| `holdTimer`, `holdTimerMinutes` | bool, 1-60 | → `holdTimer.*`, `initHoldTimer` | **No effect now:** the "Book your seat in 04:00" timer (`[data-hold-timer]`) was removed from every page on 2026-12-14. Kept so old saves stay valid. |
| `heroTitle` (≤200, `*stars*` = blue) | text | → `master.heroTitle` via `heroTitleHtml` (escaped) | Home page headline only (index.html / index-master.html); ad pages keep their own. Empty = default. |
| `heroDescription` (≤400) | text | → `master.heroSub` | Home page line under the headline. |
| `heroBullets` (list, max 6 × 100) | list | → `master.heroBullets`, `initHeroBullets` | ✅ bullets under the hero; empty list hides them; missing = static bullets. |
| `paymentLink` (https://…) | text, required | → `registration.link` | SuperProfile link used when `paymentGateway` = superprofile. |
| `fitCheck` | bool | → `fitCheck.enabled` (lead-form.js loads fit-check.js) | "Is this workshop right for you?" check before the form. See "Fit check" below. |
| `paymentGateway` | superprofile \| razorpay | → `razorpay.enabled` | Which checkout the Book buttons use (paid mode only). Currently `razorpay`. |
| `razorpayEndpoint` | Apps Script /exec | → `razorpay.endpoint` | `google-apps-script-razorpay.js` web app. |
| `whatsappGroupLink` (https://chat.whatsapp.com/…) | text, required | → `whatsapp.link` | The "Join WhatsApp Group" button on the thank-you page when no batch row is on or the active row has no link of its own (fallback). |
| `batches[]` `{ name, startDate, startTime, switchAt, days[] }` | list | → `data.batches`, `getActiveBatch`, `applyBatchDays` | **Special dates only; EMPTY = the automatic weekly batch** (Sun, Mon & Wed 7 PM IST from `countdown.weekly`). The earliest row whose switch moment (switchAt on its start day, default 18:00, never after the start) is still ahead is "active", but only from the moment the batch before it switches (owner 2026-12-27: the weekly slot's switch or an earlier row's, so a row never hides today's weekly batch; until then the weekly default and the main WhatsApp link stay on). It drives the date line, countdowns and class-day texts (en / Hinglish / Hindi, `days` empty = Sun, Mon & Wed); after it switches, the weekly default returns. Each row has an optional `whatsappGroupLink` (form field back since 2026-12-27, owner: "Batch 4's group expires, the thank-you page must show Batch 5's link"): while the row is active it replaces `whatsapp.link`, so the thank-you button switches groups at the same moment as the dates. Tip: keep the current batch's row too, or adding next week's row before 6 PM on a start day skips today's batch. |
| `upiId`, `upiName`, `upiAmount`, `upiNote` | text | pay.js (`PAY_DEFAULTS` fallback) | Pay by UPI page QR (`pay.html`). See "Pay by UPI" below. |
| `googleRating` (e.g. 4.9) | text, required | g-reviews.js (trust badges + carousel pill) | Must equal what Google shows today; never rounded up. |
| `certificatePageOpen`, `certificateBatches[]` `{ codeHash, workshop, date, heldOn, openUntil }` | bool, list | certificate.js `applyCertSettings` → **replaces** `data.json certificate.enabled/sessions` completely | Get Certificate page. One row per session code (hash only). Deleting a row closes that code. `heldOn` = printed "held on …" text (empty = start date). |
| `medalPageOpen`, `medalBatches[]` `{ codeHash, title, date, openUntil }` | bool, list | medal.js | Get Medal page (missing = closed). Medal hash = "sla-medal:" + code. |
| `downloadLogEndpoint` | Apps Script /exec or empty | certificate.js `logDownload` | Certificate/medal download log sheet (`google-apps-script-downloads.js`). Empty = nothing sent. |
| `aiChatOpen`, `aiChatEndpoint` | bool, /exec | sla-ai.js, coach-messages.js ("Reword with AI") | SLA-AI chat (missing = open). Endpoint = `google-apps-script-ai.js`. |

Current live values (2026-12-26): paid mode, ₹51 with ₹199 struck, Outside India button ON at $20 (Razorpay USD, no link), Razorpay, fit check ON, urgency line ON ("Seats are filling fast, hurry!": keep it only while true), countdown ON, menu hidden, certificate page open (2 session codes, both until 2027-01-31), medal page closed, SLA-AI open, no special batches (weekly default).

## Design switch: Bright Mind (Hinglish) vs classic backup

Since Nov 2026 the landing page exists in two designs, chosen by **one flag in `data.json`: `site.design`**.
- `"bright"` (default): `index.html`, the Hinglish, problem-first "Bright Mind" page. Styles are in `bright.css`, page-only JS is in `bright.js` (audience-picker tabs, reveal-on-scroll, the reviews flag, GA4 `register_click`/`whatsapp_click` events). Illustrations come from `Images/story/*.svg` and logo/icons from `Images/bright/`. Copy for it lives in `data.json`'s `bright` block.
- `"classic"`: `index-classic.html` + `style-classic.css`, a **frozen backup** of the previous English page (it keeps the old hero, orbit badges and so on). It is also the source of the English ad page `/english-ads-1-students/` (see below), so edit it only for that page, then rebuild. Edit `style.css` only for the other pages that still use it (thank-you, about and so on).

How it works:
- Each page has a tiny inline guard script in `<head>`. It reads `data.json` and `location.replace()`s to the other file (keeping `?utm…` and `#hash`) when the flag doesn't match.
- `?design=classic` or `?design=bright` overrides the flag for previewing; it is remembered in `sessionStorage` (`sla_design`) for that tab.
- `script.js` now also publishes the loaded data as `window.SLA_DATA` and a `sla:data` DOM event (used by `bright.js`).

Rules:
- `#reviews` on the bright page stays `hidden` until `bright.showTestimonials` is `true`, and the cards must hold **real** reviews first.
- `index.html#upsc` (or `#cbse`, `#state`, `#jee`, `#law`, `#parents`, `#school`) opens that audience tab. Use it for audience-specific ads.
- `tests/unit/structure.test.js` now checks `index-classic.html`. `tests/unit/design-switch.test.js` covers the flag, the guards, the picker, the CTAs and the images.

## Hamburger menu = site map (2026-11-25)

The menu markup is still static in every page (no-JS fallback: Home, About, the 4 tools, Contact). With JS on, `site-nav.js` replaces those lists with the `SITE_MAP` array at its top: Main / Workshop pages (all 8 ad landing pages, each with its path and a copy-link button that copies the public URL) / Free tools, plus a search box and a "You're here" marker. **Every group starts collapsed** (2026-11-26, user request: other pages' links/URLs stay hidden until a group heading is clicked; search temporarily opens groups with matches) (it also recognises the `/ads-N/` copies and the `index-*.html` sources via `also`). **That array is the one place to add a new page**; `tests/unit/site-nav.test.js` fails if an `ad-pages.json` path is missing, a link points at a missing file, or the menu versions differ. `thank-you.html` is deliberately NOT in the map: opening it fires the Google Ads conversion. Links are built from the script's own `src` (`''` or `../`), so they work from sub-folders and on `file://`. Every page loads `site-nav.js?v=1.3.1` (bumped 2026-11-27 for the /selfstudy-ads-8-board-2027/ entry) and `site-nav.css?v=1.2.1`; bump both everywhere when you change them (all HTML pages incl. the three policy pages, then `npm run build:ads`; `tests/unit/site-nav.test.js` checks the version).

## Social links (2026-11-26)

Instagram `https://www.instagram.com/superlearneracademy/`, YouTube `https://www.youtube.com/@superlearneracademy` (`contact.youtube`, added the same day) and LinkedIn `https://www.linkedin.com/company/super-learner-academy` (`data.json` → `contact.instagram` / `contact.linkedin`) are in every footer, the menu Contact block, the About page "Contact us" grid and the JSON-LD `sameAs`. Tested in `tests/unit/site-nav.test.js`.

## Footer + policy pages (2026-11-26, "follow Google's footer standard")

Every page's footer ends with the same legal bar (`<nav class="sla-legal">`: Privacy Policy · Terms & Conditions · Refund Policy · Contact Us), the line "© 2026 Super Learner Academy. All rights reserved. Online classes, based in India." and a no-promises note (`.sla-foot-note`). Styles are in `site-nav.css` (and a copy in `simple.css` for index-simple). This is what Google Ads' destination/misrepresentation review and Search's "who runs this site" checks look for: a privacy policy (we collect name/email/phone and use GA4 + Ads tags), terms, refund terms for a paid product, and a real contact route.
- The policy pages `privacy-policy.html`, `terms.html`, `refund-policy.html` are GENERATED by `python scripts/build-legal-pages.py` from about.html's head/menu/footer; the policy text lives in that script. Keep it true to how the site works (data collected, payment partner, the 24-hour refund promise); update the date when the text changes. They are in sitemap.xml.
- Right under the policy bar every footer has a labelled social line `<p class="sla-follow">Follow us: Instagram: instagram.com/… YouTube: youtube.com/@… LinkedIn: linkedin.com/company/…</p>` (order: Instagram, YouTube, LinkedIn). Styles: site-nav.css (v1.2.1) and simple.css (v1.1.2).
- On landing sources the Refund Policy link carries `data-paid` (free mode must show no refund wording); on other pages it is always visible.
- Tested in `tests/unit/site-nav.test.js` ("standard footer").
- Syllabus link (2026-12-14, user: "put this in website as view our syllabus link (at footer)"): right under the review line every footer has `<p class="sla-review sla-syllabus">` with a `.sla-rv` pill "View our syllabus" → the Scribd PDF https://www.scribd.com/document/1107430710/Remember-What-You-Read-Memory-Focus-Guide-Free (new tab) + "Updated 14 Dec 2026". Reuses the review-pill CSS (no CSS change). Source PDF: `Documents\Super_Learner_Academy\05_Website_and_SEO\Scribd\`. If the syllabus is re-uploaded, change the URL + date in all 24 source pages, run `npm run build:ads`, and update `tests/unit/google-review.test.js`. **2026-12-15:** Scribd deleted the syllabus PDF (too promotional), so the link now points to the free teaching e-book "Remember What You Read" (https://www.scribd.com/document/1107430710/Remember-What-You-Read-Memory-Focus-Guide-Free), label "Free guide: Remember What You Read" + "Updated 15 Dec 2026" (class names unchanged). Source: Documents\Super_Learner_Academy\05_Website_and_SEO\Scribd\Ebook_Remember_What_You_Read.
- Reddit (2026-12-15, user: "update this in sla online footer"): https://www.reddit.com/user/superlearneracademy/ = data.json `contact.reddit`, placed right after every footer Facebook link (Contact column "Reddit", the "Follow us" line "Reddit: reddit.com/user/superlearneracademy", and the icon row on about/classic/quiz/resources/policy/thank-you/generatenotes pages) plus an About > Contact item. Not in the hamburger menu or JSON-LD sameAs. Tested in google-review.test.js and site-nav.test.js ("follow line").
- Syllabus PDF on our own site (2026-12-15, for the WhatsApp Business auto-reply): `Resources-pdf/Super_Learner_Academy_3-Day_Workshop_Syllabus.pdf` (the 4-page Scribd syllabus, images recompressed to 0.37 MB, 18 links kept). Source + rebuild: Documents\Super_Learner_Academy\05_Website_and_SEO\Scribd (scribd_syllabus.jsx). Not linked from any page yet.

## Visitors outside India (2026-11-25)

No geo redirect, on purpose: GitHub Pages can't look up a visitor's country, and redirecting by browser language/timezone would also send Googlebot (it crawls from the US) away from the Hinglish pages. Instead `script.js` `initAbroadBar()` (runs after data.json loads, landing pages only) checks the browser timezone; if it is not `Asia/Kolkata`/`Asia/Calcutta`, a slim dismissible bar is inserted at the top of `<main>` (before the first `<section>` on the classic page): the LIVE class in the visitor's own time (from `countdown.weekly` + `abroad.durationMinutes`, e.g. "First LIVE class: Sun 8:30 AM – 9:30 AM EST your time (7:00 PM – 8:00 PM IST)"; it shows the batch's first session, the Sunday) and, on non-English pages (`<html lang>` not `en*`), a "Read this page in English →" link to `abroad.englishPath` that keeps the `?utm…` query and fires GA4 `abroad_english_click`. Closing it is remembered in localStorage (`sla_abroad_dismissed`). Copy and the on/off switch: `data.json` → `abroad`. Preview from India with `?abroad=1` (`?abroad=0` forces it off). Tests: `tests/unit/abroad-bar.test.js`. All pages load `script.js?v=1.1.2`.

## Ad landing pages (/english-ads-1-students/, /hinglish-ads-2-students/ ...)

Paid campaigns point at fixed paths, one per audience/language, listed in **`ad-pages.json`**:
- **Naming (2026-11-23):** `<angle>-ads-<N>-<audience>`. Each entry also has `aliases: ["ads-N"]`: the builder writes an identical copy there (canonical = the named path), so ads that still use the old /ads-N/ URLs keep working. Never delete an alias while an ad may still point at it.
- `/english-ads-1-students/` = `index-classic.html` (English, classic design, the default English ad page). Because of this, `index-classic.html` is no longer only a frozen backup: it is the English ad page source.
- `/hinglish-ads-2-students/` = `index.html` (Hinglish, Bright Mind).
- `/hindi-ads-3-students/` = `index-hi.html` (Hindi in Devanagari, Bright Mind). All Devanagari text uses the Google font **Baloo 2** (since 4 Dec 2026; it was Kripa), the same font as the Hindi Meta ads (`Documents\Super_Learner_Academy\03_Ads\Hindi_Ads_Dec2026`), so ad and landing page look alike: headings 800, body 500, buttons/labels 700. The overrides are in `bright-hi.css`: no faux bold, no letter-spacing, taller line-height, the sign-up popup switched to Baloo 2 too. Copy is bound to `data.json` → `hindi`.
- `/parents-ads-4-tuition-vs-exam/` = `index-parents.html` (parents of Class 3–5 children: "Tuition mein sab aata hai… toh exam mein kyun nahi likh paata?"; Hinglish). Sections: parent-voice pain cards (not testimonials), a `#farq` tuition-vs-exam table (`.b-vs` in bright.css), `#wajah` 4 reasons, `#ghar-par` 5 home habits, before/after. Uses the parents illustrations `Images/story/11–15` (built by `_build/story/story_parent.jsx` in Documents\Super_Learner_Academy). Copy is bound to `data.json` → `parents`. The FAQ says honestly that Class 3–5 attend with a parent and there is no separate kids' batch; tests block marks/number promises.
- `/board-ads-5-topper/` = `index-board.html` (board-exam angle, "Board exam mein topper banna hai? Apni learning potential unlock kijiye."; Hinglish, CBSE tab first, extra `#topper` habits section, extra "tuition ki jagah?" FAQ). Copy is bound to `data.json` → `board`. "Topper" stays an aspiration, never a promised rank or marks; a test checks for % and guarantee wording. (It was /ads-4/ until 2026-11-22.) **Photo page (2026-11-25):** this is the one page that uses real photos instead of the story illustrations. `Images/photos/board-*.webp` + `og-board.jpg` are Freepik stock photos (cut out and placed on brand cards: sunshine half circle, dotted ring), built by `Documents\Super_Learner_Academy\_build\web_photos.py` (cut-outs from `YouTube_Ads\_build\cutout.py` + `fix_spill.py`). The hero is a transparent WebP over the blob; picker panels and "Kaise hota hai" use `.b-photo` (rounded corners); before/after is two text lists (`.b-ba-card` / `.b-ba-list`), because a happy stock photo can't honestly show "before". These pictures are stock models, not students: never caption them as students, results or testimonials. Freepik licence: credit "Image by Freepik" or hold a Premium licence. The page loads `bright.css?v=1.0.6` (the other pages still use 1.0.5; the new rules are only used here).
- `/career-ads-6-professionals/` = `index-pro.html` (professionals between jobs: "Laid off? Preparing for your next job? Learn how to master any subject faster."; **English** copy, but the FAQ says the sessions are Hinglish). Sections: `#sound-familiar` pain cards in the professional's voice, `#watch-vs-interview` table, `#why` 4 reasons, `#system` 5 techniques, before/after, `#our-promise`. Uses `Images/story/16–19` + `og-pro.jpg` (built by `_build/story/story_pro.jsx`). Copy is bound to `data.json` → `pro`. Never promise a job, interview call, offer, salary or placement; a test checks the honest FAQ wording.
- **USP on every ad page (changed 2026-12-14):** one low price for all 3 days, **no hidden fees**; an optional advanced speed-reading program is mentioned briefly on Day 3, never pushed. So the copy must NEVER say "no upsell", "no sales pitch" or "no real course sold at the end" (tests/unit/ad-pages.test.js fails on those words). Shown as a hero line (`data.json` → `promise.*Short`), a `#vaada` comparison section (`#our-promise` on the classic/master page: "Everything for ₹X. No hidden fees, no pressure."), a price-card line and the FAQ "Will you sell another course at the end?" (answer: nothing you have to buy + the optional program sentence). (Old rule until 2026-12-13: "nothing is sold at the end".)
- **Meta Pixel events (2026-12-14):** PageView on every page; `InitiateCheckout` (+ the older custom `RegisterClick`) in `trackCheckoutStart` = a Register click, or with Razorpay the moment the checkout opens; `Lead` on the thank-you page (`trackFBLead`); **`Purchase` only in `trackFBPurchase`**: thank-you.html?paid=1 + a verified Razorpay id in `sessionStorage.sla_payment_id`, value = site price, `eventID` = payment id, once per payment. Never fire Purchase on a click. Master hero (2026-12-14): red strike on the regular price (`.b-price s`, `.b-was s`), "Special Student Offer" pill (`.b-offer-pill`), "One-time payment · No hidden fees" (`.b-price-note`), UPI/Card/Wallet chips + "Secure checkout by Razorpay" (`.b-pay`); tab title "3-Day LIVE Learning Workshop – Sun, Mon & Wed | Super Learner Academy" (no price in titles).
- **JSON fetches are cache-friendly:** `data.json`/`quotes.json` use `?v=` + a 5-minute bucket (`cacheBucket()` in script.js, the same `Math.floor(Date.now() / 300000)` in the index.html / index-classic.html head design switch), never `Date.now()`: a per-visit number skipped the GitHub Pages CDN cache for every visitor (k6 load test 2026-11-24). Data edits show within ~10 min. Guarded by `tests/unit/cache-friendly.test.js`.
- **Free signup mode: `data.json` → `freeSignup.enabled`** (true 2026-11-24 → 2026-12-09: first batches free, to collect honest feedback; **false since 2026-12-09**: paid, with the regular price struck out, `registration.originalPrice`). **Today the switch, the price and the struck price come from site-settings.json (`freeBatch`, `price`, `regularPrice`; live 2026-12-23: paid ₹51, ₹199 struck); data.json only holds the fallback.** When true, `script.js` `applyFreeSignup()` (runs before `injectContent`) points every `registration.link` button at `freeSignup.link` (the thank-you page: it shows "Your Free Seat Is Booked" + the Join WhatsApp Group button (`whatsapp.link`, where the Zoom link is shared) and fires the Google Ads conversion with value 0 in free mode), copies each `freeSignup.copy` path over the paid wording (buttons, trust lines, promise lines, FAQ), sets the JSON-LD offer price to 0, adds `<html class="sla-free">` and fires a GA4 `sign_up` event on CTA clicks. Static paid-only HTML (price, payment, refund) carries `data-paid`; its free replacement sits next to it with `data-free`. The inline `<style>`/`<script>` at the end of each source page's `<head>` hides the wrong set and keeps price text invisible (`sla-wait`, max 3 s) until data.json has loaded, so ₹99 never flashes in free mode. Any new price/payment/refund copy needs a `data-paid` element plus a `data-free` twin; `tests/unit/free-signup.test.js` renders every page in both modes and fails on a visible ₹/refund/UPI in free mode or a visible free block in paid mode.
- **Price lives only in `data.json` → `registration.price`.** Every visible price is a `data-bind` span or a `{{registration.price}}` template, page titles carry no price, and `script.js` `syncOfferPrice()` updates the JSON-LD offer at runtime. Tests (`ad-pages.test.js`, `price-switch.test.js`) fail if a literal ₹ price appears outside a bound element. The fallback text inside bound elements is the current price (₹99 since 2026-11-22); `price-switch.test.js` switches data.json to 149 and checks no fallback is left. The checkout URL is `registration.link`.
- `/simple-ads-7-everyone/` = `index-simple.html` (2026-11-23): a SHORT one-column webinar sign-up page for all audiences, modelled on a competitor's layout. Own stylesheet `simple.css` (trust palette: navy, calm blue, white, green pay buttons, sunshine only for price/urgency; Poppins 400/600/700 only), no bright.css. Countdown in the top bar (same `countdown-*` ids), no crossed-out regular price on purpose. Copy in `data.json` → `simple`. Keep it under 8 sections (tested).
- `/selfstudy-ads-8-board-2027/` (alias `/ads-8/`) = `index-board27.html` (2026-11-27, Board Exam 2027 campaign, Class 10 & 12; Hinglish, Bright Mind with the same Freepik photos as the board page). Story from `Documents\Super_Learner_Academy\Board_2027_Campaign\Board2027_Copy_Deck.md` §1: hero "Padha hua / bhoolna band karo." (English twin: "Stop forgetting / what you study."), subtext opens with "Sab kehte hain “aur padho”. Padhna kaise hai, yeh koi nahi sikhata." (user choice 2026-11-28; the old hero was "Tuition, coaching, self-study... phir bhi test mein atak jaate ho?"), `#kya-ye-aap-ho` 5 pain cards (our lines in the student's voice, NOT testimonials: no names, no quote marks), `#ruk-kar-socho` "Zyada classes vs sahi method" table (`.b-vs.b-vs-promise`), `#workshop` 3 days (same 3 pillars, Day 2 holds the 4-step "atakne par" maths routine), the goal line, `#learner-type` survey card, `#kiske-liye`, coach, `#vaada`, price, FAQ (copy-deck FAQs incl. "Do I have to stop tuition? Nahi" and "guarantee? Nahi"), final CTA. No `#topper` section and no `#reviews` block. Copy bound to `data.json` → `board27` (+ `surveyText`), free wording in `freeSignup.copy["board27.*"]`. The page loads `bright.css?v=1.0.7` (new rules at the end of bright.css: `.b-grid5`, `.b-day-goal`, `.b-mini-steps`, `.b-survey-card`, `.b-type-chips`). The hero link, survey button and final CTA link go to `quiz.html#/username/learner-type`; never link the VARK / Brain Dominance quizzes from it. Rules (tested in `tests/unit/board27.test.js`): no marks/%/rank/"no coaching needed" promise, no attack on tuition/coaching, FAQ JSON-LD equal to the visible FAQ, stock photos never captioned as students. `index.html`'s CBSE and State Board tab panels carry one small link to this page ("Board exam 2027? Class 10 & 12 ke liye special page →").
- `/selfstudy-ads-9-board-2027-english/` (alias `/ads-9/`) = `index-board27-en.html` (2026-11-27, user: "make a separate page only in English, same copy"). The ENGLISH twin of `/selfstudy-ads-8-board-2027/`: same sections, same order, same facts, same photos; section ids in English (`#whats-inside`, `#sound-familiar`, `#stop-and-think`, `#who-its-for`, `#how-it-works`, `#our-promise`). Copy bound to `data.json` → `board27en` (free wording in `freeSignup.copy["board27en.*"]`), hero promise = `promise.englishShort`, next batch `data-next-batch="en"`. **The class itself is taught in Hinglish and the page says so** ("Taught in Hinglish" pill, price list and FAQ); don't remove that. The two pages link to each other (`.b-lang`), and the Hinglish page's `<body data-english-path="selfstudy-ads-9-board-2027-english/">` makes the "Outside India?" bar link here instead of the generic `abroad.englishPath` (any page can set this attribute). **When you change one of the two pages, change the other**: `tests/unit/board27.test.js` fails if their section/card/row/FAQ counts differ or if Hinglish words show up on the English page. site-nav.js is now `?v=1.3.2` on every page. Photo stickers (2026-11-27, user reference): the "who it's for" photo carries "Active recall" + "Board 2027" and the final photo "Memory" + "Focus" (`.b-tagged` wrapper + `.b-sticker.b-tag-l/.b-tag-r`, bright.css v1.0.9 on both pages). Words only: the user first asked for "100% retention"; we don't print claims like that (tested). How-it-works photo (2026-11-28): a mini "Zoom chat" card in the empty wall area (`.b-chat`: "LIVE on Zoom" + a student question ("Sir, how can I remember a list of 100 names?", user wording 2026-11-28) + "Doubt cleared, live" / "Doubt wahin clear"); it illustrates step 3 (ask doubts live), no names, no claims. bright.css is now v1.1.0 on both board27 pages.
- **Speed rules on every ad source (2026-11-22, mobile PageSpeed):** load `gtag.js` ONCE with both `gtag('config', 'G-YM45CDB7GK')` and `gtag('config', 'AW-18417193820')`; load the Google Fonts stylesheet non-blocking (`preload` + `media="print" onload="this.media='all'"` + `<noscript>`); `script.js` is `defer` (bright.js handles either order via `SLA_DATA` / the `sla:data` event). A test in `ad-pages.test.js` enforces this.
- `index-hi.html` and `index-board.html` are hand-maintained sources (noindex). Change shared sections in `index.html` **and** in them. Each page's FAQPage JSON-LD must match its visible FAQ.
- More will be added (e.g. an English Bright Mind page, an AI-training audience). Add an entry to `ad-pages.json` (new source page, if needed, in the repo root), run the build, commit.

`ads-N/index.html` files are **generated**. Never edit them. Edit the source page and run `npm run build:ads` (`scripts/build-ad-pages.js`; `-- --check` only reports stale pages). The generator:
- prefixes relative URLs with `../`;
- turns links to the landing page into same-page links (`index.html#faq` becomes `#faq`), so ad visitors stay on their page;
- removes the design-switch guard, since an ad path always shows its own design;
- sets `<html data-root="../">`. `script.js`'s `siteRoot()` reads it to fetch `data.json`/`quotes.json`;
- makes the page `noindex, follow` with a self canonical/og:url. Ad pages stay out of `sitemap.xml`.

`tests/unit/ad-pages.test.js` fails when a generated page is out of date with its source, has a broken local path, links back to the root landing page, or still has the redirect. So after any change to `index.html`/`index-classic.html`, run `npm run build:ads` before committing. Audience deep links work on ad pages too: `/hinglish-ads-2-students/#upsc`.

**Paid mode + new schedule (2026-12-09).** `freeSignup.enabled` is `false` again: every page shows ~~₹199~~ ₹99 (`registration.originalPrice` "199" was charged from seat 11 in the previous campaign, so the strike-through is a real price) and buttons go to the SuperProfile ₹99 checkout (`registration.link`). `freeSignup.copy` is untouched, so flipping the flag back restores free mode. The class now runs **Sunday, Monday and Wednesday, 7:00–8:00 PM IST (1 hour each, 3 hours total), LIVE on Zoom** (was every Saturday, 7–9 PM, 2 hours each). `countdown.weekly.day` is `0` (Sunday = batch start; registration closes then), `abroad.durationMinutes` 60, JSON-LD `byDay` is a Sunday/Monday/Wednesday array with `endTime` 20:00 and `courseWorkload` PT3H. Each page block has `dateRange` (full: "Ravivaar, Somvaar aur Budhvaar" / "रविवार, सोमवार और बुधवार" / "Sunday, Monday & Wednesday") plus `dateRangeShort` ("Ravi, Som & Budh" / "रवि, सोम और बुध" / "Sun, Mon & Wed"), used only in the one-line Bright Mind top bar, which ellipsises on phones. `workshop.dateRange` (classic + simple pages, thank-you) is the short English form.

**Paid lead form before checkout (2026-12-09, `data.json` → `paidLeadForm`).** Separate from free mode (`freeSignup`/`leadForm` untouched): only when `freeSignup.enabled` is false and `paidLeadForm.enabled` is true, `script.js` `initPaidLeadForm()` makes every Register button open the same popup (`lead-form.js` `open(href, { mode: 'paid', onCheckout })`, fields/class sets from `leadForm.sets`, paid wording from `paidLeadForm.copy` en/hinglish/hi with `{price}`). Submit opens a blank tab synchronously (popup blockers allow it), saves the row to the same Sheet (`paidLeadForm.endpoint` or `leadForm.endpoint`) with `page` = "/path/ [paid99-form ₹99]" (+ `mode`/`price` JSON fields the current Apps Script ignores, so no redeploy), then points the tab at `registration.link` once saved or after `timeoutMs` (4 s). The success panel always shows a "Pay ₹99 now →" link (target _blank) in case the tab was blocked. `trackCheckoutStart()` (sla_checkout_at + GA4 begin_checkout + Meta RegisterClick) now runs on submit instead of on the click; the form sends GA4 `generate_lead` (not `sign_up`). No Meta Lead here: Lead stays on the thank-you page after the checkout. `?leadform=1` previews, `?leadform=0` = old direct-to-checkout buttons. script.js `?v=1.1.8`, `LEAD_FORM_VERSION` 1.3.0. Tests: `tests/unit/lead-form.test.js` (paid mode block), `tests/unit/fb-lead.test.js`.

## Positioning & content niche

All copy on this site is written to one niche — **helping students get better grades by teaching practical, science-informed strategies for memory, focus, study skills, and growth mindset.** `niche.md` is the full reference (audience profile, pain vocabulary, pillar topic banks, message hierarchy, off-niche list); the working rules are below. When editing headlines, section copy, FAQ answers, testimonials, or `data.json` text, keep it inside this frame:

- **Target reader** is a *student* (teens through graduation; board/JEE/NEET/UPSC/CA aspirants), secondarily their parents. Working professionals and lifelong learners are a footnote, not the lead — the "Who This Event Is For" list is deliberately ordered students-first.
- **The pain** is *studying hard but marks not moving*: forgetting by exam day, long hours with average results, focus breaking in minutes, re-reading/highlighting as the only method, no revision system, and the self-image of being "just an average student." The `#challenges` section is written against exactly these six.
- **The promised outcome** is *better grades through smarter method, not more hours*. Lead with the grade/score result; skills (recall, focus, calm) are the mechanism, not the headline.
- **Three content pillars** structure the whole page, and each maps to one workshop day. Keep this mapping consistent everywhere it appears (`#pillars` cards, the three `.day-card`s in `#curriculum`, the hero's `.hero-features`, the hero orbit badges, and the "What will I learn in 3 days" FAQ answer) — changing one means changing all of them:
  1. **Memory & Brain** (Day 1) — Hook System (peg method), Linking System, observation challenge, imagination/association/location mnemonics + memory palace, neurobics, how the brain learns
  2. **Study & Focus** (Day 2) — active recall, spaced practice, revision scheduling, concentration, Feynman Technique, mind-map notes, skimming & scanning (reading for understanding, never a standalone speed-reading claim)
  3. **Mindset & Learning** (Day 3) — growth mindset, self-talk, meditation, learner identity/exam confidence, building your own study routine

**Two content rules that are easy to violate:**

- **No pseudo-scientific claims.** "Photographic memory" was deliberately removed from the hero orbit badges (replaced with "Growth Mindset") because it undercuts the science-informed positioning. Don't reintroduce it or similar — memory palaces, mnemonics, spaced repetition, neuroplasticity are defensible; eidetic memory, "10% of your brain", learning-style-as-fixed-neurology are not. Name real techniques, and explain the *mechanism* — that's what the `#science` ("Why These Techniques Work") section exists for.
- **No invented outcome numbers.** The `.testimonial-result` badges in `#testimonials` summarise what each quote already claims — they must never carry a fabricated score ("+23%", "went from 60% to 85%"). There's an HTML comment above that grid saying testimonials must be replaced with real verified results before paid traffic; honour it. The "Will this actually improve my grades?" FAQ answer intentionally refuses to promise a number — don't "improve" it by adding one.

## Commands

```bash
npm test          # run full test suite once (vitest --run)
npm run test:watch  # watch mode
npx vitest run tests/unit/faq.test.js          # run a single file
npx vitest run tests/unit/faq.test.js -t "keyboard"  # run a single test by name
```

There is no build, lint, or dev-server script — open `index.html` directly or serve the folder statically to preview. **The mind-map app is the exception: it uses native ES modules, so it must be served over http** (`python -m http.server 8000` → `http://localhost:8000/mindmap/`); opening `mindmap/editor.html` from `file://` fails at the first import.

## Architecture

### Single-file JS with a `window.SLA` test surface

All behavior lives in `script.js` (one file, ~900 lines, IIFE-style top-level functions, no modules/imports). At the bottom, the internal functions that need testing are re-exported onto `window.SLA` (e.g. `SLA.loadData`, `SLA.injectContent`, `SLA.calculateTimeRemaining`, `SLA.getStickyVisibility`, `SLA.toggleFAQ`). Tests load `script.js` by reading the file and executing it with `new Function(scriptContent)` inside jsdom (see `tests/unit/data-loading.test.js`) — **jsdom does not execute injected `<script>` tags**, so this eval approach is the only way tests observe script.js behavior. When adding a new testable function, expose it on `window.SLA` the same way.

`document.addEventListener('DOMContentLoaded', ...)` at the bottom is the single entry point: it fetches `data.json`, then branches on `document.body.getAttribute('data-page') === 'thank-you'` to run either the thank-you page initializers (`playConfetti`, `initThankYouPage`) or the landing page initializers (`initCountdown`, `initFAQ`, `initStickyCTA`, `initScrollAnimations`, `initCoachImageFallback`, `initQuotesSlider`). Both branches call `initAnalytics`.

### Data-driven content via `data-bind` attributes

`data.json` is fetched at runtime and injected into the DOM through declarative attributes rather than templating:
- `data-bind="path.to.value"` → sets `textContent` (dot path resolved by `getNestedValue`)
- `data-bind-href="path.to.value"` → sets `href`
- `data-bind-html="path.to.value"` → sets `innerHTML` (used for FAQ answers in `data.json`'s `faq` section, which need `<strong>`)
- `data-dynamic-only` → hidden entirely if `data.json` fails to load

Strings bound either way may contain `{{path.to.value}}` placeholders, filled by `fillTemplate()` from the same `data.json` (e.g. `faq.price.answer` uses `{{registration.price}}`), so a price/date is defined once and reused in prose. Values substituted into `data-bind-html` are HTML-escaped; the template itself is not.

The static text/markup already in the HTML is the fallback shown when the fetch fails, so `index.html` and `thank-you.html` must always contain sane default copy, not placeholders. See `.kiro/specs/sla-webinar-landing-page/design.md` for the full schema and validation rules for `data.json`.

A disabled Google Sheets override path (`applySheetContent`, currently commented out in `script.js` around the `GOOGLE_SHEET_API_URL` block, plus `google-apps-script.js` on the Apps Script side) exists for optionally layering live-editable content on top of `data.json` — it was turned off for page-load speed, so don't assume it runs.

### Content-protection layer

`script.js` installs `contextmenu`/`keydown` listeners at load time (before any DOMContentLoaded logic) that block right-click, F12, Ctrl+Shift+I/J, Ctrl+U, Ctrl+S, Ctrl+C and show a popup via `showProtectionAlert()`. This is intentional (image/content protection for a paid funnel), not a bug — don't remove it as dead code.

### Testing strategy: unit + property-based, both via vitest/jsdom

- `tests/unit/*.test.js` — example-based tests (DOM structure, error handling, specific scenarios).
- `tests/properties/*.property.test.js` — [fast-check](https://github.com/dubzzz/fast-check) property tests (≥100 iterations) for pure logic functions, each tagged with a `Property N` comment matching the numbered properties in `.kiro/specs/sla-webinar-landing-page/design.md` (e.g. Property 1: sticky CTA visibility = `scrollY > 700`; Property 2: countdown component sum; Property 4: discount % = `Math.round((1 - current/original) * 100)`; Property 6: FAQ single-open invariant).
- `tests/setup.js` provides `loadHTML`, `setupDOM`, `loadScript`, `createMockData` helpers and resets `document.documentElement.innerHTML` + `localStorage` before each test.
- When changing a property's underlying formula in `script.js`, check whether the corresponding property text in `design.md` and the property test's generator/assertion need updating too.
- **`tests/unit/structure.test.js` has 3 known-stale failures** (pre-existing, unrelated to any current work): it asserts exactly 2 `.day-card`s when the curriculum has 3, expects every `img.coach-img` to carry the hero's alt text when the coach-section image has its own, and looks for `.next-step-card` on `thank-you.html` where no such class exists. `npm test` is therefore expected to report 2–3 failures on a clean tree (a fast-check date-formatting property test in `tests/properties/formatting.property.test.js` is also intermittently flaky) against ~143 passing — treat that as the baseline, and don't assume your change caused it.

### Analytics: two separate systems, don't conflate them

**Meta Lead event (2026-11-27):** when `data.json` → `analytics.fbPixel` holds a Pixel ID, `initAnalytics` loads the pixel (PageView) and, on the thank-you page, `trackFBLead()` sends `fbq('track','Lead', {value 0 in free mode, INR})` once per tab (`sessionStorage` `sla_fb_lead_fired`). Empty ID = nothing loads. Tests: `tests/unit/fb-lead.test.js`. Needed so Meta ads can optimise for real sign-ups (plan: `Documents\Super_Learner_Academy\Board_2027_Campaign\Google_and_Meta_Ads_Plan.md`).

- **Data-driven** (`initAnalytics` in `script.js`): conditionally injects GTM/FB Pixel only when `data.json`'s `analytics.gtmId`/`analytics.fbPixel` are non-empty. Covered by `tests/unit/analytics.test.js`.
- **Hardcoded Google Ads tag** (`AW-738572260`): a static `gtag.js` snippet in the `<head>` of both `index.html` and `thank-you.html` (not sourced from `data.json`). `trackPurchaseConversion()` in `script.js`, called from `initThankYouPage`, fires the `AW-738572260/aFfQCPv8iOocEOTvluAC` "Purchase" conversion event with a static `value: 455` (matching `registration.price`) and empty `transaction_id` (SuperProfile gives no real transaction id to attach). It's guarded by a `sessionStorage` flag (`sla_conversion_fired`) so a refresh/reload of the thank-you page doesn't double-fire the conversion — only the first load per browser tab session fires it.

### Countdown persistence

Countdown end date is echoed into `localStorage` (`sla_countdown_endDate`) so refreshing the page doesn't reset the timer, but `data.json`'s `countdown.endDate` always takes precedence over a stale localStorage value (Property 3 in design.md).

**Next batch date (2026-11-27, user request after the competitor review: a concrete date beats "Har Shanivaar").** `initNextBatch(data)` (runs right after `initCountdown`) fills every `[data-next-batch]` element ("hi" = "Shanivaar, 28 Nov · 7:00 PM IST", "en" = "Saturday, …") from `countdown.weekly` via `getNextWeeklyOccurrence` (so it flips to next week at Saturday 7 PM, exactly like the countdown), then un-hides its `[data-next-batch-wrap]`. The wrappers are `hidden` in static HTML, so no stale date shows without JS. Used on `index-board27.html` (hero `.b-next` + countdown `.b-next-sm`, styles in bright.css v1.0.8); to add it to another page, copy that markup. Tests: `tests/unit/board27.test.js` "next batch date". script.js is now `?v=1.1.3` on every page.

**"Workshop mein kya-kya hai" tiles (2026-11-27, user asked to show practical assignments, meditation and the survey like a competitor's simple tile list).** `index-board27.html` `#kya-milega`, right after the hero: 6 `.b-glance-card` tiles (3 din LIVE class · Practical assignments · Breathing aur meditation · Learner-type survey (links to the quiz) · Maths 4-step routine · Certificate + WhatsApp group), styles at the end of bright.css. **Facts only**: no student counts, %, marks or price (the competitor's "50000+ students" tile is exactly what we don't copy); `tests/unit/board27.test.js` checks it. The price card checklist got the same three items. Copy them to another page by copying the section.

### Hero decorative graphics: mandala halo + orbiting badges

`.hero-visual` (in `index.html`'s hero section) layers, back to front: `.hero-visual::before` (blurred radial-gradient glow), `.hero-mandala` (a background-image ring, `Images/mandala.svg`), `.hero-orbit` (four `.orbit-anchor` divs at N/E/S/W, each wrapping one `.hero-badge` pill), then `.hero-coach-img` on top. All of this is purely decorative (`aria-hidden="true"`) around the transparent-background host photo — no new image assets were needed for it.

- **`Images/mandala.svg` is generated, not hand-authored.** `scripts/generate_mandala.py` builds it from trig (concentric rings + rotated petal shapes) using the site's color tokens. Re-run that script (`py -3 scripts/generate_mandala.py`) rather than hand-editing the SVG.
- **Mandala and orbit rotation are kept in sync by matching timing, not by sharing one keyframe.** `.hero-mandala` animates `mandala-spin` (which bakes in its own centering `translate(-50%, -50%)`), `.hero-orbit` animates the separate `orbit-spin` (no translate to preserve, just `rotate(360deg)`) — both 90s linear infinite, so they stay phase-locked. Each `.hero-badge` runs `counter-mandala-spin` (same duration, opposite direction) so the pill/text stays upright while its anchor point is carried around the circle by the parent's rotation.
- **`.hero-orbit`'s z-index is deliberately below `.hero-coach-img`'s.** Because the host photo's background is transparent, an orbiting badge shows through wherever the photo is transparent and disappears behind opaque (body) pixels instead of drawing text over the face/book. This is intentional layering — don't "fix" it by raising the orbit's z-index above the photo.
- **Don't use `transform: scale()` to shrink the whole orbit/badge group on mobile.** It was tried for the ≤576px breakpoint and rejected: scaling an absolutely-positioned group pulls its edge-anchored children *inward* toward the scale origin, dragging badges that were safely outside the photo onto it. Instead the ≤576px media query shrinks each badge's own font-size/padding/icon-size and gives `.orbit-n/e/s/w` a tighter radius directly.
- **Positions (mandala center/radius, orbit radius, the earlier host-photo recentering) were derived by scanning the photo's alpha channel with Pillow**, not eyeballed — see `scripts/recenter_host_photo.py` for the pattern (bounding-box scan → compute the subject's true center vs. canvas center → shift/report the offset). If the host photo is ever replaced, its silhouette will differ, so these percentages may need recalculating the same way rather than copied as-is.

### Performance: no build step means no automatic image optimization

Ad traffic lands on `index.html` and needs to render fast, but there's no build-time image pipeline — whatever gets dropped into `Images/` is what ships. This repo has a history of multi-megabyte, full-resolution photos (e.g. 1080×1080 PNGs with an alpha-channel cutout background) displayed at a few hundred px (the hero coach photo, the "Meet Your Coach" section image). When adding or replacing a photo, manually resize to ~2x its rendered CSS size and export as WebP (Pillow works fine: `im.resize(...).save(path, 'WEBP', quality=80)`) — WebP preserves transparency and cuts these photos by ~95% with no visible quality loss at that setting. Always set `width`/`height` attributes (avoids layout shift) and `loading="lazy"` for anything below the fold; the hero image additionally uses `fetchpriority="high"` since it's the LCP element.

Font Awesome's stylesheet (cdnjs `all.min.css`) is loaded in `index.html`'s `<head>` via `rel="preload"` + an `onload` swap (with a `<noscript>` fallback), not a normal blocking `<link rel="stylesheet">` — this lets the hero paint without waiting on the CDN request. The hero's orbiting badges (see above) do use FA icons above the fold now, but the deferred load still works fine for them in practice (icons pop in a beat after paint, screenshot-verified) — don't "fix" this into a blocking `<link>` on that assumption alone. `thank-you.html` intentionally keeps Font Awesome render-blocking because its success checkmark (`fas fa-check`) is the first thing visible there; don't "fix" that inconsistency without checking whether the icon in question is above the fold on that page.

The Google Fonts `<link>` in `<head>` is the only loader for the page fonts (Tomorrow/Lato on `index.html` + `thank-you.html` since the Nov 2026 brand refresh; Montserrat/Inter on the other pages) — don't reintroduce a second `@import url(...)` for the same fonts inside `style.css` (one existed and was removed as a redundant render-blocking request).

## Quiz app (`quiz.html`)

A second, self-contained app in the same repo: 20 free self-assessments and 11 brain-training
tools, aimed at the same student audience as the landing page and used as a free lead magnet.
It was ported from a separate React/Vite project (`quiz-assessment-app`, since removed) into the
same no-build, vanilla-JS shape as the rest of the site. **There is no React, no bundler and no
npm dependency in it** - recharts, MUI, canvas-confetti, html-to-image, jspdf, pdfjs and epubjs
were all either hand-rolled or moved to on-demand CDN loads.

### Files

- `quiz.html` - the single shell page (`data-page="quiz"`). Like `index.html`, the static markup
  inside it is the real no-JS fallback, not a placeholder.
- `quiz.js` - hash router, quiz engine, scorers, result widgets, `window.SLAQuiz` test surface.
- `quiz-tools.js` - the 11 interactive tools. Loaded lazily, only on the first `#/tools/<id>` route.
- `quiz.css` - the ported `App.css` plus a block of additions for the components that replaced a
  React dependency. It re-declares the same `:root` tokens as `style.css`; keep the two in sync.
- `QuizQuestions/` - `index.json` (home-page catalogue) plus one file per quiz, and
  `reading-texts.json` for the Speed Reading practice passages.
- `media/` - `audio/` (6 MP3s) and `peg-system/` (30 WebP peg images).

### Routing and state

Hash router: `#/`, `#/username/<id>`, `#/quiz/<id>`, `#/results/<id>`, `#/tools/<id>`, `#/about`.
Hash-based deliberately - it needs no GitHub Pages 404 redirect hack and no server rewrite.
React Router's `location.state` became `sessionStorage` under the key `sla_quiz_state`
(`{ userName, quizId, answers }`), so a mid-quiz refresh resumes at the first unanswered question.

`route()` returns a promise that resolves once the view is rendered, and `SLAQuiz.navigate(hash)`
wraps it - that is what the render tests await instead of guessing at timers.

### The quiz engine is data-driven - don't add per-quiz code

The 20 quizzes are **not** 20 code paths. Each `QuizQuestions/<id>.json` declares a `scorer` and a
`widget`, and `quiz.js` dispatches on those. To add or change a quiz, edit its JSON; only add code
if a genuinely new scoring shape is needed.

- **Scorers**: `likert-total`, `likert-domains`, `score-domains`, `scores-array-domains`,
  `answer-key-categories`, `tally-option`, `tally-word-list`, `tally-vark`, `binary-index`,
  `study-plan`.
- **Widgets**: `ring`, `ring-domains`, `pie`, `pie-band`, `score-domains`, `dominant-domain`,
  `profile`, `plan`.
- **`dominant-domain` reads a domain result the other way round.** `ring-domains`/`score-domains`
  lead with the *overall* band and show the domains as supporting bars; `dominant-domain`
  (the `tiredness` exhaustion check) leads with the **highest** domain, because that is what
  selects the action plan the student reads. The pick is `dominantDomains()` — a pure function
  tuned per quiz by `coDominantWithin` (points within the top score that still count as
  co-dominant — "you can have more than one type at once"), `dominantFloor` (below this nothing
  is worth acting on, so no plan is shown) and `maxDominant` (cap on plans surfaced). The plan
  copy lives in the JSON's `plans` map, keyed by domain name.
- **A 0-based Likert has to be option-scored, not `sharedOptions`.** `sharedOptions` hardcodes
  `index + 1`, so its lowest answer is worth 1 — on a "0 = not at all" instrument that puts an
  untroubled student at 25% instead of 0%. `tiredness` therefore repeats its four scored options
  per question; don't "tidy" it into `sharedOptions`.
- **Answers are always stored as the selected option's INDEX.** Every scorer works from
  `(question, index)`. The React version stored option *text* and matched it back to a label later;
  don't reintroduce that.
- `bands` are evaluated top-down, first match wins: `min` (pct >= min), `max` (pct <= max), `iqMin`
  (matched against the estimated IQ, not the percentage), or a bare band as a catch-all.
- Shared-Likert quizzes score `index + 1`, flipped to `(scale + 1) - score` when the question has
  `reverse: true`. Option-scored quizzes carry their own `score` per option.
- Spirit Animal and Mood Check options carry a **`key`** (`"Bear"`, `"Calm"`) separately from their
  display text; that key is what indexes the quiz's `profiles` table. Tallying the visible text
  instead silently produces no profile.
- **`learner-type` ("What Type of Learner Are You?", 2026-11-27)** is first in "Start Here" and is the board 2027
  page's survey (deep link `quiz.html#/username/learner-type`). It is `tally-option` + `profile` like Mood Check:
  10 questions about real study behaviour, each with one option per habit type (`Re-Reader`, `Last-Minute Crammer`,
  `Solution Watcher`, `Deep-Thinking Drifter`, `Self-Tester`; option order varies per question). These are study-HABIT
  types, not learning styles (no visual/auditory claims). `renderProfile()` gained three optional, generic fields for
  it: `profile.steps` (numbered "first fix" list under `quiz.stepsTitle`), `quiz.disclaimer` (the "This is your study
  habit today, not how your brain is wired. Habits can change..." line) and `quiz.cta` (`title`/`text`/`button`/`href`,
  a link box after the chart; here to `selfstudy-ads-8-board-2027/`). Hindi sidecar: `QuizQuestions/hi/learner-type.json`.
  `quiz.js`/`quiz.css` are loaded as `?v=1.2.1`.

### Deliberate choices worth not "fixing"

- **EQ and IQ show domain bars, not a pie.** Their per-area scores are independent percentages, so
  a pie's slices summed to ~270%. The React version really did feed these to a pie chart; that was
  a bug, and the bars are the fix. Don't convert them back.
- **Spirit Animal renders an emoji on a brand gradient, not a photo.** The React profiles hotlinked
  six Unsplash URLs, two of which (Eagle, Wolf) were already dead 404s masked by an `onError`
  handler. The `image` field is stripped from the generated JSON. If real photos are ever wanted,
  add all six to `media/` - don't reintroduce hotlinks.
- **The content-protection layer exempts text fields.** `quiz.js` installs the same
  right-click/F12/Ctrl-U/Ctrl-C blocking as `script.js`, but `isTextField()` lets `<input>`,
  `<textarea>` and contenteditable through - this app has name inputs and a journaling tool, and
  blocking copy/paste there breaks real typing.
- **`appEl()` / `dialogEl()` resolve the shell elements at use time** rather than caching them, so
  the module never holds a reference to a detached node.
- **Charts are hand-rolled SVG.** The donut is built from `stroke-dasharray` arcs on concentric
  circles, which has no path-arc edge cases at 0% or 100%.
- **"Download as Image" is SVG `foreignObject` -> canvas -> PNG** (`downloadResultCard`). This is
  the same technique `html-to-image` used, with styles inlined because the rasterised SVG cannot
  reach `quiz.css`. It is browser-sensitive; verify in a real browser after touching it.

### Tools (`quiz-tools.js`)

`window.SLATools.mount(id, host, ctx)` renders one tool and **returns a cleanup function**. The
router calls that cleanup on every navigation, so a tool that starts a `requestAnimationFrame`
loop, `setInterval` or audio playback **must** stop it there - `tests/unit/quiz-tools.test.js`
asserts exactly that, including `vi.getTimerCount() === 0` after teardown.

Three libraries have no native equivalent and are loaded from cdnjs **on demand, inside the one
tool that needs them**: pdf.js and epub.js (Speed Reading file upload) and jsPDF (the three
Reflects worksheets). Nothing else on the page pays for them.

The canvas tools (Ball Focus, Eye Exercise) guard `getContext('2d')` and degrade to a message if
it returns null.

### Media

`media/audio/` was re-encoded with ffmpeg from the React project's originals: 82 MB -> 30 MB.
Speech tracks are 64 kbps mono; the two music/tone tracks (`mandala-inspiration`,
`852hz-reset-the-mind`) are 96 kbps stereo, because mono at 64k audibly hurt them.
`media/peg-system/` is 30 WebP files converted from 500x500 PNGs with Pillow at quality 82:
9.0 MB -> 0.9 MB. If these assets are ever replaced, re-apply the same treatment - there is no
build step to do it for you.

### Generated JSON

`QuizQuestions/*.json` was generated once from the React project's `src/data/questions.js` plus the
scoring rules that were embedded in each `*Results.jsx`. That generator depended on the React
source and is **not** reproducible now that `quiz-assessment-app` is gone - the JSON files are the
source of truth from here on. Edit them directly.

### Hindi / English: English is the source of truth for SCORING, Hindi only for display

Every quiz runs in either language. The picker is on the name gate (`usernameView`), which is what
the feature was asked for, and the home/about views carry the same switch so the app is never half
translated. The choice lives in `sessionStorage` (`sla_quiz_state.lang`) **and** `localStorage`
(`sla_quiz_lang`), so it survives a refresh and is remembered as the default next visit.

- **Translations are sidecar files**: `QuizQuestions/hi/<id>.json` (plus `hi/index.json` for the
  catalogue). They mirror the English file's shape and carry **display strings only**. `loadQuiz()`
  always fetches the English file first, then layers the sidecar over it with `mergeTranslation()`.
  A missing or broken sidecar silently falls back to English - it is never fatal.
- **`mergeTranslation()` is a structural overlay**: arrays merge by INDEX, objects by KEY, anything
  the sidecar omits stays English. So **option order and array lengths must never diverge** between
  a file and its sidecar - a reordered option would silently attach the right score to the wrong
  Hindi line. `scripts/check_translations.py` is the guard; run `py -3 scripts/check_translations.py`
  after editing any `QuizQuestions/*.json`.
- **Three scorers match on option TEXT** - `tally-vark` (English keywords), `tally-word-list`
  (Social Type's `wordLists`) and `tally-option`'s `opt.key || text` fallback. `mergeTranslation()`
  therefore stashes the original English string as `textEn`, and those scorers read it through
  `scoreText(opt)`, never the translated `text`. Don't "simplify" that back to `opt.text`.
- **Map KEYS are identifiers, not copy**: `domains`, `plans`, `profiles`, `strategies`,
  `wordLists` and `categories` keep their English keys in a sidecar. The Hindi name goes in the
  entry's `label` (domains/profiles) or in a `categoryLabels` map (VARK, Social Type), which
  `tallyVARK`/`tallyWordLists` use for the chart legend only. Translating `categories` in place
  would break the counter, because it is also the counter's key list.
- **`poles` IS translated in place** (Brain Dominance, Motivation) - `poleBand()` matches
  `band.poleAbove` against the pole's INDEX, so the two names are display-only.
- **Keys a sidecar may ADD** that the English file doesn't have: `ringCaption` (Hindi has no
  `'Your '` prefix for `renderRing` to strip), `label`, `categoryLabels`, `closingTitle`, and
  `advice` (see below). Everything else must already exist in the English file.
- **UI chrome** (buttons, headings, greetings, "Question 3 of 15") is not in the JSON - it lives in
  the `STRINGS` table in `quiz.js` and is read through `tr('key', vars)`. The lookup is named `tr`,
  not `t`, because several callbacks in that file already bind `t` as a loop variable. The
  confirmation dialog is static markup in `quiz.html` and is translated in place via `data-i18n`
  attributes.
- **`generateStudyPlan()`'s advice copy moved out of the function body** into the `PLAN_ADVICE`
  table, and is read through `adviceFor(quiz, group, tag)`. A quiz's own `advice` key overrides it,
  which is how `hi/study-strategy.json` translates those lines. English behaviour is unchanged -
  `study-strategy.json` has no `advice` key, so the defaults apply.
- **The Devanagari webfont is loaded on demand.** Montserrat/Inter carry no Devanagari, so
  `ensureHindiFont()` injects Baloo 2 (the brand Hindi font, same as the Hindi ads) the first time Hindi is picked, and
  `:root[data-lang="hi"]` in `quiz.css` switches to it. English visitors never pay for the request.
- **Content that must NOT be translated**: the IQ items that test English vocabulary
  (`EPHEMERAL`, `UBIQUITOUS`), the English letter/month sequences (`AZ, BY, CX`, `J, F, M, A`) and
  the `APPLE = 50` letter-sum puzzle keep their English terms - translating them changes what the
  question actually tests. Social Type's question text is just `1/20`..`20/20`, so it has no
  translation at all; only its adjectives do.
- **Tests**: `tests/unit/quiz-i18n.test.js` asserts that the same answers produce identical numbers
  in both languages for all 20 quizzes, that `textEn` survives the merge, that a missing sidecar
  falls back to English, and that no sidecar restates a scoring key.
- **The 11 tools in `quiz-tools.js` are still English only.** That was out of scope here; if they
  are ever translated they need their own approach, since their copy is inline in the JS.

## Mind map app (`mindmap/`)

A third self-contained app — **OpenMind**, a free mind-map editor — in the same no-build shape as
the rest of the site, aimed at the same student audience (map a chapter, collapse what you can
already recall, export a one-page revision sheet). Two pages: `mindmap/index.html` (landing,
recent maps, templates) and `mindmap/editor.html` (the editor). **No backend, no account, no AI,
no Pyodide** — everything runs in the browser and maps are stored on the device.
`mindmap/docs/README.md` is the full developer reference; the essentials are below.

### It uses native ES modules — unlike script.js and quiz.js

This is the one part of the repo that is **not** a single IIFE file. `mindmap/src/` is ~35 small
ES modules loaded with `<script type="module">`. Consequences:

- **`file://` will not work** — modules need http. Serve the folder
  (`python -m http.server 8000` → `http://localhost:8000/mindmap/`) to preview.
- **Tests import the modules directly** (`import { MindMap } from '../../mindmap/src/core/MindMap.js'`)
  instead of the `new Function(scriptContent)` trick `tests/setup.js` needs for `script.js`. There
  is no `window.SLA`-style test surface here and none is needed.
- Tests live in `tests/unit/mindmap-*.test.js` and `tests/properties/mindmap.property.test.js`
  (~80 tests, all passing). The property tests are numbered **M1–M8** and that numbering is
  mirrored in `mindmap/docs/README.md` — change one, change the other. They are unrelated to the
  numbered properties in `.kiro/specs/.../design.md`, which are the landing page's.

### One-directional render pipeline — nothing renders itself

```
model change -> Editor.commit() -> LayoutEngine.calculate() -> SVGCanvas.render() + panels render
```

`Editor.run(command)` in `mindmap/src/app.js` is the single entry point for every action; the
toolbar, menu bar, context menu, mobile bar and keyboard all call it. **Adding a button means
adding one element with `data-command="…"` to `editor.html`** — `ui/Toolbar.js` binds them by
delegation, so no JS change is needed. The static markup in both HTML files is the real no-JS
fallback, as everywhere else on this site.

### Things that look wrong but are deliberate

- **The content-protection layer is NOT installed here.** `script.js` and `quiz.js` block
  right-click / F12 / Ctrl+C; doing that in an editor would break its own copy, paste, context
  menu and typing. Don't "restore consistency" by adding it.
- **`topic.position` is a manual *nudge*, not a coordinate.** The auto layout always runs and the
  offset is added afterwards to the topic *and its whole subtree*, so a dragged branch keeps its
  shape and stays joined to its parent. Treating it as an absolute position detaches branches.
- **`topic.style` is sparse on purpose.** A missing key means "inherit from the theme", which is
  why switching theme never discards a deliberate choice. Don't fill it with resolved defaults.
  `style.width` works the same way: absent means "size the box to its text", and it is what the
  width grip on the focused node's right edge (and the Format panel's Width field) writes.
- **The inline editor measures itself from its own textarea value**, via `textBox()` in
  `layout/metrics.js` — the same function the layout sizes nodes with, plus a few px of slack so
  the browser doesn't wrap one character earlier than our measurement did. Sizing it from the
  last laid-out node instead is the bug where typing `you` into a fresh topic showed `yo / u`.
- **The focused topic carries two handles** drawn by `SVGCanvas`: a “+” that runs `add-child`
  and a width grip. `DragDrop` skips both, the way it skips the collapse toggle, and exports
  render with `primaryId: null` so neither reaches a PNG or SVG.
- **All five layouts come from one tidy-tree function** (`layout/TreeLayout.js`) with the axis as a
  parameter. A parent's band is the *sum* of its children's bands — that is what guarantees
  non-overlap (property M1). Don't special-case a layout; parameterise it.
- **Text is measured with an offscreen canvas 2d context** (`util/measure.js`), not by measuring
  live SVG `<text>`, which would cost a reflow per node. jsdom has no canvas, so tests silently
  use the character-width estimate — that's why one "Not implemented: getContext" line appears in
  test output. It is not a failure.
- **Markdown export escapes `*_~[]` etc. and the importer un-escapes them.** A topic literally
  called `*star*` used to come back as `star`; property M5 exists because of that bug. Don't
  simplify either side without the other.
- **Panes carry two classes in lockstep** — `is-X-hidden` (read by the desktop grid) and
  `is-X-open` (read by the overlay breakpoints) — so one toggle means the same thing at every
  width. See `Editor.togglePane()`.
- **Numbering is display-only.** `topic.numbering` on a parent numbers its subtree; the prefix is
  computed by `MindMap.numberPrefix()` and joined to the text only in `displayText()`
  (`layout/metrics.js`). Writing it into `topic.text` would break the Markdown round trip (M5),
  search and the outline.
- **Focus (F3) and drill-down (F4) are view state, not model state.** Focus passes `dimmedIds` to
  the renderer; drill-down passes `rootId` to `calculate()` so the layout walks from a different
  topic. Only "show level N" (`Alt+1…9`) touches the model, because `collapsed` is saved with the
  map. An export taken while drilled deliberately exports that branch.
- **`MindMap.fromState()` is the trust boundary.** It re-links orphans to the root, rebuilds every
  `children` array from `parentId` and breaks cycles, so a corrupt or hand-edited `.openmind` file
  opens instead of hanging. Import paths must go through it, never assign `topics` directly.

### Format, storage and PWA

`.openmind` is one versioned JSON object (`formatVersion` / `meta` / `view` / `map` / `assets`);
`migrate()` in `core/Document.js` is the only place a version bump is handled, and a newer *major*
version is refused rather than half-read. Storage is IndexedDB (`openmind` db: `maps`,
`templates`, `prefs`) with a **localStorage fallback** for private windows; autosave debounces
700 ms and flushes on `pagehide`.

`sw.js` is registered with scope `./` so it can never intercept the rest of the site.
**There is no build step to hash filenames, so bump `CACHE_VERSION` in `sw.js` whenever a shell
file changes**, or returning visitors keep the old copy. `mindmap/icons/*.png` are generated with
Pillow (same habit as `scripts/generate_mandala.py`), not hand-drawn.

### Templates are data

`mindmap/templates/*.json` plus `index.json`. Adding a template = adding a file and an index row;
no application code changes. Each is `{ id, name, description, icon, view, root }` where `root` is
the nested `{ text, children }` outline that `import/JSON.js` already reads.

### On-demand CDN

jsPDF is fetched from cdnjs **inside `export/PDF.js` only**, the same pattern the quiz tools use
for pdf.js/epub.js — nothing else on the page pays for it. PNG/PDF export of a map containing a
*remote* `http` image will fail (canvas tainting); uploaded images are data URIs and are fine.

## Shared site chrome (`site-nav.css` / `site-nav.js`) and `about.html`

Added for Google's Search Quality Rater / E-E-A-T signals: a reader (or a human rater)
must be able to tell who runs the site and how to contact them from any page.

- **`site-nav.css` + `site-nav.js`** are deliberately standalone — they must not depend on
  `style.css` or `quiz.css`, because those two never load on the same page. `site-nav.js` only
  wires up open/close (plus Escape, backdrop click and a tab loop); the panel markup is **static
  HTML duplicated in each page**, so the About/Contact/Tools links exist with JS disabled.
- Present on `index.html`, `about.html`, `quiz.html`, `thank-you.html`, `resources.html`,
  `generatenotes/index.html` and `mindmap/index.html`. The copies in `generatenotes/` and
  `mindmap/` use `../` hrefs — if you edit the nav or footer, edit **all seven**.
  (`mindmap/editor.html` deliberately has no site nav: it is a full-screen app whose own top bar
  links back to `mindmap/index.html`.)
- Nav z-indexes are 9993–9995 on purpose: **below** `index.html`'s `.top-bar` (9999), the quiz's
  `.quiz-dialog` (9999) and `#protection-popup`, and **above** the landing page's `.sticky-cta`
  (9990). `.top-bar ~ .site-nav .site-nav-toggle` drops the button to `top: 58px` on pages that
  have the urgency banner, so don't move the nav out of its sibling position after `.top-bar`.
- **The menu is hidden while a quiz question is on screen.** `quiz.js`'s router writes
  `data-view="<view>"` onto `<html>` on every navigation, and `quiz.css` has
  `:root[data-view="quiz"] .site-nav { display: none }` — the fixed toggle sits exactly where the
  question card's progress badge ("3/15") is. `site-nav.js` exposes `window.SLASiteNav`
  (`isOpen`/`close`) purely so the router can close an open panel instead of leaving body scroll
  locked behind a button that just became invisible.
- **`about.html`** is the E-E-A-T page: who runs the site, the founder's background, an explicit
  "what we will not claim" list (it restates the no-pseudo-science / no-invented-numbers rules
  above), what the free tools do with your data, refund terms, and contact. It carries an
  `AboutPage` + `Organization` JSON-LD block; `index.html` carries a matching `Organization` one.
  **If the prose and the JSON-LD ever disagree, that's the bug** — keep them in sync.
- Contact details live in `data.json` under `contact` (`email`, `emailHref`, `instagram`,
  `instagramHandle`) and are bound into the footer on the two pages that load `script.js`. The
  static text in the HTML is the real fallback everywhere else, so it must stay correct.
- The notes generator (`generatenotes/index.html`) still carries `<meta name="robots" content="noindex">`
  from before it was linked in the nav. Deliberately left alone — flip it only if you actually want
  that tool indexed.

## Content notes

- `quotes.json` feeds a rotating quote slider (`showQuote`/`nextQuote` in `script.js`); it's independent of `data.json`.
- `Super_Learner_Academy_Ebook.pdf` and `Favicon SLA/`, `Images/` are static assets referenced directly by the HTML — no asset pipeline.
- `scripts/` holds one-off Python/Pillow maintenance scripts (`generate_mandala.py`, `recenter_host_photo.py`) for regenerating/fixing image assets in `Images/`. These aren't part of a build (there is none) and aren't run automatically — re-run them by hand only when the relevant source asset changes.
- `scripts/generate_exhaustion_guide.py` (reportlab, bundled Lato from `generatenotes/fonts/`) builds `Resources-pdf/Super_Learner_Academy_Exhaustion_Guide.pdf`, the printable guide linked from the bottom of the `tiredness` result via that quiz's `guide` key. The guide's copy lives only in the script and mirrors the four domains/plans in `tiredness.json` — change one, re-run the other (`py -3 scripts/generate_exhaustion_guide.py`).
- `scripts/check_translations.py` is different: it's a **validator**, not a generator. It checks every `QuizQuestions/hi/*.json` against its English original (array lengths, unknown keys, keys the scorers read) and should be run after any edit to a quiz JSON.
- `speed-reading.html` (2026-11-28, user: "design a page for speed reading"): free English guide in **Free tools** (SITE_MAP + static menu list + sitemap.xml; site-nav.js is `?v=1.3.3` on every page since then). Bright Mind design (`bright.css` + page styles in `speed-reading.css`), exercises in `speed-reading.js` (`window.SLASpeed`: book-time calculator, reading-speed test with 3 questions, 3-word pacer, 2-minute preview timer). Honest numbers only: 238 wpm average (Brysbaert 2019), 100 pages x 250 words = about 1 h 45 min; myths (1,000+ wpm with full understanding, photo-reading, switching off the inner voice, eye exercises) appear only in the Myth column. **The workshop does not teach speed reading**: the CTA sells the "remember what you read" half and says it's taught in Hinglish. Photos `Images/photos/speed-*.webp` + `og-speed.jpg` from Freepik free-licence previews (credit "Photos: Freepik" in the footer; sources + rebuild in `Documents\Super_Learner_Academy\freepik\speed_reading\SOURCES.md`, `_build\web_photos_speed.py`). Never use Freepik's larger previews: they carry a "Magnific" watermark. Tests: `tests/unit/speed-reading.test.js`.
- **Site root swap (2026-11-28, user: "this page should appear in main url"):** `index.html` (https://www.superlearneracademy.in/) is now a GENERATED copy of `index-board27-en.html` (English Board 2027 page), written by `npm run build:ads` from `ad-pages.json` → `"home"` (`buildHome` in scripts/build-ad-pages.js: robots index, canonical/og:url = root, no `../` prefix). **Never edit index.html by hand**: edit index-board27-en.html and rebuild. The old Hinglish home was renamed (git mv) to `index-home-hinglish.html`; it is still the source of `/hinglish-ads-2-students/` + `/ads-2/` and keeps the design switch with index-classic.html. Wherever older notes above say "index.html" for the Hinglish home, read `index-home-hinglish.html`. To undo: delete `"home"` from ad-pages.json, `git mv index-home-hinglish.html index.html`, point hinglish-ads-2 back at index.html, rebuild.


- 2026-11-28 (speed-reading fixes): menu has a "Reading Speed Test" deep link (`speed-reading.html#sr-test`) in SITE_MAP + the page's static list; a SITE_MAP path containing `#` is never marked "You're here". site-nav.js is now `?v=1.3.4` on every page. speed-reading.css `?v=1.0.1`: the header sticks at top 0 on this page (no dark top bar), the hamburger is re-centred on it, and "Next batch starts" on the blue workshop band is solid yellow with dark text.
- 2026-11-28 (Facebook): https://www.facebook.com/superlearneracademy added wherever LinkedIn is: menu contact block, footer (text link or icon row), "Follow us" line (Instagram, YouTube, LinkedIn, Facebook), About page Contact us, JSON-LD `sameAs`, data.json `contact.facebook` / `facebookLabel`. tests/unit/site-nav.test.js checks every .html has as many Facebook links as LinkedIn links.
- 2026-11-28 (no subjects in copy): the user's rule: ads, posts and site copy name techniques (memory techniques, focus, meditation, revision, speed reading, study habit), never a school subject. Board 2027 hero text is now "learn memory techniques, laser-like focus, smart revision and speed-reading basics, and build a study habit that sticks" (HI: "memory techniques, laser jaisa focus, smart revision, speed reading ke basics, aur apni study habit banana"); hero sticker Maths -> Memory; glance tile -> Speed-reading basics; the 4-step routine is "for when you're stuck on a question". The workshop deck DOES teach speed-reading basics, so speed-reading.html now says so (FAQ + workshop box). board27.test.js and speed-reading.test.js fail on any "maths" in those pages.
- 2026-11-28 (favicon): every page now links the Bright Mind cloud icons in `Images/favicon/` (favicon.svg, 16/32/48 PNG, favicon.ico, apple-touch-icon 180, icon-192/512) plus a root `/favicon.ico`. Tab icons = cloud face only (readable at 16 px); home-screen icons = full mark with sparkles on white. Built by `Documents\Super_Learner_Academy\_build\favicons.py` from `Images/bright/sla-c-mark.svg`. The old `Favicon SLA/` folder is no longer linked (kept only as a backup). tests/unit/favicon.test.js guards it.

- Google review link (2026-11-28): https://g.page/r/CaHWZVTPGzDFEAE/review in data.json contact.googleReview, the menu (.site-nav-review on every page; site-nav.js adds a copy button for webinars), the footer (bright Contact column, or a .sla-review line under "Follow us") and About > Contact. tests/unit/google-review.test.js checks it.

**Free-registration popup (2026-11-28):** in free mode, when `data.json` → `leadForm.enabled` is true and `leadForm.endpoint` holds the Apps Script web-app URL, `script.js` `initLeadForm()` makes every registration button (`a.cta-button`, `[data-bind-href="registration.link"]`) open a popup (`lead-form.js` + `lead-form.css`, loaded on demand, `LEAD_FORM_VERSION`). Fields: Student/Parent, name, WhatsApp (10-digit Indian mobile), optional email, class chips (set per page via `<html data-lead-form="board|parents|pro">`, default `all`; sets and EN/Hinglish/Hindi wording in `leadForm`). It POSTs JSON as text/plain with `mode: 'no-cors'` + keepalive (no CORS pre-flight) to the sheet script `google-apps-script-leads.js` (LockService, formula-injection guard, repeat-number flag, Status dropdown), then goes to the button's link (thank-you page = the Google Ads conversion). After `timeoutMs` it moves on regardless, so a sheet problem never blocks a sign-up. GA4: `lead_form_open`, then `sign_up` (method `lead_form`) on submit; the old click-time `sign_up` is skipped while the popup is active. Paid mode never shows it. Preview without saving: `?leadform=1`; force off: `?leadform=0`. Tests: `tests/unit/lead-form.test.js`.

### Switching to webinar.gg (planned, not live yet; written 2026-11-28)

Today (free mode): button -> popup (leads to the "SLA Leads" Google Sheet) -> `thank-you.html` (Google Ads conversion, value 0) -> WhatsApp group -> Zoom.
After the switch (paid mode): button -> webinar.gg registration/payment page -> back to `thank-you.html` -> webinar.gg sends the joining link.

**What changes automatically when `freeSignup.enabled` is set to `false`:**
- The popup turns off (`isLeadFormActive()` requires free mode), and every registration button goes straight to `registration.link`.
- The ₹ price, payment and refund blocks (`data-paid`) come back, and the FREE blocks (`data-free`) hide. The JSON-LD offer price becomes `registration.price`.
- GA4 `sign_up` on button clicks comes back (`initFreeSignupTracking` is skipped in paid mode, so there's no double count with the popup).
- The Google Sheet stops getting new rows. webinar.gg's registrant list becomes the lead list (export it, or use its integrations if it has them). The sheet keeps the free-batch history.

**Steps for the switch (in this order):**
1. In webinar.gg, create the event and set the **redirect after successful registration/payment** to `https://www.superlearneracademy.in/thank-you.html`. If webinar.gg has no redirect option, the thank-you page never loads, so the Google Ads conversion and the Meta Lead never fire. In that case, measure with webinar.gg's own Google tag/Pixel fields instead, and don't run both (double counting).
2. In `data.json`, set `registration.link` to the webinar.gg event URL, check `registration.price` (₹99 plan), and set `freeSignup.enabled` to `false`. Leave `leadForm` as it is (it stays off in paid mode, and is ready for the next free batch).
3. **Fix the conversion value first:** `trackPurchaseConversion()` in `script.js` still sends a hard-coded `21` in paid mode. Make it `Number(data.registration.price)` and add a test, so Google Ads sees the real ₹ value.
4. Add the Meta Pixel ID to `data.json` → `analytics.fbPixel` (postponed until webinar.gg; see the Meta Lead event note above).
5. `thank-you.html` has no payment check (anyone opening it counts as a conversion). If webinar.gg can add a query parameter or token to the redirect, gate the conversion on it.
6. Change the copy that says "Zoom link in our WhatsApp group" (`freeSignup.copy`, trust lines, FAQ) wherever webinar.gg now sends the link. Also check `workshop.platform` (still says Zoom).
7. Test with one real payment from a phone: webinar.gg page -> payment -> `thank-you.html` -> Google Ads conversion "Recording" -> GA4 -> Meta Test events.

**Google Ads learning:** the conversion moves from "free form submitted" to "paid registration", which is rarer and has a ₹ value. Treat it as a new learning period. If the campaign is on Maximize conversions, go back to Maximize clicks (with a CPC cap) until about 15–30 paid registrations are recorded, then switch again. Keep exactly one Primary conversion action. Don't change the landing page in the same week.

**Hybrid option (BUILT 2026-12-09 for SuperProfile as `paidLeadForm`, see below; the note is kept for webinar.gg):** keep the popup before webinar.gg (save name + WhatsApp first, then open webinar.gg), so people who leave at the payment step can still be followed up. This needs a `leadForm.paidMode` flag in `isLeadFormActive()` and different popup wording ("Next: payment on webinar.gg"). Decide after seeing how many people drop off at payment.

**Master home page (2026-11-28):** the site root `index.html` is now generated from **`index-master.html`** (ad-pages.json `home.source`), not from the Board 2027 page. It is for everyone: Class 4 to graduation (Class 4–5 with a parent), parents and working professionals, any board (CBSE, ICSE, State Board), and must not mention the board exam. Tab title exactly `Memory & Focus LIVE Workshop | Super Learner Academy` (user changed it 2026-12-02 for SEO; was `Super Learner Academy-workshop`). Copy in `data.json` → `master` (+ `master.*` in `freeSignup.copy`). Same Bright Mind sections as `index-board27-en.html`, with generic pain cards/FAQ and a "Who can join the workshop?" section of three cards (`.b-who-grid` in bright.css; Freepik photos `Images/photos/who-{students,parents,pros}.webp`, made by `Documents/Super_Learner_Academy/_build/who_photos.py`). The sign-up popup's `all` set offers a third card, "I'm a working professional" (`leadForm.sets.all.whoOptions`), which asks "Your work or course". The Board 2027 pages stay as ad pages. Tests: `tests/unit/master-page.test.js`.

## Get Certificate page (2026-12-01, user: "add a page 'get certificate'… fully frontend, later a backend")

- `get-certificate.html` (menu: Main → Get Certificate, SITE_MAP + the page's own static list; `noindex`, not in sitemap.xml) + `certificate.css` + `certificate.js` (`window.SLACert`). site-nav.js is now `?v=1.3.6` on every page.
- Flow: after a live session the coach tells attendees a **session code**. The page checks `normalizeCode(code)` (A–Z/0–9 only, upper case) by SHA-256 of `"sla-cert:" + code` against the session list: `site-settings.json` → `certificateBatches[]` (Pages CMS; it REPLACES `data.json` → `certificate.sessions[]`, which is only the fallback when no settings file loads) (with `workshop` title printed on the certificate, `date` = session day, the code works from that day, `openUntil` = last day). **Never put a code itself in the repo**: make the hash with `node scripts/cert-code-hash.js YOURCODE`. `certificatePageOpen: false` in site-settings.json (fallback `certificate.enabled:false`) closes the page. 5 wrong codes → 30 s wait.
- The certificate is drawn on a 3508×2480 canvas over `Images/certificate/certificate-bg.png` (A4 landscape art from Illustrator: `Documents\Super_Learner_Academy\Certificate\SLA_Certificate_Template.ai`, built by `Documents\Super_Learner_Academy\_build\rollout\certificate.jsx`). Text positions are `SPEC` in certificate.js, measured from the .ai's "Sample text" layer; if the art changes, re-measure (bottom of non-descender letters = alphabetic baseline). Fonts load normally (not deferred) on this page because the canvas needs them.
- Certificate number `SLA-YYMMDD-XXXXXX` (session date + 6 random chars without 0/O/1/I/L), remembered in localStorage per code + name so re-making it on the same device keeps the number. Downloads: PNG, JPG, and a one-page A4 PDF built in `jpegToPdf` (no library).
- Honest limits until the backend: the code check is client-side (casual protection only) and numbers aren't stored online, so they can't be verified; the page says to save the file. The name never leaves the browser; GA4 gets `certificate_create` (workshop_date) and `certificate_download` (format) only. Wording: Certificate of **Participation**, "not a school, board or university qualification".
- Tests: `tests/unit/certificate.test.js` (SHA-256 vs Node crypto, code/session rules, names, number format, PDF xref offsets, data.json shape with no plain codes, page structure, menu).

## Get Medal page + certificate/medal download log (2026-12-13, user: "whoever participates and is most active gets a medal… record in a Google Sheet who downloaded the certificate and what name they put")

- `get-medal.html` (noindex; NOT in the menu, linked from get-certificate.html "Got a medal code too?") + `medal.js` (`window.SLAMedal`, needs `certificate.js` loaded first for `window.SLACert`: sha256, normalizeCode, cleanName, nameError, logDownload). Shares `certificate.css` (`.medal-sample`, `.medal-canvas` at the end).
- Winners get a separate **medal code**: hash = SHA-256 of `"sla-medal:" + normalised code` (a certificate code never opens a medal). Settings only in site-settings.json (Pages CMS): `medalPageOpen` (must be `true`; missing = closed), `medalBatches[]` `{ codeHash, title (default "Super Memory Champion"; last word on line 2, `|` chooses the split), date, openUntil, footer? }`. `cert-code.html` has a Certificate / Medal choice that makes either hash.
- Drawn on a 2160×2160 canvas over `Images/medal/medal-bg.jpg` (Illustrator: `Documents\Super_Learner_Academy\02_Sessions_and_Teaching\Medal\SLA_Medal_Template.ai`, built by `_build\rollout\medal.jsx`). `MEDAL_SPEC` positions are measured from the .ai sample layer (×2); the text must stay inside the cream disc (centre 1080,1580, r 368), and a test checks it. Downloads: PNG, JPG.
- **Download log:** `certificate.js` `logDownload(url, row)` posts JSON as text/plain, `no-cors`, keepalive (fire-and-forget, never blocks the download) to `site-settings.json` → `downloadLogEndpoint`. The URL must match `https://script.google.com/macros/s/…/exec`; empty = nothing sent. The row holds `type` (certificate|medal), `name` (printed), `typed` (as typed), `batch`, `date`, `certNo`/`title`, `format`, `page`, `device`, and **never the code**. Backend: `google-apps-script-downloads.js` (own "SLA Certificate Downloads" sheet, "Downloads" tab, LockService, formula guard, "Repeat?" column; setup steps in its header). Both pages now say the typed name + batch are saved, and privacy-policy.html (and `scripts/build-legal-pages.py`, edited, not run) has a "When you download a certificate or medal" paragraph.
- The new CMS keys are not in site-settings.json until first saved in Pages CMS (site-settings.test.js allows that). Tests: `tests/unit/medal.test.js`.

## SLA-AI study chat + Mindset Switch (2026-12-13, user: "create a page SLA-AI, people can use it for study related query only. per window session new chat, because at a time 4 people will use it in different PCs. First questionnaire: turn limiting beliefs and negative self-talk to positive... scenario based, 4 options, 10 questions")

- `sla-ai.html` (noindex; NOT in the menu or sitemap, shared as a direct link `www.superlearneracademy.in/sla-ai`) + `sla-ai.css` + `sla-ai.js` (`window.SLAAI`). Two tabs: **1 Mindset Switch** (10 scenarios in `QUESTIONS`; each has 4 thoughts keyed growth / fixed / fake / blame, shuffled per run; feedback names the trap; result = score + "My new self-talk" list with Copy; runs only in the browser) and **2 Ask SLA-AI** (`#ask` opens it).
- Chat: one chat per browser window/tab in `sessionStorage.sla_ai_chat` `{ id, messages }` (reload keeps it, a new window starts fresh, "New chat" resets). Max 20 questions per chat, 1200 chars per question, the last 12 messages are sent. POST text/plain `{action:"chat", sessionId, messages}` to site-settings.json `aiChatEndpoint` (must be an Apps Script `/exec` URL; `/api/sla-ai` only on localhost). `aiChatOpen: false` closes the chat (missing = open). Answers are rendered by `parseBlocks`/`inlineParts` with textContent only (bold, italic, code, lists, headings; tables become bullets). Never switch to innerHTML.
- Backend: `google-apps-script-ai.js` (standalone Apps Script web app; setup steps in its header). The NVIDIA key is ONLY in Script Properties (`NVIDIA_API_KEY`; optional `NVIDIA_MODEL`, `NVIDIA_BACKUP_MODELS`, `DAILY_LIMIT` 600, `PER_MINUTE_LIMIT` 8 per window, `AI_OPEN`). It adds the study-only system prompt (`SLA_AI_SYSTEM_PROMPT`: study topics only, refuse others briefly, reply in the student's language, short, teach don't hand over answers, no promises, safety + Tele-MANAS 14416 / 112, no personal data), drops any browser "system" messages, calls `{base}/chat/completions` with `chat_template_kwargs.enable_thinking=false` (Nemotron Ultra ~9 s instead of 30+ s), falls back through the backup models on 429/5xx, stops on 401/403. Chats are never stored; only counters (per window per minute in CacheService, per day in Script Properties).
- Local test: `SLA_AI_ENV_FILE=<path to a .env with SLA_NVIDIA_API_KEY> npm run ai:dev` (or NVIDIA_API_KEY in env / git-ignored .env) -> http://localhost:8791/sla-ai.html. `scripts/sla-ai-dev-server.mjs` runs the SAME Apps Script file through `scripts/gas-ai-sandbox.mjs` (fake Apps Script services, sync fetch via a child process) and serves site-settings.json with the local endpoint.
- Copy rules apply to the quiz too: no school subject names (the user's example "not good at math" became "I'm just not smart" -> "I'm not good at this yet"), no numbers/studies, no marks promises. privacy-policy.html (and scripts/build-legal-pages.py text) has "When you use SLA-AI". Tests: `tests/unit/sla-ai.test.js`.

## Fit check before registering (2026-12-15, user: "the moment user click on register button, I want to give questionaries, that this workshop will suit for you or not... if parent, questions should be for parent... hindi and english both... the purpose is that we can get right people only")

- `fit-check.js` (`window.SLAFitCheck`), loaded by `lead-form.js` (`loadFit`, same folder and `?v=` as lead-form.js; warmed in the background) when `data.fitCheck.enabled`. Switch: `site-settings.json` `fitCheck` (Pages CMS boolean; `applySiteSettings`), `data.json` default `false`. Register -> the check -> the normal form (who pre-selected) -> payment. If fit-check.js fails to load, the form opens as before.
- Who (student / parent / working professional) + 5 tap-only questions per audience (`Q`): problem (forget / slow reading / focus / none), exam soon (students, professionals) or child's class (parents), class language (Hindi / English / Both: Hinglish; user 2026-12-15; English-only or Hindi-only = an honest note that the class is Hindi + English, never a stop), can join LIVE Sun/Mon/Wed 7-8 PM, will practise 10-15 min a day. English + Hindi (Devanagari) toggle; `langFor(<html lang>)`: hi and hi-Latn pages start in Hindi (user choice). `evaluate`: not a fit = live "no", practice "no", problem "none" or Class 1-3 -> SOFT stop (user choice): reasons + "Get next batch dates on WhatsApp" (wa.me) + "Register anyway"; notes for some days / "I'll try" / Class 4-5 (sit with your child); otherwise "Congratulations! This workshop is for you" + what they will learn (no marks/rank promises).
- Passed once per visit (`sessionStorage.sla_fit`). `summary()` goes to the lead row as `payload.fit` -> leads sheet column **"Fit check"** (added after "Lead ID" in google-apps-script-leads.js; redeploy the Apps Script and type the header in the sheet). GA4: fit_check_start / _who / _result {result, who} / _waitlist / _register_anyway / _close. Styles at the end of lead-form.css. LEAD_FORM_VERSION 1.6.0, script.js ?v=1.2.9 on every page. Tests: `tests/unit/fit-check.test.js`.

- **Answers in the lead sheet (2026-12-27, user: "in lead status we should have info about our questionnaire: language, okay to attend all 3 days, etc."):** `fit-check.js details()` turns the answers into plain English; `lead-form.js` sends them as `fit_klass, fit_problem, fit_exam, fit_classLang, fit_live, fit_practice, fit_result`; `google-apps-script-leads.js` writes 7 new columns after "Fit check": Class language, All 3 days?, Daily practice?, Main problem, Big exam?, Child's class, Fit result. `ensureHeaders_()` adds missing header names to an old sheet on the next sign-up. **The owner must redeploy the leads Apps Script** (the 15 Dec "Fit check" column also needs a deployment newer than 15 Dec). A visit whose fit check was done before this change has no details (sessionStorage `sla_fit` without `details`): those columns stay empty.

## Coach class messages (2026-12-14, user: "before class greeting msg, then date wise update, hourly update... after class, assignment and we ask for the review, these all are the repetitive msg... I will put zoom link and automatically it will give me the msg, which we followed for today")

- `coach-messages.html` (coach only: `noindex, nofollow`, NOT in the menu, SITE_MAP or sitemap; open it directly at `www.superlearneracademy.in/coach-messages`) + `coach-messages.css` + `coach-messages.js` (`window.SLACoachMessages`). Head, menu and footer are copied from sla-ai.html.
- Tabs Welcome / Day 1 / Day 2 / Day 3 (auto-picked from today's date). Paste the Zoom invite (or only the link): `parseZoomInvite` finds the join link, Meeting ID, passcode and builds the meeting chat link. `buildMessages(settings, day, today)` = FIXED templates copied from the Batch 2 WhatsApp messages (Documents\Super_Learner_Academy\04_Social_Media\WhatsApp_Community\Workshop_Day_Posts\Batch2_Day2_14Dec2026): welcome + forward message; per class day a morning update (previous assignment + today's topics, no Zoom link), hourly reminders at start -4h/-3h/-2h/-1h/Zoom opens/start/+5 min (3, 4, 5, 6, 6:45, 7, 7:05 PM) each with the full Zoom block and the checklist (previous day's assignment mandatory, pen + notebook, warm water, laptop, Class 4 or below with a parent: the user's standing rule), after-class thank-you (recap, assignment + how to submit, extra link such as the Brain Dominance survey, recording + passcode, next day); Day 3 = batch thank-you with certificate, Google + Trustpilot links, then a review request. English only for now.
- Batch setup (batch no., 3 dates (Day 1 change fills Mon +1 / Wed +3), times, topics, assignments, signature) is saved in `localStorage.sla_coach_msgs_v1` on that device; defaults = the Batch 3 plan (`defaults()`). Zoom / recording / certificate code live ONLY in `sessionStorage.sla_coach_today_v1` (gone when the tab closes) and are never sent. Never put a real Zoom passcode or certificate code in this repo.
- "Reword with AI" (optional): `maskSecrets` swaps every URL, Meeting ID, passcode and certificate code for `{{TOKENS}}`, POSTs `{action:"rewrite", sessionId, pin, text}` to site-settings.json `aiChatEndpoint` (same Apps Script as SLA-AI), and `checkRewrite` throws away a reply that loses/adds a token, adds a link or changes any number. Backend: `google-apps-script-ai.js` `slaAiRewrite_` (own prompt `SLA_AI_REWRITE_PROMPT`, needs Script Property `COACH_PIN`; 10 wrong PINs a day lock it; counts toward the same per-minute/daily limits; works even when `AI_OPEN` is false). After changing the Apps Script: Deploy -> Manage deployments -> edit -> New version.
- Tests: `tests/unit/coach-messages.test.js`.

## Pay by UPI page + Udyam number (2026-12-11)

- **`pay.html`** (menu: Main → Pay by UPI, SITE_MAP + its own static list + its footer "Workshop" column; `noindex`, not in sitemap.xml) + `pay.css` + `pay.js` (`window.SLAPay`) + `vendor/qrcode-generator.js` (qrcode-generator 2.0.4 from npm, MIT, unmodified dist/qrcode.js). site-nav.js is now `?v=1.3.8` on every page.
- The QR holds `upi://pay?pa=&pn=&am=&cu=INR&tn=` (same as the user's Python reference; `@` in `pa` kept unencoded like bank-printed UPI QRs). Saved values come from `site-settings.json` → `upiId`, `upiName`, `upiAmount` (empty = payer types the amount), `upiNote` (Pages CMS fields "Payment QR: …"), fallback `PAY_DEFAULTS` in pay.js.
- "Edit details" changes the QR on that screen only (nothing saved or sent); "Download QR image" draws a 1080×1350 PNG card. **The URL may only carry `?am=` and `?tn=`, never a UPI ID or name**, so nobody can share a superlearneracademy.in link showing someone else's UPI ID. Don't add a `pa` param.
- Footer: every page has `<p class="sla-udyam">MSME Udyam Registration No.: UDYAM-BR-08-0016565</p>` right after the © line (mindmap/index.html: an `om-footer-note`). Tested in site-nav.test.js "standard footer". Tests for the page: `tests/unit/pay.test.js`.
- **`scripts/build-legal-pages.py` is out of date**: its privacy text lacks the Meta Pixel paragraph and the 29 Nov date that the committed privacy-policy.html has. Re-running it would remove that disclosure. Edit the three policy pages by hand (as done on 2026-12-11) or update the script text first.

## Footer review line + QR logo (2026-12-11, later the same day)

- Every footer (all source pages, the 3 policy pages, mindmap/index.html) has one `<p class="sla-review">`: "⭐ Attended a workshop? Review us on [Google] [Trustpilot]" as white pills with inline SVG icons (Simple Icons, CC0-1.0, in the brands' own colours #4285F4 / #00B67A). Links: Google `https://g.page/r/CaHWZVTPGzDFEAE/review` (user's link; replaced the old …EAI one everywhere), Trustpilot `https://www.trustpilot.com/evaluate/superlearneracademy.in` (`data.json` → `contact.googleReview` / `contact.trustpilotReview`). Tested in google-review.test.js. Styles: site-nav.css `?v=1.2.3`, simple.css `?v=1.1.4`.
- The Udyam line has our own text badge `<span class="sla-udyam-badge">MSME</span>`. **No Ministry of MSME logo**: the Ministry's circulars require its permission to use the logo.
- pay.js now encodes with error correction **H** and draws the brain-cloud mark (`Images/bright/sla-c-mark.svg`) in a white box over the centre (`logoModules(n)` ≈ 22% of the width, < 7% of the area). Checked with OpenCV: it decodes at the same sizes as the old M-level code without a logo.

## Google reviews carousel (2026-12-11)

- **Real reviews only.** `google-reviews.json` holds our Google Business Profile reviews copied word for word from the user's screenshots (`G-Reviews-img/`), with `truncated: true` where Google cut the text ("… More": the card then links to Google instead of finishing it), `date` as the posting month, avatars cropped to `Images/google-reviews/<id>.png`. Never edit a review's words, never add one that isn't on Google, keep critical ones too. To add a review: new object + 96×96 round PNG avatar (the card falls back to a letter avatar if the file is missing).
- `g-reviews.js` (`window.SLAGReviews`) fills every `[data-g-reviews="en|hinglish|hi"]` block: heading, summary pill (average + count computed from the JSON, links to Google), Google-style cards (avatar, name, review count / Local Guide, yellow stars, month, text clamped to 6 lines with "Read more"), scroll-snap carousel (1 card + peek on phones, 2 on tablets, 3 on desktop), arrows + dots, auto-advance every 5 s only while visible and never with prefers-reduced-motion, pause on hover/focus/touch. Hidden if the JSON fails. `g-reviews.css` is standalone (`.g-reviews-inline` = embedded in the classic testimonials band / About column).
- Placed on all 10 landing sources (replacing the hidden placeholder `#reviews` blocks on index-hi/home-hinglish/parents/board/pro; after `#coach` on index-master/board27/board27-en; before `#faq` on index-simple) and on about.html before Contact. **index-classic.html's placeholder testimonials ("Priya S.", "Rahul M.", "Sneha K." — invented) were live on /english-ads-1-students/ and are now replaced** by the real reviews (the section's CTA stays). `bright.showTestimonials` still exists but no page has a `#reviews` block any more.
- No Review / AggregateRating JSON-LD on purpose: Google ignores self-serving review markup on a business's own site.
- Tests: `tests/unit/g-reviews.test.js`.
- **Google rating badge (2026-12-11, user: "add google logo and put 4.9 so that before register or buy they will have a trust")**: static `<p class="g-trust-row"><a class="g-trust" href="#google-reviews" data-g-trust>` (4-colour Google G, score, partially filled stars via `--g-fill`, "Google rating" / "Google रेटिंग") above the hero trust line and under the price-card button on every bright landing source, beside the 3 trust notes on index-classic, under the hero + middle buttons on index-simple. Tapping it scrolls to the on-page reviews (never sends ad traffic off-site). The number comes from `site-settings.json` → `googleRating` (Pages CMS: "Google rating shown near the Book buttons"; must equal what Google shows, never rounded up); the HTML fallback is 4.9. When set, the carousel pill shows the same rating with "Google rating" instead of the card average/count.
- **Hero CMS fields (2026-12-12, script.js v1.2.6, tests/unit/hero-cms.test.js):** `heroBullets` (string list) → `master.heroBullets` → `initHeroBullets` rebuilds `[data-hero-bullets]` (✅ + text; [] hides; missing keeps the static bullets in index-master.html; CSS `.b-hero-points` in bright.css v1.1.5). `urgencyLine` + `urgencyText` → `initUrgency`: blinking red pill (CSS `sla-blink`, off for prefers-reduced-motion) above the hero price and above the price-card button, free + paid, textContent only. site-settings.json (Pages CMS) `heroTitle` (plain text, `*stars*` → `<span class="hl">`, escaped by `heroTitleHtml`) and `heroDescription` override `master.heroTitle/heroSub` (home page index.html / index-master.html only; ad pages keep their own headlines). `batchCountdown` → `initHeroCountdown`: Days/Hrs/Min/Sec box injected just above the first `.b-hero .b-price` on every bright page, counting to `countdown.weekly` (rolls to next week). `seatOffer` + `seatOfferSeats` + `seatOfferPrice` → `initSeatOffer`: "🎁 First N seats FREE · after that ₹P" after every `.b-price[data-free]` / `.b-once[data-free]`, only while freeBatch is ON (manual: admin turns Free batch OFF when seats fill). `holdTimer` (false = the 4-minute hero timer is removed) + `holdTimerMinutes` (1-60) → `initHoldTimer({config: data.holdTimer})`. **(2026-12-14: the hold timer markup was removed from every page, so these two settings have no effect now.)** Styles are injected by JS (`#sla-hx-style`); labels in en / Hinglish / Hindi by `<html lang>`.

## Razorpay Standard Checkout (2026-12-12; LIVE: site-settings.json `paymentGateway` is "razorpay")
- **After payment (2026-12-12, v1.1.0):** Razorpay's handler fires `onStatus('received')` → lead-form shows a "Payment received! Confirming… don't close" screen (popup can't close, browser asks "Leave this page?"). verify-payment is retried 4× (delays 2/4/8 s) on network/server errors; signature_mismatch/order_mismatch/missing_fields are never retried. Verified → thank-you. Not verified → WhatsApp help screen: green button to wa.me/`data.razorpay.helpWhatsapp` with `rzpHelpMsg` (payment ID, order ID, name, number) typed in; reopening the popup shows the help again, never a second payment form.
- **Switch:** site-settings.json (Pages CMS) `paymentGateway` "superprofile" | "razorpay" + `razorpayEndpoint` (Apps Script `/exec` URL). `applySiteSettings` maps them to `data.razorpay.enabled/endpoint`. `script.js isRazorpayActive()` = paid mode + enabled + valid endpoint (`?razorpay=1` tries it, `?razorpay=0` off; `/api/razorpay` counts only on localhost). Mirrors `razorpay.js isActive()` (test checks they agree). Free mode never uses it.
- **Flow:** Register button → paid lead form (shown whenever Razorpay is on, even if `paidLeadForm.enabled` is false) → submit saves the lead row in the background (Page tag `[paid99-razorpay ₹99]`) → `razorpay.js` (loaded on demand, `RAZORPAY_VERSION`) loads checkout.js, POSTs `{action:"create-order"}` → modal (prefill name/+91 phone/email, theme #4262FF, retry on) → handler POSTs `{action:"verify-payment"}` → only `ok` goes to `thank-you.html?paid=1` with `sessionStorage.sla_payment_id` (used as the Google Ads `transaction_id`). Dismiss / payment.failed / unverified / error → message in the form, button re-enabled. Wording: `data.json razorpay.copy` (en/hinglish/hi) laid over `paidLeadForm.copy` (`lead-form.js mergeCopy`).
- **Backend:** `google-apps-script-razorpay.js` (Apps Script web app bound to a "SLA Payments" sheet; setup steps in its header). Keys ONLY in Script Properties (`RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, optional `PRICE_RUPEES`). Price decided server-side: PRICE_RUPEES or the live site-settings.json `price` (cached 5 min), min 100 paise, max ₹10,000; the browser never sends an amount. Verify = HMAC-SHA256(order_id|payment_id) constant-time compare, then GET /payments/{id} (order must match) and one row per payment id in "Payments". Apps Script always answers HTTP 200: status is in the JSON (`{ok:false,status:400|401|500,error}`).
- **Local test:** `npm run pay:dev` → http://localhost:8790/ (`scripts/razorpay-dev-server.mjs`: serves the site, forces paid + Razorpay in the served site-settings.json only, `/api/razorpay` + `/api/create-order` + `/api/verify-payment` with real HTTP codes, keys from git-ignored `.env`, blocks `/.env`). Test card 4100 2800 0000 1007, 12/26, CVV 123 → demo bank page Success/Failure; test UPI test@razorpay. Razorpay rejects fake numbers like 9876543210 (prefill dropped, "enter a valid mobile number"); use e.g. 9000090000. Razorpay can't load the logo from localhost (CORS on loopback): harmless.
- **Thank-you page is still not gated** (anyone can open it); `?paid=1` is informational. Tests: `tests/unit/razorpay.test.js`.

## Outside India button (2026-12-26, user: "for India use 51 rupee, outside India use 20$, both buttons should be visible, and update the CMS as well... lots of international clients land on our page")
- **Settings:** `intlEnabled`, `intlPrice`, `intlPaymentLink` (table above). Defaults + wording in `data.json intl` (`copy.en/hinglish/hi`: chip, title, sub with the IST class time, submit, payNote, phone placeholder/help/error, rzpError with our WhatsApp number, link-mode texts).
- **Button:** `script.js initIntlButtons` (after `initPaidLeadForm`). `intlOffer()` = paid mode + enabled + price 1-500 + (Razorpay active or a link). Adds `.sla-intl` (button `a[data-intl]` + note) after each big `a.cta-button`; a button alone in a `<p>`/`<span>` or in a flex/grid row (`.b-ctas`, ₹ + WhatsApp) gets the twin after that line/row. `.is-block` (full width) when its ₹ button is full width; `.is-abroad` (green) when `isOutsideIndia(tz)`. CSS injected (`#sla-intl-style`), so no CSS file change. GA4 `intl_button_click`; `begin_checkout` / Meta `InitiateCheckout` with USD 20.
- **Form:** `lead-form.js open(href, { mode:'paid', intl, razorpay })` → built mode `paid-razorpay-intl`; `paidConfig(data, rz, intl)` → `$20`, `intl.copy` over the paid/Razorpay wording; phone box prefix 🌍, `normalizeIntlPhone` → `+<8-15 digits>` (00 → +), `cleanIntlPhoneInput`. Sheet Page tag `[paid20-razorpay $20]`, mode `paid20usd-razorpay`. With `intl.link`: the SuperProfile-style new-tab flow to that link.
- **Payment:** `razorpay.js pay({ region:'intl' })` → create-order `{ region:'intl' }` → Apps Script `intlCents_` (needs live `intlEnabled` true, else `intl_off`) → USD order, notes `region: outside_india`. **Safety:** if the order comes back not in USD (old backend), `pay()` returns `currency_mismatch` and never opens a ₹ checkout behind a $ button. Prefill contact via `contactFor` (+country kept, else +91). Verified payment saves `sessionStorage.sla_paid_value` `{currency, value}` → thank-you Google Ads conversion + Meta Purchase use the real currency/value (`paidValue()`); India unchanged (INR price).
- **Backends (owner must redeploy both, Deploy → Manage deployments → Edit → New version):** `google-apps-script-razorpay.js` (USD orders, `anyPhone_`, new "Currency" column added to an old Payments sheet automatically) and `google-apps-script-leads.js` (`anyPhone_`: accepts "+<country>" numbers, stored with a leading apostrophe, Chat link `wa.me/<digits>`). Until the leads script is redeployed, outside-India rows are rejected by the sheet (payment still works).
- **Razorpay account:** International payments must be ON (Dashboard → Account & Settings → International payments, needs approval). Until then USD orders fail and visitors see `intl.copy.rzpError` (try again / WhatsApp us). Fallback: put a PayPal/SuperProfile USD link in `intlPaymentLink`, or switch `intlEnabled` off.
- Tests: `tests/unit/intl-pay.test.js`. `script.js?v=1.4.0`, `RAZORPAY_VERSION` 1.2.0, `LEAD_FORM_VERSION` 1.7.0.

## Country check (2026-12-27, user: "location wise: except India, block Pakistan; if any user comes, give the USD button")
- `script.js initGeo(data)` (after `initIntlButtons`) puts one class on `<html>`: `sla-geo-india` (only the ₹ buttons; `.sla-intl` hidden), `sla-geo-abroad` ($ buttons green + ₹ buttons, so Indians abroad can still pay by UPI), `sla-geo-both` (signals disagree or unknown: both, plain), `sla-geo-blocked` (every `a.cta-button` / registration link / `.sla-intl` / `.sticky-cta` / `[data-geo-hide]` hidden, a red `.sla-geo-note` after each big Book button, capture-phase click guard). CSS injected (`#sla-geo-style`).
- Signals (`geoDecide(ip, tz, blocked)`): device time zone (`Asia/Kolkata` = IN, `Asia/Karachi` = PK, other = abroad) and, ONLY when the time zone is not India, `fetchCountry()` = `https://api.country.is/` (free, no key, CORS, 2.5 s, cached in sessionStorage `sla_country`). Indian visitors never call it. Disclosed in privacy-policy.html ("To show the right price button…", updated 27 Dec 2026; the out-of-date build-legal-pages.py was not changed). A VPN can get round it.
- Preview: `?country=PK`, `?country=US`, `?country=IN`, or `?abroad=1`.
- Server/form side: `intlOffer().blockedDial` (`GEO_DIAL` PK → 92) → `lead-form.js validate(..., blockedDial)` → `errRegion` (data.json `intl.copy.*.errRegion`); `google-apps-script-razorpay.js blockedPhone_` → `region_blocked` (missing setting = PK). To block another country by phone too, add it to `GEO_DIAL` and `BLOCKED_DIAL`.
- GA4 `geo_blocked` once per page. Tests in `tests/unit/intl-pay.test.js`. `script.js?v=1.5.0`, `LEAD_FORM_VERSION` 1.8.0.
- The $ button now goes after any flex/grid parent of its ₹ button (`.b-ctas`), and `fitIntl()` re-measures full width on load/resize/state change.

## Free articles (`articles/`, 2026-12-27)
- Owner request: "give them some free resource to read like article ... in each article write want to improve your learning, join our 3 day workshop. link at bottom" (for visitors from the USA and other countries, seen in GA4).
- Pages: `articles/index.html` (hub), `brain-waves-and-learning.html`, `fluency-illusion.html`, `usa-memory-championship.html`; styles `articles/article.css` (on top of `../bright.css`). Plain static pages (no script.js): menu and footer copied from speed-reading.html with `../` links.
- Research behind them: `Documents\Super_Learner_Academy\02_Sessions_and_Teaching\Workshop_Deck\Resources_Brain_States\README_Reading_List.md` (brain waves, fluency illusion / retrieval practice). USA Memory Championship facts: official site + Wikipedia (2025 champion Wesley Twiggs; Dellis 6 titles; Foer 2006), Maguire et al. 2003, Dresler et al. 2017.
- Every article ends with the blue `#workshop` band: "Want to improve your learning? Join our 3-day workshop." + a button to `../` (home), and it says the class is taught in Hinglish. Then "More free articles" cards.
- A new article needs: the page, a card in `articles/index.html` and in the other articles' "More free articles", a SITE_MAP entry (Free tools), a sitemap.xml `<url>`, and the name in `tests/unit/articles.test.js`. site-nav.js is `?v=1.4.0` on every page since the free video course was added (1.3.9 for the articles).

## Free video course (`free-course/`, 2026-12-27)
- Owner request: an NPTEL-style watch page in our brand colours for the 3 workshop recordings on YouTube, to index in Google Search Console.
- Pages (one per class, so Google indexes each video): `free-course/index.html` (Day 1, canonical `/free-course/`, also carries the Course JSON-LD), `day-2.html`, `day-3.html`. Each has VideoObject + BreadcrumbList JSON-LD.
  - Videos: Day 1 `7UTcuANmJ50` (Peg system), Day 2 `mmgechnxoLE` (Linking + LTL), Day 3 `vVnT4Fhq9gQ` (speed reading). Titles, descriptions, durations and upload dates come from the YouTube pages.
- Layout `free-course/course.css`: course content (left) | player (middle) | transcript + class notes (right). Dark by default; the moon button switches to light (`html[data-theme="light"]`, localStorage `sla-course-theme`).
- Player `free-course/course.js`: the YouTube iframe is in the HTML (`controls=0`, `enablejsapi=1`) so Google sees the video; our controls sit on top through the IFrame API.
  - The iframe is 200% tall and centred, so YouTube's own title bar and "More videos" shelf are cropped away.
  - Progress is saved in localStorage `sla-course-progress` (sidebar shows % watched / Watched; a class resumes where it stopped; `?t=123` starts at a time).
  - If the API cannot start playback (some phones), `.is-native` hands over to YouTube's own controls.
- Rules: say the classes are in Hinglish (Hindi + English); Day 1 keeps the breathing-exercise safety note; every page ends with the same workshop invite as the articles (`#workshop`, button to `../`).
- To add a class: copy a day page, change the video id everywhere (iframe, poster, `data-video-id`, JSON-LD), add it to every page's sidebar, SITE_MAP, `sitemap.xml` and `tests/unit/free-course.test.js`.
- The transcript panel says "not available yet"; YouTube only has Hindi auto-captions (CC button).
