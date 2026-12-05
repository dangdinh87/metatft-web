/**
 * "Focus" grounding for the chat assistant: the champions the reader is asking about right now
 * (named in the question, in their previous question for follow-ups, or the champion page they are
 * on), with that champion's live best items / 3-item builds from the precomputed match insights and
 * the meta comps it plays in. The general DATA block only lists comps, so before this a question
 * like "lên đồ gì cho Ashe" got "Ashe is not meta, check /database" instead of an answer.
 */
import { champById, playableChampions, tftData } from '../../data/gameData';
import { slugify } from '../seo/entity-slugs';
import type { MetaComp } from '../../types/tft';
import type { UnitItemInsight } from '../stats/insights-types';
import { hasObservedSample } from '../observed-stats';
import { champName, itemName, pathFor } from './assistant-knowledge';
import type { AssistantChatMessage } from './assistant-shared-types';

type Lang = 'vi' | 'en';

const MAX_FOCUS = 2;
const MAX_ITEMS = 5;
const MAX_BUILDS = 3;
const MAX_COMPS = 3;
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
  return found;
}

/** Champion of a /champions/<slug> page the reader is on (locale prefix allowed). */
function championOfPath(path: string): string | null {
  const m = path.match(/\/champions\/([^/?#]+)/);
  if (!m) return null;
  const slug = `/champions/${m[1]}`;
  return playableChampions.find((c) => pathFor('unit', c.apiName, 'champions') === slug)?.apiName ?? null;
}

/** Up to two champions this question is about, most specific first. */
export function findFocusChampions(messages: AssistantChatMessage[], path: string): string[] {
  const users = messages.filter((m) => m.role === 'user');
  const latest = users[users.length - 1]?.content ?? '';
  let ids = championsInText(latest);
  // Follow-up without a name ("còn đồ thì sao?"): keep talking about the previous question's champion
  if (!ids.length && users.length > 1) ids = championsInText(users[users.length - 2].content);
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

function championLines(id: string, comps: MetaComp[], insight: UnitItemInsight | null, lang: Lang): string[] {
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

  const ranked = (insight?.items ?? [])
    .filter((i) => i.pickRate >= MIN_ITEM_PICK && knownItem(i.id))
    .sort((a, b) => a.avgPlace - b.avgPlace);
  const items = ranked.filter((i) => craftable(i.id)).slice(0, MAX_ITEMS);
  const special = ranked.filter((i) => !craftable(i.id)).slice(0, 2);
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
  const builds = (insight?.builds ?? [])
    .filter((b) => b.pickRate >= MIN_BUILD_PICK && b.items.every(craftable))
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

  const inComps = comps
    .filter((m) => m.units.some((u) => u.champId === id))
    .sort((a, b) => a.avgPlace - b.avgPlace)
    .slice(0, MAX_COMPS);
  for (const m of inComps) {
    const held = m.units.find((u) => u.champId === id)?.items ?? [];
    const stats = hasObservedSample(m) ? `, ${tb} ${m.avgPlace.toFixed(2)}` : '';
    lines.push(
      `  ${vi ? 'trong đội hình' : 'in comp'}: ${lang === 'en' ? m.nameEn || m.name : m.name} (${vi ? 'hạng' : 'tier'} ${m.tier}${stats}) /comps/${m.id}${
        held.length ? ` · ${vi ? 'cầm' : 'holds'} ${held.map((i) => itemName(i, lang)).join(', ')}` : ''
      }`
    );
  }
  if (!inComps.length) lines.push(vi ? '  (không nằm trong đội hình meta nào ở DATA)' : '  (not in any meta comp in DATA)');
  return lines;
}

/** Text block for the system prompt, or '' when the question names no champion. */
export function buildFocusBlock(
  ids: string[],
  comps: MetaComp[],
  insights: Map<string, UnitItemInsight | null>,
  lang: Lang
): string {
  return ids.flatMap((id) => championLines(id, comps, insights.get(id) ?? null, lang)).join('\n');
}
