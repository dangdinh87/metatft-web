/**
 * FOCUS lines about comps: what the site knows and the comp list of the prompt does not say. Added 27/12/2026 from the
 * questions Choncc missed between 20/12 and 26/12: who wears an emblem, which comp a Hero Augment leads to, what to play
 * from the units in hand or when the lobby takes your comp, and the comp of the page the reader is on.
 *
 * Shares only decide the order; no line gives a sample size (the site shows none either). Runs in the Worker: the comp
 * search's own index (comp-query-index.ts) pulls in browser modules, hence the small one here.
 */
import { champById, resolveCanonicalItemId, tftData, traitByName } from '../../data/gameData';
import { findCompOrMergeHome } from '../comp-merge-home';
import { compHeroAugment } from '../hero-augment';
import { hasObservedSample } from '../observed-stats';
import { foldSearch } from '../search/fold-search';
import type { BoardUnit, MetaComp, TierRank, Trait } from '../../types/tft';
import { champName, itemName, pathFor } from './assistant-knowledge';
import { activeNonUniqueTraits, boardTraitCounts, traitOfEmblem } from './assistant-entity-focus';
import { pickCarry } from './comp-carry';
import { compsNamedIn } from './comp-link-repair';
import type { QuestionNames } from './assistant-question-reader';
import type { AssistantChatMessage } from './assistant-shared-types';

type Lang = 'vi' | 'en';

export const MAX_LISTED = 3;
/** Emblem wearers named */
const MAX_WEARERS = 4;
/** An emblem holder with fewer copies than this share of its emblem's most common wearer is an accident */
const MIN_WEARER_SHARE = 0.08;
/** Units on boards up to this level are what the comp opens with */
const OPENER_MAX_LEVEL = 6;
const TIER_ORDER: Record<TierRank, number> = { 'S+': -1, S: 0, A: 1, B: 2, C: 3, D: 4 };
/** The worst tier worth recommending to someone looking for another comp */
const WORST_GOOD_TIER = TIER_ORDER.B;

export const compName = (m: MetaComp, lang: Lang): string => (lang === 'en' ? m.nameEn || m.name : m.name);
const byPlacement = (a: MetaComp, b: MetaComp): number => a.avgPlace - b.avgPlace;
export const byTier = (a: MetaComp, b: MetaComp): number => TIER_ORDER[a.tier] - TIER_ORDER[b.tier] || byPlacement(a, b);

function compStats(m: MetaComp, lang: Lang): string {
  const vi = lang === 'vi';
  const avg = hasObservedSample(m) ? `, ${vi ? 'TB' : 'avg'} ${m.avgPlace.toFixed(2)}` : '';
  return `${vi ? 'hạng' : 'tier'} ${m.tier}${avg}, /comps/${m.id}`;
}
export const compRef = (m: MetaComp, lang: Lang): string => `${compName(m, lang)} (${compStats(m, lang)})`;
const champRef = (id: string, lang: Lang): string => {
  const p = pathFor('unit', id, 'champions');
  return `${champName(id, lang)}${p ? ` ${p}` : ''}`;
};
const traitLabel = (id: string, lang: Lang): string => {
  const t = tftData.traits.find((x) => x.apiName === id);
  return t ? (lang === 'en' ? t.nameEn || t.name : t.name) : id;
};

/* ---------------- What a comp has ---------------- */

/** How well a comp answers for a name: in its title, its carry's, on its board, only early or as an option */
const GRADE = { title: 4, lead: 3, board: 2, early: 1 } as const;

const hitsCache = new WeakMap<MetaComp, ReadonlyMap<string, number>>();
/** `unit:` / `trait:` / `emblem:` / `item:` / `component:` id → grade */
function hitsOf(m: MetaComp): ReadonlyMap<string, number> {
  const cached = hitsCache.get(m);
  if (cached) return cached;
  const hits = new Map<string, number>();
  const add = (key: string, grade: number) => hits.set(key, Math.max(grade, hits.get(key) ?? 0));
  const title = ` ${foldSearch(m.name)} | ${foldSearch(m.nameEn)} `;
  const inTitle = (e: { name: string; nameEn?: string } | undefined) =>
    Boolean(e && [e.name, e.nameEn].some((n) => n && title.includes(` ${foldSearch(n)} `)));
  for (const u of m.units) {
    const c = champById.get(u.champId);
    const lead = (u.items.length >= 3 && !c?.role?.includes('Tank')) || u.stars === 3;
    add(`unit:${u.champId}`, inTitle(c) ? GRADE.title : lead ? GRADE.lead : GRADE.board);
    for (const raw of u.items) {
      const id = resolveCanonicalItemId(raw);
      add(`item:${id}`, lead ? GRADE.lead : GRADE.board);
      for (const part of tftData.items.find((i) => i.apiName === id)?.composition ?? []) add(`component:${resolveCanonicalItemId(part)}`, GRADE.board);
    }
  }
  for (const id of openersOf(m)) add(`unit:${id}`, GRADE.early);
  for (const [id, n] of boardTraitCounts(m)) {
    const t = tftData.traits.find((x) => x.apiName === id);
    if (!t || n < firstBreakpoint(t)) continue;
    add(`trait:${id}`, inTitle(t) ? GRADE.title : GRADE.board);
    const emblem = tftData.items.find((i) => i.category === 'emblem' && traitOfEmblem(i.apiName)?.apiName === id);
    if (emblem) add(`emblem:${emblem.apiName}`, GRADE.early);
  }
  for (const use of m.emblemUse ?? []) add(`emblem:${resolveCanonicalItemId(use.itemId)}`, GRADE.lead);
  hitsCache.set(m, hits);
  return hits;
}

