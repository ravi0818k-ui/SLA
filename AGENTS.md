# AGENTS.md: guide for any AI tool working on this repo

Read this whole file before you change anything. It works for any assistant (Codex, Cursor, Copilot, Gemini, Claude, local models).
Checked against the code on 2026-12-23. `CLAUDE.md` holds the long history and the reason behind each decision: search it for the
feature you are touching. If a document and the code disagree, trust the code (known outdated notes: section 12).

## 1. What this is

The website of **Super Learner Academy**: https://www.superlearneracademy.in

- It sells a **3-day LIVE online workshop** on memory, focus and smart study: Sunday, Monday and Wednesday, 7:00-8:00 PM IST, on Zoom,
  taught in Hindi + English (Hinglish). Coach: Abhishek Ranjan.
- Audience: students (Class 4 to graduation) first, then parents, then working professionals. Mostly Indian, on phones, arriving from ads.
- It also offers free tools: quizzes, a mind-map editor, a notes PDF generator and a speed-reading guide.

**Stack:** plain HTML, CSS and vanilla JavaScript. No framework, no bundler. GitHub Pages serves the files as they are (domain in `CNAME`).
The only "servers" are Google Apps Script web apps. Node is used only for tests and for one page generator.

## 2. Rules you must not break

1. **Never edit generated pages.** `index.html`, every `*-ads-N-*/index.html` and every `ads-N/index.html` are built from source pages
   (section 4). Edit the source, then run `npm run build:ads`.
2. **Do not commit or push unless the owner asks.** What reaches `main` goes live. Pages CMS also commits to it, so `git pull` before
   you start if the working tree is clean.
3. **Everything in this repo is public.** Never add API secrets, the Razorpay key secret, Zoom passcodes, certificate or medal codes
   (only their hashes), or student phone numbers and emails. `.env` is git-ignored: never print or commit it.
4. **Price, free/paid mode, payment and batch settings live in `site-settings.json`**, not in `data.json` or the HTML (section 5).
5. **Never invent facts.** No made-up reviews, student counts, results, statistics or urgency (section 9).
6. **Bump the `?v=` number** on every page when you change a shared CSS or JS file (section 8).
7. **Do not run `scripts/build-legal-pages.py`.** Its text is older than the live policy pages and would remove the Meta Pixel
   disclosure. Edit the three policy pages by hand.
8. **Do not remove code that looks odd** (right-click blocking, `hidden` blocks, `data-paid` / `data-free` twins) before searching
   `CLAUDE.md` for it. Most of it is deliberate.

## 3. Commands

```bash
npm install                 # once
npm test                    # all tests (vitest + jsdom + fast-check)
npx vitest run tests/unit/faq.test.js             # one file
npx vitest run tests/unit/faq.test.js -t "name"   # one test
npm run build:ads           # regenerate index.html and the ad pages
npm run build:ads -- --check                      # only report stale pages
python -m http.server 8000  # preview at http://localhost:8000/
npm run pay:dev             # local Razorpay test server, port 8790 (needs .env keys)
npm run ai:dev              # local SLA-AI test server, port 8791 (needs an NVIDIA key)
python scripts/check_translations.py              # after editing any QuizQuestions/*.json
```

Preview over http, not `file://`: pages fetch JSON, and `mindmap/` uses ES modules.

**Test baseline on 2026-12-23: 911 pass, 3 fail.** These three failed before your change:

| File | Failing test | Why |
|---|---|---|
| `tests/unit/lead-form.test.js` | "writes under a lock and blocks spreadsheet formulas" | Expects `'Who'` in single quotes; the script uses double quotes |
| `tests/unit/structure.test.js` | "exactly 2 day-cards" | The workshop has 3 days |
| `tests/unit/structure.test.js` | "exactly 3 next-steps cards" | That class no longer exists on the thank-you page |

A date-formatting property test in `tests/properties/formatting.property.test.js` can also fail now and then. Any other failure is yours.

## 4. Pages: which file to edit

`ad-pages.json` maps each URL to its source, and `scripts/build-ad-pages.js` builds them.

