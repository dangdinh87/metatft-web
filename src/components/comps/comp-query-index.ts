/**
 * The season's names for the comp search (comp-query.ts), and what every listed comp has of them: units of its board
 * and of its other levels, traits, emblems, items, and how it is played.
 *
 * Early boards are in it since 26/12/2026: players search with what the first shops gave them ("có yunara thì theo bài
 * gì"), and Yunara sits on no comp's final board while several open with her.
 *
 * Items and augments are read the way the item filter and the augment pages read them since 29/12/2026. The box looked at
 * the listed build only, so it said no comp uses Ionic Spark while 13 comps' boards held it, and gave no comp for 38
 * artifacts and 110 of 361 augments whose own pages listed some.
 */
import { champById, itemById, resolveCanonicalItemId, tftData, traitByName } from '../../data/gameData';
import { ANY_COMP_KEYS } from '../../lib/any-comp-picks';
import { augmentsSuiting, isGeneralAugment } from '../../lib/augment-fit';
import { augmentOwner } from '../../lib/augment-owner';
import { isThinComp } from '../../lib/consensus/rare-comp';
import { highCostUnits, isExodiaComp } from '../../lib/exodia';
import { compHeroAugment } from '../../lib/hero-augment';
import { rollLevelOfPlaystyle } from '../../lib/comp-level-plan';
import { foldSearch } from '../../lib/search/fold-search';
import { aliasesOf } from '../../lib/tft-aliases';
import type { BoardUnit, MetaComp } from '../../types/tft';
import { defaultBoardUnits, defaultLevelOf } from './comp-default-board';
import { answerQuery, buildLexicon, type CompHit, type CompHits, type Concept, type Lexicon, type QueryNeed } from './comp-query';
import { compItemUsage, emblemStrength, isHit, ITEM_HIT_SHARE, LEVEL_MIN_SCORE, strengthOf, type ItemUse } from './comp-item-signals';
import { MIN_BOARD_GAMES, realBoards } from './comp-search-board';
import { buildLevelTabs } from './comp-stage-boards';
import { compCoreRoles } from './ItemBagOptimizer';
import { compTraitProfile } from './comp-trait-filter';

type Named = { name: string; nameEn?: string };
const both = (e: Named): string[] => (e.nameEn && e.nameEn !== e.name ? [e.name, e.nameEn] : [e.name]);

const rollNames = (lv: number): string[] =>
  ['Reroll', 'Roll', 'Slow roll'].flatMap((r) => [`${r} cấp ${lv}`, `${r} ${lv}`, `${r} level ${lv}`, `${r} lv ${lv}`, `${r} ở cấp ${lv}`]);
// A letter alone is no tier ("a", "s"); "S+" can be nothing else
const tierNames = (t: string): string[] => [...(t === 'S+' ? [t] : []), `Bậc ${t}`, `Tier ${t}`, `${t} tier`, `Hạng ${t}`, `Tướng bậc ${t}`];

