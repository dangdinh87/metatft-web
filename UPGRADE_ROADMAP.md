# MetaTFT.cc upgrade roadmap

Production overhaul, 2026-11-28. Every phase ends with `npm run check` (typecheck app + Worker, ESLint, production build). Deploys go through `npm run deploy` (Telegram report).

Standing constraints that override the generic brief:
- Stack stays Vite + React + Hono Worker on Cloudflare. No Next.js migration (SSR HTML already comes from the Worker).
- Look stays the flat dark DESIGN.md system (surfaces `#0B0C10 → #111318 → #181B22 → #1F222B`, one gold accent `#D4A853`). No re-skin.
- Riot-official data only. Never show match counts or "low data" labels. No fabricated numbers presented as stats.

## Audit (before)

| Area | Finding |
|---|---|
| Bundle | First load ~505 KB gzip JS/CSS. `tft-dataset` chunk 1.39 MB (250 KB gzip) shipped Set 18 **and** the PBE Set 19 on every visit. |
| Data | Augment descriptions ended with Riot cosmetic credits ("TFT Paris Open, 2025") and empty runtime labels ("Health Gained:"). 128 strings in VI/EN, ~240 across locales. |
| Data | Database page and item/augment tooltips showed tier, avg place and win rate generated from a hash of the name (`extract-cdragon.mjs`), presented next to real stats. |
| Backend | `/api/tft/comps` and `/api/tft/stats` sent `no-store` and hit D1 on every request, though data changes only on the 15-minute cron. Riot client retried 429 only; 5xx and network errors failed at once. |
| Tooling | No ESLint. `tsconfig` covered `src` only: the Worker was never typechecked. |
| Responsive | Header controls overlapped at 360 / 640 px and in es / pt-br at 1280–1536 px. Comp table clipped two stat columns at 1024–1279 px and overflowed 2 px even at 1440 px. Hex board overflowed phones. Detail pages scrolled sideways 4 px at 390 px. |
| AI | Floating assistant button over the comp table on every page. |
| AI-slop scan | Clean: no purple/pink gradients, blur blobs, emoji UI, pulsing dots or uppercase eyebrows left (`grep` of the blacklist returns 0). |

## Phase 1: data pipeline and backend
- [x] Split datasets per set (`src/data/set-datasets.ts`): live set static, PBE set a lazy chunk; `gameData` awaits it only when a page opens on that set; set switch awaits the chunk; Navbar warms it on hover. Worker loads every set once per isolate.
- [x] Strip cosmetic credits and empty runtime labels from descriptions (`dropFlavorTail` in `scripts/lib/cdragon-text.mjs`, used by the extractor and applied to the shipped JSON).
- [x] Remove hash-generated stats from the Database page (items, wisps, augments) and from item/augment tooltips; lists sort by name / rarity instead.
- [x] Riot client: exponential backoff with jitter for 5xx and network errors (2 retries) on top of the existing 429 `Retry-After` handling and per-host limiter.
- [x] Edge cache (Cache API, 120 s) for `/api/tft/comps` and `/api/tft/stats`; browser `max-age=60, stale-while-revalidate=300`.
- [x] Worker typecheck (`tsconfig.worker.json`), ESLint flat config, `npm run check`.

## Phase 2: components and responsive
- [x] Two-tier header at every width; phone header (mark logo, icon search, crest-only rank); active tab scrolls into view.
- [x] Comp table: full table from 1280 px, two-line rows 1024–1279 px, stacked below.
- [x] Fluid hex board under 640 px; flush detail sections fit 360 px.
- [x] Page H1 + one-line subtitle on Stats, Database (per section) and Team Builder, matching Comps and Tools.
- [x] Stats filters sit on the page (no card around the filter bar); only the table is framed.
- [x] Champion hero without the cost-colored outline.
- [x] Stats table on phones: name column pinned (150 px, truncated traits) while the numbers scroll; `#` column hidden under 640 px.
- [x] Touch targets: `touch-hit` utility grows the hit area to 44 px on coarse pointers (comp row actions, selects, phone search); row actions spread to 12 px gaps on touch.