| Public URL | Edit this source | Language / audience |
|---|---|---|
| `/` (`index.html`) | `index-master.html` | English, everyone |
| `/english-ads-1-students/` | `index-classic.html` | English, older "classic" design |
| `/hinglish-ads-2-students/` | `index-home-hinglish.html` | Hinglish, students |
| `/hindi-ads-3-students/` | `index-hi.html` | Hindi (Devanagari) |
| `/parents-ads-4-tuition-vs-exam/` | `index-parents.html` | Hinglish, parents |
| `/board-ads-5-topper/` | `index-board.html` | Hinglish, board exams |
| `/career-ads-6-professionals/` | `index-pro.html` | English, professionals |
| `/simple-ads-7-everyone/` | `index-simple.html` | English, short page |
| `/selfstudy-ads-8-board-2027/` | `index-board27.html` | Hinglish, Class 10 and 12 |
| `/selfstudy-ads-9-board-2027-english/` | `index-board27-en.html` | English twin of ads-8: change both together |

Each ad page also has an old alias `/ads-N/`. Never delete one, because running ads may point to it.
There is no shared template: a change to a section that appears on several landing pages must be made in each source.

Hand-written pages (edit directly):

| Page | Files | Purpose |
|---|---|---|
| `thank-you.html` | `script.js`, `style.css` | After sign-up or payment. **Opening it can fire ad conversions**: don't link to it casually |
| `quiz.html` | `quiz.js`, `quiz-tools.js`, `quiz.css`, `QuizQuestions/` | 20 quizzes and 11 brain tools |
| `mindmap/` | `mindmap/src/` | OpenMind mind-map editor. Read `mindmap/docs/README.md` |
| `generatenotes/` | see `README.md` | Notes `.md` to PDF in the browser (Pyodide) |
| `speed-reading.html` | `speed-reading.js/.css` | Free speed-reading guide |
| `sla-ai.html` | `sla-ai.js/.css` | Study chat + Mindset Switch quiz (unlisted) |
| `get-certificate.html`, `get-medal.html` | `certificate.js/.css`, `medal.js` | Draw the certificate or medal after a code check |
| `cert-code.html` | inline | Turns a code into the hash used in settings |
| `coach-messages.html` | `coach-messages.js/.css` | The coach's WhatsApp messages (unlisted) |
| `pay.html` | `pay.js/.css`, `vendor/` | Pay-by-UPI QR code |
| `about.html`, `resources.html` | `site-nav.*` | About/contact and downloads |
| `privacy-policy.html`, `terms.html`, `refund-policy.html` | by hand | Policies. Keep them true to how the site works |

## 5. Where content and settings live

At page load `script.js` does this:

```
data.json  ->  site-settings.json laid on top  ->  free-mode wording (if free)  ->  injected into the HTML
```

- **`site-settings.json`**: what the owner changes often (free/paid, price, payment gateway, WhatsApp link, batches, home hero text,
  urgency line, certificate codes, on/off switches). The owner edits it in Pages CMS; the form is `.pages.yml`.
- **`data.json`**: page copy, form wording and fallback values. Its `registration.price` and `registration.link` are only fallbacks.
- **The HTML text** is the fallback when JSON fails to load, so keep it sensible.

HTML attributes:

| Attribute | Effect |
|---|---|
| `data-bind="a.b"` | Sets the text from `data.json` |
| `data-bind-href="a.b"` | Sets the link |
| `data-bind-html="a.b"` | Sets HTML (FAQ answers) |
| `data-paid` / `data-free` | Shown only in paid / free mode |
| `{{a.b}}` inside a JSON string | Replaced by that value |

**Adding a setting:** Pages CMS rewrites the whole file and drops keys missing from its form. So (1) add the field to `.pages.yml`,
(2) read it in `applySiteSettings()` in `script.js`, ignoring invalid values, (3) update `tests/unit/site-settings.test.js`, and
(4) add it to the table in `CLAUDE.md` under "Pages CMS settings". Never point Pages CMS at `data.json`.

**Prices:** never type a ₹ amount in HTML outside a bound element. Any new price, payment or refund text needs a `data-paid` element and
a `data-free` twin. Tests check both.

**Batches:** an empty `batches` list is normal. It means the automatic weekly batch starting on Sunday.

## 6. How a registration works

Read `site-settings.json` for the current mode. On 2026-12-23 it was paid, through Razorpay.

```
Register button
  -> fit-check.js     short "is this for you?" questions (if fitCheck is on)
  -> lead-form.js     name, WhatsApp, class; saved to the leads Google Sheet
  -> razorpay.js      create order -> Razorpay checkout -> verify payment
  -> thank-you.html?paid=1   Join WhatsApp Group button + conversion events
```

