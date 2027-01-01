/**
 * FOCUS lines for questions about a subject rather than a name: level 11, Exodia with a champion, "tướng 5 vàng", bài dị,
 * an augment the site does not know. Added 27/12/2026, after the week's missed questions were asked again and these were
 * still wrong. Runs in the Worker: nothing here may import a browser module.
 */
import { COMP_COACHING_EN, OFFBEAT_COMPS } from '../../data/metaComps';
import { champById, playableChampions, tftData } from '../../data/gameData';
import { foldSearch } from '../search/fold-search';
import type { MetaComp } from '../../types/tft';
import { champName, itemName, pathFor } from './assistant-knowledge';
import { asksWhichComp, byTier, compName, compRef, compsWithUnit, leadsOf, MAX_LISTED, saysThisComp } from './assistant-comp-focus';
import { boardTraitCounts } from './assistant-entity-focus';
import { compsNamedIn } from './comp-link-repair';
import type { AssistantChatMessage } from './assistant-shared-types';

type Lang = 'vi' | 'en';

const escapeRe = (s: string): string => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
const oneLine = (s: string, max: number): string => s.replace(/\s+/g, ' ').trim().slice(0, max);

/* ---------------- Level 11 ---------------- */

export const asksLevel11 = (text: string): boolean => /\b(?:cap|lv|lvl|level) ?11\b/.test(foldSearch(text));

/** Everything in the set whose effect names level 11 */
export function level11Line(lang: Lang): string {
  const vi = lang === 'vi';
  const about = [
    ...tftData.traits.map((e) => ({ e, kind: 'trait' as const, seg: 'traits' })),
    ...tftData.items.map((e) => ({ e, kind: 'item' as const, seg: 'items' })),
  ].flatMap(({ e, kind, seg }) => {
    const desc = (vi ? e.desc : e.descEn ?? e.desc) ?? '';
    if (!/(?:cấp|level) 11(?!\d)/i.test(desc)) return [];
    const p = pathFor(kind, e.apiName, seg);
    return [`${vi ? e.name : e.nameEn || e.name}${p ? ` ${p}` : ''}: ${oneLine(desc, 600)}`];
  });
  return about.length
    ? `- ${vi ? 'Cấp 11 (bình thường tối đa là cấp 10) chỉ tới được bằng' : 'Level 11 (the usual cap is 10) is only reached through'}: ${about.join(' | ')}`
    : '';
}

/* ---------------- Exodia with a champion ---------------- */

const HIGH_COST = 5;
const MIN_HIGH_COST = 3;

/** Under the Exodia block: which of those boards field the champion asked about, else its own comp */
export function exodiaChampionLines(champIds: readonly string[], comps: readonly MetaComp[], lang: Lang): string {
  const vi = lang === 'vi';
  const highCost = (m: MetaComp) => new Set(m.units.map((u) => u.champId).filter((id) => (champById.get(id)?.cost ?? 0) >= HIGH_COST)).size;
  const stacked = comps.filter((m) => highCost(m) >= MIN_HIGH_COST);
  return champIds
    .map((id) => {
      const name = champName(id, lang);
      const refs = (list: MetaComp[]) => list.map((m) => compRef(m, lang)).join('; ');
      const fields = stacked.filter((m) => m.units.some((u) => u.champId === id)).sort(byTier).slice(0, MAX_LISTED);
      if (fields.length) return `  ${vi ? `bài Exodia có ${name}` : `Exodia comps with ${name}`}: ${refs(fields)}`;
      const own = compsWithUnit(id, comps).slice(0, 2).map((x) => x.comp);
      return `  ${vi ? `các bài Exodia trên không có ${name}` : `none of these Exodia comps has ${name}`}${
        own.length ? `; ${vi ? `bài của ${name}, thêm tướng 5 vàng khi lên cấp 9` : `its own comps, add 5-costs at level 9`}: ${refs(own)}` : ''
      }`;
    })
    .join('\n');
}

/* ---------------- Champions of a cost ---------------- */

/** Gold in hand is not a cost: "còn 5 vàng" has none of these words before it */
const COST_OF = /\b(?:tuong|con|carry|chu luc|bai|doi|form|flex|toan|full|comp|team|reroll|roll|choi|danh|di) (?:\w+ ){0,2}?([1-57])(?: (?:va |voi |and )?([1-57]))? ?(?:vang|tien|v|gold|costs?)\b|\b([1-57])(?: (?:and )?([1-57]))? ?costs?\b/;