/** Ways to play: what the row's badges say, in the words players use for them */
const PLAY_CONCEPTS: Concept[] = [
  { key: 'style:fast8', names: ['Fast 8', 'F8', 'Lên 8'] },
  { key: 'style:fast9', names: ['Fast 9', 'F9', 'Lên 9'] },
  { key: 'style:fast', names: ['Fast'] },
  { key: 'style:roll', names: ['Reroll', 'Roll', 'Slow roll'] },
  { key: 'style:roll5', names: [...rollNames(5), 'Hyper roll'] },
  { key: 'style:roll6', names: rollNames(6) },
  { key: 'style:roll7', names: rollNames(7) },
  ...['S+', 'S', 'A', 'B', 'C', 'D'].map((t) => ({ key: `tier:${t}`, names: tierNames(t) })),
  { key: 'easy', names: ['Dễ chơi', 'Dễ đánh', 'Dễ thở', 'Dễ leo rank', 'Người mới', 'Tân thủ', 'Easy', 'Beginner', 'Newbie'] },
  { key: 'hard', names: ['Khó chơi', 'Khó đánh', 'Hard'] },
  { key: 'open', names: ['Ít người chơi', 'Ít người đánh', 'Ít ai chơi', 'Ít tranh', 'Ít đụng', 'Không đụng', 'Uncontested', 'Low contest'] },
  { key: 'crowded', names: ['Nhiều người chơi', 'Phổ biến', 'Contested', 'Popular'] },
  { key: 'exodia', names: ['Exodia', 'Exo'], aliases: ['xsodia'] },
  { key: 'hero', names: ['Lõi anh hùng', 'Hero augment'] },
  { key: 'offbeat', names: ['Bài dị', 'Đội hình dị', 'Offbeat', 'Off meta'] },
  // "reroll 3 vàng", "đội 4 vàng": what the comp's main carry costs
  ...[1, 2, 3, 4, 5].map((n) => ({ key: `cost:${n}`, names: ['', 'Tướng ', 'Carry ', 'Chủ lực ', 'Đội ', 'Bài '].flatMap((who) => [`${who}${n} vàng`, `${who}${n} tiền`]).concat(`${n} cost`, `${n} cost carry`) })),
  { key: 'dmg:ap', names: ['AP', 'Đội AP', 'Đội hình AP', 'Bài AP', 'Comp AP', 'AP comp', 'Carry AP', 'AP carry', 'Sát thương phép'] },
  { key: 'dmg:ad', names: ['AD', 'Đội AD', 'Đội hình AD', 'Bài AD', 'Comp AD', 'AD comp', 'Carry AD', 'AD carry', 'Sát thương vật lý'] },
  { key: 'strong', names: ['Mạnh', 'Mạnh nhất', 'Đội mạnh', 'Đội mạnh nhất', 'Đội hình mạnh', 'Đội hình mạnh nhất', 'Bài mạnh', 'Bài mạnh nhất', 'Comp mạnh', 'Comp mạnh nhất', 'Tốt nhất', 'Đội hình tốt nhất', 'Ngon nhất', 'Leo rank', 'Leo hạng', 'OP', 'Strongest', 'Strongest comps', 'Best comp', 'Best comps', 'Meta comps', 'What to play', 'Đội hình meta', 'Bài meta', 'Nên chơi gì', ...['Đội', 'Bài', 'Đội hình', 'Comp'].flatMap((what) => [`${what} tốt`, `${what} ngon`, `${what} nào mạnh`, `${what} nào mạnh nhất`, `${what} gì mạnh`, `Nên chơi ${what} nào`, `Nên chơi ${what} gì`])], soft: true },
  { key: 'top1', names: ['Top 1', 'Hay top 1', 'Dễ top 1', 'Ăn top 1', 'Win rate', 'Tỉ lệ thắng', 'Tỷ lệ thắng'], soft: true },
  { key: 'top4', names: ['Top 4', 'Hay top 4', 'Dễ top 4', 'Vào top 4', 'Ổn định', 'Consistent'], soft: true },
  { key: 'early', names: ['Đầu game', 'Đầu trận', 'Đội đầu game', 'Bài đầu game', 'Đội hình đầu game', 'Early', 'Early game', 'Early comps', 'Opener', 'Openers', ...[4, 5, 6, 7].flatMap((n) => [`Cấp ${n}`, `Đội cấp ${n}`, `Đội hình cấp ${n}`, `Level ${n}`])], soft: true },
  // Everyday words in these names ("chơi", "người") must not be guessed at one by one, and the newer ones share theirs
  // with half the game ("đội hình", "tỉ lệ", "tướng"): those count written out only
].map((c) => ({ ...c, strict: 'soft' in c || /^(cost|dmg):/.test(c.key) ? ('whole' as const) : true }));

/** One player in eight finishes first and half of them in the top 4: a comp above that does it more than most */
const EVEN_TOP1 = 12.5;
const EVEN_TOP4 = 50;