- **Outside India** (`intlEnabled`, `intlPrice`, `intlPaymentLink`, 2026-12-26): a second "Outside India? Join for $20 (USD)"
  button under each big ₹ button -> the same form with a country-code WhatsApp box -> Razorpay in USD (or `intlPaymentLink`).
  Details in `CLAUDE.md` "Outside India button".
- **Free mode** (`freeBatch: true`): fit check -> form -> thank-you page, with no payment.
- **SuperProfile** (`paymentGateway: "superprofile"`): the form, then the external `paymentLink`.
- The Razorpay backend decides the price from the live `site-settings.json`. The browser never sends an amount.
- A sheet failure must never block a sign-up, and a payment that was received but not verified must show the WhatsApp help screen,
  never a second payment form.
- The thank-you page itself is not access-controlled.

**Backends.** Each file is pasted by hand into a Google Apps Script project. **Editing it here does not change the live backend**: tell the
owner to redeploy (Deploy -> Manage deployments -> Edit -> New version). Secrets live only in Script Properties.

| File | Job |
|---|---|
| `google-apps-script-leads.js` | Form rows -> leads sheet |
| `google-apps-script-razorpay.js` | Create orders, verify payments |
| `google-apps-script-downloads.js` | Certificate and medal download log |
| `google-apps-script-ai.js` | SLA-AI chat and "Reword with AI" (NVIDIA API) |
| `google-apps-script.js` | Old content API, switched off |

**Tracking**

- GA4 `G-YM45CDB7GK` and Google Ads `AW-18417193820` are in each page's `<head>` (load `gtag.js` once). The Meta Pixel ID is in
  `data.json` -> `analytics.fbPixel`.
- Google Ads conversion: `trackPurchaseConversion()` on the thank-you page, once per tab. In paid mode it fires only if the
  visitor started a checkout in that browser in the last 3 hours or came back from SuperProfile, so it is not proof of payment.
- Meta `Purchase` fires only after a verified Razorpay payment, never on a button click.
- Don't rename, move or duplicate these events unless asked. Ad campaigns depend on them.

## 7. JavaScript notes

- **`script.js`** is one IIFE shared by the landing pages and the thank-you page. It starts in the `DOMContentLoaded` handler near the
  end, which branches on `<body data-page="thank-you">`. Functions that need tests are exposed on `window.SLA`.
- It also publishes `window.SLA_DATA` and a `sla:data` event, which `bright.js` uses.
- jsdom does not run injected scripts, so tests read a file and run it with `new Function(...)`. Copy the pattern in
  `tests/unit/data-loading.test.js`. `mindmap/` tests import its modules directly.
- Use `textContent` or escaping for text from settings, users or AI. Never put it in raw `innerHTML`.
- JSON fetches use a 5-minute cache bucket (`cacheBucket()`). Don't replace it with `Date.now()`: that bypasses the CDN cache.
- **Quizzes are data-driven.** Edit the JSON, not the code. Hindi files in `QuizQuestions/hi/` hold display text only. Option order and
  array lengths must match the English file, or scores go wrong.
- **Mind map:** bump `CACHE_VERSION` in `mindmap/sw.js` whenever one of its cached files changes.
- **Notes generator:** three root files have copies in `generatenotes/` that must stay byte-identical (see `README.md`; CI checks it).

## 8. Styling and shared parts

| Stylesheet | Used by |
|---|---|
| `bright.css` | Most landing pages ("Bright Mind", the current look) |
| `bright-hi.css` | Extra rules for the Hindi page |
| `style-classic.css` | `index-classic.html` |
| `simple.css` | `index-simple.html` |
| `style.css` | `thank-you.html` |
| `site-nav.css` + `site-nav.js` | Menu and footer on nearly every page |

**Bright Mind tokens:** blue `#3A5BFF`, dark blue `#2F4BF0`, yellow `#FFC93C`, pink `#FF6FA5`, mint `#2ED3A0`, ink `#141A3A`,
muted `#555B7A`. Headings Montserrat Alternates, body Poppins, Hindi Baloo 2. Use the CSS variables in `:root` of `bright.css`.

- **Cache versions:** after changing a shared file, set the same new `?v=` on every page that loads it, then run `npm run build:ads`.
  `lead-form.*`, `fit-check.js` and `razorpay.js` load on demand; their versions are `LEAD_FORM_VERSION` and `RAZORPAY_VERSION` in
  `script.js` (then bump `script.js?v=` too).