/** "tướng 5 vàng", "form 4,5 tiền", "toàn tướng 4-5v" */
export function costsAsked(text: string): number[] {
  const q = foldSearch(text);
  if (/\bcon (?:\w+ ){0,2}?\d+ ?(?:vang|tien|v)\b/.test(q) && !/\b(?:tuong|form|bai|doi)\b/.test(q)) return [];
  const found = COST_OF.exec(q)?.slice(1).filter(Boolean).map(Number) ?? [];
  return [...new Set(found)].sort((a, b) => a - b);
}

/** The comps with the most units of the costs asked for, or led by the one cost asked for */
function costCompsLine(costs: readonly number[], comps: readonly MetaComp[], lang: Lang): string {
  const vi = lang === 'vi';
  const label = costs.join('–');
  if (costs.length === 1) {
    const list = ledByCost(costs[0], comps);
    return list.length ? `\n  ${vi ? `đội hình chủ lực ${label} vàng` : `comps led by ${label}-costs`}: ${list.slice(0, MAX_LISTED).map((m) => compRef(m, lang)).join('; ')}` : '';
  }
  // A champion unlocked at 7 gold is on those boards for the same reason as a 5-cost
  const isOne = (id: string) => costs.includes(champById.get(id)?.cost ?? 0) || (costs.includes(HIGH_COST) && (champById.get(id)?.cost ?? 0) > HIGH_COST);
  const list = comps
    .map((m) => {
      const ids = [...new Set(m.units.map((u) => u.champId))];
      return { m, n: ids.filter(isOne).length, of: ids.length };
    })
    .filter((x) => x.n * 2 > x.of && GOOD_TIERS.has(x.m.tier))
    .sort((a, b) => b.n - a.n || byTier(a.m, b.m))
    .slice(0, MAX_LISTED);
  return list.length
    ? `\n  ${vi ? `đội hình nhiều tướng ${label} vàng nhất` : `comps with the most ${label}-costs`}: ${list.map(({ m, n, of }) => `${compName(m, lang)} (${n}/${of} ${vi ? 'tướng' : 'units'}, ${m.playstyle}; ${vi ? 'hạng' : 'tier'} ${m.tier}, /comps/${m.id})`).join('; ')}`
    : '';
}
const GOOD_TIERS: ReadonlySet<MetaComp['tier']> = new Set(['S+', 'S', 'A', 'B']);

/** "thêm 2 tướng 5 vàng", "form toàn 4,5 vàng": who they are, and the comps built on them */
export function costLine(text: string, comps: readonly MetaComp[], lang: Lang): string {
  const costs = costsAsked(text);
  return costs.map((cost) => championsOfCost(cost, lang)).filter(Boolean).join('\n') + (costs.length ? costCompsLine(costs, comps, lang) : '');
}

function championsOfCost(cost: number, lang: Lang): string {
  const of = playableChampions.filter((c) => c.cost === cost);
  if (!of.length) return '';
  const vi = lang === 'vi';
  const names = (tank: boolean) => [...new Set(of.filter((c) => Boolean(c.role?.includes('Tank')) === tank).map((c) => champName(c.apiName, lang)))].join(', ');
  return `- ${vi ? `tướng ${cost} vàng` : `${cost}-cost champions`}: ${vi ? 'sát thương' : 'damage'}: ${names(false)}; ${vi ? 'đỡ đòn' : 'tanks'}: ${names(true)}`;
}

/* ---------------- Rewards ---------------- */

/** "nổ hũ được gì": a trait that pays rewards its text does not list */
export function unlistedRewardsLine(text: string, traitIds: readonly string[], lang: Lang): string {
  if (!/\b(?:phan thuong|thuong (?:gi|nao)|no hu|hu|rewards?|cash ?out)\b/.test(foldSearch(text))) return '';
  const pays = traitIds.map((id) => tftData.traits.find((t) => t.apiName === id)).find((t) => /phần thưởng/i.test(t?.desc ?? ''));
  if (!pays) return '';
  return lang === 'vi'
    ? `- bảng phần thưởng cụ thể của ${pays.name} không có trên site: nói rõ câu đó trước, rồi mới kể cách tích điểm để đổi thưởng`
    : `- the site does not list what ${pays.nameEn || pays.name} pays out: say that first, then how the points are earned`;
}

/* ---------------- What suits an augment no comp suggests ---------------- */

/** Champions up to this cost lead a comp at three stars only */
const REROLL_MAX_COST = 3;
const ledByCost = (cost: number, comps: readonly MetaComp[]): MetaComp[] =>
  comps.filter((m) => leadsOf(m).some((u) => champById.get(u.champId)?.cost === cost && (cost > REROLL_MAX_COST || u.stars === 3))).sort(byTier);