const firstBreakpoint = (t: Trait): number => Math.min(...(t.effects ?? []).map((e) => e.minUnits));

/** Units the comp fields early: its opening board and its boards of the first levels */
const openersOf = (m: MetaComp): Set<string> =>
  new Set([...(m.earlyUnits ?? []), ...(m.levelBoards ?? []).filter((l) => l.level <= OPENER_MAX_LEVEL).flatMap((l) => l.variants.flatMap((v) => v.units))]);

/* ---------------- Champions ---------------- */

/** Comps with the champion on the final board: the ones it leads first, then by placement */
export function compsWithUnit(champId: string, comps: readonly MetaComp[]): Array<{ comp: MetaComp; lead: boolean }> {
  return comps
    .filter((comp) => comp.units.some((u) => u.champId === champId))
    .map((comp) => ({ comp, lead: (hitsOf(comp).get(`unit:${champId}`) ?? 0) >= GRADE.lead }))
    .sort((a, b) => Number(b.lead) - Number(a.lead) || byPlacement(a.comp, b.comp));
}

/** Units that carry the comp: three items on a non-tank, or three stars */
export const leadsOf = (m: MetaComp): BoardUnit[] => m.units.filter((u) => (hitsOf(m).get(`unit:${u.champId}`) ?? 0) >= GRADE.lead);

const ROWS = {
  vi: ['đứng hàng đầu (hàng 1/4)', 'đứng hàng 2/4', 'đứng hàng 3/4', 'đứng hàng cuối (hàng 4/4)'],
  en: ['front row (row 1 of 4)', 'row 2 of 4', 'row 3 of 4', 'back row (row 4 of 4)'],
} as const;

/** Where the comp's board puts it */
export function rowLabel(m: MetaComp, champId: string, lang: Lang): string {
  const row = m.units.find((u) => u.champId === champId)?.row;
  return row === undefined ? '' : ROWS[lang][row] ?? '';
}

/** "Mở đầu": good comps that field the champion early and not on the final board */
export function openerLine(champId: string, comps: readonly MetaComp[], lang: Lang): string {
  const list = comps
    .filter((m) => hitsOf(m).get(`unit:${champId}`) === GRADE.early && TIER_ORDER[m.tier] <= WORST_GOOD_TIER)
    .sort(byTier)
    .slice(0, MAX_LISTED);
  if (!list.length) return '';
  return `  ${lang === 'vi' ? 'dùng để mở đầu trận trong' : 'opens the game in'}: ${list.map((m) => compRef(m, lang)).join('; ')}`;
}

/** A champion no comp fields: the comps that add it when it shows up, else those that run its traits */
export function fitsInLine(champId: string, comps: readonly MetaComp[], lang: Lang): string {
  const vi = lang === 'vi';
  const ref = (list: MetaComp[]) => [...list].sort(byTier).slice(0, MAX_LISTED).map((m) => compRef(m, lang)).join('; ');
  const adds = comps.filter((m) => [...(m.flexUnits ?? []), ...(m.optionUnits ?? [])].some((u) => u.champId === champId));
  if (adds.length) return `  ${vi ? 'tướng thay hoặc thêm được trong' : 'can be swapped into or added to'}: ${ref(adds)}`;
  const own = (champById.get(champId)?.traits ?? []).map((n) => traitByName.get(n)).filter((t): t is Trait => Boolean(t));
  const runs = own.flatMap((t) => {
    // One short of a breakpoint or past the first: the champion counts there
    const list = comps.filter((m) => (boardTraitCounts(m).get(t.apiName) ?? 0) + 1 >= Math.max(2, firstBreakpoint(t)));
    return list.length ? [`${traitLabel(t.apiName, lang)}: ${ref(list)}`] : [];
  });
  return runs.length ? `  ${vi ? 'bài chạy cùng tộc/hệ, có thể ghép vào' : 'comps that run its traits, where it can fit'}: ${runs.join(' · ')}` : '';
}