- **Menu:** `SITE_MAP` at the top of `site-nav.js` is the menu list. Each page also has a static fallback menu.
- **Footer:** it is repeated in every page, so a footer change means editing every source page.
- **Speed matters.** Visitors are on mobile data. Resize photos to about 2x their display size, save as WebP, set `width` and `height`,
  and lazy-load anything below the first screen. Add no libraries without a strong reason.
- Check each visual change at phone width (about 375 px) and on desktop. Respect `prefers-reduced-motion`.

## 9. Writing rules for all copy

- **Never promise** marks, percentages, rank, a job or a salary. Better learning is the aim, not a guarantee.
- **Never invent** numbers, reviews or testimonials. `google-reviews.json` holds real reviews, word for word. `googleRating` must equal
  what Google shows. `recentJoins` in `data.json` may list only real people.
- **Urgency must be true.** No fake countdowns or "only 2 seats left".
- **Name techniques, not school subjects:** memory, focus, revision, speed-reading basics, study habits. Don't write "maths" or "science".
- **No pseudo-science:** no photographic memory, "10% of the brain", fixed learning styles or 1,000+ words per minute.
- **Don't write "no upsell"** or "nothing is sold at the end". An optional program is mentioned on Day 3. Say "no hidden fees".
- Don't attack schools, tuition or coaching. Never caption stock photos as our students.
- Pages in English must still say the class is taught in Hindi + English.
- Day 1 = Memory & Brain, Day 2 = Study & Focus, Day 3 = Mindset & Learning. Keep this the same everywhere.
- Use simple words and short sentences. When a visible FAQ changes, change that page's FAQ JSON-LD to match.

More on audience and tone: `niche.md`. The rules above win where they differ.

## 10. Common tasks

| Task | Steps |
|---|---|
| Change price, free/paid, WhatsApp link, home headline | Edit `site-settings.json` (or tell the owner which Pages CMS field). No code change |
| Change text on a landing page | Find it in the source page and check for `data-bind`. If bound, change `data.json` and the HTML fallback. Rebuild, test |
| Add a landing page | New source page -> entry in `ad-pages.json` -> `SITE_MAP` -> `npm run build:ads` -> tests |
| Add a normal page | Copy the head, menu and footer from a similar page -> `SITE_MAP` -> `sitemap.xml` if it should be indexed |
| Open a certificate batch | Hash the code with `cert-code.html`, add a `certificateBatches` row. Never store the code itself |
| Add a Google review | Copy it exactly into `google-reviews.json`, with an avatar in `Images/google-reviews/` |
| Change a quiz | Edit the `QuizQuestions/` file and its `hi/` twin, then run `check_translations.py` |
| Change a backend | Edit the `google-apps-script-*.js` file, run tests, tell the owner to redeploy |

## 11. Before you say "done"

- [ ] I edited source pages, not generated ones, and ran `npm run build:ads`.
- [ ] `npm test` shows no failures beyond the three in section 3.
- [ ] `?v=` numbers are bumped and match on every page.
- [ ] Price and payment text is right in both free and paid mode.
- [ ] I looked at the page at phone and desktop width.
- [ ] No secrets, invented facts or promises were added.
- [ ] I told the owner what changed, what I could not check, and anything they must do (redeploy, Pages CMS, ads).
- [ ] If I changed how something works, I updated `CLAUDE.md`, and this file if it is affected.

## 12. Documents: what to trust

| File | Status |
|---|---|
| `CLAUDE.md` | Main detailed reference. Later dated notes override earlier ones |
| `README.md` | Current for the notes generator, mind map and Pages CMS |
| `mindmap/docs/README.md` | Current for the mind-map app |
| `niche.md` | Audience and tone |
| `theme.md` | Covers `style.css` pages, not Bright Mind. Its hex tables predate the Nov 2026 refresh |
| `googleads.md` | Early history. Old ad account, price and checkout |
| `razorpay.md` | Superseded plan. Use section 6 |
| `design-reference.md` | A different project's design. Don't use it |
| `WEB_APP_PROMPT.md`, `template.md` | Spec and input format for the notes generator |
| `.kiro/specs/` | Original spec, local only (git-ignored). Partly outdated |

Outdated notes you may meet in `CLAUDE.md`:

- Google Ads tag `AW-738572260` with a fixed value of 455 (or 21): the code now uses `AW-18417193820` and the live price.
- "`index.html` is the Hinglish page": that is `index-home-hinglish.html` now.
- Saturday classes, 2-hour sessions, or prices of 455 and 99: old schedule and prices. Use `site-settings.json` for today's price.
- "About 143 passing tests": see section 3 for the current baseline.
