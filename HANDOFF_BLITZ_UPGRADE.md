# MASTER HANDOFF DOCUMENT — MetaTFT Local Platform & Blitz.gg UI/UX Upgrade

## 1. Project Location & Runtime Environment
- **Project Root**: repo root
- **Development Mode**: **100% LOCAL DEVELOPMENT FIRST** (`http://127.0.0.1:5174/`). Do **NOT** deploy to Cloudflare yet (`wrangler deploy` is paused until local UX is finalized).
- **Node / Tooling PATH**:
  ```bash
  export PATH="$HOME/.nvm/versions/node/v22.20.0/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
  cd metatft-web
  npm run dev -- --port 5174 --host 127.0.0.1
  npm run build # tsc -b && vite build (currently passes in ~1.8s with 0 errors)
  ```
- **Environment Secrets**: `.env` / `.env.local` already contains valid server-side `RIOT_API_KEY` (and optional `GEMINI_API_KEY`). **Never** expose API keys to client bundles or logs.
- **Database**: Local SQLite (`node:sqlite` WAL mode) at `data/metatft.db`, pre-populated with **63 live `VN2` Challenger matches (`498` boards, `32` comp clusters, `316` Bayesian-shrunk entity stat rows)**. Also dual-wired to Cloudflare D1 (`src/lib/db/d1Adapter.ts` + `worker/index.ts`) for future deployment.

---

## 2. Current Codebase Architecture & Completed Features
- **Tech Stack**: Vite 6 + React 19 + TypeScript + Tailwind CSS v4 + Framer Motion + Hono / Vite Middleware (`server/apiPlugin.ts`) + `@resvg/resvg-wasm` (`1200x630` dynamic `/api/og` PNG cards).
- **Dataset (`src/data/tft-set18.json` & `src/data/gameData.ts`)**:
  - Complete bilingual (`VI` + `EN`) **TFT Set 18 (*Đại Ngàn Kỳ Bí / Enchanted Wilds*, Patch 18.7)** dataset synced from CommunityDragon: `65` playable champions, `36` traits, `189` items (`108/108` live Riot `DA_*` item aliases resolved), `546` augments, `204` wisps, `45` portals.
- **Core Modules Already Built & Working**:
  1. `src/App.tsx` + `src/components/Navbar.tsx` + `src/components/CommandPalette.tsx` (`⌘K`):
     - Sticky header (`position: sticky; top: 0`), `VI | EN` instant toggle, custom Region (`VN2`, `KR`, `NA1`, `EUW1`, `OC1`, `JP1`) & Rank (`Challenger+`, `GM+`, `Master+`, `Diamond+`) popovers, code-split `React.lazy` chunks + `300ms` idle & hover prefetching.
     - URL-synced 5-entity detail router (`?detail=comp|unit|item|trait|augment&id=...`) with Browser Back/Forward (`popstate`).
  2. `src/components/comps/MetaCompsPage.tsx` + `ItemBagOptimizer.tsx`:
     - 32 Challenger Meta Comps, 10-component Item Bag optimizer, 1-click Riot Team Planner code copy, Compare 2–3 comps modal, Focused Comp spotlight, and 4-tab expanded drawer.
  3. `src/components/explorer/StatsExplorerPage.tsx`:
     - Empirical Bayes (`k=10`) tiering, sample size filter (`≥5`, `≥15`, `All`), conditional `withUnit`/`withTrait` Delta Explorer, `#1→#8` sparklines.
  4. `src/components/builder/TeamBuilderPage.tsx`:
     - Side-by-side `4x7` `<HexBoard />` + `65` Champion Shop Cards (portrait + rarity bottom cost bar) + `10x10` Component Recipe Matrix (including Spatula & Frying Pan) + dynamic `/api/og` PNG card generator.
  5. `src/components/players/PlayerLookupPage.tsx`:
     - Live Riot `ACCOUNT-V1` + `TFT-LEAGUE-V1` + `TFT-MATCH-V1` lookup (`Asta1 nè#0497` etc.), 20-match placement strip, playstyle radar, AI Leak Finder, and expandable 8-player lobbies.
  6. `src/components/database/DatabasePage.tsx` & `src/components/tools/RankToolsPage.tsx`:
     - Champions, `12x12` Origin×Class Trait Matrix, `10x10` Item Matrix, Wisps, Augments, Spot Analyzer, Augment Coach, Rolldown Calculator.
  7. **5 Interconnected Detail Pages (`src/components/details/`)**:
     - `CompDetailPage.tsx`, `ChampionDetailPage.tsx`, `ItemDetailPage.tsx`, `TraitDetailPage.tsx`, `AugmentDetailPage.tsx`, `EntityDetailRouter.tsx`, `detailTypes.ts`.
  8. **Custom Visual Assets Already Generated**:
     - Brand: `public/favicon.svg`, `public/brand/metatft-logo.svg`, `public/brand/metatft-mark.png` (transparent `256x256`).
     - TFT Art & Gold: `public/art/tft-set18-banner.jpg`, `public/art/tft-arena-stage.jpg`, `public/art/tft-gold-coins.jpg`, `public/art/tft-portal-banner.jpg`, `public/ui/tft-gold-coin.svg`, `src/utils/tftGold.ts` (`1★=1x, 2★=3x, 3★=9x` board gold math).