/** Artifacts the comps' boards put on this champion more than most */
export function heldArtifactsLine(champId: string, comps: readonly MetaComp[], lang: Lang): string {
  const best = new Map<string, { boards: number; comp: MetaComp }>();
  for (const comp of comps)
    for (const use of comp.artifactUse ?? []) {
      const games = use.holders.find((h) => h.champId === champId)?.games ?? 0;
      if (games > (best.get(use.itemId)?.boards ?? 0)) best.set(use.itemId, { boards: games, comp });
    }
  const list = [...best.entries()].sort((a, b) => b[1].boards - a[1].boards).slice(0, MAX_LISTED);
  if (!list.length) return '';
  return `  ${lang === 'vi' ? 'Tạo Vật hay cầm' : 'artifacts it often holds'}: ${list
    .map(([id, { comp }]) => {
      const p = pathFor('item', id, 'items');
      return `${itemName(id, lang)}${p ? ` ${p}` : ''} (${lang === 'vi' ? 'trong' : 'in'} ${compName(comp, lang)})`;
    })
    .join('; ')}`;
}

/** "tạo tác cho zeri", "ashe cầm artifact gì" */
export const asksArtifact = (text: string): boolean => /(?:tạo tác|tạo vật)/iu.test(text.normalize('NFC')) || /\b(?:tao tac|artifacts?)\b/.test(foldSearch(text));

const roleOf = (champId: string): string => champById.get(champId)?.roleLabelEn ?? '';

/** No comp's boards show this champion with an artifact: what champions of its role hold most, said to be a guess */
export function roleArtifactsLine(champId: string, comps: readonly MetaComp[], lang: Lang): string {
  const vi = lang === 'vi';
  const name = champName(champId, lang);
  const games = new Map<string, number>();
  for (const comp of comps)
    for (const use of comp.artifactUse ?? [])
      for (const h of use.holders) if (roleOf(h.champId) === roleOf(champId)) games.set(use.itemId, (games.get(use.itemId) ?? 0) + h.games);
  const list = [...games.entries()].sort((a, b) => b[1] - a[1]).slice(0, MAX_LISTED).map(([id]) => {
    const p = pathFor('item', id, 'items');
    return `${itemName(id, lang)}${p ? ` ${p}` : ''}`;
  });
  return vi
    ? `  chưa có số liệu Tạo Vật riêng cho ${name}: nói câu này trước${list.length ? `, rồi gợi ý món mà tướng cùng vai trò hay cầm: ${list.join('; ')}` : ''}. Đồ ghép thường không phải Tạo Vật`
    : `  no artifact numbers for ${name}: say so first${list.length ? `, then suggest what champions of its role often hold: ${list.join('; ')}` : ''}. Craftable items are not artifacts`;
}

/** "hyperpop có luden cho con nào": the comp's units that play the role of those who hold the artifact elsewhere */
export function artifactInCompLine(itemId: string, comp: MetaComp, comps: readonly MetaComp[], lang: Lang): string {
  const holders = comps.flatMap((m) => (m.artifactUse ?? []).filter((use) => use.itemId === itemId).flatMap((use) => use.holders));
  if (!holders.length || comp.artifactUse?.some((use) => use.itemId === itemId && use.holders.length)) return '';
  const most = [...holders].sort((a, b) => b.games - a.games);
  const roles = new Set(most.map((h) => roleOf(h.champId)));
  const fits = comp.units.filter((u) => u.items.length > 0 && roles.has(roleOf(u.champId))).sort((a, b) => b.items.length - a.items.length || b.stars - a.stars);
  const names = [...new Set(fits.map((u) => champName(u.champId, lang)))].slice(0, MAX_LISTED);
  if (!names.length) return '';
  return lang === 'vi'
    ? `- ${itemName(itemId, lang)} trong ${compName(comp, lang)}: đưa cho ${names.join(' hoặc ')} (cùng vai trò với tướng hay cầm món này ở đội khác; đội này chưa có số liệu riêng)`
    : `- ${itemName(itemId, lang)} in ${compName(comp, lang)}: give it to ${names.join(' or ')} (same role as the champions who hold it in other comps; no numbers for this comp itself)`;
}

/* ---------------- Hero Augments ---------------- */

export const heroOfAugment = (augmentId: string): string | undefined => /^(.*)_HeroAugment$/.exec(augmentId)?.[1];

