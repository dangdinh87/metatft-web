/**
 * "Focus" grounding for the chat assistant: the champions the reader is asking about right now
 * (named in the question, in their previous question for follow-ups, or the champion page they are
 * on), with that champion's live best items / 3-item builds from the precomputed match insights and
 * the meta comps it plays in. The general DATA block only lists comps, so before this a question
 * like "lên đồ gì cho Ashe" got "Ashe is not meta, check /database" instead of an answer.
 */
import { champById, playableChampions, tftData } from '../../data/gameData';
import { foldSearch } from '../search/fold-search';
import { slugify } from '../seo/entity-slugs';
import type { EntityStatRow, MetaComp } from '../../types/tft';
import type { UnitItemInsight } from '../stats/insights-types';
import { hasObservedSample } from '../observed-stats';
import { OFFBEAT_COMPS } from '../../data/metaComps';
import { champName, itemName, pathFor } from './assistant-knowledge';
import { cleanTraitDescLines } from '../trait-desc-lines';
import type { AssistantChatMessage } from './assistant-shared-types';
import { augmentCompsLine, augmentCompsOf, holdersInComps, traitCompsLine, traitCountUnlockLine } from './assistant-entity-focus';
import { compsWithUnit, fitsInLine, heldArtifactsLine, heroCompsLine, heroOfAugment, openerLine, roleArtifactsLine, rowLabel, traitReachLine } from './assistant-comp-focus';
import { readQuestion } from './assistant-question-reader';
import { augmentFitLine, costsAsked } from './assistant-topic-focus';

type Lang = 'vi' | 'en';

const MAX_FOCUS = 3;
/** Champions a misspelt name may mean: more would be a list, not a question back */
const MAX_GUESSES = 2;
const MAX_ITEMS = 5;
const MAX_BUILDS = 3;
const MAX_COMPS = 3;
/** With this many names found, one more long word is a word, not a misspelt third name */
const MAX_TYPO_AFTER = 2;
/** Items held in fewer than this share (%) of the champion's games are niche, not advice. */
const MIN_ITEM_PICK = 3;
const MIN_BUILD_PICK = 1;

/** Champion apiNames named in `text` (diacritics-insensitive; 2-letter names like "Vi" must match case). */
function championsInText(text: string): string[] {
  const q = ` ${slugify(text).replace(/-/g, ' ')} `;
  const found: string[] = [];
  for (const c of playableChampions) {
    const names = [c.name, c.nameEn].filter(Boolean) as string[];
    const hit = names.some((name) => {
      const n = slugify(name).replace(/-/g, ' ');
      if (n.length >= 3) return q.includes(` ${n} `);
      // "vi" is also the Vietnamese "vì" once accents are stripped: require the capitalised name
      const re = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      return n.length > 0 && new RegExp(`(^|[^\\p{L}])${re}(?![\\p{L}])`, 'u').test(text);
    });
    if (hit) found.push(c.apiName);
  }
  for (const [alias, nameEn] of PLAYER_NICKNAMES) {
    if (!q.includes(` ${alias} `)) continue;
    const c = playableChampions.find((x) => x.nameEn === nameEn);
    if (c && !found.includes(c.apiName)) found.push(c.apiName);
  }
  // A misspelt second name next to an exact one ("đội hình zeri thì sao mở được smech") counts too:
  // on 12/12/2026 only Zeri was grounded and the model said Smeech needs no unlock.
  if (found.length < MAX_TYPO_AFTER) {
    const typo = championFromTypo(q, found);
    if (typo && !found.includes(typo)) found.push(typo);
  }
  // Nicknames and short forms the comp search box knows ("moder", "mf"), and the champion of a named Hero Augment
  for (const id of readQuestion([{ role: 'user', content: text }]).units) if (champById.has(id) && !found.includes(id)) found.push(id);
  return found;
}

/**
 * Vietnamese player nicknames (accent-free, as slugify leaves them) → English champion name.
 * Only names players really use: "cá sấu" for Renekton came from a live chat the bot missed.
 */
const PLAYER_NICKNAMES: Array<[string, string]> = [
  ['ca sau', 'Renekton'],
];

