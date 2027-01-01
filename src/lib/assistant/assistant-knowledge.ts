/**
 * Grounding data for the chat assistant: a compact text block of what the site actually knows
 * (meta comps, champions, craftable items, traits, page directory) with the in-app path of each,
 * so the model answers from site data and links to real pages instead of inventing them.
 *
 * Server-side only (Worker + Vite dev). Paths are written WITHOUT the locale prefix — the widget
 * adds the reader's prefix when a link is clicked.
 */
import { augmentById, champById, playableChampions, tftData } from '../../data/gameData';
import { entitySlugFromId, slugify } from '../seo/entity-slugs';
import type { EntityStatRow, MetaComp, TierRank } from '../../types/tft';
import { OFFBEAT_COMPS } from '../../data/metaComps';
import { hasObservedSample } from '../observed-stats';
import { asksCheatSheet, buildGameNumbers } from './assistant-cheat-sheet';
import { POOL_SIZE_BY_COST, SHOP_ODDS_BY_LEVEL } from '../tft-shop';

type Lang = 'vi' | 'en';

const MAX_COMPS = 16;
const MAX_AUGMENTS = 10;
/** Augments with fewer games than this are noise, not a recommendation. */
const MIN_AUGMENT_GAMES = 20;
const CACHE_TTL_MS = 10 * 60_000;

/** Site pages the assistant may link to (unprefixed paths). */
export const ASSISTANT_PAGE_DIRECTORY: Array<{ path: string; vi: string; en: string }> = [
  { path: '/', vi: 'Đội hình Meta — bảng xếp hạng đội hình mạnh nhất', en: 'Meta comps tier list' },
  { path: '/stats', vi: 'Thống kê tướng / trang bị / tộc hệ / lõi theo thứ hạng', en: 'Stats explorer for units, items, traits, augments' },
  { path: '/team-builder', vi: 'Xếp bài — tự dựng đội hình, xem tộc hệ kích hoạt', en: 'Team builder' },
  { path: '/emblem-lab', vi: 'Đội hình theo ấn: có ấn nào nên chơi đội nào, ai cầm ấn', en: 'Comps by emblem: which comp to play with your emblems and who holds them' },
  { path: '/players', vi: 'Tra cứu hồ sơ kỳ thủ theo Riot ID (Tên#TAG)', en: 'Player lookup by Riot ID' },
  { path: '/database', vi: 'Dữ liệu mùa: tướng, trang bị, tộc hệ, lõi nâng cấp', en: 'Set database: champions, items, traits, augments' },
  { path: '/tao-tac', vi: 'Xếp hạng Tạo tác: món nào nên lấy, tướng nào cầm hợp', en: 'Artifact tier list and best holders' },
  { path: '/anh-sang', vi: 'Xếp hạng Đồ Ánh Sáng: món nào nên chọn, tướng nào cầm hợp', en: 'Radiant item tier list and best holders' },
  { path: '/cheat-sheet', vi: 'Sổ tay (cheat sheet): tỉ lệ ra tướng, XP, vàng, máu mất, lịch vòng, bậc Lõi, Kỳ Ngộ, đồ trong cầu', en: 'Cheat sheet: shop odds, XP, gold, health lost, rounds, augment tiers, encounters, orb loot' },
  { path: '/tools', vi: 'Công cụ: tính xác suất roll ra tướng, phân tích tình huống, bắt bệnh 20 trận, tính vàng', en: 'Tools: rolldown odds calculator, spot analyzer, leak finder, gold calculator' },
];

/** Evergreen Vietnamese guides the assistant may link for strategy questions (/news articles). */
export const ASSISTANT_GUIDES: Array<{ path: string; vi: string; en: string }> = [
  { path: '/news/huong-dan-dtcl-mua-19-cho-nguoi-moi', vi: 'Hướng dẫn cho người mới (vòng chơi, kinh tế, mở khóa)', en: 'Beginner guide (rounds, economy, unlocks)' },
  { path: '/news/loi-tuc-va-chuoi-thang-thua-dtcl', vi: 'Lợi tức, chuỗi thắng/thua, giữ kinh tế', en: 'Interest and win/loss streaks' },
  { path: '/news/kinh-nghiem-len-cap-dtcl', vi: 'XP từng cấp, khi nào lên cấp', en: 'XP per level and when to level' },
  { path: '/news/ti-le-ra-tuong-dtcl', vi: 'Tỉ lệ ra tướng theo cấp, kích thước bể tướng', en: 'Shop odds per level and pool sizes' },
  { path: '/news/huong-dan-luyen-roll-dtcl', vi: 'Luyện roll down, reroll 3 sao', en: 'Practising rolldowns and rerolls' },
  { path: '/news/cach-len-do-dtcl-mua-19', vi: 'Cách lên đồ theo vai tướng', en: 'Item builds by champion role' },
];