/** The comps built on a champion's Hero Augment, or that no listed one is; '' for other augments */
export function heroCompsLine(augmentId: string, comps: readonly MetaComp[], lang: Lang): string {
  const hero = heroOfAugment(augmentId);
  if (!hero || !comps.length) return '';
  const vi = lang === 'vi';
  const list = comps.filter((m) => compHeroAugment(m.units)?.champId === hero).sort(byTier).slice(0, MAX_LISTED);
  if (list.length) return `  ${vi ? 'đội hình xây quanh lõi này' : 'comps built on this augment'}: ${list.map((m) => compRef(m, lang)).join('; ')}`;
  return vi
    ? `  (chưa đội hình nào trong bảng xây quanh lõi này: nói rõ điều đó, rồi gợi ý bài có ${champName(hero, lang)} nếu có ở trên)`
    : `  (no listed comp is built on this augment: say so, then suggest a comp with ${champName(hero, lang)} if one is listed above)`;
}

/* ---------------- Emblems ---------------- */

/** Champions whose own traits include it: an emblem adds nothing on them */
function nativesOf(traitId: string): string[] {
  const t = tftData.traits.find((x) => x.apiName === traitId);
  return t ? [...champById.values()].filter((c) => c.traits.some((n) => traitByName.get(n)?.apiName === traitId)).map((c) => c.apiName) : [];
}

/** The emblem asked about, in the comp the answer names: who wears it there; '' when its boards never do */
export function emblemInCompLine(emblemId: string, comp: MetaComp, lang: Lang): string {
  const trait = traitOfEmblem(emblemId);
  const use = comp.emblemUse?.find((u) => resolveCanonicalItemId(u.itemId) === emblemId);
  if (!trait || !use) return '';
  const natives = new Set(nativesOf(trait.apiName));
  const worn = use.holders.filter((h) => !natives.has(h.unitId)).sort((a, b) => b.copies - a.copies);
  const names = worn.filter((h) => h.copies >= worn[0].copies * MIN_WEARER_SHARE).slice(0, 2).map((h) => champRef(h.unitId, lang));
  if (!names.length) return '';
  return lang === 'vi'
    ? `- ${itemName(emblemId, lang)} trong ${compName(comp, lang)}: đưa cho ${names.join(', không có thì ')}. Nói rõ tên tướng đeo Ấn trong câu trả lời`
    : `- ${itemName(emblemId, lang)} in ${compName(comp, lang)}: give it to ${names.join(', or else ')}. Name that champion in the answer`;
}

/**
 * Who wears the emblem on the listed comps' boards (asked champions first), and who must not. `askedOnly`: Emblem Lab's own
 * comps and holders are already given, so only the champions of the question are added to them
 */
export function emblemWearerLines(emblemId: string, comps: readonly MetaComp[], lang: Lang, asked: readonly string[] = [], askedOnly = false): string[] {
  const trait = traitOfEmblem(emblemId);
  if (!trait) return [];
  const vi = lang === 'vi';
  const natives = new Set(nativesOf(trait.apiName));
  const best = new Map<string, { copies: number; comp: MetaComp; items?: string[] }>();
  for (const comp of comps)
    for (const use of comp.emblemUse ?? []) {
      if (resolveCanonicalItemId(use.itemId) !== emblemId) continue;
      for (const h of use.holders) {
        if (natives.has(h.unitId) || h.copies <= (best.get(h.unitId)?.copies ?? 0)) continue;
        best.set(h.unitId, { copies: h.copies, comp, items: h.items });
      }
    }
  const most = Math.max(0, ...[...best.values()].map((b) => b.copies));
  const isAsked = (id: string) => Number(asked.includes(id));
  const wearers = [...best.entries()]
    .filter(([id, b]) => isAsked(id) || (!askedOnly && b.copies >= most * MIN_WEARER_SHARE))
    .sort((a, b) => isAsked(b[0]) - isAsked(a[0]) || b[1].copies - a[1].copies)
    .slice(0, MAX_WEARERS);
  const lines: string[] = [];
  if (wearers.length) {
    lines.push(
      `  ${vi ? 'tướng hay đeo Ấn này (nên đưa cho)' : 'usually worn by (give it to)'}: ${wearers
        .map(([id, { comp, items }]) => {
          const others = (items ?? []).filter((i) => resolveCanonicalItemId(i) !== emblemId).map((i) => itemName(i, lang));
          return `${champRef(id, lang)} (${vi ? 'trong' : 'in'} ${compName(comp, lang)}, ${compStats(comp, lang)}${others.length ? `, ${vi ? 'cầm cùng' : 'with'} ${others.join(' + ')}` : ''})`;
        })
        .join('; ')}`
    );
  }
  const own = [...natives].map((id) => champName(id, lang));
  if (own.length) {
    lines.push(`  ${vi ? 'đã có sẵn tộc/hệ này, KHÔNG đưa Ấn cho' : 'already have this trait, do NOT give them the emblem'}: ${own.join(', ')}`);
  }
  return lines;
}