/** Everything the box can name. `localName` adds the page's own language (Korean, Thai…) to Vietnamese and English. */
export function compConcepts(comps: readonly MetaComp[], localName?: (e: Named) => string): Concept[] {
  const names = (e: Named): string[] => (localName ? [...both(e), localName(e)] : both(e));
  const out: Concept[] = [];
  for (const c of champById.values()) if (!out.some((o) => o.key === `unit:${c.apiName}`)) out.push({ key: `unit:${c.apiName}`, names: names(c), aliases: [...aliasesOf(c)] });
  for (const t of tftData.traits) out.push({ key: `trait:${t.apiName}`, names: names(t), aliases: [...aliasesOf(t)] });
  const used = new Set(comps.flatMap((c) => [...compHits(c).keys()]));
  for (const item of tftData.items) {
    // Every item has a radiant twin with the same name and more: only the ones a comp shows
    if (item.category === 'radiant' && !used.has(`item:${item.apiName}`)) continue;
    if (item.category === 'emblem') {
      const trait = item.emblemTraitName ? traitByName.get(item.emblemTraitName) : undefined;
      out.push({ key: `emblem:${item.apiName}`, names: [...names(item), ...(trait ? both(trait).flatMap((n) => [`Ấn ${n}`, `Emblem ${n}`]) : [])] });
    } else {
      const kind = item.category === 'component' ? 'component' : 'item';
      out.push({ key: `${kind}:${item.apiName}`, names: names(item), aliases: [...aliasesOf(item)] });
    }
  }
  for (const augment of tftData.augments) {
    const hero = /^(.*)_HeroAugment$/.exec(augment.apiName)?.[1];
    const champ = hero ? champById.get(hero) : undefined;
    if (champ) out.push({ key: `hero:${champ.apiName}`, names: [...names(augment), `Lõi ${champ.name}`, `Lõi anh hùng ${champ.name}`, `${champ.nameEn ?? champ.name} hero augment`, `Hero ${champ.nameEn ?? champ.name}`], strict: true });
    // One no comp names is only read when written out, so the page can say there is no comp for it
    else out.push({ key: `augment:${augment.apiName}`, names: names(augment), strict: used.has(`augment:${augment.apiName}`) ? true : 'whole' });
  }
  const seen = new Set<string>();
  return [...out, ...PLAY_CONCEPTS].filter((c) => !seen.has(c.key) && Boolean(seen.add(c.key)));
}

export function compLexicon(comps: readonly MetaComp[], localName?: (e: Named) => string): Lexicon {
  return buildLexicon(compConcepts(comps, localName), new Set(comps.flatMap((c) => [...compHits(c).keys()])));
}

/** A unit from this cost up is worth finding on a comp's later boards */
const LATE_COST = 4;

function playHits(comp: MetaComp, opens: boolean): Array<[string, number]> {
  const out: Array<[string, number]> = [];
  const roll = rollLevelOfPlaystyle(comp.playstyle);
  if (roll !== null) out.push(['style:roll', 2], [`style:roll${roll}`, 2]);
  if (comp.playstyle === 'Fast 8' || comp.playstyle === 'Fast 9') out.push(['style:fast', 2], [`style:fast${comp.playstyle.slice(-1)}`, 2]);
  out.push([`tier:${comp.tier}`, 2]);
  // "bậc S" asks for the best ones, S+ included
  if (comp.tier === 'S+') out.push(['tier:S', 3]);
  if (comp.difficulty === 'Dễ') out.push(['easy', 2]);
  if (comp.difficulty === 'Khó') out.push(['hard', 2]);
  if (comp.contested === 'Thấp') out.push(['open', 2]);
  if (comp.contested === 'Cao') out.push(['crowded', 2]);
  if (comp.offbeat) out.push(['offbeat', 2]);
  if (isExodiaComp(comp)) out.push(['exodia', highCostUnits(comp).length]);
  const strong = ['A', 'S', 'S+'].indexOf(comp.tier) + 1;
  if (strong > 0) out.push(['strong', strong]);
  // Few games make any rate: those comps answer by name only
  if (!isThinComp(comp)) {
    if (comp.winRate > EVEN_TOP1) out.push(['top1', comp.winRate / EVEN_TOP1]);
    if (comp.top4Rate > EVEN_TOP4) out.push(['top4', comp.top4Rate / EVEN_TOP4]);
  }
  if (opens) out.push(['early', 1]);
  const carry = champById.get(compCoreRoles(comp).primaryCarry?.champId ?? '');
  if (carry) {
    out.push([`cost:${carry.cost}`, 3]);
    if (/^A[PD]/.test(carry.role ?? '')) out.push([`dmg:${carry.role!.slice(0, 2).toLowerCase()}`, 2]);
  }
  // A reroll is named after what it takes to three stars, and that can be more than its carry
  if (roll !== null) for (const u of comp.units) if (u.stars === 3) out.push([`cost:${champById.get(u.champId)?.cost}`, 2]);
  return out;
}

