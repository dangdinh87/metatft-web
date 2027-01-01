/**
 * Extra FOCUS grounding for Choncc, built from what real readers asked between 09/12 and 14/12/2026
 * (D1 assistant_chats) and the bot answered badly:
 * - any item, not only craftable ones: emblems ("ấn hát chính nên chơi đội gì"), artifacts
 *   ("Găng Đấu Sĩ tạo tác chơi bài nào"), components — with the effect text and the meta comps it fits;
 * - the entity of the page the reader is on (/items, /augments, /traits), so "món này" / a bare name
 *   on /items/mittens is about Mittens, not a guess;
 * - meta comps that run a trait (emblem and "tôi muốn chơi tiệc bãi biển" questions);
 * - "Exodia" / "exo": player slang for a Fast 9 board stacked with 5- and 7-cost units;
 * - champions unlocked by counting active traits (Smeech: 9 non-unique traits at level 9): which meta
 *   boards come closest, instead of "không cần mở khóa" or a dodge;
 * - comps whose guide suggests an augment ("bài nào chơi Cặp Đôi Hoàn Cảnh").
 */
import { augmentPickReason } from '../augment-comps';
import { augmentFit, generalAugmentComps, suitsAnyComp } from '../augment-fit';
import { champById, tftData } from '../../data/gameData';
import { compsForHandedItem } from '../../components/comps/comp-item-signals';
import { emblemLabPool } from '../../components/comps/emblem-lab-pool';
import { findEmblemComps } from '../emblem-lab/emblem-finder';
import { getEmblemRules } from '../emblem-lab/emblem-rules';
import type { EmblemCompRow } from '../emblem-lab/types';
import { slugify } from '../seo/entity-slugs';
import type { MetaComp, Trait } from '../../types/tft';
import { highCostUnits, isExodiaComp } from '../exodia';
import { hasObservedSample } from '../observed-stats';
import { champName, itemName, pathFor } from './assistant-knowledge';
import { augmentReason } from './assistant-augment-reason';
import { emblemWearerLines, manyEmblemsLine } from './assistant-comp-focus';
import type { AssistantChatMessage } from './assistant-shared-types';

type Lang = 'vi' | 'en';

const MAX_FOCUS_ITEMS = 2;
const MAX_TRAIT_COMPS = 3;
const MAX_ITEM_HOLDERS = 4;
const MAX_AUGMENT_COMPS = 3;
/**
 * "của" / "of" / "the" are dropped or added by readers ("kiếm tay bạc" for "Kiếm Của Tay Bạc"). Not "an":
 * that is "Ấn" without accents, and dropping it turned "Pentakill cần mấy tướng" into the Pentakill Emblem.
 */
const STOPWORDS = new Set(['the', 'of', 'cua']);

function words(text: string): string {
  return ` ${slugify(text)
    .split('-')
    .filter((w) => w && !STOPWORDS.has(w))
    .join(' ')} `;
}

const latestQuestion = (messages: AssistantChatMessage[]) =>
  [...messages].reverse().find((m) => m.role === 'user')?.content ?? '';

const compName = (m: MetaComp, lang: Lang) => (lang === 'en' ? m.nameEn || m.name : m.name);
const traitName = (t: Trait, lang: Lang) => (lang === 'en' ? t.nameEn || t.name : t.name);

function compStats(m: MetaComp, lang: Lang): string {
  const vi = lang === 'vi';
  const avg = hasObservedSample(m) ? `, ${vi ? 'TB' : 'avg'} ${m.avgPlace.toFixed(2)}` : '';
  return `${vi ? 'hạng' : 'tier'} ${m.tier}${avg}, /comps/${m.id}`;
}

// ---------------------------------------------------------------------------
// Items of every kind named in the question or open on the page
// ---------------------------------------------------------------------------

const ITEM_KINDS = new Set(['craftable', 'emblem', 'artifact', 'radiant', 'component']);