/** The comps that already run most of these emblems' traits, best tier first */
function compsRunningMost(emblemIds: readonly string[], comps: readonly MetaComp[]): { traits: Trait[]; most: number; list: Array<{ m: MetaComp; runs: Trait[] }> } {
  const traits = emblemIds.map((id) => traitOfEmblem(id)).filter((t) => t !== null);
  const scored = comps
    .map((m) => {
      const counts = boardTraitCounts(m);
      // One more unit than the board has: the emblem is that unit
      const runs = traits.filter((t) => (counts.get(t.apiName) ?? 0) + 1 >= Math.max(2, firstBreakpoint(t)));
      return { m, runs };
    })
    .filter((x) => x.runs.length > 0);
  const most = Math.max(0, ...scored.map((x) => x.runs.length));
  return { traits, most, list: scored.filter((x) => x.runs.length === most).sort((a, b) => byTier(a.m, b.m)).slice(0, MAX_LISTED) };
}

/** The best comp that runs the traits of every one of these emblems */
export function compRunningAll(emblemIds: readonly string[], comps: readonly MetaComp[]): MetaComp | undefined {
  const { traits, most, list } = compsRunningMost(emblemIds, comps);
  return traits.length > 1 && most === traits.length ? list[0].m : undefined;
}

/** Two or more emblems in hand: the comps that already run most of their traits */
export function manyEmblemsLine(emblemIds: readonly string[], comps: readonly MetaComp[], lang: Lang): string {
  const { traits, most, list } = compsRunningMost(emblemIds, comps);
  if (traits.length < 2 || !most) return '';
  const vi = lang === 'vi';
  return `- ${vi ? `đội hình dùng được nhiều Ấn trong số này nhất (${most}/${traits.length})` : `comps that use the most of these emblems (${most} of ${traits.length})`}: ${list
    .map(({ m, runs }) => `${compName(m, lang)} (${runs.map((t) => traitLabel(t.apiName, lang)).join(' + ')}; ${compStats(m, lang)})`)
    .join('; ')}`;
}

/* ---------------- Several names at once ---------------- */

interface Together {
  keys: Array<{ key: string; label: string }>;
  /** Most of the names one comp has */
  most: number;
  /** The comps with that many, best match first */
  list: Array<{ m: MetaComp; has: Array<{ key: string; label: string }> }>;
}

/** The question names two things or more: the comps that have them all, or the most of them */
export function compsTogether(names: QuestionNames, comps: readonly MetaComp[], lang: Lang): Together {
  const keys = [
    ...names.units.map((id) => ({ key: `unit:${id}`, label: champName(id, lang) })),
    ...names.traits.map((id) => ({ key: `trait:${id}`, label: traitLabel(id, lang) })),
    ...names.items.map((id) => {
      const kind = tftData.items.find((i) => i.apiName === id)?.category;
      return { key: `${kind === 'emblem' ? 'emblem' : kind === 'component' ? 'component' : 'item'}:${id}`, label: itemName(id, lang) };
    }),
  ];
  if (keys.length < 2) return { keys, most: 0, list: [] };
  const scored = comps
    .map((m) => {
      const hits = hitsOf(m);
      const has = keys.filter(({ key }) => hits.has(key));
      return { m, has, grade: has.reduce((sum, { key }) => sum + (hits.get(key) ?? 0), 0) };
    })
    .sort((a, b) => b.has.length - a.has.length || b.grade - a.grade || byTier(a.m, b.m));
  const most = scored[0]?.has.length ?? 0;
  return { keys, most, list: scored.filter((x) => x.has.length === most).slice(0, MAX_LISTED) };
}

/** Units alone, early ones get sold: having both is no reason to play a weak comp */
const onlyWeakForUnits = ({ keys, list }: Together): boolean => keys.every((k) => k.key.startsWith('unit:')) && list.every((x) => TIER_ORDER[x.m.tier] > WORST_GOOD_TIER);

/** The comp to give in full: it has everything named */
export function bestTogether(together: Together): MetaComp | undefined {
  const { keys, most, list } = together;
  return most < 2 || most < keys.length || onlyWeakForUnits(together) ? undefined : list[0].m;
}