/** "có 2 lõi vàng thì đi đội gì": a tier of augments, none named */
export function augmentTierLine(text: string, lang: Lang): string {
  const q = foldSearch(text);
  if (!/\b(?:loi|augments?)\b/.test(q) || !/\b(?:kc|kim cuong|prismatic|vang|gold|bac|silver)\b/.test(q) || !asksWhichComp(text)) return '';
  return lang === 'vi'
    ? '- câu hỏi chỉ nói bậc lõi (kc = Kim Cương), chưa nói tên lõi nào: bậc lõi không quyết định bài. Nêu 2 đội mạnh nhất ở META COMPS, rồi hỏi tên các lõi đang có để chọn bài cho khớp'
    : '- the question gives only the tier of the augments, no name: the tier alone does not decide the comp. Name the 2 strongest META COMPS, then ask which augments they are';
}

/** An augment about units of one cost, or that pays on each level: the comps that get the most of it */
export function augmentFitLine(augmentId: string, comps: readonly MetaComp[], lang: Lang): string {
  const desc = tftData.augments.find((a) => a.apiName === augmentId)?.desc ?? '';
  const vi = lang === 'vi';
  const refs = (list: MetaComp[]) => list.slice(0, MAX_LISTED).map((m) => compRef(m, lang)).join('; ');
  const costs = [...new Set([...desc.matchAll(/tướng ([1-5]) vàng/gi)].map((m) => Number(m[1])))];
  if (costs.length === 1 || costs.length === 2) {
    const [cost] = costs;
    const list = ledByCost(cost, comps);
    return list.length ? `  ${vi ? `hợp lõi này (chủ lực là tướng ${cost} vàng)` : `suits it (${cost}-cost carries)`}: ${refs(list)}` : '';
  }
  const about = tftData.traits.find((t) => [t.name, t.nameEn].some((n) => n && new RegExp(`(?:Tướng|Ấn) ${escapeRe(n)}(?!\\p{L})`, 'iu').test(desc)));
  if (about) {
    const count = (m: MetaComp) => boardTraitCounts(m).get(about.apiName) ?? 0;
    const least = Math.max(2, Math.min(...(about.effects ?? []).map((e) => e.minUnits)));
    const list = comps.filter((m) => count(m) >= least).sort((a, b) => count(b) - count(a) || byTier(a, b));
    const name = vi ? about.name : about.nameEn || about.name;
    return list.length ? `  ${vi ? `hợp lõi này (bài chạy ${name})` : `suits it (comps running ${name})`}: ${refs(list)}` : '';
  }
  if (!costs.length && /lên cấp|thăng cấp|cấp của bạn/i.test(desc)) {
    const list = comps.filter((m) => /^Fast [89]/.test(m.playstyle)).sort((a, b) => b.playstyle.localeCompare(a.playstyle) || byTier(a, b));
    return list.length
      ? `  ${vi ? 'hợp lõi này (thưởng theo mỗi lần lên cấp: đi bài lên cấp nhanh, đừng reroll ở cấp thấp)' : 'suits it (it pays on each level: level fast, do not reroll low)'}: ${refs(list)}`
      : '';
  }
  return '';
}

/* ---------------- An augment the site does not know ---------------- */

export const unknownAugmentLine = (lang: Lang): string =>
  lang === 'vi'
    ? '- câu hỏi nhắc tên một lõi không khớp lõi nào trong DATA: nói mình chưa có lõi đó và hỏi tên lõi ghi trong game (tiếng Việt). KHÔNG đoán hiệu ứng, KHÔNG đổi sang tộc/hệ hay lõi khác, KHÔNG gợi ý đội hình cho nó'
    : '- the question names an augment that matches none in DATA: say you do not have it and ask for its exact in-game name. Do NOT guess its effect, turn it into a trait or another augment, or suggest comps for it';

/** An artifact it does not have, or one of another set */
export const unknownItemLine = (lang: Lang): string =>
  lang === 'vi'
    ? '- câu hỏi nhắc tên một tạo tác không có trong mùa này ở DATA: nói mình chưa có món đó và hỏi lại tên ghi trong game. KHÔNG đoán hiệu ứng, KHÔNG gợi ý tướng cầm, KHÔNG đổi sang món khác'
    : '- the question names an artifact that is not in this set’s DATA: say you do not have it and ask for its exact in-game name. Do NOT guess its effect, suggest holders, or turn it into another item';