/** Units the comp's usual board lacks, and where a player meets them */
function unitsElsewhere(comp: MetaComp, board: readonly BoardUnit[], { early, levels }: ReturnType<typeof buildLevelTabs>): Map<string, CompHit> {
  const usual = new Set(board.map((u) => u.champId));
  const ownLevel = defaultLevelOf(comp) ?? board.length;
  // Later additions only for the dear units: a Lux that one board in ten holds at level 9 is no reason to play a comp
  const lateWorthy = (champId: string) => (champById.get(champId)?.cost ?? 0) >= LATE_COST;

  const real = new Map<string, { level: number; games: number }>();
  for (const { level, lineup } of realBoards(comp, levels)) {
    for (const id of lineup.units) {
      if ((level < ownLevel || lateWorthy(id)) && lineup.games > (real.get(id)?.games ?? 0)) real.set(id, { level, games: lineup.games });
    }
  }
  const opener = new Set(early.flatMap((b) => b.units.map((u) => u.champId)));
  const suggested = new Map<string, number>();
  for (const tab of levels) {
    for (const u of tab.suggested ?? []) if ((tab.level < ownLevel || lateWorthy(u.champId)) && !suggested.has(u.champId)) suggested.set(u.champId, tab.level);
  }
  // How many of the comp's boards hold a unit players add. Its share is of the server's own boards, the ones the level
  // stats count; analysedBoards is the worldwide sample on a comp with few games (detailScope)
  const boards = (comp.levelBoards ?? []).reduce((n, l) => n + l.games, 0);
  const added = new Map<string, number>();
  for (const u of [...(comp.optionUnits ?? []), ...(comp.flexUnits ?? [])]) {
    if (lateWorthy(u.champId)) added.set(u.champId, (u.share / 100) * boards);
  }
  for (const u of comp.units) if (lateWorthy(u.champId)) added.set(u.champId, Infinity);

  const out = new Map<string, CompHit>();
  for (const id of new Set([...real.keys(), ...opener, ...suggested.keys(), ...added.keys()])) {
    if (usual.has(id)) continue;
    const seen = real.get(id);
    if (seen && seen.games >= MIN_BOARD_GAMES) out.set(id, { grade: 1, where: seen.level });
    else if (opener.has(id)) out.set(id, { grade: 1, where: 'early' });
    else if (suggested.has(id)) out.set(id, { grade: 1, where: suggested.get(id) });
    else if ((added.get(id) ?? 0) >= MIN_BOARD_GAMES) out.set(id, { grade: 1, where: 'option' });
    else out.set(id, { grade: 1, where: seen?.level ?? 'option', weak: true });
  }
  return out;
}

/** Trait or champion → its augments (emblem, circlet, crown…): they are for the comps that play it */
let ownedAugments: Map<string, string[]> | undefined;
function augmentsOwnedBy(ownerId: string): readonly string[] {
  if (!ownedAugments) {
    ownedAugments = new Map();
    for (const { apiName } of tftData.augments) {
      const owner = isGeneralAugment(apiName) ? null : augmentOwner(apiName);
      if (owner) ownedAugments.set(owner.id, [...(ownedAugments.get(owner.id) ?? []), apiName]);
    }
  }
  return ownedAugments.get(ownerId) ?? [];
}

/** Items the comp's boards hold beyond the build it lists, and who wears them: what "Đồ đang có" answers */
function itemsElsewhere(usage: ReadonlyMap<string, ItemUse>): Array<[string, CompHit]> {
  const out: Array<[string, CompHit]> = [];
  for (const [id, use] of usage) {
    const category = itemById.get(id)?.category;
    if (!isHit(use) || !category || category === 'emblem' || category === 'component') continue;
    // Under anything on the listed board (2 and up). By the item picker's levels, not the bare share: at 11.2% and 11.0%
    // of their boards a D comp stood over an S one for Bramble Vest (31/12/2026); within a level the list's order holds
    const held = strengthOf(use);
    const level = held >= LEVEL_MIN_SCORE.core ? 2 : held >= LEVEL_MIN_SCORE.good ? 1 : 0;
    out.push([`item:${id}`, { grade: 1 + 0.3 * level, heldBy: use.holders[0] ?? null }]);
  }
  return out;
}