const DIFFICULTY_EN: Record<string, string> = { 'Dễ': 'easy', 'Trung bình': 'medium', 'Khó': 'hard' };

export function champName(id: string, lang: Lang): string {
  const c = champById.get(id);
  if (!c) return id.replace(/^TFT\d+_|^DA_/, '');
  return lang === 'en' ? c.nameEn || c.name : c.name;
}

export function itemName(id: string, lang: Lang): string {
  const item = tftData.items.find((i) => i.apiName === id || i.apiName === tftData.itemAliases?.[id]);
  if (!item) return id;
  return lang === 'en' ? item.nameEn || item.name : item.name;
}

export function pathFor(kind: 'unit' | 'item' | 'trait' | 'augment', id: string, segment: string): string | null {
  const slug = entitySlugFromId(kind, id, 'en');
  return slug ? `/${segment}/${slug}` : null;
}

function compLine(c: MetaComp, lang: Lang): string {
  const name = lang === 'en' ? c.nameEn || c.name : c.name;
  const carries = c.units
    .filter((u) => u.items.length >= 2)
    .slice(0, 3)
    .map((u) => `${champName(u.champId, lang)} (${u.items.map((i) => itemName(i, lang)).join(', ')})`);
  const board = c.units.map((u) => champName(u.champId, lang)).join(', ');
  const vi = lang === 'vi';
  // Seeded guides have no ranked boards behind them: say so, so the model never quotes a number for them
  const stats = hasObservedSample(c)
    ? [
        `${vi ? 'TB' : 'avg'} ${c.avgPlace.toFixed(2)}`,
        `top 4 ${Math.round(c.top4Rate * (c.top4Rate <= 1 ? 100 : 1))}%`,
        c.gamesSampled ? `${c.gamesSampled} ${vi ? 'trận' : 'games'}` : '',
      ]
        .filter(Boolean)
        .join(', ')
    : vi
      ? 'chưa có số liệu xếp hạng'
      : 'no ranked stats yet';
  const difficulty = vi ? `độ khó ${c.difficulty}` : `difficulty ${DIFFICULTY_EN[c.difficulty] ?? c.difficulty}`;
  // The comp guide's augment picks: "lõi nên chọn cho bài Kayle" got "no augment data" while they existed
  const augments = (c.bestAugments ?? [])
    .map((id) => augmentById.get(id))
    .filter(Boolean)
    .slice(0, 3)
    .map((a) => (lang === 'en' ? a!.nameEn || a!.name : a!.name));
  return `- [${c.tier}] ${name} · ${c.playstyle} · ${difficulty} · ${stats} · board: ${board}${
    carries.length ? ` · carries: ${carries.join('; ')}` : ''
  }${augments.length ? ` · ${vi ? 'lõi gợi ý' : 'suggested augments'}: ${augments.join(', ')}` : ''} · path /comps/${c.id}`;
}

/** Same order as the site's tier list: tier first (S+ on top), then avg placement. */
const TIER_ORDER: Record<TierRank, number> = { 'S+': -1, S: 0, A: 1, B: 2, C: 3, D: 4 };

/**
 * "Bài dị" (src/data/offbeat-comps-set19.json): hand-picked off-meta comps shown above the tier list.
 * They are never ranked, so the line carries the hook, board and items but no tier or numbers.
 */
function offbeatLine(c: MetaComp, lang: Lang): string {
  const name = lang === 'en' ? c.nameEn || c.name : c.name;
  const hook = lang === 'en' ? c.offbeat?.hookEn : c.offbeat?.hook;
  const carries = c.units
    .filter((u) => u.items.length >= 2)
    .slice(0, 3)
    .map((u) => `${champName(u.champId, lang)} (${u.items.map((i) => itemName(i, lang)).join(', ')})`);
  const board = c.units.map((u) => champName(u.champId, lang)).join(', ');
  return `- ${name}${hook ? ` — ${hook}` : ''} · ${c.playstyle} · board: ${board}${
    carries.length ? ` · carries: ${carries.join('; ')}` : ''
  } · path /bai-di?comp=${c.id}`;
}