---

## 3. NEXT MISSION: Adopt Blitz.gg (`https://blitz.gg/vi/tft/set19/comps?comp=8`) UI/UX, Branding Polish, Smoothness & Micro-Controls

All reference screenshots captured from `https://blitz.gg/vi/tft/set19/comps?comp=8` are saved locally in:
`docs/blitz-reference/` (local only, not in git):
- `step_6_shot_1.png` & `step_8_shot_1.png`: Top Branding, Sub-nav, Filter Inputs/Selects & Expanded Comp Header/Body (`?comp=8`)
- `step_12_shot_1.png`: Expanded Comp 2-Column Body (Board Variations, Win Conditions, 4x7 Hex Grid, Leveling Strip, Component Priority `x3/x2/x1`) + Collapsed Comp Rows
- `step_14_shot_1.png`: Open Custom Dropdown / Option Popover (`#16181F`, `✓` active checkmark, `#2A2E39` active row)
- `step_14_shot_2.png`: Focused Search `<input>` (`1px solid rgba(255,255,255,0.55)` surgical focus border, zero garish neon ring)
- `step_19_shot_1.png`: Champion Tooltip (`Ezreal` — `96px` faded splash banner + top-right gold cost pill + stacked Trait icons/names + `Trang bị hàng đầu` 6-item row)
- `step_19_shot_2.png`: Item Tooltip (`Vô Cực Kiếm` — `40px` icon + `[Comp A] + [Comp B]` recipe strip + bold effect callout + muted stat explanation)
- `step_19_shot_3.png`: Trait Tooltip (`Encore` — concise description + vertical `[2]`/`[4]` colored threshold badges + effect values)

### Exact Blitz.gg Design Tokens & Micro-Component Specs to Implement:

#### A. Multi-Tier Cool Charcoal Surface Hierarchy & Hairlines (Replace harsh `#1E2636` blue-boxes with Blitz's refined `rgba(255,255,255,0.06..0.12)` alpha hairlines!)
- **L0 Top Global / Brand Bar**: `#0B0C10`
- **L1 Main Page Canvas**: `#111318` / `#13151B`
- **L2 Primary Comp Cards & Panels**: `#181B22` with `1px solid rgba(255,255,255,0.08)` border (`rounded-[10px]` / `rounded-[8px]` — note: update previous `6px` cap if needed so Blitz's smooth `8px–10px` card & control radii shine!).
- **L3 Nested Sub-Cards** (Board Variation rows, Leveling stage tiles, Carry/Item priority cards, Hex container): `#1D2028` / `#1F222B` (`rounded-[8px]`, `1px solid rgba(255,255,255,0.06)`).
- **L4 Interactive Controls, Segmented Active Pills & Open Triggers**: `#252934`–`#2B303C` with subtle elevation.
- **Typography & Tabular Metrics**: Crisp geometric sans (`Inter` / `Be Vietnam Pro`), `tabular-nums`, standout Avg Place in cyan-teal `#2DD4BF` (`<= 4.15`), warm gold `#F5A623` / `#EAB308` for active Set indicator & S-Tier shield, muted labels `#9CA3AF` / `#6B7280`.

#### B. Blitz-Grade Reusable Form Primitives (`<TftInput />`, `<TftSelect />` / Option Popover, `<TftSegmented />`)
Build dedicated shared primitives in `src/components/primitives/` and replace raw `<input>` and native `<select>` across **ALL** pages (`Navbar`, `MetaCompsPage`, `StatsExplorerPage`, `TeamBuilderPage`, `PlayerLookupPage`, `DatabasePage`, `RankToolsPage`):
1. **`<TftSearchInput />`**:
   - Height `36px–38px`, `rounded-[8px]`, `#181B22` fill, `1px solid rgba(255,255,255,0.10)` default border, hover `rgba(255,255,255,0.22)`, **focus `1px solid rgba(255,255,255,0.55)`** (crisp surgical white/silver hairline like `step_14_shot_2.png`, plus clear `×` button when non-empty and optional `⌘K` keycaps in `#262A34`).
2. **`<TftSelect />` (Custom Animated Dropdown & Option Menu — ZERO native `<select>` anywhere!)**:
   - Trigger: `36px–38px` height, `rounded-[8px]`, `#181B22` fill (`#262A34` when open), `1px solid rgba(255,255,255,0.10)`, optional leading icon + muted prefix (`Sắp xếp theo:`) + bold current label + smooth `180deg` rotating chevron (`transition-transform duration-150`).
   - Popover Menu (`step_14_shot_1.png`): Portal/floating `#16181F`, `1px solid rgba(255,255,255,0.12)`, `rounded-[8px]`, `p-1.5`, `shadow-[0_12px_32px_rgba(0,0,0,0.65)]`, Framer Motion `opacity: 0->1, y: -4->0, scale: 0.98->1` (`120ms` ease-out).
   - Option Row: `h-[34px] px-2.5 rounded-[6px]` — selected option gets `#2A2E39` background, `#FFFFFF` font-semibold text, and right-aligned crisp `✓` checkmark!
3. **`<TftSegmented />` (Pill Track Switcher)**:
   - Track: `#13151B`, `p-[3px]`, `rounded-[8px]`, `1px solid rgba(255,255,255,0.06)`.
   - Active Pill: Framer Motion `layoutId` sliding `#2B303C` pill (`rounded-[6px]`, `#F9FAFB` bold label, `shadow-sm`).

#### C. Blitz-Style Comp Card Header, Splash Mask & `?comp=` Two-Column Expanded View (`MetaCompsPage.tsx`)
1. **Comp Header Strip (Collapsed & Expanded)**:
   - Right-side **subtle blurred Carry Champion Splash Art** (`carryChamp.splashIcon`) masked smoothly from `0%` opacity on the left to `~22%` on the right under `#181B22` gradient scrim!
   - Left: S/A/B Shield Badge + Bold Title + Trait summary pills (`icon + count`).
   - Right: Playstyle pill (`Slowroll - Cấp 6` / `Fast 8`), Board Gold pill, 3 Augment mini-icons, 4 crisp KPI columns (`Hạng TB` in `#2DD4BF`, `TL Chọn`, `Hạng 1`, `Top 4`), Team Planner export square button (`36x36`) + Expand chevron (`36x36`).
   - **Unit Strip Grouping**: Group units cleanly into **`Trấn Phái` (Core)** vs **`Linh Hoạt` (Flex / Support)** with subtle top micro-rule labels (`48px` square portraits, `6px` radius, cost-colored `1.5px` border, floating stars, 3 bottom items).
2. **Expanded Comp Body (`Bắt Đầu Nhanh | Trang Bị | Tướng | Tiêu Vàng` folder tabs)**:
   - **2-Column `Bắt Đầu Nhanh` (Quick Start) Layout** (`47%` Left / `53%` Right, matching `step_8_shot_1.png` & `step_12_shot_1.png`):
     - **Left Column**:
       1. `<TftSegmented />` (`Đầu Game | Cấp Độ | Linh Hoạt`) + `Cấp 4..Cấp 10` pill strip.
       2. **Clickable Board Variation Rows (`#1D2028`)**: Clicking a variation updates the right-hand `4x7` HexBoard live (`Bàn cờ hiện tại` vs `👁 Nhấp để xem bàn cờ`)!
       3. **Điều Kiện Thắng (Win Conditions)**: Grid of key 3★/2★ upgrades, emblems, and items stamped with corner `S`/`A`/`B` badges.
     - **Right Column**:
       1. Crisp `4x7` Hex Positioning Grid (`#1E212A` hexes, `#2A2E38` borders, cost-colored unit hexes).
       2. **Lên Cấp (Leveling Timeline)**: 6 compact stage cards (`Cấp 4`..`Cấp 9` with stage `2-1`, `2-5`, `3-2`, `4-2` + gold roll budget).
       3. **2-Column Footer**: `Ưu Tiên Trang Bị` (base component icons with `x3`/`x2`/`x1` corner count badges!) beside `Tướng Chủ Lực` (top carry portraits + 3-item BiS).

#### D. Blitz-Style Splash & Recipe Tooltips (`src/components/common/TftTooltip.tsx`)
- Upgrade `PortalTooltipShell` with smooth GPU entrance (`opacity: 0->1, scale: 0.97->1`, `110ms`), `#151821` surface, `1px solid rgba(255,255,255,0.12)`, `rounded-[10px]`, `shadow-[0_14px_36px_rgba(0,0,0,0.68)]`:
  - **Champion Tooltip** (`step_19_shot_1.png`): `92px` cropped `champ.splashIcon` top banner with bottom & left dark gradient scrim, bold Champion Name, top-right Gold Cost pill, stacked Trait icon+name rows, crisp ability summary, and bottom `Trang bị hàng đầu` 6-item strip + click-to-detail link.
  - **Item Tooltip** (`step_19_shot_2.png`): `40px` `rounded-[6px]` item icon + Title + inline `[Comp A] + [Comp B]` mini recipe icons + bold passive callout + stat breakdown.
  - **Trait Tooltip** (`step_19_shot_3.png`): Title + concise mechanic text + vertical `[2] / [4] / [6]` colored threshold badges paired with breakpoint effects.