function editDistance(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cur = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
  }
  return row[b.length];
}

/** Words of the game a letter away from a champion ("boards" is not Bard) */
const NOT_A_SLIP = new Set(['board', 'boards', 'these', 'those']);

/**
 * Misspelt champion name ("reketon" → Renekton) or a first name alone ("renata"): one word of
 * 5+ letters within 1 edit (2 for 7+ letter names) of exactly one champion. Ties are skipped.
 */
function championFromTypo(q: string, exclude: string[] = []): string | null {
  // Words that already are an exact champion name never count as a typo of another one
  const exact = new Set(
    exclude.flatMap((id) => {
      const c = champById.get(id);
      return c ? [c.name, c.nameEn].filter(Boolean).flatMap((n) => slugify(n as string).split('-')) : [];
    })
  );
  const all = q.trim().split(/\s+/).filter((w) => !exact.has(w) && !NOT_A_SLIP.has(w));
  const words = all.filter((w) => w.length >= 5);
  // The start of one name only ("aphe" → Aphelios, "xaya" → Xayah): readers abbreviate long names
  const prefixes = all.filter((w) => w.length >= 4);
  let best: { id: string; d: number } | null = null;
  let tie = false;
  for (const c of playableChampions) {
    // Whole name and each long part ("renata" of Renata Glasc), so a first name alone also counts
    const parts = slugify(c.nameEn ?? c.name).split('-');
    const forms = [parts.join(''), ...(parts.length > 1 ? parts : [])].filter((n) => n.length >= 5);
    if (exclude.includes(c.apiName)) continue;
    const consider = (d: number) => {
      if (!best || d < best.d) { best = { id: c.apiName, d }; tie = false; }
      else if (d === best.d && best.id !== c.apiName) tie = true;
    };
    for (const n of forms) {
      for (const w of words) {
        const d = editDistance(w, n);
        if (d <= (n.length >= 7 ? 2 : 1)) consider(d);
      }
      for (const w of prefixes) if (n.length > w.length && n.startsWith(w)) consider(1);
    }
  }
  return best && !tie ? (best as { id: string }).id : null;
}

/**
 * When the latest question names no champion we can be sure of, the champions its long words are
 * closest to ("renatok" → Renata Glasc, Renekton), as apiNames. Their data goes into the focus block
 * and their names into an "unclear" line, so the model asks which one is meant — and can answer
 * right away for either — instead of guessing or replying "no such thing".
 */
export function guessUnclearChampions(messages: AssistantChatMessage[]): string[] {
  const latest = [...messages].reverse().find((m) => m.role === 'user')?.content ?? '';
  if (championsInText(latest).length) return [];
  const words = ` ${slugify(latest).replace(/-/g, ' ')} `.trim().split(/\s+/).filter((w) => w.length >= 5 && !NOT_A_SLIP.has(w));
  const scored = new Map<string, number>();
  for (const c of playableChampions) {
    const parts = slugify(c.nameEn ?? c.name).split('-');
    const forms = [parts.join(''), ...(parts.length > 1 ? parts : [])].filter((n) => n.length >= 5);
    for (const n of forms) for (const w of words) {
      const d = editDistance(w, n);
      // A guess must share the opening letters too, so everyday words don't pass as names
      if (d > (w.length >= 7 ? 3 : 2) || w.slice(0, 2) !== n.slice(0, 2)) continue;
      scored.set(c.apiName, Math.min(d, scored.get(c.apiName) ?? d));
    }
  }
  return [...scored.entries()].sort((a, b) => a[1] - b[1]).slice(0, MAX_GUESSES).map(([id]) => id);
}