/** Live prismatic augment ranking, or an explicit "no data" line so the model never guesses. */
function augmentLines(rows: EntityStatRow[] | undefined, lang: Lang): string[] {
  const prismatic = (rows ?? [])
    .filter((r) => augmentById.get(r.id)?.tierLevel === 3 && r.games >= MIN_AUGMENT_GAMES)
    .sort((a, b) => a.avgPlace - b.avgPlace)
    .slice(0, MAX_AUGMENTS);
  if (!prismatic.length) {
    return ['- (no live augment stats right now — say so plainly and point to /stats; never invent augment numbers)'];
  }
  return prismatic.map((r) => {
    const a = augmentById.get(r.id)!;
    const p = pathFor('augment', r.id, 'augments');
    const win = Math.round(r.winRate * (r.winRate <= 1 ? 100 : 1) * 10) / 10;
    return `- ${lang === 'en' ? a.nameEn || a.name : a.name} · avg ${r.avgPlace.toFixed(2)} · win ${win}% · ${r.games} games${p ? ` · path ${p}` : ''}`;
  });
}

let cache: { key: string; at: number; text: string } | null = null;

/** Knowledge block text, cached per language + comp snapshot for 10 minutes. */
export function buildAssistantKnowledge(comps: MetaComp[], lang: Lang, augmentStats?: EntityStatRow[]): string {
  const top = [...comps]
    .sort((a, b) => (TIER_ORDER[a.tier] ?? 9) - (TIER_ORDER[b.tier] ?? 9) || a.avgPlace - b.avgPlace)
    .slice(0, MAX_COMPS);
  const key = `${lang}:${top.map((c) => `${c.id}@${c.avgPlace}`).join('|')}:aug${augmentStats?.length ?? 0}`;
  if (cache && cache.key === key && Date.now() - cache.at < CACHE_TTL_MS) return cache.text;

  const champions = [...playableChampions]
    .sort((a, b) => a.cost - b.cost || a.name.localeCompare(b.name))
    .map((c) => {
      const traits = (lang === 'en' ? c.traitsEn ?? c.traits : c.traits).join('/');
      const p = pathFor('unit', c.apiName, 'champions');
      return `${lang === 'en' ? c.nameEn || c.name : c.name} (${c.cost}g, ${traits})${p ? ` ${p}` : ''}`;
    });

  const items = tftData.items
    .filter((i) => i.category === 'craftable' && i.composition.length === 2)
    .map((i) => {
      const p = pathFor('item', i.apiName, 'items');
      const recipe = i.composition.map((x) => itemName(x, lang)).join(' + ');
      return `${lang === 'en' ? i.nameEn || i.name : i.name} = ${recipe}${p ? ` ${p}` : ''}`;
    });

  const traits = tftData.traits.map((t) => {
    const p = pathFor('trait', t.apiName, 'traits');
    return `${lang === 'en' ? t.nameEn || t.name : t.name}${p ? ` ${p}` : ''}`;
  });

  const pages = ASSISTANT_PAGE_DIRECTORY.map((p) => `- ${p.path} — ${p[lang]}`);
  const guides = ASSISTANT_GUIDES.map((g) => `- ${g.path} — ${g[lang]}`);
  const odds = Object.entries(SHOP_ODDS_BY_LEVEL).map(([lv, o]) => `${lv}: ${o.join('/')}`);
  const pool = Object.entries(POOL_SIZE_BY_COST).map(([cost, n]) => `${cost}g ${n}`);
  const setName = lang === 'en' ? tftData.setNameEn || tftData.setName : tftData.setName;
  const patch = lang === 'en' ? tftData.patchLabelEn || tftData.patchLabel : tftData.patchLabel;

  const text = [
    `SET: ${setName} · ${patch}`,
    '',
    `META COMPS (same order as the site's tier list: best tier first, then avg placement; site match data):`,
    ...(top.length ? top.map((c) => compLine(c, lang)) : ['- (no comp data loaded right now)']),
    '',
    'BÀI DỊ (off-meta comps the site features above the tier list; never ranked: no tier, no TB, no top 4):',
    ...(OFFBEAT_COMPS.length ? OFFBEAT_COMPS.map((c) => offbeatLine(c, lang)) : ['- (none right now)']),
    '',
    'TOP PRISMATIC AUGMENTS (Lõi Kim Cương, live, best avg placement first):',
    ...augmentLines(augmentStats, lang),
    '',
    'SITE PAGES:',
    ...pages,
    '',
    lang === 'en' ? 'GUIDES (articles, written in Vietnamese):' : 'BÀI HƯỚNG DẪN:',
    ...guides,
    '',
    `SHOP ODDS (% chance per shop slot of a 1/2/3/4/5-cost champion, by player level): ${odds.join('; ')}`,
    `POOL SIZE (copies of each champion in the shared pool, by cost): ${pool.join(', ')}`,
    '',
    'GAME NUMBERS (same as /cheat-sheet):',
    buildGameNumbers(lang),
    '',
    `CHAMPIONS (name (cost, traits) path): ${champions.join('; ')}`,
    '',
    `CRAFTABLE ITEMS (name = recipe path): ${items.join('; ')}`,
    '',
    `TRAITS: ${traits.join('; ')}`,
  ].join('\n');

  cache = { key, at: Date.now(), text };
  return text;
}