export function togetherLine(together: Together, lang: Lang): string {
  const { keys, most, list } = together;
  if (most < 2) return '';
  const vi = lang === 'vi';
  const all = keys.map((k) => k.label).join(' + ');
  if (most === keys.length) {
    const refs = list.map(({ m }) => compRef(m, lang)).join('; ');
    if (onlyWeakForUnits(together))
      return vi
        ? `- chỉ bài yếu có đủ ${all}: ${refs}. Đừng theo nó chỉ vì đủ tướng: chọn bài mà một trong các tướng này "là chủ lực" bên dưới`
        : `- only weak comps have ${all}: ${refs}. Do not play one just for that: pick a comp one of them carries, below`;
    return `- ${vi ? 'đội hình có đủ' : 'comps that have'} ${all}: ${refs}`;
  }
  return `- ${vi ? `không đội hình nào có đủ ${all}; khớp nhiều nhất` : `no comp has all of ${all}; closest`}: ${list
    .map(({ m, has }) => `${compName(m, lang)} (${vi ? 'có' : 'has'} ${has.map((k) => k.label).join(', ')}; ${compStats(m, lang)})`)
    .join('; ')}`;
}

/* ---------------- Topics ---------------- */

/** "bị tranh bài", "đụng hàng", "bài nào ít người chơi", "contested" */
export function asksContested(text: string, play: readonly string[]): boolean {
  if (play.includes('open')) return true;
  // "đụng" loses its difference to "dùng" without marks
  return /đụng/iu.test(text) || /\btranh\b(?! thu)|\btrung bai\b|\bcontest|\bit (?:nguoi|ai|ng|dung)\b|\bnhieu nguoi (?:choi|danh|di)\b/.test(foldSearch(text));
}

export function uncontestedLine(comps: readonly MetaComp[], lang: Lang): string {
  const list = comps
    .filter((m) => m.contested === 'Thấp' && TIER_ORDER[m.tier] <= WORST_GOOD_TIER)
    .sort(byTier)
    .slice(0, MAX_LISTED + 1);
  if (!list.length) return '';
  return `- ${lang === 'vi' ? 'bài ngon mà ít người chơi (đổi sang khi bị tranh)' : 'good comps few people play (switch to when contested)'}: ${list
    .map((m) => {
      const carry = pickCarry(m);
      return carry
        ? `${compName(m, lang)} (${compStats(m, lang)}, ${lang === 'vi' ? 'chủ lực' : 'carry'} ${champName(carry.champId, lang)}: ${carry.items.map((i) => itemName(i, lang)).join(' + ')})`
        : compRef(m, lang);
    })
    .join('; ')}`;
}

/** "bài nào 11 tộc", "kích nhiều hệ nhất" */
export function asksTraitCount(text: string): boolean {
  const m = /\b(\d{1,2}|nhieu|many|most) (?:toc|he|traits?)\b/.exec(foldSearch(text));
  return m ? !/^\d/.test(m[1]) || Number(m[1]) >= 6 : false;
}

/** Augments that pay per active trait ("Thứ Hạng Tộc Hệ", "Tất Tay Bậc Đồng") */
export function countsTraits(augmentId: string): boolean {
  const desc = tftData.augments.find((a) => a.apiName === augmentId)?.desc ?? '';
  return /không độc nhất|không phải duy nhất|mỗi tộc\/hệ/.test(desc);
}

export function mostTraitsLine(comps: readonly MetaComp[], lang: Lang): string {
  const vi = lang === 'vi';
  const list = comps
    .map((m) => ({ m, n: activeNonUniqueTraits(m) }))
    .sort((a, b) => b.n - a.n || byTier(a.m, b.m))
    .slice(0, MAX_LISTED);
  if (!list.length || !list[0].n) return '';
  return `- ${vi ? 'đội hình kích nhiều tộc/hệ nhất (không tính tộc/hệ độc nhất; muốn thêm thì ghép Ấn của tộc chưa có hoặc thêm tướng lẻ)' : 'comps with the most active traits (unique ones aside; add an emblem of a missing trait or a cheap unit for more)'}: ${list
    .map(({ m, n }) => `${compName(m, lang)} (${n} ${vi ? 'tộc/hệ' : 'traits'}, ${compStats(m, lang)})`)
    .join('; ')}`;
}

/** Riot's style of a prismatic breakpoint */
const PRISMATIC = 6;

/** "kích tộc kim cương", "mốc kim cương của hệ": not the prismatic augments */
export function asksPrismaticTraits(text: string): boolean {
  const q = foldSearch(text);
  return /\b(?:kim cuong|prismatic)\b/.test(q) && /\b(?:toc|he|moc|traits?)\b/.test(q) && !/\b(?:loi|augments?)\b/.test(q);
}