/** Champion of a /champions/<slug> page the reader is on (locale prefix allowed). */
function championOfPath(path: string): string | null {
  const m = path.match(/\/champions\/([^/?#]+)/);
  if (!m) return null;
  const slug = `/champions/${m[1]}`;
  return playableChampions.find((c) => pathFor('unit', c.apiName, 'champions') === slug)?.apiName ?? null;
}

/** "ghép gì ra vô cực", "công thức huyết kiếm": an item's components */
const asksRecipe = (text: string): boolean => {
  const q = foldSearch(text);
  return /\bghep (?:\w+ ){0,2}(?:gi|nao|ra|sao|the nao|thanh)\b|\bcong thuc\b|\brecipes?\b|\bhow (?:do i|to) (?:make|craft|build)\b/.test(q) && readQuestion([{ role: 'user', content: text }]).items.length > 0;
};

/** Up to three champions this question is about, most specific first. */
export function findFocusChampions(messages: AssistantChatMessage[], path: string): string[] {
  const users = messages.filter((m) => m.role === 'user');
  const latest = users[users.length - 1]?.content ?? '';
  const asksElse = asksRecipe(latest) || costsAsked(latest).length > 0 || readQuestion([{ role: 'user', content: latest }]).unknownItem;
  let ids = championsInText(latest);
  // Follow-up without a name ("còn đồ thì sao?"): keep talking about the previous question's champion. What an item is
  // made of, or "toàn tướng 5 vàng", has nothing to do with it
  if (!ids.length && users.length > 1 && !asksElse) ids = championsInText(users[users.length - 2].content);
  if (!ids.length && !asksElse) ids = readQuestion(messages).units.filter((id) => champById.has(id));
  const onPage = championOfPath(path);
  if (onPage && !ids.includes(onPage)) ids.push(onPage);
  return ids.slice(0, MAX_FOCUS);
}

const itemOf = (id: string) => tftData.items.find((i) => i.apiName === id || i.apiName === tftData.itemAliases?.[id]);
const knownItem = (id: string) => Boolean(itemOf(id));
/** Normal completed items anyone can build; emblems/artifacts are listed apart (not always on offer). */
const craftable = (id: string) => itemOf(id)?.category === 'craftable';

function itemRef(id: string, lang: Lang): string {
  const p = pathFor('item', id, 'items');
  return `${itemName(id, lang)}${p ? ` ${p}` : ''}`;
}

/** What an item asked about does on this champion: its place, and the builds with it */
function askedItemLines(champId: string, itemIds: readonly string[], insight: UnitItemInsight | null, lang: Lang): string[] {
  const vi = lang === 'vi';
  const tb = vi ? 'TB' : 'avg';
  return itemIds.flatMap((id) => {
    if (!knownItem(id)) return [];
    const stat = insight?.items.find((i) => i.id === id);
    const head = `  ${vi ? 'món đang hỏi trên' : 'the item asked about, on'} ${champName(champId, lang)}: ${itemRef(id, lang)}`;
    if (!stat) return [`${head} (${vi ? 'chưa có số liệu cho cặp này: nói theo hiệu ứng, không bịa số' : 'no numbers for this pair: go by its effect, never invent any'})`];
    const builds = (insight?.builds ?? []).filter((b) => b.items.includes(id)).sort((a, b) => a.avgPlace - b.avgPlace).slice(0, 2);
    return [
      `${head} ${tb} ${stat.avgPlace.toFixed(2)}, top 4 ${Math.round(stat.top4Rate)}%${insight ? ` (${vi ? 'TB chung của tướng' : "the champion's own"} ${insight.avgPlace.toFixed(2)})` : ''}${
        builds.length ? `; ${vi ? 'bộ có món này' : 'builds with it'}: ${builds.map((b) => `${b.items.map((i) => itemName(i, lang)).join(' + ')} (${tb} ${b.avgPlace.toFixed(2)})`).join('; ')}` : ''
      }`,
    ];
  });
}

interface ChampionAsked {
  /** Boards and steps to open with */
  withOpening?: boolean;
  /** Asks for artifacts: say so when there is nothing on them */
  withArtifacts?: boolean;
}

function championLines(id: string, comps: MetaComp[], insight: UnitItemInsight | null, lang: Lang, askedItems: readonly string[], { withOpening = true, withArtifacts = false }: ChampionAsked): string[] {
  const c = champById.get(id);
  if (!c) return [];
  const vi = lang === 'vi';
  const tb = vi ? 'TB' : 'avg';
  const traits = (lang === 'en' ? c.traitsEn ?? c.traits : c.traits).join('/');
  const p = pathFor('unit', id, 'champions');
  const lines = [
    `- ${champName(id, lang)} (${c.cost}g, ${traits})${p ? ` ${p}` : ''}${
      insight ? ` · ${tb} ${insight.avgPlace.toFixed(2)} ${vi ? 'khi ra sân' : 'when fielded'}` : ''
    }`,
  ];

  // Set 19 locks some champions behind an in-game condition; without this line the model claimed
  // "TFT has no unlocks" when asked how to unlock Taliyah.
  const unlock = lang === 'en' ? c.unlockConditionEn ?? c.unlockCondition : c.unlockCondition;
  lines.push(
    unlock
      ? `  ${vi ? 'tướng cần mở khóa, điều kiện' : 'locked champion, unlock condition'}: ${unlock}`
      : `  ${vi ? 'không cần mở khóa (có sẵn trong cửa hàng)' : 'no unlock needed (always in the shop pool)'}`
  );
  const traitUnlock = traitCountUnlockLine(id, comps, lang);
  if (traitUnlock) lines.push(traitUnlock);
  // Hero augment ("Lõi Anh Hùng") for this champion, if the set has one
  const hero = tftData.augments.find((a) => a.apiName === `${id}_HeroAugment`);
  if (hero) {
    const desc = (lang === 'en' ? hero.descEn ?? hero.desc : hero.desc)?.replace(/\s+/g, ' ').trim();
    const hp = pathFor('augment', hero.apiName, 'augments');
    lines.push(
      `  ${vi ? 'Lõi Anh Hùng' : 'hero augment'}: ${lang === 'en' ? hero.nameEn || hero.name : hero.name}${hp ? ` ${hp}` : ''}${desc ? ` — ${desc}` : ''}`
    );
    const heroComps = heroCompsLine(hero.apiName, comps, lang);
    if (heroComps) lines.push(heroComps);
  }
  lines.push(...askedItemLines(id, askedItems, insight, lang));

  const ranked = (insight?.items ?? [])
    .filter((i) => i.pickRate >= MIN_ITEM_PICK && knownItem(i.id))
    .sort((a, b) => a.avgPlace - b.avgPlace);
  const items = ranked.filter((i) => craftable(i.id)).slice(0, MAX_ITEMS);
  // One emblem or artifact asked about has its own line above: with another's number next to it, the answer mixed them up
  const special = askedItems.some((i) => !craftable(i)) ? [] : ranked.filter((i) => !craftable(i.id)).slice(0, 2);
  if (items.length) {
    lines.push(
      `  ${vi ? 'đồ tốt nhất (TB khi cầm, top 4)' : 'best items (avg when holding, top 4)'}: ${items
        .map((i) => `${itemRef(i.id, lang)} ${tb} ${i.avgPlace.toFixed(2)}, top 4 ${Math.round(i.top4Rate)}%`)
        .join('; ')}`
    );
  }
  if (special.length) {
    lines.push(
      `  ${vi ? 'nếu có Ấn/Tạo Vật' : 'if you have an emblem/artifact'}: ${special
        .map((i) => `${itemRef(i.id, lang)} ${tb} ${i.avgPlace.toFixed(2)}`)
        .join('; ')}`
    );
  }
  // A build that places worse than the champion's own average is not advice: Choncc offered Kayle's
  // TB 4.81 build (placeDelta +0.33) as an "or" option on 08/12/2026.
  const builds = (insight?.builds ?? [])
    .filter((b) => b.pickRate >= MIN_BUILD_PICK && b.items.every(craftable) && b.avgPlace <= insight!.avgPlace)
    .sort((a, b) => a.avgPlace - b.avgPlace)
    .slice(0, MAX_BUILDS);
  if (builds.length) {
    lines.push(
      `  ${vi ? 'bộ 3 món tốt nhất' : 'best 3-item builds'}: ${builds
        .map((b) => `${b.items.map((i) => itemName(i, lang)).join(' + ')} (${tb} ${b.avgPlace.toFixed(2)}, top 4 ${Math.round(b.top4Rate)}%)`)
        .join('; ')}`
    );
  }
  if (!items.length && !builds.length) {
    lines.push(
      vi
        ? '  (chưa có số liệu đồ theo trận cho tướng này: lấy đồ từ đội hình bên dưới nếu có, còn không thì khuyên theo kiến thức chung và nói rõ là gợi ý chung)'
        : '  (no per-match item stats for this champion yet: use the comp items below if any, otherwise give general advice and say it is general)'
    );
  }

  const artifacts = heldArtifactsLine(id, comps, lang);
  if (artifacts) lines.push(artifacts);
  else if (withArtifacts && !special.some((i) => itemOf(i.id)?.category === 'artifact')) lines.push(roleArtifactsLine(id, comps, lang));

  const inComps = compsWithUnit(id, comps).slice(0, MAX_COMPS);
  for (const { comp: m, lead } of inComps) {
    const held = m.units.find((u) => u.champId === id)?.items ?? [];
    const stats = hasObservedSample(m) ? `, ${tb} ${m.avgPlace.toFixed(2)}` : '';
    const row = rowLabel(m, id, lang);
    lines.push(
      `  ${vi ? 'trong đội hình' : 'in comp'}: ${lang === 'en' ? m.nameEn || m.name : m.name} (${vi ? 'hạng' : 'tier'} ${m.tier}${stats}) /comps/${m.id} · ${
        lead ? (vi ? 'là chủ lực' : 'its carry') : vi ? 'tướng phụ' : 'a supporting unit'
      }${row ? `, ${row}` : ''}${held.length ? ` · ${vi ? 'cầm' : 'holds'} ${held.map((i) => itemName(i, lang)).join(', ')}` : ''}`
    );
  }
  if (withOpening) lines.push(...offbeatOpeningLines(id, lang));
  const opens = openerLine(id, comps, lang);
  if (opens) lines.push(opens);
  if (!inComps.length) {
    lines.push(vi ? '  (không nằm trong bàn cuối của đội hình meta nào ở DATA: nói rõ điều đó)' : '  (on no meta comp’s final board in DATA: say so)');
    const fits = fitsInLine(id, comps, lang);
    if (fits) lines.push(fits);
  }
  return lines;
}

const MAX_OPENINGS = 2;

/** "Bài Vladimir đầu game chơi gì": the opening of the bài dị named after this champion, as its panel shows it */
export function offbeatOpeningLines(id: string, lang: Lang): string[] {
  const vi = lang === 'vi';
  const name = champName(id, 'vi');
  return OFFBEAT_COMPS.filter((c) => c.offbeat?.opening && ` ${c.name} `.includes(` ${name} `))
    .slice(0, MAX_OPENINGS)
    .flatMap((c) => {
      const { boards, steps } = c.offbeat!.opening!;
      return [
        `  ${vi ? 'đầu game của bài dị' : 'early game of the offbeat comp'} "${vi ? c.name : c.nameEn || c.name}" (/bai-di?comp=${c.id}):`,
        ...boards.map((b) => `    ${vi ? 'cấp' : 'level'} ${b.level}: ${b.units.map((u) => champName(u, lang)).join(', ')}`),
        ...steps.map((s) => `    ${vi ? 'giai đoạn' : 'stage'} ${s.stage}: ${vi ? s.vi : s.en}`),
      ];
    });
}

/** Text block for the system prompt, or '' when the question names no champion. */
export function buildFocusBlock(
  ids: string[],
  comps: MetaComp[],
  insights: Map<string, UnitItemInsight | null>,
  lang: Lang,
  /** Items named next to the champions, or handed out by a named augment */
  askedItems: readonly string[] = [],
  asked: ChampionAsked = {}
): string {
  return ids.flatMap((id) => championLines(id, comps, insights.get(id) ?? null, lang, askedItems, asked)).join('\n');
}

// ---------------------------------------------------------------------------
// Items named in the question ("Vô Cực Kiếm cho tướng nào?"): recipe + who holds it in the meta comps.
// ---------------------------------------------------------------------------

const MAX_FOCUS_ITEMS = 2;
const MAX_HOLDERS = 4;

/** Common short names players write for completed items (accent-free, as slugify leaves them). */
const ITEM_NICKNAMES: Array<[string, string]> = [
  ['vo cuc', 'Infinity Edge'],
  ['cuong dao', "Guinsoo's Rageblade"],
  ['rabadon', "Rabadon's Deathcap"],
  ['shojin', 'Spear of Shojin'],
  ['warmog', "Warmog's Armor"],
  ['morello', 'Morellonomicon'],
  ['nashor', "Nashor's Tooth"],
  ['sterak', "Sterak's Gage"],
];

/** Completed item apiNames named in the latest user message, longest names first. */
export function findFocusItems(messages: AssistantChatMessage[]): string[] {
  const latest = [...messages].reverse().find((m) => m.role === 'user')?.content ?? '';
  const q = ` ${slugify(latest).replace(/-/g, ' ')} `;
  const candidates = tftData.items.filter((i) => i.category === 'craftable' && i.composition.length === 2);
  const found: string[] = [];
  const named = candidates
    .flatMap((i) => [i.name, i.nameEn].filter(Boolean).map((n) => ({ id: i.apiName, n: slugify(n as string).replace(/-/g, ' ') })))
    .filter((x) => x.n.length >= 4)
    .sort((a, b) => b.n.length - a.n.length);
  for (const { id, n } of named) if (q.includes(` ${n} `) && !found.includes(id)) found.push(id);
  for (const [alias, nameEn] of ITEM_NICKNAMES) {
    const item = candidates.find((i) => i.nameEn === nameEn);
    if (item && q.includes(` ${alias} `) && !found.includes(item.apiName)) found.push(item.apiName);
  }
  return found.slice(0, MAX_FOCUS_ITEMS);
}

/** Recipe and the champions holding the item in the meta comps (best comp first). */
export function buildItemFocusBlock(ids: string[], comps: MetaComp[], lang: Lang): string {
  const vi = lang === 'vi';
  const tb = vi ? 'TB' : 'avg';
  const observed = comps.filter(hasObservedSample);
  // Live comps carry ranked stats; the bundled fallback has none, so then keep the tier-list order
  const ranked = observed.length ? [...observed].sort((a, b) => a.avgPlace - b.avgPlace) : comps;
  return ids
    .flatMap((id) => {
      const item = itemOf(id);
      if (!item) return [];
      const recipe = item.composition.map((x) => itemName(x, lang)).join(' + ');
      const holders: string[] = [];
      for (const m of ranked) {
        for (const u of m.units) {
          if (!u.items.some((x) => x === id || tftData.itemAliases?.[x] === id)) continue;
          if (holders.some((h) => h.startsWith(champName(u.champId, lang) + ' '))) continue;
          const cp = pathFor('unit', u.champId, 'champions');
          holders.push(
            `${champName(u.champId, lang)}${cp ? ` ${cp}` : ''} (${vi ? 'trong' : 'in'} ${lang === 'en' ? m.nameEn || m.name : m.name}, ${vi ? 'hạng' : 'tier'} ${m.tier}, ${tb} ${m.avgPlace.toFixed(2)}, /comps/${m.id})`
          );
        }
        if (holders.length >= MAX_HOLDERS) break;
      }
      return [
        `- ${itemRef(id, lang)} = ${recipe}`,
        holders.length
          ? `  ${vi ? 'tướng cầm món này trong đội hình meta' : 'held in meta comps by'}: ${holders.slice(0, MAX_HOLDERS).join('; ')}`
          : `  ${vi ? '(không tướng nào trong đội hình meta ở DATA cầm món này)' : '(no meta comp in DATA uses this item)'}`,
      ];
    })
    .join('\n');
}

// ---------------------------------------------------------------------------
// Augments named in the question ("Battle of the Bands kích hoạt sao?"): effect, tier, stages and
// live numbers. On 08/12/2026 Choncc answered "no data, check /stats" although the set data has the
// effect — the DATA block only ranks the top prismatic augments, it never describes one.
// ---------------------------------------------------------------------------

const MAX_FOCUS_AUGMENTS = 2;
const MIN_FOCUS_AUGMENT_GAMES = 30;
/** Small words readers drop or add ("battle of bands" for "Battle of the Bands") */
const AUGMENT_STOPWORDS = new Set(['the', 'of', 'a', 'an', 'cua', 'la']);

function augmentWords(text: string): string {
  return ` ${slugify(text)
    .split('-')
    .filter((w) => w && !AUGMENT_STOPWORDS.has(w))
    .join(' ')} `;
}

/** Augment apiNames named in the latest user message: longest name wins, so "Băng Trộm II+" beats "Băng Trộm". */
export function findFocusAugments(messages: AssistantChatMessage[]): string[] {
  const latest = [...messages].reverse().find((m) => m.role === 'user')?.content ?? '';
  let q = augmentWords(latest);
  const named = tftData.augments
    .flatMap((a) => [a.name, a.nameEn].filter(Boolean).map((n) => ({ id: a.apiName, n: augmentWords(n as string).trim() })))
    // one short word ("Tank", "Gold") is too likely to be an ordinary word in a question
    .filter((x) => (x.n.includes(' ') ? x.n.length >= 6 : x.n.length >= 8))
    .sort((a, b) => b.n.length - a.n.length);
  const found: string[] = [];
  for (const { id, n } of named) {
    if (found.length >= MAX_FOCUS_AUGMENTS) break;
    if (!q.includes(` ${n} `) || found.includes(id)) continue;
    found.push(id);
    q = q.replace(` ${n} `, ' ');
  }
  return found;
}

const AUGMENT_TIER: Record<1 | 2 | 3, { vi: string; en: string }> = {
  1: { vi: 'Bạc', en: 'Silver' },
  2: { vi: 'Vàng', en: 'Gold' },
  3: { vi: 'Kim Cương', en: 'Prismatic' },
};

/** Full items an augment hands out ("Nhận 1 Cuồng Đao Guinsoo"), longest names first so a name inside another is not one */
export function itemsFromAugment(augmentId: string): string[] {
  let desc = tftData.augments.find((a) => a.apiName === augmentId)?.desc ?? '';
  const found: string[] = [];
  const full = tftData.items.filter((i) => i.category === 'craftable' || i.category === 'artifact').sort((a, b) => b.name.length - a.name.length);
  for (const i of full) {
    if (found.length >= 2 || !desc.includes(`1 ${i.name}`)) continue;
    found.push(i.apiName);
    desc = desc.replaceAll(i.name, '');
  }
  return found;
}

function handedItemsLine(augmentId: string, comps: MetaComp[], lang: Lang): string {
  const vi = lang === 'vi';
  const list = itemsFromAugment(augmentId).map((id) => {
    const holders = holdersInComps(id, comps, lang);
    return `${itemRef(id, lang)}${holders.length ? ` → ${vi ? 'tướng hay cầm' : 'usually held by'}: ${holders.slice(0, 3).join('; ')}` : ''}`;
  });
  return list.length ? `  ${vi ? 'lõi này cho' : 'this augment gives'}: ${list.join(' | ')}` : '';
}

export function buildAugmentFocusBlock(ids: string[], lang: Lang, stats?: EntityStatRow[], comps: MetaComp[] = []): string {
  const vi = lang === 'vi';
  return ids
    .flatMap((id) => {
      const a = tftData.augments.find((x) => x.apiName === id);
      if (!a) return [];
      const p = pathFor('augment', id, 'augments');
      const desc = (vi ? a.desc : a.descEn ?? a.desc)?.replace(/\s+/g, ' ').trim().slice(0, 500);
      const row = stats?.find((r) => r.id === id && r.games >= MIN_FOCUS_AUGMENT_GAMES);
      const tier = AUGMENT_TIER[a.tierLevel]?.[vi ? 'vi' : 'en'];
      return [
        `- ${vi ? 'lõi nâng cấp' : 'augment'} ${vi ? a.name : a.nameEn || a.name}${p ? ` ${p}` : ''} · ${vi ? 'bậc' : 'tier'} ${tier}${
          a.stages?.length ? ` · ${vi ? 'xuất hiện ở' : 'offered at'} ${a.stages.join(', ')}` : ''
        }`,
        desc ? `  ${vi ? 'hiệu ứng / điều kiện kích hoạt' : 'effect / how it activates'}: ${desc}` : '',
        row
          ? `  ${vi ? 'số liệu' : 'stats'}: ${vi ? 'hạng trung bình' : 'avg placement'} ${row.avgPlace.toFixed(2)} · ${row.games} ${vi ? 'trận' : 'games'}`
          : `  ${vi ? 'không có số liệu thứ hạng của lõi này: đừng nêu số nào cho lõi, và chỉ nhắc là chưa có số liệu khi câu hỏi hỏi lõi mạnh hay yếu' : 'no placement stats for this augment: give no number for it, and mention that only when asked how strong it is'}`,
        handedItemsLine(id, comps, lang),
        heroOfAugment(id) ? heroCompsLine(id, comps, lang) : comps.length ? augmentCompsLine(id, comps, lang) : '',
        // One list per augment: the site's own when it has one
        heroOfAugment(id) || augmentCompsOf(id, comps).length ? '' : augmentFitLine(id, comps, lang),
      ].filter(Boolean);
    })
    .join('\n');
}

// ---------------------------------------------------------------------------
// Traits named in the question ("8-Bit kích hoạt mốc mấy?"): breakpoints, champions and the effect.
// Without this the model answered "8-Bit does not exist" on 08/12/2026 (the DATA block only lists names).
// ---------------------------------------------------------------------------

const MAX_FOCUS_TRAITS = 2;

/** Trait apiNames named in the latest user message (whole-word, accent-insensitive). */
export function findFocusTraits(messages: AssistantChatMessage[]): string[] {
  const latest = [...messages].reverse().find((m) => m.role === 'user')?.content ?? '';
  const q = ` ${slugify(latest).replace(/-/g, ' ')} `;
  const named = tftData.traits
    .flatMap((t) => [t.name, t.nameEn].filter(Boolean).map((n) => ({ id: t.apiName, n: slugify(n as string).replace(/-/g, ' ') })))
    .filter((x) => x.n.length >= 3)
    .sort((a, b) => b.n.length - a.n.length);
  const found: string[] = [];
  for (const { id, n } of named) if (q.includes(` ${n} `) && !found.includes(id)) found.push(id);
  return found.slice(0, MAX_FOCUS_TRAITS);
}

export function buildTraitFocusBlock(ids: string[], lang: Lang, comps: MetaComp[] = []): string {
  const vi = lang === 'vi';
  return ids
    .flatMap((id) => {
      const t = tftData.traits.find((x) => x.apiName === id);
      if (!t) return [];
      const name = vi ? t.name : t.nameEn || t.name;
      const p = pathFor('trait', id, 'traits');
      const breakpoints = [...new Set((t.effects ?? []).map((e) => e.minUnits))].sort((a, b) => a - b);
      const champs = playableChampions
        .filter((c) => c.traits.includes(t.name) || (c.traitsEn ?? []).includes(t.nameEn ?? ''))
        .map((c) => {
          const cp = pathFor('unit', c.apiName, 'champions');
          return `${champName(c.apiName, lang)} (${c.cost}g)${cp ? ` ${cp}` : ''}`;
        });
      const desc = cleanTraitDescLines(vi ? t.desc ?? '' : t.descEn ?? t.desc ?? '')
        .join(' ')
        .replace(/\s+/g, ' ')
        .slice(0, 500);
      const unique = breakpoints.length === 1 && breakpoints[0] === 1 && champs.length <= 1;
      return [
        `- ${vi ? 'tộc/hệ' : 'trait'} ${name}${p ? ` ${p}` : ''} · ${vi ? 'mốc kích hoạt' : 'breakpoints'}: ${breakpoints.join(' / ') || '?'}${
          unique ? (vi ? ' (tộc/hệ độc nhất: có 1 tướng là kích hoạt)' : ' (unique trait: active with its one champion)') : ''
        }`,
        `  ${vi ? 'tướng' : 'champions'}: ${champs.join('; ') || (vi ? '(không có)' : '(none)')}`,
        unique ? '' : traitReachLine(id, comps, lang),
        desc ? `  ${vi ? 'hiệu ứng' : 'effect'}: ${desc}` : '',
        comps.length && !unique ? traitCompsLine(id, comps, lang) : '',
      ].filter(Boolean);
    })
    .join('\n');
}