function computeHits(comp: MetaComp): CompHits {
  const hits = new Map<string, CompHit>();
  const add = (key: string, grade: number) => {
    if (grade > (hits.get(key)?.grade ?? 0)) hits.set(key, { grade });
  };
  const title = ` ${foldSearch(comp.name)} | ${foldSearch(comp.nameEn)} `;
  const inTitle = (e: Named) => both(e).some((n) => title.includes(` ${foldSearch(n)} `));

  const tabs = buildLevelTabs(comp);
  const board = defaultBoardUnits(comp);
  for (const u of board) {
    const champ = champById.get(u.champId);
    const carry = (u.items.length >= 3 && !champ?.role?.includes('Tank')) || u.stars === 3;
    add(`unit:${u.champId}`, champ && inTitle(champ) ? 4 : carry ? 3 : u.items.length >= 3 ? 2.5 : 2);
    for (const raw of u.items) {
      const item = itemById.get(resolveCanonicalItemId(raw));
      if (!item) continue;
      const grade = carry ? 3 : 2;
      add(`${item.category === 'emblem' ? 'emblem' : 'item'}:${item.apiName}`, grade);
      for (const part of item.composition ?? []) add(`component:${resolveCanonicalItemId(part)}`, grade);
    }
  }
  for (const [champId, hit] of unitsElsewhere(comp, board, tabs)) hits.set(`unit:${champId}`, hit);
  const usage = compItemUsage(comp);
  for (const [key, hit] of itemsElsewhere(usage)) if (!hits.has(key)) hits.set(key, hit);

  const { played } = compTraitProfile(comp);
  const tags = new Set((comp.tags ?? []).map((t) => foldSearch(t)));
  for (const trait of tftData.traits) {
    if (!played.has(trait.apiName)) continue;
    add(`trait:${trait.apiName}`, inTitle(trait) ? 4 : both(trait).some((n) => tags.has(foldSearch(n))) ? 3 : 2);
  }
  // An emblem in hand fits the comps whose boards wear it, then any that plays its trait. In Emblem Lab's and "Đồ đang
  // có"'s own order (rankCompItemFits: emblemStrength, D comps last), so "ấn K/DA" and the page never open on two comps
  for (const item of tftData.items) {
    if (item.category !== 'emblem' || !item.emblemTraitName) continue;
    const trait = traitByName.get(item.emblemTraitName);
    const use = usage.get(resolveCanonicalItemId(item.apiName));
    // A strength is at most 1.3
    if (use && use.share >= ITEM_HIT_SHARE) add(`emblem:${item.apiName}`, use.weak ? 2.5 + emblemStrength(use) / 4 : 3 + emblemStrength(use) / 1.4);
    if (trait && played.has(trait.apiName)) add(`emblem:${item.apiName}`, 1 + (hits.get(`trait:${trait.apiName}`)?.grade ?? 0) / 4);
  }

  const hero = compHeroAugment(comp.units);
  if (hero) {
    add(`hero:${hero.champId}`, 4);
    add('hero', 2);
  }
  for (const augId of comp.bestAugments ?? []) add(`augment:${augId}`, 2);
  // General augments its board can use; the hand-kept and guide picks above stay ahead
  for (const augId of augmentsSuiting(comp)) add(`augment:${augId}`, 1);
  // A trait's or a champion's own augments: the comps built around it first
  for (const owner of [...played, ...board.map((u) => u.champId)]) {
    const grade = (hits.get(`trait:${owner}`) ?? hits.get(`unit:${owner}`))?.grade ?? 0;
    for (const augId of augmentsOwnedBy(owner)) add(`augment:${augId}`, 1 + grade / 5);
  }
  // Nothing on a board sets a comp apart for these: the list keeps its own order
  if (comp.offbeat || !isThinComp(comp)) for (const key of ANY_COMP_KEYS) add(key, 1);
  for (const [key, grade] of playHits(comp, tabs.early.length > 0)) add(key, grade);
  return hits;
}

const hitsCache = new WeakMap<MetaComp, CompHits>();

/** What the comp has, by concept key. About 0.4 ms a comp once warm, more on phones: warmCompHits spreads the first pass. */
export function compHits(comp: MetaComp): CompHits {
  let hits = hitsCache.get(comp);
  if (!hits) hitsCache.set(comp, (hits = computeHits(comp)));
  return hits;
}

/** Comps that answer the needs, best first, for a short list of results (⌘K); ties keep the list's order */
export function findComps(comps: readonly MetaComp[], needs: readonly QueryNeed[]): MetaComp[] {
  const { matches } = answerQuery(comps.map((c) => ({ id: c.id, hits: compHits(c), thin: isThinComp(c) })), needs);
  return comps.filter((c) => matches.has(c.id)).sort((a, b) => matches.get(b.id)!.rank - matches.get(a.id)!.rank);
}

/** Units, items (emblems and components too), traits or augments the needs name */
export function namedIds(needs: readonly QueryNeed[], kind: 'unit' | 'item' | 'trait' | 'augment'): string[] {
  const kinds = kind === 'item' ? ['item', 'emblem', 'component'] : [kind];
  const ids = needs.flatMap((n) => n.concepts.map((c) => c.key.split(/:(.*)/s))).filter(([k]) => kinds.includes(k)).map(([, id]) => id);
  return [...new Set(ids)];
}
