# Emblem Lab ("Có ấn nên chơi đội nào")

Question it answers: "mid-game I have, or can build, 1–3 emblems: which comp, and who holds them?". Input is the
emblems only (≤ 3, a repeat is a second copy). Output is real tier-list comps of the chosen server and rank.

Replaced on 21/12/2026. The old planner (beam search, /100 scores, invented level paths, items by regex,
17 docs under `docs/ai/emblem-lab/`) assembled boards from scratch: its #1 matched no live comp for most emblems,
it locked every unlockable unit by default and it was pinned to one Data Dragon version. Research and numbers:
`~/DouyinReup/lab/emblem-lab-research/` (10-synthesis, 11-critique).

## Code

| File | Role |
|---|---|
| `src/lib/emblem-lab/emblem-rules.ts` | Rules read from the set data: emblems (`category === 'emblem'`), trait, groups, breakpoints, holders |
| `src/lib/emblem-lab/emblem-finder.ts` | Pure: `findEmblemComps`, `emblemOverview`, `holderBlockForComp`, `builderBoard`, `EMBLEM_FINDER` |
| `src/lib/emblem-lab/url-state.ts` | `?emblem=a,b` read/write; old `el-*` links still open |
| `src/lib/emblem-lab/url-params.ts` | Parameter names only, no imports: App.tsx loads it on every page, so the rules and finder stay in the Emblem Lab chunk |
| `src/lib/emblem-lab/entry.ts` | Prefill id for trait and item pages |
| `src/lib/emblem-lab/emblem-order.ts` | The picker's groups and their fixed order |
| `src/lib/emblem-lab/emblem-holder-fit.ts` | Who an emblem suits, 0..1, from the boards players finish with |
| `src/lib/emblem-lab/emblem-autobuild*.ts`, `emblem-unlock.ts` | Tab 2: the answer · `-config` sizes and weights · `-evidence` numbers from the payload · `-frames` real lineups · `-search` the swaps and holders · what a locked champion needs |
| `src/data/set19-verified-rules.ts` | `supportsEmblemLab`: live set with emblem items. No version pin |
| `src/lib/clustering/emblem-use.ts` (server) | `MetaComp.emblemUse`, computed where `itemDeltas` is |
| `src/components/emblem-lab/` | Page: picker (grid, folded to one row on phones after a pick), list, overview, data hooks, `use-*` (URL, focus, double tap, screen-reader answer) |
| `src/components/comps/comp-emblem-use.tsx` | "Ấn hay ghép" in a comp's Trang bị tab (lazy chunk, `holderBlockForComp` over `EmblemPoolContext`) |
| `src/components/comps/emblem-lab-pool.ts` | `emblemLabPool` (the comps Emblem Lab ranks), no React: the Worker reads it too |
| `src/components/comps/emblem-pool.ts` | The same, plus `EmblemPoolContext`; main-bundle safe, no finder code |

The page reads `/api/tft/comps` with the tier list's fetcher and state, merged with the bundled guides as the tier
list does (`mergeStaticAndLiveComps`, `src/components/comps/merge-live-comps.ts`), minus the comps it hides
(`isThinComp`).

