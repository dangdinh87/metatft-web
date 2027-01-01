# MetaTFT VN design system

A dense, flat stats UI. Dark charcoal surfaces, thin alpha borders, one accent per meaning. Tokens live in `src/index.css`.

## Layout

- Content column: `max-w-[1240px]`, centered, `px-3 sm:px-5`. The nav bar spans up to 1440px.
- Never stretch content edge to edge on desktop.
- Season art (`SetBackdrop`, `/art/tft-set18-banner.jpg`) sits behind the top 620px of every page at 26% opacity, masked to the canvas color and vignetted at the sides. It scrolls with the page. Swap the image when the set changes. Cards stay opaque on top of it.
- The header is two solid bands: the brand/filter bar on `#0B0C10`, then the tab row on `#111318` between hairlines. It never turns transparent over the season art (a washed-out header has no structure). Each tab has a 15px line icon (`nav-icons.tsx`); the active tab tints its icon brass and keeps the brass underline. Short-lived labels are static amber text chips, never pulsing dots. Never repeat a label the set picker already shows (the launch tab is "Mùa mới", not "Mùa 19").

- Two-tier header at every width: a 56px bar (logo, set, search, region, rank, language) and a 40px tab row under it that scrolls sideways (`scroll-row`) and keeps the active tab in view. Inline tabs collided with search in long locales (es, pt-br) even at 1536px. Never squeeze the menu into the top bar.
- Phones (<768px, owner 22/12/2026): the tab row is replaced by an app-style bottom tab bar (`mobile-bottom-nav.tsx`): Đội Hình · Bài Dị · Thống Kê · Dữ Liệu · Thêm, groups open a bottom sheet (`common/mobile-sheet.tsx`: spring up, drag the handle down to close, rows stagger in; reduced motion = fade). Its height is `--bottom-nav-h`; floating controls lift by it. The tier list's filters collapse into one "Bộ lọc" button + search, the filters and sort live in that sheet (a wrapped row read "lồi lõm", a 2-column grid of boxes "gê").
- Home-screen app (owner 26/12/2026: the bottom bar sat on the iPhone home indicator): `index.html` adds `viewport-fit=cover` only when the site runs standalone, so `env(safe-area-inset-*)` is real there and stays 0 in a browser tab. Anything fixed to the bottom pads with `--bottom-nav-inset` (in the bar) or `env(safe-area-inset-bottom)`; the body carries the side insets for landscape.
- Phone tables (owner 26/12/2026: "page thống kê trên mobile làm rất tệ"): no sideways scroll and no scroll box inside the page. A phone row keeps the name plus the two or three numbers people compare; the rest is on the page a tap opens (`explorer/stats-phone-list.tsx`, the ladder in `PlayerLookupPage`). Filters: "Bộ lọc" button + search on one line, one quick filter strip under it, everything else in the sheet.
- Ladder (`players/ladder-table.tsx`, `ladder-comps-view.tsx`; owner 28/12/2026: "ko cần to như vậy, người ta quan trọng là các chỉ số và user top chơi bài gì", then "bị lệch quá nên ko đẹp" and "học hỏi chứ ko làm bừa"). Measured on metatft.com, tactics.tools, op.gg, lolchess and u.gg: every row the same height (36 to 60px), a 24 to 36px picture on the middle line of the row, no podium, no wings. Ours: 56px rows, 32px picture, and picture, name, numbers and comp on one line. One opaque panel: low title, "Top {region} đang chơi gì" (share of games, players, average place; each opens its guide), then rank, player, LP, games, top 4, average place of the last days, two most played comps. A comp name takes one line at every width: where two do not fit, the second comp is its picture. Under 768px a row is a grid, the comp under the name, its text on the name's left edge.
- Ranked art beside a name: the plain profile picture, with the tier crest in the line of the tier (op.gg, lolchess). The client's wings only work above a centred name (metatft.com, tactics.tools); beside one they push the picture below the line of the text.
- Player page (`player-profile/`, same feedback): a low head (picture 80px, name, crest + tier + LP, place on the server) with the numbers in two groups, each under its sample, everything on one middle line, and the same 16px inside every panel so left edges match ("16 trận gần nhất", "Cả mùa"); right under it a rail (form, units and items, rank history, habits) beside the games. No list of the comps they play above the games: the owner had it removed (28/12/2026), the games already show them. A rail row is a filter: it narrows the games, shows as a chip with its own average, and its count always equals the games it opens. Games are grouped by day. Every board on the page (game row, the 8 of a lobby) has `CopyTeamCodeButton` on it, reachable without opening anything (owner 28/12/2026). The rail never gets a scroll box of its own (`use-sticky-rail.ts`). Say only what Riot sends: no damage, no augments, no LP per game.
- No colour strip on the side of a row or card, and no tint fading in from it (owner 28/12/2026: "tôi nói ko làm style border rồi mà, đây là AI slop"). A place, tier or state is said by its own number, word or icon in colour.
- No comp name on the player page (owner 28/12/2026: "đặt tên bậy bạ quá", then "các web khác có show tên ko, ko thì thôi bỏ"): metatft.com and lolchess name none in a match history. A row leads with when it was played; the board speaks for itself. The ladder does say what each player plays: a champion that is on the board, with a trait of the comp only if that champion has it ("Ahri", never "Encore Ahri").
- Looked-up players (`lib/players/recent-players.ts`, owner 28/12/2026: "cần lưu lịch sử"): the last 10 stay in the browser. Listed on `/players` before a search and under the Riot ID box anywhere else; never both at once.
- Tab bar labels need their own line height (1.45): `truncate` at `leading-none` cuts the dot of "Dị" and the tail of "g".
- Phone comp rows show every trait crest that fits on one line (`usePhoneCrestFit`: 8 at 393px, 7 at 360px), "+N" only for the rest. Filter strips (cost, item kind, tier) share the row width, so nothing runs past the edge down to 320px.
- Up / down is one mark site-wide: `TrendIcon` ▲ #34D399 / ▼ #FB7185 (news buffs and nerfs, tier moves on comp rows, deltas). Fields stay 16px on touch screens (iOS zoom); their placeholder is 13px like the buttons beside them.
- Phones (<640px): square mark instead of the horizontal logo, icon-only search until 768px, rank shows its crest only below 1024px, the language picker hides below 380px (the footer has one).
- `scroll-row` fades its right edge only while more items sit past it (scroll-driven animation), so a row that fits never fades its last item.
- Comp table: full table from 1280px; 1024–1279px puts name and units on one line with the stat strip below; under 1024px rows stack.
- Hex boards size their hexes from the viewport below 640px (`--hx`), so seven hexes plus the stagger fit a 360px phone.
- Filter bars (comps, stats) use the compact `sm` size: 32px, 12px text, flat fills. Each dropdown names its filter with a grey `prefix` (no colon) and shows the value after it: "Rank Tất cả", "Bậc Tất cả", "Lối chơi Tất cả", "Xếp theo Bậc"; the unfiltered value is always "Tất cả", the menu keeps the full option names. The sort direction is a separate icon button. (Định 08/12/2026: values that name themselves, "Mọi bậc" / "Mọi cách chơi", were hard to read.) Exception: "Đồ đang có" (item bag) keeps its own label, no prefix.
- Nothing may push the page wider than the viewport at 390px. Segmented controls and chip rows scroll sideways instead.