/* ---------------- Bài dị ---------------- */

/** About how to start or play a comp, not one fact of it: "draven lắp gì" needs no opening boards */
export const asksOpening = (text: string): boolean =>
  asksOffbeat(text) || /\b(?:dau (?:game|tran)|early|open(?:er|ers|ing)?|mo dau|giua game|giu mau|cap \d|level \d|lv ?\d|giai doan|stage|bai|doi hinh|comp|choi|danh|di)\b/.test(foldSearch(text));

/** "dị" with its mark ("đi" is not it), not the artifact Dị Vật Tai Ương */
export const asksOffbeat = (text: string): boolean =>
  /(?<!\p{L})dị(?!\p{L})(?! vật)/iu.test(text.normalize('NFC')) || /\b(?:bai di|off ?meta)\b(?! dao)/.test(foldSearch(text));

/** The bài dị a question is about: named in it (or its id pasted), else (when it names nothing, or says "bài này") the last answer's */
export function offbeatInFocus(messages: readonly AssistantChatMessage[], namesNothing: boolean): MetaComp[] {
  const latest = [...messages].reverse().find((m) => m.role === 'user')?.content ?? '';
  let ids = [...compsNamedIn(latest, OFFBEAT_COMPS).map((c) => c.id), ...OFFBEAT_COMPS.map((c) => c.id).filter((id) => latest.includes(id))];
  if (!ids.length && (namesNothing || saysThisComp(latest))) {
    const answer = [...messages].reverse().find((m) => m.role === 'assistant')?.content ?? '';
    ids = [...answer.matchAll(/[?&]comp=([a-z0-9_-]+)/gi)].map((m) => m[1]);
  }
  return OFFBEAT_COMPS.filter((c) => ids.includes(c.id)).slice(0, 2);
}

const MAX_COACHING_LINES = 3;
const MAX_COACHING_CHARS = 420;

export function offbeatLines(m: MetaComp, lang: Lang): string {
  const vi = lang === 'vi';
  const coaching = vi ? m : COMP_COACHING_EN[m.id];
  const list = (xs: readonly string[] | undefined) => oneLine((xs ?? []).slice(0, MAX_COACHING_LINES).join(' / '), MAX_COACHING_CHARS);
  const when = list(coaching?.whenToPlay);
  const how = list(coaching?.guide);
  const early = [...new Set(m.earlyUnits ?? [])].map((id) => champName(id, lang)).join(', ');
  return [
    `- ${vi ? 'bài dị đang hỏi' : 'off-meta comp in question'}: ${compName(m, lang)}${hookOf(m, lang)} · ${m.playstyle} · /bai-di?comp=${m.id}`,
    `  ${vi ? 'chủ lực và đồ' : 'carries and items'}: ${m.units
      .filter((u) => u.items.length >= 2)
      .map((u) => `${champName(u.champId, lang)}${u.stars === 3 ? ' 3★' : ''} (${u.items.map((i) => itemName(i, lang)).join(', ')})`)
      .join('; ')}`,
    early ? `  ${vi ? 'mở đầu bằng' : 'opens with'}: ${early}` : '',
    when ? `  ${vi ? 'chơi khi' : 'play it when'}: ${when}` : '',
    how ? `  ${vi ? 'cách chơi' : 'how to play'}: ${how}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

function hookOf(m: MetaComp, lang: Lang): string {
  const hook = lang === 'vi' ? m.offbeat?.hook : m.offbeat?.hookEn;
  return hook ? ` — ${hook}` : '';
}

/** "bài dị nào có Yunara": the ones built on the champion first */
export function offbeatWithLine(champId: string, lang: Lang): string {
  const vi = lang === 'vi';
  const name = champName(champId, lang);
  const items = (m: MetaComp) => m.units.find((u) => u.champId === champId)?.items.length ?? 0;
  const isBuiltOn = (m: MetaComp) => Number(m.offbeat?.signature?.unit === champId);
  const list = OFFBEAT_COMPS.filter((m) => m.units.some((u) => u.champId === champId))
    .sort((a, b) => isBuiltOn(b) - isBuiltOn(a) || items(b) - items(a))
    .slice(0, MAX_LISTED);
  if (!list.length) return `- ${vi ? `không có bài dị nào có ${name}` : `no off-meta comp has ${name}`}`;
  return `- ${vi ? `bài dị có ${name}` : `off-meta comps with ${name}`}: ${list.map((m) => `${compName(m, lang)}${hookOf(m, lang)} (/bai-di?comp=${m.id})`).join('; ')}`;
}