Layout decisions from the owner (21/12/2026):
- The answer rows ARE the tier list rows (`CompLedgerRow`, exported from MetaCompsPage.tsx): "UI xấu" on a home-made row. Emblem Lab feeds it `lineup` (the tier list row's own board, its emblems kept, with the picked copies on their holders), `wearers` (amber ring on the portrait, amber frame on the emblem item), `traitMarks` (the emblem's icon on the crest it adds to, in the corner the hex leaves empty; it replaces the match tick there), `matchedTraits` (crests the emblems lift to a new breakpoint pop and turn their count gold) `note` (who wears it, "Pentakill 5 → 7", share, "Mở Xếp bài kèm ấn") and, on data rows, `itemFit` (the tier list's Rất hợp / Hợp / Tạm chip). Absent props leave the tier list unchanged; no `onTogglePin` = no pin button.
- The picker is a band on top (three groups side by side on desktop) so the rows get the tier list's full width.
- The picked emblems are removable chips above the answer (`SelectedEmblemsBar`), never at the bottom of the picker.
- No hover card on the picker tiles or chips: it covered the next tiles while choosing.

## Data

The finder reads the tier list's usage (`compItemUsage` in `src/components/comps/comp-item-signals.ts`):
`itemDeltas` (the comp's top items: boards with each, holders) plus `emblemUse` for the emblems `itemDeltas`
left out (boards with the emblem, top-4 holders with their usual build; `[]` = measured, none; absent = not
measured). An `itemDeltas` row always wins. A filled-in emblem row is `emblemOnly`: it counts for a pick of the
emblem itself, never as demand for the components it is built from (`componentDemand`, `componentBuilds`, the
component tile counts), so a component pick on the tier list ranks exactly as before emblemUse (22/12/2026: Kiếm B.F.
moved Cổ Điển Jhin above Cổ Phong Xayah Yuumi; Chảo Vàng found 7 comps instead of 2). An emblem row with no holder
(nobody on 25% of its copies) gets `commonHolder`: the lineup unit with the most copies when it has ≥ 15%
(`EMBLEM_COMMON_HOLDER_SHARE`) and ≥ 5 of them; no such lineup unit: the unit off the lineup with that many (VN2 Ấn Ngoại Đạo on Ngoại Đạo Qiyana: Ekko 24%, Gragas 21%; nobody was
named before). It is named for a pick of the emblem itself (`namedHolders`: the chip's face, Emblem Lab's wearer),
never for a component's builds. A malformed `emblemUse` entry is skipped, never thrown on. A comp with neither is
"not counted"; every comp not counted, or no data row while a played comp is not counted (a GLOBAL borrow stored
before the count) = `no-data-yet`. A copy with no place says why: not measured · rare · no unit · no clear holder for
an extra copy (a repeat copy the data names nobody else for; legal units may exist).

## Finder

One answer (owner 21/12/2026: Ấn Ngoại Đạo got Beach Pop Taliyah on the tier list's "Đồ đang có" and nothing
here). The data rows ARE the tier list's answer for the same emblems over the same comps:
1. Usage: `compItemUsage(comp)`; a comp uses an emblem at share ≥ `ITEM_HIT_SHARE` (8%), the tier list's hit.
2. Rows = exactly the comps `rankCompItemFits` levels (Rất hợp / Hợp / Tạm) for the DISTINCT picks (the tier
   list's picker toggles an item off on a second tap, so a repeat changes holders, never the answer). Emblem picks rank
   by (31/12/2026): how many of the picked emblems the comp uses; D comps last among those; then the emblem's share
   tilted ≤ 30% by the comp's own avg place (`emblemStrength`). Levels: ≥ 30% of the comp's boards Rất hợp, ≥ 15% Hợp
   (`EMBLEM_MIN_SCORE`; an item needs more, everybody builds items). A comp that uses a pick is never hidden. Before
   that Ấn K/DA + Ấn Ngoại Đạo hid the S+ comp using both. Sorted by
   `compareItemFit` (`src/components/comps/comp-list-order.ts`, the pieces MetaCompsPage sorts with: `itemFitRank`,
   then low sample, rare comps, tier, avg place, then list order). Each row carries that fit (`row.itemFit`) and
   shows the tier list's own chip.
3. Holder per copy = who the tier list names: the chip's wearer (usage holders, its face first), skipping only a
   unit the game forbids (has the trait, already holds a copy of it, three emblems). A wearer with three items or
   Thief's Gloves on the board still takes it (the emblem takes the last item's place, the gloves go). A wearer the
   representative board leaves out is named with "(không có trong đội hình này)" (`offBoard`, not placed). No
   wearer on the chip: the unit the row's board shows wearing it; neither: no holder (the chip has no face either).
   A repeat copy may also go to another `emblemUse` holder on the board with ≥ 15% of the copies (≥ 5); none:
   `no-extra-holder` ("Chưa rõ ai cầm ấn thêm"). A late holder (7-cost or unlocked at level 9+) is flagged and gets
   a rules holder for before level 9. "Chưa đội nào dùng cả {n} ấn" counts distinct emblems (two Ấn Pentakill are
   one emblem).
4. The board is the tier list row's: its own emblems stay (Ấn Beach Pop on Pyke and Yuumi). A copy takes the one
   its holder wears there, else it is added and takes the board's copy of that emblem off another unit (one copy
   never shows twice: Ấn Hitmaker moves from Smeech to Jhin on Cổ Điển Jhin). Steps ("Pentakill 5 → 7") are what the
   placed copies reach on their own: the board with no emblem against it with just those copies.
5. No comp uses any pick: the page shows tab 2's comps in tab 1, under one line that says so. The finder has no
   suggestion engine of its own.

The overview (first data row per emblem) and the drawer's "Ấn hay ghép" read the same functions. The drawer lists
the emblems the comp's counted boards use at ≥ 8%, most first, but only those whose solo pick here lists the comp as a
data row over Emblem Lab's own comps (`emblemLabPool`, `src/components/comps/emblem-pool.ts`, handed to the block by
the tier list, Emblem Lab and the comp page through `EmblemPoolContext`), with that row's holder (named only when
players use it). An emblem at 8%+ that ranks under the tier list's floor for it (0.3 × the best comp's score) is left
out: before 22/12/2026 the drawer named it where neither page sends a player with it (owner: "ví dụ ấn ngoại đạo ở
ngoài rcm 1 kiểu ở trong 1 kiểu z"; prod VN2 8 of 35 drawer lines, GLOBAL 2 of 27, KR 5 of 32, e.g. Ấn Hitmaker on
True Damage Senna at 14%). No pool on the page (bundled guides only, a failed request, another set) = no block. `scripts/test-emblem-lab.ts` checks
every single emblem, a second copy of each and 300 seeded 2–3 emblem picks per fixture against the tier list's
order written out independently (comps, order, level, the chip's wearer on the first copy).

Shown items = what "Mở Xếp bài" opens, ≤ 3: the holder's observed build with the emblem, else its board items
(the board's emblems kept, an item filling every slot dropped) with the emblem in a free slot or in the last item's
place. The amber ring marks the holder.

## Tự xếp đội (tab 2, `?view=build`)

Owner 22/12/2026: "vì game có map chọn 3 ấn, cần cho user biết chọn ấn thì chơi được team nào tốt hơn chứ, ko cần dựa
vào số liệu hiện có. thêm 1 tab tự web sinh ra đội hình phù hợp". Tab 1
("Đội có số liệu") is unchanged; tab 2 shares the picker and the selection. `view` is in `EMBLEM_PLANNER_PARAMS` (other
pages drop it) but a pick keeps it, so "Chép link" reopens the tab. Rows are `CompLedgerRow` with `generated`: a "Gợi ý"
strip instead of a tier, no stats, no drawer, no share link, no name hover. The note under a row lists the swaps, who
wears what and the level-9 unit.

**How a comp is suggested** (`emblem-autobuild.ts`, browser, lazy chunk): never from breakpoints alone (the removed solver
put Rock Gnar first for 10 of 20 picks). Each listed comp (not bài dị, not a Hero Augment comp) is a seed: its real level-8
lineups (`levelBoards`), its board's items. A beam search swaps ≤ 2 units (3 with three distinct emblems), never an item
holder, a unit of the comp's name or one it brings in locked (`emblem-unlock.ts` reads the game's own unlock text: one answer in
seven offered Lulu without Hyperpop), until every picked copy does something: its trait goes past the tier the lineup had
without it, or its own bonus sits on a unit built for it. The score, in places better than an average board, and every
weight with its reason and its measurement: `emblem-autobuild-config.ts`. Holders: players' own holder on this comp first
(one that usually wears Thief's Gloves included: the emblem takes their place), then own-bonus emblems on an item holder,
then the unit the emblem fits best. Level 9: the unit most of the comp's real level-9 boards have beside these eight. ≤ 3
answers, each another comp and lineup, none much worse than the first (`maxGap`): one good comp beats three with two bad.

Tab 1 and tab 2 name the same holder for a comp (112 of 122 rows on five servers, 31/12/2026). The rest: a damage emblem
players put on a tank (tab 2 finds a damage dealer), or a holder who only joins at level 9 (tab 2 names one for level 8).

`npm run test:emblem-autobuild` (fixtures `scripts/fixtures/emblem-autobuild-{VN2,GLOBAL}.json`, built by
`npm run -s build:autobuild-fixture -- <payload|url> <out>` from the 22/12/2026 payloads): every single emblem, every
pair, 40 seeded triples; an independent legality check from the raw set data; no comp first for over a third of the
singles (0.3 of pairs, 0.35 of triples); a single emblem's first comp shares ≥ 5 units with tab 1's first data row for
at least half the emblems tab 1 answers.

**Who wears it** (`emblem-holder-fit.ts`, both tabs, owner 31/12/2026: "tank mà đeo ấn dame"): a copy that only opens a
tier went to the cheapest unit with a free slot (Ấn Hitmaker on Lillia). Now each emblem × unit has a fit 0..1 from who
wears the emblem in the pool's `emblemUse` (role shares, one unit counting for ≤ 10%; units with ≥ 10% of the copies fit by
themselves; the roles of the trait's own units as the prior; AP/AD-only bonuses never on the other damage). Under 0.25
the board is refused. A damage emblem (no tank has its trait: Ngoại Đạo, Đồ Tể, Tốc Kích, Hitmaker) goes on a tank only
where players put it on that tank and no damage dealer on the board can take it (Ekko). A bonus made of the trait (Big
Shot, Spotlight Hex, Captivated: `ownNeedsTrait`) counts for nothing while the trait is off. Every single, pair and 120
triples on VN2 + GLOBAL, 31/12/2026: damage emblems on a tank 206 → 11 copies, all Ekko; every pick still answered.

**Keeps the comp playable** (owner 31/12/2026: "cải thiện thủ công đã"). A swap never lowers a tier of the trait the comp
is named after (Pentakill Kayle came out without Pentakill); a tier of its other named traits or its first carry's costs
0.3, any other trait's 0.08. These three are rules, not measurements: the payloads of five regions hold 56 pairs of real
lineups of one comp, too few to price a lost tier (they do show that each differing unit and weaker units cost places).
A comp whose listed avg place is over 4.55 pays 1.5 × the excess, unshrunk (Heartsteel Lucian, 5.47, was suggested), and
a damage emblem on a tank pays 0.5, so Ấn Ngoại Đạo in Ngoại Đạo Qiyana brings Senna in instead of going to Ekko.

A copy must take its trait past the tier the real lineup had without it: a native swapped out for the copy (Ngoại Đạo
Qiyana −Aurora +Kai'Sa, 4 before and after) left half of the comps with a wasted emblem. When no comp gains from every
copy (4 of 395 picks a region), that rule alone is lifted rather than showing nothing.

**No AI** (removed 31/12/2026, owner: "bỏ tính năng AI đi, vì chưa tốt, mà hãy cải thiện thủ công đã"). A model (Gemma) that
invented eight units returned the first suggestion made worse, and its words made emblem effects up.

## Game rules (all read from data)

- Emblem → trait via `emblemTraitName`; item aliases resolve Riot placeholders (`TFT_Emblem_CHANGEME` = Prodigy).
- Groups: the component most emblem recipes share (Spatula, Frying Pan), in the set's component order; empty
  recipe = drop only.
- Own bonus: the game text has more than "The holder gains the X trait." and "Elusive - Cannot be crafted.".
- Holder: not natively in the trait, never two emblems of one trait (two copies included), two different
  emblems are fine, at most 3, a Thief's Gloves wearer ("[Consumes 3 item slots.]") takes none.
- Quest-only tiers (`questOnly`, Prismatic Quest style 6) are never counted.
- K/DA counts star levels, emblem holders included: on 183 real boards where the readings differ, Riot's
  count matched the holder's stars 178 times, "+1" once (21/12/2026). `calculateSynergies` (builder, comp pages, server
  comp names) counts the same since 31/12/2026.
- The two Akali forms share one roster slot (`rosterKey` = English name).

## Ways in, and what they say

- Links (`emblemLabHref`, `src/lib/seo/emblem-lab-link.ts`): trait page, emblem item page, builder (the board's emblems),
  Trang Bị (the Ấn group), the tier list's item picker, footer. Every in-app link keeps `?region`, `?ranks`, `?tier`
  (`src/lib/ui/keep-view-filters.ts`) unless it names its own; profile pages drop them.
- ⌘K (`palette-pages.ts`): the page by name, and "Đội hợp Ấn X" for an emblem. ⌘K and the tier list's search box list the
  comps for "Ấn X" in this page's own order (`comp-query-index.ts` grades by `emblemStrength`, D comps last; tested).
- Assistant (`assistant-entity-focus.ts`): an emblem question gets this page's comps, holders and shares, and the link; an
  emblem no comp uses gets the tab 2 link.
- Server HTML (`page-seo.ts`, `emblem-lab-seo.ts`): the comps per emblem, the guide below the page (`tool-page-guides.ts`,
  vi/en), WebApplication JSON-LD. No instructions about tapping in it.
- Interaction rules: a pick folds the grid on one-column layouts, so a second tap on the same spot within 450 ms is that pick
  again (`use-same-spot-tap.ts`); focus never falls back to the page (`use-focus-after.ts`); a pick replaces the history
  entry, a link pushes one.

## Tests

`npm run test:emblem-lab` (in `test:all`):
- `test-emblem-lab.ts`: rules on the live set's data, an independent checker (`scripts/emblem-lab-fixtures.ts`)
  with mutations it must catch, a seeded 3,000-selection fuzz per fixture (holders named by the data or the board,
  legal, on the board unless flagged; the board's own emblems kept and one copy never shown twice; ≤ 3 items; steps
  recomputed; data rows in `itemFitRank` order), and the
  one-answer check against the tier list.
- `test-emblem-lab-quality.ts`: golden answers keyed by `comp.id` on the frozen payloads.
- `test-emblem-lab-platform.ts`: patch / Data Dragon bump keeps the page on, links old and new.

Fixtures: `scripts/fixtures/emblem-comps-{VN2,GLOBAL}.json`, built by `scripts/build-emblem-fixture.ts` from
the 21/12/2026 payloads (with `itemDeltas`, `analysedBoards` and the `isThinComp` fields; tests use the comps the
page lists), with `emblemUse` approximated from `itemDeltas` (top-12 items only, holders already floored). Rebuild them from live payloads once `emblemUse` is served, then re-read the golden expectations.
On a set change, rebuild them for the new live set (golden tests skip while the fixture's set is not loaded).

`npm run test:emblem-damage`, `test:comp-signals` (the ranking), `test:comp-query-index` (⌘K), `test:assistant-real-questions`,
`test:seo-pages` and `test:trait-order` (K/DA) cover the other places that name an emblem's comps.