## Surfaces

Each layer sits one step lighter than the layer under it.

| Layer | Token | Value | Use |
|---|---|---|---|
| L0 | `--bg-chrome` | `#0B0C10` | Top nav bar |
| L1 | `--bg-canvas` | `#111318` | Page background, inset wells |
| Drawer | `--bg-drawer` | `#14161C` | Expanded comp body |
| L2 | `--bg-panel` | `#181B22` | Cards, panels, inputs |
| L3 | `--bg-elevated` | `#1F222B` / `#1D2028` | Sub-cards inside a card |
| L4 | `--bg-control` | `#262A34` / `#2B303C` | Open triggers, active pills |
| Popover | `--bg-popover` | `#16181F` | Menus and popovers. `TftSelect` menus use `#1A1D24` (flat, no shadow). Tooltips use `#151821` |

## Borders

- Prefer no card. Lists are one container with row hairlines (comp table), and detail pages stack plain sections split by a hairline (`SECTION` / `SECTION_FLUSH` in `detail-ui.tsx`). Never one card per list item. No boxes around single stats, no bordered chips around numbers, no boxed tags: trait names, "BiS" and status notes are plain text.

- Default hairline: `border-white/[0.08]`. Inside a card: `border-white/[0.06]`.
- Strong: `border-white/[0.14]`. Popovers: `rgba(255,255,255,0.12)`.
- Hover on controls: `border-white/[0.22]`.
- Focus: `border-white/55`, 1px. No glow ring, no colored ring.