export function prismaticTraitsLine(comps: readonly MetaComp[], lang: Lang): string {
  const vi = lang === 'vi';
  const list = tftData.traits.flatMap((t) => {
    const at = (t.effects ?? []).find((e) => e.style === PRISMATIC)?.minUnits;
    if (!at) return [];
    const p = pathFor('trait', t.apiName, 'traits');
    const top = [...comps].map((m) => ({ m, n: boardTraitCounts(m).get(t.apiName) ?? 0 })).sort((a, b) => b.n - a.n || byTier(a.m, b.m))[0];
    return [
      `${traitLabel(t.apiName, lang)}${p ? ` ${p}` : ''} ${vi ? `đủ ${at} tướng là lên Kim Cương` : `turns prismatic at ${at}`}${
        top?.n ? ` (${vi ? 'bài chạy nhiều nhất' : 'the comp with most of it'}: ${compName(top.m, lang)}, /comps/${top.m.id})` : ''
      }`,
    ];
  });
  return list.length
    ? `- ${vi ? 'muốn kích mốc Kim Cương của tộc/hệ' : 'to reach a prismatic trait'}: ${list.join(vi ? '; hoặc ' : '; or ')}. ${vi ? `Mùa này đúng ${list.length} tộc/hệ này kích được Kim Cương, phải gom nhiều Ấn nên rất hiếm` : `Exactly these ${list.length} can be prismatic this set; it takes several emblems, so it is very rare`}`
    : '';
}

/** How far a trait goes: champions it has, the highest count a listed comp fields */
export function traitReachLine(traitId: string, comps: readonly MetaComp[], lang: Lang): string {
  const own = nativesOf(traitId).length;
  if (own < 2) return '';
  const vi = lang === 'vi';
  const top = [...comps].map((m) => ({ m, n: boardTraitCounts(m).get(traitId) ?? 0 })).sort((a, b) => b.n - a.n || byTier(a.m, b.m))[0];
  const reach = top?.n ? (vi ? `; đội hình trong bảng chạy nhiều nhất là ${top.n} (${compName(top.m, lang)})` : `; the most a listed comp fields is ${top.n} (${compName(top.m, lang)})`) : '';
  return vi
    ? `  cả mùa chỉ có ${own} tướng mang tộc/hệ này, muốn hơn phải có Ấn${reach}`
    : `  only ${own} champions have this trait, more needs emblems${reach}`;
}

/* ---------------- The comp itself ---------------- */

const THIS_COMP = /(?:bài|đội|đội hình|team|comp|bai|doi hinh) (?:này|nay|đó|ấy|kia|trên)(?!\p{L})/iu;
/** "jinx vào bài này được không": the last answer's comp, though the question names something */
export const saysThisComp = (text: string): boolean => THIS_COMP.test(text);

/** "đội nào dễ thở", "chơi gì bây giờ": wants a comp picked, not the one on screen talked about */
export const asksWhichComp = (text: string): boolean =>
  /\b(?:doi|doi hinh|bai|team|form) (?:\w+ ){0,2}(?:nao|gi)\b|\b(?:choi|danh|di) (?:gi|con gi)\b|\b(?:which|what|best|good) (?:\w+ )?(?:comps?|teams?)\b/.test(foldSearch(text));
/** "thay X bằng Y được không", "nhét jinx vào": the comp on screen with something it does not have */
const CHANGES_COMP = /\b(?:thay|them|vao|doi cho|bo|nhet|ghep|hop|replace|swap|add|instead|fit)\b/;

/** "nhặt được món X, cho con nào": on a comp's page, one of its units */
const WHO_HOLDS = /\bcho (?:ai|con nao|tuong nao|con gi)\b|\b(?:ai|con nao|tuong nao) (?:cam|deo|giu|xai|dung)\b|\bwho (?:holds|should|gets|wears)\b/;

/** Whether a question asked on a comp's page is about that comp: "draven lắp gì" on a comp without him is not */
function isAboutPageComp(comp: MetaComp, text: string, names: QuestionNames): boolean {
  if (saysThisComp(text)) return true;
  const keys = [...names.units.map((id) => `unit:${id}`), ...names.traits.map((id) => `trait:${id}`), ...names.items.flatMap((id) => [`item:${id}`, `emblem:${id}`, `component:${id}`])];
  if (keys.some((key) => hitsOf(comp).has(key))) return true;
  if (names.items.length && !names.units.length && !names.traits.length && WHO_HOLDS.test(foldSearch(text)) && !asksWhichComp(text)) return true;
  return keys.length ? CHANGES_COMP.test(foldSearch(text)) : names.augments.length > 0 || !asksWhichComp(text);
}