// ---------------------------------------------------------------------------
// Offline fallback: keyword match when no AI key is configured or the model fails.
// ---------------------------------------------------------------------------

interface FallbackHit {
  label: string;
  path: string;
  hint: string;
}

/** Finds entities named in the question (diacritics-insensitive) and returns link suggestions. */
export function findEntitiesInText(question: string, comps: MetaComp[], lang: Lang): FallbackHit[] {
  const q = ` ${slugify(question).replace(/-/g, ' ')} `;
  const has = (name: string | undefined) => {
    if (!name) return false;
    const n = slugify(name).replace(/-/g, ' ');
    return n.length >= 3 && q.includes(` ${n} `);
  };
  const hits: FallbackHit[] = [];

  for (const c of playableChampions) {
    if (!has(c.name) && !has(c.nameEn)) continue;
    const p = pathFor('unit', c.apiName, 'champions');
    if (!p) continue;
    const inComps = comps.filter((m) => m.units.some((u) => u.champId === c.apiName)).slice(0, 2);
    hits.push({
      label: lang === 'en' ? c.nameEn || c.name : c.name,
      path: p,
      hint:
        lang === 'en'
          ? `${c.cost}-cost${inComps.length ? `, appears in ${inComps.map((m) => m.nameEn || m.name).join(', ')}` : ''}`
          : `tướng ${c.cost} vàng${inComps.length ? `, có trong ${inComps.map((m) => m.name).join(', ')}` : ''}`,
    });
  }
  for (const i of tftData.items) {
    if (i.category !== 'craftable' || (!has(i.name) && !has(i.nameEn))) continue;
    const p = pathFor('item', i.apiName, 'items');
    if (!p) continue;
    hits.push({
      label: lang === 'en' ? i.nameEn || i.name : i.name,
      path: p,
      hint: i.composition.map((x) => itemName(x, lang)).join(' + '),
    });
  }
  for (const t of tftData.traits) {
    if (!has(t.name) && !has(t.nameEn)) continue;
    const p = pathFor('trait', t.apiName, 'traits');
    if (p) hits.push({ label: lang === 'en' ? t.nameEn || t.name : t.name, path: p, hint: lang === 'en' ? 'trait' : 'tộc hệ' });
  }
  return hits.slice(0, 5);
}

/** Markdown reply built without the model — still useful: top comps + matched entity links. */
/** `reason`: 'down' = the model failed; 'budget' = today's site-wide AI budget is used up. */
export function buildFallbackReply(question: string, comps: MetaComp[], lang: Lang, reason: 'down' | 'budget' = 'down'): string {
  const hits = findEntitiesInText(question, comps, lang);
  const top = comps.filter(hasObservedSample).sort((a, b) => a.avgPlace - b.avgPlace).slice(0, 3);
  const lines: string[] = [];
  if (reason === 'budget') {
    lines.push(
      lang === 'en'
        ? "Choncc has answered all it can for today, back tomorrow! Meanwhile, here's what the site has:"
        : 'Hôm nay Choncc trả lời hết lượt rồi, mai quay lại nha! Trong lúc chờ, đây là những gì có sẵn trên site:'
    );
  } else if (lang === 'en') {
    lines.push("The AI can't answer right now. Here's what the site has:");
  } else {
    lines.push('AI chưa trả lời được lúc này. Đây là những gì có sẵn trên site:');
  }
  if (asksCheatSheet([{ role: 'user', content: question }])) {
    lines.push(lang === 'en' ? '- [Cheat sheet](/cheat-sheet): shop odds, XP, gold, encounters, orb and monster loot' : '- [Sổ tay](/cheat-sheet): tỉ lệ ra tướng, XP, vàng, Kỳ Ngộ, đồ rơi trong cầu và khi đánh quái');
  }
  for (const h of hits) lines.push(`- [${h.label}](${h.path}) — ${h.hint}`);
  if (top.length) {
    lines.push('', lang === 'en' ? '**Best average placement right now:**' : '**Đội hình có hạng trung bình tốt nhất:**');
    for (const c of top) {
      lines.push(`- [${lang === 'en' ? c.nameEn || c.name : c.name}](/comps/${c.id}) — ${lang === 'en' ? 'avg placement' : 'hạng trung bình'} ${c.avgPlace.toFixed(2)}`);
    }
  }
  lines.push(
    '',
    lang === 'en'
      ? 'More in [Database](/database) and [Stats](/stats).'
      : 'Xem thêm ở [Dữ liệu mùa](/database) và [Thống kê](/stats).'
  );
  return lines.join('\n');
}