## Radius

| Element | Radius |
|---|---|
| Cards, tooltips | 10px |
| Inputs, selects, buttons, sub-cards, popovers | 8px |
| Segmented pills, menu rows, small chips | 6px |
| Badges under 20px | 3–4px |

## Color meaning

| Color | Meaning |
|---|---|
| `#2DD4BF` teal | Avg place at or below 4.15 |
| `#F5A623` amber | Gold cost, S grade, active set |
| `#F5C451` | Comp names |
| `#10B981` green / `#F43F5E` red | Better / worse placement delta |
| Cost colors (`getCostColor`) | Unit borders, 1 to 5 cost |
| Trait styles | Bronze, silver, gold, prismatic crests |
| Placement 1 / 2–4 / 5–8 | Amber `#F5A623` / neutral `#9CA3AF` / dim `#3A3F4B`. Never a rainbow per placement. |
| `#D4A853` brass | Brand logo, primary "Xếp bài" button, and the gold "Chép mã game" of a comp (`btn-primary`; gold ink only on its closed row) |

Text: primary `#F3F4F6`, body `#D1D5DB`, muted `#9CA3AF`, faint `#848B98` (the dimmest text that still clears WCAG AA 4.5:1 on `#181B22` and `#1F222B`; never go darker for text).

## Type

- UI: Be Vietnam Pro. Numbers: JetBrains Mono with `tabular-nums` (`.font-mono-num`).
- Oswald with caps: logo wordmark only (`.font-brand-wordmark`). Page headings use `.font-tft-display` (Be Vietnam Pro 700, sentence case).
- Sizes: card title 14px, body 12–13px, labels 10–11px. KPI values 14px.

## Primitives

Use these instead of raw elements. All live in `src/components/primitives/`.

- `TftSelect`: replaces every `<select>`. Flat: a borderless 32–36px trigger (fill `#181B22`, hover `#1F222B`, open `#262A34`), optional `prefix` and `leadingIcon`, a portal menu that opens downward on `#1A1D24` with no border and no shadow, edge-to-edge rows (no inner padding), keyboard support. The selected row is tinted with the option's `accent` and marked by two corner brackets (no check mark); the rank picker passes each tier's crest colour. Options accept an `icon` (trait crest, champion square).
- `TftSearchInput`: search fields. Clear button, optional ⌘K keycaps, Escape clears.
- `TftSegmented`: 2 to 7 mutually exclusive options. The active pill slides with a shared `layoutId`.
- `PlaceDelta`: placement delta. Up caret for better (negative), down caret for worse. Inherits color from its parent. Never print "Δ" next to a number.
- `RankCrest` (Navbar.tsx): official TFT ranked crests from `public/icons/ranks/` (iron … challenger).
- `ShareCardDialog` (`common/share-card-dialog.tsx`, `comps/use-comp-share.tsx`): "Chia sẻ" of a comp on every page and size (tier list row, drawer, full-screen view, comp page, Emblem Lab, team builder). One press copies the link and opens the comp's 1200×630 picture: copy it (desktop), send it to an app (phones), or download it. While the server draws it (1 to 4 s) the board assembles itself in its place (`common/share-card-preview.tsx`): hexes ripple in, units land one by one (75ms apart, soft spring), a wave crosses the empty hexes until the picture fades in over the same coordinates (`lib/og/share-card-layout.ts`) and one band of light crosses it. The board always finishes landing first. Reduced motion: board still, picture fades. The same card is the link preview on Facebook, Zalo and Discord (`/og/comp/…`, `/og/build/…`).
- `CopyTeamCodeButton` (`common/copy-team-code-button.tsx`): the ONLY button that copies a team code to the clipboard, on every page. A comp's own button is gold (`primary`, owner 29/12/2026): on its closed row a bare 32px icon in gold ink that fills with gold only when pressed (a filled one on every row shouted), the labelled gold button once it is open; the icon hides then. Everywhere else (small boards, match lists, other pages) it looks like its neighbours at rest: a bare icon, or the page's own ghost button where it has a label. Never enlarge it or give it a row of its own. All the emphasis is motion after the press: portraits of the nearest `[data-copy-scope]` fly into the button (420ms, 26ms apart, at most 10), the amber of a pinned pin (`#F5A623` on its 14% tile) wipes across it, the tick draws itself. No green: a green tile with a dark tick looked foreign on this page (owner 27/12/2026). No toast; screen readers hear it through `lib/ui/announce.ts`, and the tooltip says what to do in the game. Success shows only after the clipboard really has the code; a blocked clipboard opens the manual sheet instead. A second press restarts it, never disables it. Reduced motion: colour and fades only.
  - `primary` (the bar of an open comp, a comp's page): the one filled button there; its neighbours have no tile. It never leaves its gold face: portraits fly in from the `[data-copy-scope="team"]` parts of the common `[data-copy-lineup]` (row portraits, or the final board's hexes), a glow builds while they land, then one ring and 14 small gold hexes leave its edge (`burstAround`, `lib/ui/fly-faces.ts`) and the label rolls over to "Đã chép mã". While a row is open its header hides the copy and share icons the bar already has. On phones it fills the rest of the bar. Reduced motion: the label only cross-fades.