/** Comps this question is about: named in it, else the page's, else (when it names nothing, or says "bài này") the last answer's */
export function compsInFocus(messages: readonly AssistantChatMessage[], path: string, comps: readonly MetaComp[], namesNothing: boolean, names: QuestionNames): MetaComp[] {
  const latest = [...messages].reverse().find((m) => m.role === 'user')?.content ?? '';
  const named = compsNamedIn(latest, [...comps]).map((n) => comps.find((c) => c.id === n.id)!);
  if (named.length) return named.slice(0, 2);
  const onPage = path.match(/\/comps\/([^/?#]+)/)?.[1];
  const page = onPage ? findCompOrMergeHome(comps, onPage) : undefined;
  if (page && isAboutPageComp(page, latest, names)) return [page];
  if (!namesNothing && !saysThisComp(latest)) return [];
  const answer = [...messages].reverse().find((m) => m.role === 'assistant')?.content ?? '';
  const linked = [...answer.matchAll(/\/comps\/([a-z0-9_-]+)/gi)].map((m) => findCompOrMergeHome(comps, m[1])).filter((c): c is MetaComp => Boolean(c));
  return [...new Set(linked)].slice(0, 2);
}

const CONTESTED: Record<NonNullable<MetaComp['contested']>, { vi: string; en: string }> = {
  Cao: { vi: 'nhiều người chơi, dễ bị tranh', en: 'often contested' },
  'Trung bình': { vi: 'số người chơi vừa phải', en: 'sometimes contested' },
  Thấp: { vi: 'ít người chơi', en: 'rarely contested' },
};

/** Everything the comp's page says that the one-line list of the prompt leaves out */
export function compLines(m: MetaComp, lang: Lang, isAsked = true): string[] {
  const vi = lang === 'vi';
  const names = (ids: readonly string[]) => [...new Set(ids)].map((id) => champName(id, lang)).join(', ');
  const row = (n: number) => names(m.units.filter((u) => u.row === n).map((u) => u.champId));
  const levels = m.guide.find((g) => /@ ?\d-\d/.test(g))?.match(/\d+ ?@ ?\d-\d/g)?.map((x) => x.split('@').map((s) => s.trim()));
  const augments = (m.bestAugments ?? []).flatMap((id) => {
    const a = tftData.augments.find((x) => x.apiName === id);
    const p = a && pathFor('augment', id, 'augments');
    return a ? [`${lang === 'en' ? a.nameEn || a.name : a.name}${p ? ` ${p}` : ''}`] : [];
  });
  const emblems = (m.emblemUse ?? []).slice(0, 2).map((use) => {
    const natives = new Set(nativesOf(traitOfEmblem(resolveCanonicalItemId(use.itemId))?.apiName ?? ''));
    const who = use.holders.find((h) => !natives.has(h.unitId));
    return `${itemName(use.itemId, lang)}${who ? ` (${vi ? 'cho' : 'on'} ${champName(who.unitId, lang)})` : ''}`;
  });
  const early = names(m.earlyUnits ?? []);
  const flex = names([...(m.flexUnits ?? []), ...(m.optionUnits ?? [])].map((u) => u.champId).slice(0, 5));
  return [
    `- ${isAsked ? (vi ? 'đội hình đang hỏi' : 'comp in question') : vi ? 'đội hình khớp nhất' : 'best match'}: ${compRef(m, lang)} · ${m.playstyle}${m.contested ? ` · ${CONTESTED[m.contested][lang]}` : ''}`,
    `  ${vi ? 'chủ lực và đồ' : 'carries and items'}: ${m.units.filter((u) => u.items.length >= 2).map((u) => `${champName(u.champId, lang)}${u.stars === 3 ? ' 3★' : ''} (${u.items.map((i) => itemName(i, lang)).join(', ')})`).join('; ')}`,
    levels?.length ? `  ${vi ? 'lên cấp' : 'levels'}: ${levels.map(([lv, at]) => `${vi ? 'cấp' : 'level'} ${lv} ${vi ? 'ở' : 'at'} ${at}`).join(', ')}` : '',
    early ? `  ${vi ? 'mở đầu bằng' : 'opens with'}: ${early}` : '',
    row(0) ? `  ${vi ? 'hàng đầu' : 'front row'}: ${row(0)}${row(3) ? `; ${vi ? 'hàng cuối' : 'back row'}: ${row(3)}` : ''}` : '',
    augments.length ? `  ${vi ? 'lõi gợi ý' : 'suggested augments'}: ${augments.join('; ')}` : '',
    emblems.length ? `  ${vi ? 'Ấn hay dùng' : 'emblems often used'}: ${emblems.join('; ')}` : '',
    flex ? `  ${vi ? 'tướng thay hoặc thêm được' : 'units to swap in or add'}: ${flex}` : '',
  ].filter(Boolean);
}