## Phase 3: motion
- [x] Comp list: staggered first reveal (opacity + 6 px, 30 ms steps, first rows only), honoring reduced motion.
- [x] Respect `prefers-reduced-motion` app-wide through `MotionConfig`.

## Phase 4: i18n and wording
- [x] Translate the new copy (15 phrases) into ko, ja, zh-tw, th, id, pt-br, es with the phrasebook's existing terms; 0 missing phrases in every locale.

## Phase 5: AI
- [x] Remove the floating assistant button; the command palette (⌘K) ends with "Ask the assistant" (the typed query becomes the draft, sent only on Enter); ⌘J still toggles it. Back-to-top moves into the freed corner.

## Phase 6: PageSpeed
- [x] Drop the 800 weight (13 tiny labels moved to 700): one fewer font file per subset.
- [x] Champion splashes, portraits, square art and item icons self-hosted as right-sized WebP (`scripts/build-art-thumbs.mjs`, manifest `src/data/local-art.json`): 2–10 KB each instead of 16–300 KB PNGs. Home page weight 5.7 MB → 1.2 MB.
- [x] Season backdrop: sharp WebP (640 / 1320 px, 24–100 KB vs a 170 KB JPG), static markup in index.html so it paints before the app bundle, preloaded at high priority. It is the LCP element: 3.6 s → 1.1 s on a throttled phone.
- [x] App stylesheet no longer blocks first paint (Vite plugin: preload + onload, noscript fallback); `#root` stays hidden under the boot splash until React paints, so the server HTML never reflows on screen.
- [x] CLS 0.16 → 0: the comp list and the stats table remount (fade in) when live numbers re-sort them instead of moving rows.
- [x] Home FAQ fetches its live numbers only when scrolled near (4 requests moved off the first load) and lost its card frame.
- [x] Route chunks warm on `requestIdleCallback` after `load`, skipped on Save-Data / 2G / 3G.
- [x] Fonts: latin + vietnamese subsets only (latin-ext dropped).
- [x] Contrast: faint text `#6B7280` / `#6E7787` → `#848B98` (≥ 4.6:1 on table and hover surfaces), tab counts lighter.

Lighthouse on production after the overhaul (simulated mobile / desktop; perf · a11y · best practices · SEO):

| Page | Mobile | Desktop |
|---|---|---|
| Home (before) | 58 · 100 · 100 · 100, LCP 5.6 s, CLS 0.16, 5.7 MB | – |
| Home | 87 · 100 · 100 · 100, LCP 2.7 s, CLS 0, 1.2 MB | 95 · 100 · 100 · 100 |
| Stats | 81–97 · 100 · 96 · 100 (LCP varies 1.8–4.7 s in Lantern) | 98 · 100 · 100 · 100 |
| Database | 96 · 98 · 96 · 100 | 100 · 99 · 100 · 100 |
| Tools | 97 · 99 · 96 · 100 | 95 · 99 · 100 · 100 |
| Champion page | 100 · 100 · 100 · 100 | 93 · 100 · 100 · 100 |

Measured in a real Chrome with 1.6 Mbps / 150 ms / 4x CPU throttling: home LCP 1.06 s, CLS 0.
Remaining by design: mobile "font-size" (dense tables use 10–11 px labels) and "valid-source-maps"
for the dataset chunk (the source map would publish the whole app source; skipped).

## Phase 7: SEO, QA, deploy
- [x] One H1 per route (added on Stats, Database sections, Team Builder); heading levels fixed on Database and Tools (h3 → h2, h4 → h3); canonical / hreflang spot-check on production.
- [x] Responsive overflow audit: 11 routes × 360 / 390 / 768 / 1024 / 1440 px, 0 horizontal overflow; header overlap check 320–1536 px in vi / en / es / pt-br, 0 overlaps.
- [x] `npm run check`, deploy, smoke test, final report.