- `TacticalStateView`: empty/error state. One line, optional hint, optional reset button. No illustration, no card.
- `detail-ui.tsx`: `SECTION`, `SECTION_FLUSH`, `Panel`, `SectionHead`, `Stat`, `StatBlock`, `EstimatedTag` (dotted-underline muted text, not a pill), `PlaceBars`, `Games` for detail pages.
- `ChampPortrait`: reserves the 12px star row only when `stars` is passed (board lineups). Picker grids and rosters omit it. Pass `onClick` when the tile selects something, or it opens the champion page.
- `CostSegmented`: champion cost filter. One segmented control; each cost shows the gold glyph tinted in its rarity colour + the number, the chosen cost lights up in its colour (tinted fill, 1px ring, 2px bottom bar). Cost 7 (Set 19 unlockables) is PRISMATIC like the "Kim Cương" trait tier, as on the in-game shop card: `COST7_PRISMATIC` (conic pastel sheen sampled from the client's `trait-chromatic` texture: ice #A7E9FF, lavender #CEB4FF, pink #F498F4, cream #F5FED7, mint #C0FCC1) on cost pills (`getCostFill`, dark ink #1E1438), portrait rings and the lit filter option; solid fallback lavender #CEB4FF. Never the 5-cost gold (Định 08/12/2026).
- Gold glyph: ONE icon site-wide, `TftGoldStackIcon` = two flat overlapping round coins (Riot's client gold icon shape; every big TFT site uses it). `TftGoldCoinIcon` is the same glyph pre-tinted gold. Never draw a hexagonal or bevelled coin (Định 08/12/2026: "đồng nhất").
- `TftStatIcon`: Riot's tooltip stat glyphs from `public/icons/stats/` (ap, ad, as, hp, armor, mr, mana, crit, critdmg, range, omnivamp, dmgamp, durability).

## Comp table

- All comps sit in one bordered container, rows split by hairlines. One header row names the columns; the stat headers (TB, TL chọn, Hạng 1, Top 4) sort the list. Rows never repeat these labels on desktop.
- Collapsed row: about 90px. Solid `xl` tier tile (user decision: tier is the most important signal, so no `soft`/tinted tone and no outline here), white name, trait crests with counts, playstyle and gold cost on the left. Core units, a hairline, then flex units in the middle. Four right-aligned KPIs and the action cluster on the right: one line of quiet 32px icon buttons (like where the row has one, copy, link, pin, open).
- Taps answer fast because a row draws only what changed (28/12/2026, bài dị open 208 → 128 ms, close 296 → 88 ms at 4x CPU, old and new build measured in turns): the row shell (`CompLedgerRow`) holds the open state, `CompRowFace` and `CompRowStats` are memoized and get plain values or stable functions, never an object or arrow made in the render. A row builds the phone or the wide lineup (`useBelowSm`), not both with one hidden in CSS.
- The comp's NAME links to `/comps/<id>`; the rest of the row opens the drawer. A bài dị has no page, so its name opens the row (owner 27/12/2026).
- Pin: an upright pushpin, outline at rest; pinned = solid amber on a 14% amber tile. No tilt, no glow. Phones pin from the open row (a closed row has no room), and a pinned row carries a small amber pin before its badges. A pin outlives the daily rebuild: when its id is gone, the listed comp closest to the pinned lineup stands in and says "Thay cho … bạn đã ghim". One line under the badges says what moved since the last visit ("Từ 25/12: A → S, TB 4.41 → 4.24"), only for a tier change or 0.10 of average place, never across servers or ranks (`lib/comps/pinned-comps.ts`).
- Empty search box: "Vừa xem" (the last comps opened or copied, three at most) above the most played units.
- `/bai-di` shows no stats on a row (too few games to mean anything), only the like count on wider screens. Phones: the heart without its number beside the copy button, and every video link the comp has. `/` and `/bai-di` never share an open row: `expandedId` resets with the view and `?comp=` is dropped, or the other page comes up dimmed.
- The carry's splash sits behind the right side at 13% opacity, masked to transparent on the left.
- The open comp gets a lighter surface (`#20242D`) and a full 1px amber ring (rounded 10px) that fades in; the other comps dim to 40% (hover restores).
- Units sit in two labeled groups, "Tướng chính" / "Có thể thay" (Core / Flex), label only, no hairline.
- Playstyle is a solid badge: Fast amber tint, Slow Roll teal tint, no border. Board gold cost uses the gold glyph (`TftGoldStackIcon`).
- Search reads what the words mean (`comp-query.ts`: names, slang, typos, whole sentences), over every level's board. Comps with everything asked come first, the unit or trait they are built around before the ones that only carry it. What was asked for is always on the row (owner 27/12/2026, `comp-search-board.ts`): the row draws the most played real board that has the unit (10+ games, chip "Bàn Cấp 8", the drawer opens on it), a unit no such board has stands in front of the lineup under "Đầu game" / "Cấp 7" / "Có thể thêm", and searched units wear the amber ring. A comp that held the unit in under 10 games is listed only when no comp has better. "Thiếu" names what a comp lacks; one line above the list speaks up only when a word was guessed or no comp has everything.
- Trait order (`lib/trait-order.ts`, `orderTraits(traits, compName)`): traits named in the comp's title come first, in title order; then by colour, breakpoints reached and unit count. "Ngoại Đạo Qiyana" opens with Ngoại Đạo, not with K/DA for having more units (owner 27/12/2026). Display only: `calculateSynergies` keeps its own order because comp naming depends on it. No "now playing" strip on the tier list: the owner removed it 27/12/2026.
- Team builder: picking a unit or an item never moves the board or the picker. The "Đang đặt …" line covers the shop odds (absolute); it does not take a row of its own (owner 27/12/2026).
- Team builder, few things at once (owner 29/12/2026: "rối, nhiều thông tin, nhiều nút"): the toolbar has the name, copy code, save, "⋯" and "Chia sẻ"; a new action goes into "⋯" (`builder/builder-menu.tsx`) with its name. Traits not active yet wait behind one line, the board check lists only what is missing, Smeech shows only while he is within reach.
- `HexBoard` has ONE look and no size variants (owner 01/01/2027: "bàn cờ sao ko dùng component chung"): the quick start, Xếp vị trí, the comp page and the team builder draw the same tiles, stars and items; the hex width fits the column.
- Team builder board: the hex frame always carries the cost colour; "selected" is a white ring outside it, never gold (gold is a 5-cost). The hovered hex rises above its neighbours; stars and items stay inside their own hex.
- Team builder, "Gần với đội nào": from three units on, two listed comps with average place and the units still missing. Under the board on a computer, last on a phone, so nothing above it moves. Always several comps, read off units only: Riot's policy forbids advice that reacts to gold, HP or round. "Xếp đội này" replaces the board and offers "Hoàn tác".
- Expanded: folder tabs, then the "Bắt Đầu Nhanh" body in two columns (47/53). Keep the open card under one viewport height at 1440×900.

## Tooltips

- When they open (`primitives/tooltip-timing.ts`, owner 27/12/2026: who wants the explanation waits, who clicks does not need it): the pointer rests 500ms on the trigger; a neighbour then opens quickly while the player is reading. A press closes the card and keeps it away until the pointer leaves, also on a unit that just landed under it. Never give one trigger a shorter delay of its own. Keyboard focus opens at once. A hint on a button or a link waits 2 s, also right after a neighbour's hint (`BUTTON_HINT_DELAY_MS`): the pointer is there to press (owner 27/12/2026: "nếu user chỉ muốn click").
- Team builder: no hover cards at all (`data-tooltip-cards="off"` on the page root, owner 27/12/2026). What the player must know is written on the page: names under the champion tiles, the readout line above the item grids. Only icon-only buttons keep their one-line label.
- Champion: 112px splash banner with name, cost pill and trait rows over it, then items, stats, ability (2 lines).
- Item: 40px icon, `[A] + [B]` recipe, then the passive.
- Trait: description, then one row per breakpoint. When the dataset has no numbers for a breakpoint, show the unit range ("2–3 tướng").
- One scroll container per tooltip. Never nest a scrolling section inside it.

## Motion

- Animate `opacity` and `transform` only. Do not animate `height`, `width` or `top`: each frame reflows every card below.
- Durations: menus 120ms, tooltips 110ms, drawer 180ms, tab content 120ms.
- Respect `prefers-reduced-motion` (`motion-reduce:transition-none`).
- Set switch: no page reload. The page re-renders under the new set inside a View Transition (nav cross-fades 220ms, season art dissolves 420ms, content fades out and rises in). See `switchActiveSet` in `src/data/set-registry.ts`.

## Loading

One shape per case. Primitives live in `primitives/loading-states.tsx`, screen-shaped skeletons in `common/page-skeletons.tsx`.

| Case | Shape |
|---|---|
| First load over the network | `Skeleton` blocks shaped like the real rows (same row height, padding, hairlines), wrapped in `DelayedReveal` |
| Reload with data on screen (region switch, live stats replacing the baseline) | Keep the data, unfaded. `FrameProgressBar` on the top edge of that frame |
| Button that starts work | `ButtonSpinner` in place of the label or icon. The button keeps its width |
| Picker whose new value loads data or a page (region, language) | `TftSelect busy`: a spinner takes the chevron's place until the data lands (`useBusyUntilDataLands`) or the new language page arrives (`switchingLocale`) |
| Detail pages (static stats first, live numbers after) | Render the static data at once; one `FrameProgressBar` on the page's top edge while live requests run (`useTrackLiveLoad` in `details/detail-live-loading.tsx`) |
| Share picture (server draws it, up to ~5 s) | The board sketch, dimmed, with "Đang tạo ảnh" and a slowing bar inside the frame; `ButtonSpinner` in the main button. Failed: a line with "Thử lại" |
| Comp list (static first, live after) | Render the static data at once, swap silently |

- Skeletons and bars show after 300ms and stay at least 500ms (`useDelayedLoading`). Before 300ms the frame keeps its height and shows nothing.
- First load: only what the screen shows may use the network early. The home page's numbers are asked for in `index.html` (`__earlyComps`); analytics and other pages' code wait for the pictures on screen (`__afterPictures`); a list skeleton is as tall as the list, or the browser fetches the pictures at the page's foot first (28/12/2026, slow 4G: first comp 9.5 s → 5.3 s).
- Skeleton blocks are a light overlay (`white/5`) with a faint light sweep, never darker than the card. Vary text-line widths.
- Never a lone spinner in the middle of a page, never "No data" while still loading, never fade old data while reloading.
- Each skeleton has an `sr-only` `LoadingStatus` line.
- A page or article skeleton is at least one screen tall (`min-h-svh`), and what follows the loading part (sources, related articles) waits for it. A shorter one shows the footer, which then jumps away: layout shift was 0.64 on articles, 0.001 after (28/12/2026). A block that fills in later keeps its place while it loads (champion page, "Đồ hay lên").
- A list that opens on bundled data and is then replaced from the API must not swap its first entry under the reader: hold a skeleton, for 2.5 s at most (`NewsListPage`).

## Data honesty

- Show a number only when the app sampled it. Board variations, S/A/B grades and leveling steps derive from the comp's own board; label them as such and show no fake sample counts.
- Use "—" for a missing value.

## Copy

- Short labels: "Chi tiết tướng", "Chép link", "Mở Xếp bài".
- No trailing arrows on buttons. Keep "→" only for real transitions ("Cấp 5 → 6", "Roll → 0v").
- No em dashes in UI strings. Split the sentence or use a colon.
- Sentence case for every label, heading and button ("Ưu tiên trang bị", not "Ưu Tiên Trang Bị"). Keep capitals for proper nouns: champion, trait, item and rank names.
- No `uppercase` utility and no all-caps strings in the UI. ALL-CAPS strings in code are matching keys only.
- Say "đội hình" or "hướng dẫn", not "giáo án" (one exception, the owner's own words for `/bai-di`: "giáo án lạ"). Never "pháp sư Trung Hoa" or "server Trung".
- One word per thing on every tab: the sample unit is "trận" ("{pct}% số trận"), never ván, bàn or đội hình; "Đầu game", not "Đầu trận"; "vòng 2-3", not "Stage"; "Khi nào nên chốt bài"; "Đi chợ nên lấy"; "Đổi góc". Never "cốt lõi" for a unit or an item (Lõi = augment).
- How to use a code, always this sentence, with the names the Vietnamese client shows: "Mở game, vào Chuẩn Bị Đội Hình rồi bấm Dán Đội."
- No hype words ("tối ưu nhất", "mạnh nhất", "ultimate", "powerful").

## Interaction

- Destructive actions (clear board, delete saved build) confirm inline: the button turns into "Xóa? / Hủy", reverts after 4s or on Escape, then offers "Hoàn tác". Never `window.confirm()`.
- Icons carry data or an action. No decorative glyphs next to titles or labels. Icon buttons are neutral (`#9CA3AF`), and a toggled state uses amber.
- Scrollbars: thin, transparent track, rounded white/12% thumb (global in `index.css`). Scroll areas that sit next to a fixed grid use `scrollbar-gutter: stable`.

## Banned

- Inter, Roboto, lucide-react.
- Native `<select>`, glow focus rings, gradient text.
- Cards nested more than two levels (card → sub-card).
- Decorative background orbs or sparkles. (Season art in `SetBackdrop` is the one allowed backdrop.)
- Promo banners repeated on every page.
- "#" before avg place, "Δ" next to numbers, mono font on words.

## Comp drawer and comp page · Trang bị (09/12/2026)

- ONE component (`comp-items-panel.tsx`) and ONE data source (`comp-item-holders.ts`) for the drawer tab and the comp page tab. Never build a second copy.
- **Lên đồ**: one cell per holder in a hairline grid, two cells per row from `lg` (one column left half the drawer empty). Cell = portrait, name (links to the unit), role ("Chủ lực chính", "Đỡ đòn chính", "Chủ lực phụ", "Đỡ đòn phụ"); then up to 3 observed builds (≥ 10 games each, full builds first), one line each on fixed tracks: 3 items · `4.04 (−0.07)` · share bar on ONE scale for the tab + "9%"; then "Thiếu thì thay bằng" + stand-in items (suggestions, not stats), never one the cell already shows (`swapsNotShown`). No builds → just the lineup's items (no "Chưa đủ ván để thống kê" line; a list without enough games is left out). Item icons link to the item page.
- **Đi chợ** is in "Cách chơi" of the comp page (`comp-play-section.tsx`): numbered components, each → the comp's items it builds.
- **Đồ giúp đội về hạng cao hơn** / **Đồ khiến đội về hạng thấp hơn**: one block for item effects (it used to be two that said the same thing, "Mạnh lên khi có" and "Món làm hạng thay đổi"). A row reads "3.56 hơn 0.50 hạng": the comp's avg place with the item, then the gap in words, no arrow or sign. Only items on enough games (max of 20 and 3%).
- **Nên lên mấy sao** lives in the drawer's **Tướng** tab (`comp-units-panel.tsx`): one fixed 56px column per star level present, each cell = avg place over the share of games (stacked, fits 390px), a level only with ≥ 15 boards, best cell tinted.
- Every number on this tab carries a label (section note). Unlabeled numbers were the main complaint.

## Comp drawer · Bắt đầu nhanh (12/12/2026)

Định: "metatft.com xem rất dễ hiểu, web mình rối, nhiều text, tỉ lệ khó hiểu". Tabs: Bắt đầu nhanh · Trang bị · Lõi · Tướng · Xếp vị trí; the five fit a 360px phone without scrolling. "Tiêu vàng" is gone (its leveling path and carousel live in Bắt đầu nhanh, its commit conditions in Tướng). On phones Hướng dẫn / Chép link are icon-only.

- ONE row of stage tabs: "Đầu game" + the levels players really end on, each with only "32% trận". Never an avg place on a level tab: players who reach level 10 are the healthy ones, so "Cấp 10 · TB 1.71" reads as advice.
- Under a level: its observed lineups, avg place only from ≥ 15 boards. Under Đầu game: Cấp 4…7 derived boards, no stars (they are not observed). One line a level: "Cấp N" stands left of the units (owner 01/01/2027: "cấp để ngang đỡ tốn diện tích"); phones keep it above, seven units fill their line.
- Pictures and a few words, never paragraphs (01/01/2027, owner with metatft.com beside ours: "metatft.com làm rất gọn, sao mình làm gớm z ?"). The tab must still hold everything a player asks for (31/12/2026: "cần đầy đủ thông tin cho user"): shorten or draw a fact before dropping it.
- Board rows: portraits with their names on a computer (46px), 36px without names on a phone so seven fit a line.
- Right column, as wide as the board (400px): the picked board and "Đi chợ nên lấy". The board is small (hexes about 45px) and opens no card on hover (`data-tooltip-cards="off"`, owner 01/01/2027: "chỗ này cần nhỏ hơn và ko cho hover tướng"); empty hexes light up only in the builder.
- "Lên đồ" under the boards (never "Ai cầm đồ", owner 01/01/2027: "wording gì chán z"; `comp-quick-holders.tsx`): each holder with its 3 items and role, two a line on a computer. Swaps and numbers stay in Trang bị.
- "Lên cấp: <plan>" across both columns (`comp-stage-steps.tsx`, data `comp-stage-plan.ts`): one column a level with the round, the gold, a note of at most 44 characters and the units that matter there ("Mở bằng", "Cần có" with stars, "Thêm"). It took the place of the leveling line and of the paragraphs "Cách chơi từng giai đoạn". Every listed comp runs from stage 2 to stage 5: `missingCompSections` fails one that does not. Bài dị show level, round and gold, then their hand-written steps.
- Blocks on one screen never disagree (01/01/2027). "Cần có …" and "Chốt bài khi" name units that are on the board at the level the comp rolls at, at the stars they have there (`rollingBoard`, `compCommitUnits`): never a unit that unlocks later, never a 5-cost 2★ players have at 1★. "Thêm" adds one unit per level, from the board the page shows for that level. "Tướng cần mở khóa" covers every unit the strip names. The component row of "Lõi nên lấy" comes from "Đi chợ nên lấy".
- "Lõi nên lấy" (`comp-augment-groups.tsx`) has its own tab "Lõi", not a block in Bắt đầu nhanh (owner 01/01/2027: "phần lõi vẫn để chung ở đây à"). The tab and the comp page show the same thing: four KINDS of augment, each with the reason read off the board ("7 món trong đội ghép từ mảnh này") and up to three examples in their tier colour. Kinds, not a ranked list: a player is offered 3 of 361, and no source has numbers for augments. The Lõi Anh Hùng a comp cannot do without still stands at the top of both tabs. Order comes from `augment-weights-set19.json` (`npm run build:augment-weights` after a set change).
- On a phone the blocks run: boards, picked board, items, leveling, carousel, unlock, contest. The picked board stays right under the tabs so a tap shows.
- No patch-change list in a comp (open row or comp page). "Bản 19.2 đổi gì" stood there from 28/12 to 31/12/2026; the owner removed it. What a patch changed lives in the news.
- Not on this tab: component counts ×5…×1, a "Tướng chủ lực" block with stats ("Lên đồ" names the holders, stats are in Trang bị), S/A/B "Điều kiện thắng" grades (no data behind them).

## Comp page (01/01/2027)

Order = the order a player asks: what does it look like → is it good → how do I play it → who holds what → which augments → how many stars → where do I go if it fails. `CompDetailPage.tsx` loads the data, `comp-detail-body.tsx` draws the page.

- Hero: tier, name, playstyle and the four numbers (Hạng TB, Top 4, Top 1, Tỉ lệ chọn) on one line, then the level tabs with their lineups on the left and the picked board with its traits on the right. One tab bar and one set of boards with the open row: `useStageBoards` + `StageTabBar`. Nine units fit one line at 1280px and up.
- Then five sections, all open, in one column: Cách chơi · Trang bị · Lõi nên lấy · Tướng & sao · Đội dễ đổi sang. `CompSectionNav` sticks under the header, marks the section on screen and carries "Chép mã game" once the top one is out of sight. The tabs of 09/12 ("Ten stacked sections were hard to follow") hid four fifths of the page: the nav keeps what they were for, a way straight to a section.
- A fact is said once. The units that join later are in "Lên cấp", contest numbers in "Khi bị tranh bài", stars in "Nên lên mấy sao". A section with nothing to show is left out with its nav button, never an empty card.
- "Đáng lên sao nhất" answers the star table in portraits (`starBreakpoints`): up to four units on the board whose next star moves the comp 0.8 places or more.
- "Đội dễ đổi sang" (`pivot-comps.ts`): three comps of tier B or better that reuse the most finished items and units, drawn as "Giữ đồ" and "Giữ tướng".
- Phones: only the picked lineup is drawn large, five portraits a line; the star table shows six units, then "Xem thêm".
- The comp page URL is `/comps/<id>` with no `?comp=` (the list's drawer param was carried over, the id appeared twice).