/** Item apiNames named in the latest question, longest name first (all categories, not only craftable). */
export function findFocusItemsAnyKind(messages: AssistantChatMessage[]): string[] {
  let q = words(latestQuestion(messages));
  const named = tftData.items
    .filter((i) => ITEM_KINDS.has(i.category))
    .flatMap((i) => [i.name, i.nameEn].filter(Boolean).map((n) => ({ id: i.apiName, n: words(n as string).trim() })))
    // one short word ("Ấn", "Giáp") is too likely to be an ordinary word
    .filter((x) => (x.n.includes(' ') ? x.n.length >= 6 : x.n.length >= 7))
    .sort((a, b) => b.n.length - a.n.length);
  const found: string[] = [];
  for (const { id, n } of named) {
    if (found.length >= MAX_FOCUS_ITEMS) break;
    if (!q.includes(` ${n} `) || found.includes(id)) continue;
    found.push(id);
    q = q.replace(` ${n} `, ' ');
  }
  return found;
}

export interface PageEntity {
  kind: 'item' | 'augment' | 'trait';
  id: string;
}

/** The item / augment / trait page the reader is on (locale prefix allowed), or null. */
export function entityOfPath(path: string): PageEntity | null {
  const m = path.match(/\/(items|augments|traits)\/([^/?#]+)/);
  if (!m) return null;
  const target = `/${m[1]}/${m[2]}`;
  if (m[1] === 'items') {
    const it = tftData.items.find((i) => pathFor('item', i.apiName, 'items') === target);
    return it ? { kind: 'item', id: it.apiName } : null;
  }
  if (m[1] === 'augments') {
    const a = tftData.augments.find((x) => pathFor('augment', x.apiName, 'augments') === target);
    return a ? { kind: 'augment', id: a.apiName } : null;
  }
  const t = tftData.traits.find((x) => pathFor('trait', x.apiName, 'traits') === target);
  return t ? { kind: 'trait', id: t.apiName } : null;
}

// ---------------------------------------------------------------------------
// Traits on a comp's board
// ---------------------------------------------------------------------------

const traitByName = new Map<string, Trait>();
for (const t of tftData.traits) {
  traitByName.set(t.name, t);
  if (t.nameEn) traitByName.set(t.nameEn, t);
}

/** "Renegade Emblem" / "Ấn Ngoại Đạo" → the Renegade trait */
export function traitOfEmblem(itemId: string): Trait | null {
  const it = tftData.items.find((i) => i.apiName === itemId);
  if (!it || it.category !== 'emblem') return null;
  const en = it.nameEn?.replace(/\s*Emblem$/i, '').trim();
  const vi = it.name.replace(/^Ấn\s+/u, '').trim();
  return (en && traitByName.get(en)) || traitByName.get(vi) || null;
}

const breakpoints = (t: Trait) => [...new Set((t.effects ?? []).map((e) => e.minUnits))].sort((a, b) => a - b);

/** Trait apiName → units counting toward it on the board (each champion once, emblems held add the trait). */
export function boardTraitCounts(m: MetaComp): Map<string, number> {
  const counts = new Map<string, number>();
  const seen = new Set<string>();
  for (const u of m.units) {
    if (seen.has(u.champId)) continue;
    seen.add(u.champId);
    const c = champById.get(u.champId);
    const own = new Set((c?.traits ?? []).map((n) => traitByName.get(n)?.apiName).filter(Boolean) as string[]);
    for (const it of u.items) {
      const t = traitOfEmblem(it);
      if (t) own.add(t.apiName);
    }
    for (const id of own) counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return counts;
}

/** A trait with a single breakpoint of 1 and one champion ("tộc/hệ độc nhất") */
function isUniqueTrait(t: Trait): boolean {
  const bp = breakpoints(t);
  return bp.length === 1 && bp[0] === 1;
}

/** Non-unique traits active on the comp's final board */
export function activeNonUniqueTraits(m: MetaComp): number {
  let n = 0;
  for (const [id, count] of boardTraitCounts(m)) {
    const t = tftData.traits.find((x) => x.apiName === id);
    if (!t || isUniqueTrait(t)) continue;
    const first = breakpoints(t)[0];
    if (first && count >= first) n++;
  }
  return n;
}

const byPlacement = (a: MetaComp, b: MetaComp) => a.avgPlace - b.avgPlace;

/** Meta comps that field the trait at its first breakpoint or more: most units of it first, then placement. */
function compsRunningTrait(traitId: string, comps: MetaComp[], lang: Lang): string[] {
  const t = tftData.traits.find((x) => x.apiName === traitId);
  if (!t) return [];
  const first = breakpoints(t)[0] ?? 1;
  return comps
    .map((m) => ({ m, n: boardTraitCounts(m).get(traitId) ?? 0 }))
    .filter((x) => x.n >= Math.max(first, 2) || (first === 1 && x.n >= 1))
    .sort((a, b) => b.n - a.n || byPlacement(a.m, b.m))
    .slice(0, MAX_TRAIT_COMPS)
    .map(({ m, n }) => `${compName(m, lang)} (${n} ${traitName(t, lang)} ${lang === 'vi' ? 'trên bàn' : 'on board'}, ${compStats(m, lang)})`);
}

/** Line for the trait focus: the meta comps running it, or an explicit "none". */
export function traitCompsLine(traitId: string, comps: MetaComp[], lang: Lang): string {
  const vi = lang === 'vi';
  const list = compsRunningTrait(traitId, comps, lang);
  return list.length
    ? `  ${vi ? 'đội hình meta chạy tộc/hệ này' : 'meta comps running this trait'}: ${list.join('; ')}`
    : `  ${vi ? '(không đội hình meta nào ở DATA chạy tộc/hệ này)' : '(no meta comp in DATA runs this trait)'}`;
}

// ---------------------------------------------------------------------------
// Item focus for every kind
// ---------------------------------------------------------------------------

export function holdersInComps(id: string, comps: MetaComp[], lang: Lang): string[] {
  const vi = lang === 'vi';
  // Artifacts and radiants: the comps and holders the tier list's "Đồ đang có" answers with, best fit first
  const handed = compsForHandedItem(comps, id, MAX_ITEM_HOLDERS);
  if (handed.length) {
    // A comp with no holder on record says nothing about who to give it to
    const held = handed.filter(({ holders }) => holders.length);
    if (held.length) {
      return held.map(({ comp, holders: [who] }) => {
        const cp = pathFor('unit', who, 'champions');
        return `${champName(who, lang)}${cp ? ` ${cp}` : ''} (${vi ? 'trong' : 'in'} ${compName(comp, lang)}, ${compStats(comp, lang)})`;
      });
    }
  }
  const out: string[] = [];
  const seen = new Set<string>();
  for (const m of [...comps].sort(byPlacement)) {
    for (const u of m.units) {
      if (!u.items.some((x) => x === id || tftData.itemAliases?.[x] === id) || seen.has(u.champId)) continue;
      seen.add(u.champId);
      const cp = pathFor('unit', u.champId, 'champions');
      out.push(`${champName(u.champId, lang)}${cp ? ` ${cp}` : ''} (${vi ? 'trong' : 'in'} ${compName(m, lang)}, ${compStats(m, lang)})`);
    }
    if (out.length >= MAX_ITEM_HOLDERS) break;
  }
  return out.slice(0, MAX_ITEM_HOLDERS);
}

const KIND_LABEL: Record<string, { vi: string; en: string }> = {
  emblem: { vi: 'Ấn (cho thêm tộc/hệ)', en: 'emblem (adds a trait)' },
  artifact: { vi: 'Tạo Vật (tạo tác, không ghép được)', en: 'artifact (cannot be crafted)' },
  radiant: { vi: 'đồ Ánh Sáng', en: 'radiant item' },
  component: { vi: 'mảnh đồ cơ bản', en: 'component' },
};

/** The comps Emblem Lab lists for these emblems, in its order: what the page a reader opens next will say */
function emblemRows(ids: readonly string[], comps: MetaComp[]): EmblemCompRow[] {
  const rules = getEmblemRules(tftData.setNumber);
  return rules ? findEmblemComps(emblemLabPool(comps), rules, ids).rows : [];
}

function emblemRowText(row: EmblemCompRow, lang: Lang): string {
  const vi = lang === 'vi';
  const parts = row.fits
    .filter((fit) => fit.source === 'data')
    .map((fit) => {
      const holder = fit.holderId ? `${champName(fit.holderId, lang)} ${vi ? 'cầm' : 'holds'} ` : '';
      const share = fit.share ? `, ${vi ? `có trong ${Math.round(fit.share * 100)}% số trận của đội` : `on ${Math.round(fit.share * 100)}% of its games`}` : '';
      return `${holder}${itemName(fit.emblemId, lang)}${share}`;
    });
  return `${compName(row.comp, lang)} (${[...parts, compStats(row.comp, lang)].join('; ')})`;
}

const emblemLabPath = (ids: readonly string[], build = false) => `/emblem-lab?emblem=${ids.join(',')}${build ? '&view=build' : ''}`;

/** The first comp Emblem Lab lists that uses every one of these emblems */
export const compForEmblems = (ids: readonly string[], comps: MetaComp[]): MetaComp | undefined =>
  emblemRows(ids, comps).find((row) => row.itemFit.emblemHits === ids.length)?.comp;

/** "Tôi có ấn A và ấn B": the comps using both, or that there is none */
function emblemPairLine(ids: readonly string[], comps: MetaComp[], lang: Lang): string {
  const vi = lang === 'vi';
  const both = emblemRows(ids, comps).filter((row) => row.itemFit.emblemHits === ids.length).slice(0, MAX_TRAIT_COMPS);
  const names = ids.map((id) => itemName(id, lang)).join(' + ');
  return both.length
    ? `- ${names}: ${vi ? 'đội dùng được cả hai ấn' : 'comps that use both emblems'}: ${both.map((row) => emblemRowText(row, lang)).join('; ')}. ${vi ? 'xem thêm' : 'more'}: ${emblemLabPath(ids)}`
    : [
        `- ${names}: ${vi ? `chưa đội nào hay ghép đủ ${ids.length} ấn này; đội gợi ý dùng đủ` : `no comp often uses all ${ids.length}; suggested comps that do`}: ${emblemLabPath(ids, true)}`,
        manyEmblemsLine(ids, comps, lang),
      ].filter(Boolean).join('\n');
}

/**
 * Lines for items that are not plain craftables (craftables keep buildItemFocusBlock): effect text, and
 * Emblem Lab's comps and holders for an emblem (the comps that run its trait when it has none) / the champions holding the item in meta comps / what a
 * component builds into.
 */
export function buildAnyItemFocusBlock(ids: string[], comps: MetaComp[], lang: Lang, askedUnits: readonly string[] = []): string {
  const vi = lang === 'vi';
  const emblems = ids.filter((id) => tftData.items.find((i) => i.apiName === id)?.category === 'emblem');
  const blocks = ids.flatMap((id) => {
      const it = tftData.items.find((i) => i.apiName === id);
      if (!it || it.category === 'craftable') return [];
      const p = pathFor('item', id, 'items');
      const label = KIND_LABEL[it.category]?.[vi ? 'vi' : 'en'] ?? it.category;
      const desc = (vi ? it.desc : it.descEn ?? it.desc)?.replace(/\s+/g, ' ').trim().slice(0, 400);
      const lines = [`- ${itemName(id, lang)}${p ? ` ${p}` : ''} · ${label}`];
      if (it.composition?.length === 2) lines.push(`  ${vi ? 'công thức' : 'recipe'}: ${it.composition.map((x) => itemName(x, lang)).join(' + ')}`);
      if (desc) lines.push(`  ${vi ? 'hiệu ứng' : 'effect'}: ${desc}`);
      if (it.category === 'emblem') {
        const t = traitOfEmblem(id);
        if (t) {
          const tp = pathFor('trait', t.apiName, 'traits');
          lines.push(`  ${vi ? 'cho tộc/hệ' : 'grants trait'}: ${traitName(t, lang)}${tp ? ` ${tp}` : ''} (${vi ? 'mốc' : 'breakpoints'} ${breakpoints(t).join('/')})`);
          if (breakpoints(t)[0] === 1)
            lines.push(
              `  ${vi ? `mốc đầu là 1: đội chưa có tướng ${traitName(t, lang)} nào, chỉ cần một tướng đeo Ấn là kích thêm được 1 tộc/hệ (hợp Jazz và bài cần nhiều tộc/hệ)` : `it starts at 1: on a board without ${traitName(t, lang)}, one holder alone activates one more trait (good for Jazz and for trait-count boards)`}`
            );
          const rows = emblemRows([id], comps).slice(0, MAX_TRAIT_COMPS);
          lines.push(...emblemWearerLines(id, comps, lang, askedUnits, rows.length > 0));
          if (rows.length) {
            lines.push(`  ${vi ? 'đội hợp ấn này, hợp nhất trước' : 'comps for this emblem, best fit first'}: ${rows.map((row) => emblemRowText(row, lang)).join('; ')}`);
            lines.push(`  ${vi ? 'xem thêm' : 'more'}: ${emblemLabPath([id])}`);
          } else {
            lines.push(`  ${vi ? 'chưa đội nào hay ghép ấn này; đội gợi ý dùng được ấn' : 'no comp often uses this emblem; suggested comps that can'}: ${emblemLabPath([id], true)}`);
            lines.push(traitCompsLine(t.apiName, comps, lang));
          }
        }
      } else if (it.category === 'component') {
        const builds = tftData.items
          .filter((x) => x.category === 'craftable' && x.composition?.includes(id))
          .slice(0, 9)
          .map((x) => {
            const other = x.composition.find((c) => c !== id) ?? id;
            return `${itemName(x.apiName, lang)} (+ ${itemName(other, lang)})`;
          });
        if (builds.length) lines.push(`  ${vi ? 'ghép thành' : 'builds into'}: ${builds.join('; ')}`);
      } else {
        const holders = holdersInComps(id, comps, lang);
        lines.push(
          holders.length
            ? `  ${vi ? 'tướng cầm món này trong đội hình meta' : 'held in meta comps by'}: ${holders.join('; ')}`
            : vi
              ? '  (chưa có số liệu theo trận cho món này: khuyên tướng hợp theo hiệu ứng ở trên và nói rõ là gợi ý chung, không bịa số)'
              : '  (no per-match stats for this item: suggest who it suits from the effect above, say it is general advice, never invent numbers)'
        );
      }
      return lines;
    });
  if (emblems.length > 1) blocks.push(emblemPairLine(emblems.slice(0, 3), comps, lang));
  return blocks.join('\n');
}

// ---------------------------------------------------------------------------
// Exodia, trait-count unlocks, augment → comps
// ---------------------------------------------------------------------------

/** "exodia", "exo", "exodiaa", "form exo" */
export function asksExodia(messages: AssistantChatMessage[]): boolean {
  return slugify(latestQuestion(messages))
    .split('-')
    .some((w) => /^exo(d[iy]a*)?$/.test(w));
}

/** The comps the site badges Exodia (lib/exodia.ts), best placement first. */
export function buildExodiaBlock(comps: MetaComp[], lang: Lang): string {
  const vi = lang === 'vi';
  const ranked = comps
    .filter(isExodiaComp)
    .map((m) => ({ m, big: highCostUnits(m) }))
    .sort((a, b) => byPlacement(a.m, b.m))
    .slice(0, 3);
  const head = vi
    ? '- "Exodia" / "exo" là tiếng lóng của người chơi: lên cấp 9 (Fast 9) rồi dồn bàn toàn tướng 5 vàng và tướng 7 vàng mở khóa. Không phải tên tướng hay đội hình riêng. Rất tốn vàng: hợp khi còn nhiều máu; dừng ở cấp 9 thường kém hơn đội khác, lên được cấp 10 mới dễ về nhất. Đội Exodia đang có:'
    : '- "Exodia" / "exo" is player slang: go level 9 (Fast 9) and stack the board with 5-cost and unlocked 7-cost units. Not a champion or a named comp. It costs a lot of gold: go for it with plenty of health; stopping at level 9 usually places worse than other comps, level 10 is where it wins. Exodia comps now:';
  if (!ranked.length) return `${head}\n  ${vi ? '(không đội hình nào ở DATA là Exodia lúc này)' : '(no comp in DATA is an Exodia one right now)'}`;
  return [
    head,
    ...ranked.map(
      ({ m, big }) =>
        `  ${compName(m, lang)} (${m.playstyle}, ${compStats(m, lang)}) · ${vi ? 'tướng 5–7 vàng' : '5–7 cost'}: ${big.map((id) => champName(id, lang)).join(', ')}`
    ),
  ].join('\n');
}

/** For champions unlocked by counting active traits (Smeech): the meta boards with the most of them. */
export function traitCountUnlockLine(champId: string, comps: MetaComp[], lang: Lang): string {
  const c = champById.get(champId);
  const cond = `${c?.unlockConditionEn ?? ''} ${c?.unlockCondition ?? ''}`;
  if (!/non-unique|không phải duy nhất/i.test(cond)) return '';
  const vi = lang === 'vi';
  const best = [...comps]
    .map((m) => ({ m, n: activeNonUniqueTraits(m) }))
    .sort((a, b) => b.n - a.n || byPlacement(a.m, b.m))
    .slice(0, 3)
    .map(({ m, n }) => `${compName(m, lang)} (${n} ${vi ? 'tộc/hệ' : 'traits'} ${vi ? 'trên bàn cuối' : 'on its final board'}, ${compStats(m, lang)})`);
  if (!best.length) return '';
  return vi
    ? `  đội hình meta kích nhiều tộc/hệ (không tính tộc/hệ độc nhất) nhất: ${best.join('; ')}. Thiếu thì thêm tướng lẻ 1–2 vàng, hoặc Ấn của một tộc/hệ CHƯA có trên bàn (Ấn của tộc đã kích không tính thêm), để mở mốc đầu của tộc khác cho đủ số.`
    : `  meta boards with the most active non-unique traits: ${best.join('; ')}. Short of the count: add a cheap unit, or an emblem of a trait NOT yet on the board (an emblem of an active trait adds nothing), to open another trait's first breakpoint.`;
}

/** The comps listed for an augment, best first: same list as its page; trait and hero augments, the comps whose guide names them */
export function augmentCompsOf(augmentId: string, comps: MetaComp[]): MetaComp[] {
  const general = generalAugmentComps(augmentId, comps, MAX_AUGMENT_COMPS);
  return (general.length ? general : comps.filter((m) => m.bestAugments?.includes(augmentId)).sort(byPlacement)).slice(0, MAX_AUGMENT_COMPS);
}

/** Comps whose guide suggests this augment ("bài nào chơi Cặp Đôi Hoàn Cảnh"). */
export function augmentCompsLine(augmentId: string, comps: MetaComp[], lang: Lang): string {
  const vi = lang === 'vi';
  if (suitsAnyComp(augmentId)) return vi ? '  (lõi này đội nào cũng dùng được: chọn bài theo đồ và tướng đang có)' : '  (any comp can use this augment: pick the comp by the items and units in hand)';
  const list = augmentCompsOf(augmentId, comps).map((m) => {
    const fit = augmentPickReason(augmentId, m) ?? augmentFit(augmentId, m);
    return `${compName(m, lang)} (${compStats(m, lang)}${fit ? `; ${vi ? 'vì' : 'because'} ${augmentReason(fit, lang)}` : ''})`;
  });
  return list.length
    ? `  ${vi ? 'đội hình meta hợp lõi này' : 'meta comps that suit it'}: ${list.join('; ')}`
    : vi
      ? '  (không đội hình meta nào gợi ý lõi này: chọn bài theo hiệu ứng — lõi reroll/bản sao hợp bài Slow Roll ở META COMPS, lõi tộc/hệ hợp bài chạy tộc đó)'
      : '  (no meta comp suggests this augment: match it by effect — reroll/copy augments suit the Slow Roll comps in META COMPS, trait augments the comps running that trait)';
}
