/**
 * The numbers of /cheat-sheet for Choncc (owner 28/12/2026: "các data này choncc cần trả lời được").
 *
 * Two parts, because a small model picks the wrong number when many sit side by side:
 * - buildGameNumbers: the short rules asked most (XP, gold, streaks, health, rounds, augment tiers), always in DATA;
 * - buildCheatSheetFocus: the long drop tables, only the rows the question is about, in FOCUS.
 *
 * Runs in the Worker: nothing here may import i18n/tx (import.meta.glob).
 */
import { slugify } from '../seo/entity-slugs';
import {
  AUGMENT_ROUNDS, AUGMENT_RUNS, AUGMENT_TIERS, BASE_GOLD, CAROUSELS, ENCOUNTERS, ORBS, PVE_DROPS, ROUNDS, STAGE_DAMAGE, TRAIT_REWARDS,
  augmentTierChance, rewardText, type AugmentTier, type OrbColor,
} from '../cheat-sheet/cheat-sheet-data';
import { SET19_ECONOMY } from '../roll-academy/rules';
import { XP_TO_NEXT_LEVEL } from '../tft-shop';
import type { AssistantChatMessage } from './assistant-shared-types';

type Lang = 'vi' | 'en';
const TIER: Record<AugmentTier, Record<Lang, string>> = {
  silver: { vi: 'Bạc', en: 'Silver' }, gold: { vi: 'Vàng', en: 'Gold' }, prismatic: { vi: 'Kim Cương', en: 'Prismatic' },
};
const ORB: Record<OrbColor, Record<Lang, string>> = {
  silver: { vi: 'Cầu bạc', en: 'Silver orb' }, blue: { vi: 'Cầu xanh', en: 'Blue orb' },
  gold: { vi: 'Cầu vàng', en: 'Gold orb' }, prismatic: { vi: 'Cầu kim cương', en: 'Prismatic orb' },
};

/** Always in DATA: short, and the same text for every question (it sits in the cached part of the prompt). */
export function buildGameNumbers(lang: Lang): string {
  const { interestStepGold, interestMax, streak } = SET19_ECONOMY;
  const roundsOf = (kind: 'carousel' | 'pve') =>
    ROUNDS.flatMap(({ stage, rounds }) => rounds.flatMap((k, i) => (k === kind ? [stage === '5+' ? `x-${i + 1} (stage 5+)` : `${stage}-${i + 1}`] : []))).join(', ');
  return [
    `XP to go up one level (4 gold = 4 XP; 2 XP free each round): ${Object.entries(XP_TO_NEXT_LEVEL).map(([lv, xp]) => `${lv}→${Number(lv) + 1} ${xp}`).join(', ')}`,
    `Base gold per round: ${BASE_GOLD.map((b) => `${b.round} ${b.gold}`).join(', ')}. Interest: +1 per ${interestStepGold} gold saved, max +${interestMax} (at ${interestStepGold * interestMax}). Win or loss streak (same gold): ${streak.map((s, i) => `${s.minStreak}${streak[i + 1] ? (streak[i + 1].minStreak - 1 > s.minStreak ? `–${streak[i + 1].minStreak - 1}` : '') : '+'} in a row +${s.gold}`).join(', ')}. Beating a player: +1 gold.`,
    `Health lost on a defeat = stage base + 1 per enemy unit left. Stage base: ${STAGE_DAMAGE.map((s) => `stage ${s.stage}: ${s.hp}`).join(', ')}.`,
    `Rounds: 1-1 opening encounter (${lang === 'vi' ? 'Kỳ Ngộ' : 'Encounter'}); augments ${AUGMENT_ROUNDS.join(', ')}; carousel (${lang === 'vi' ? 'Vòng Đi Chợ' : 'Carousel'}) ${roundsOf('carousel')}; monsters ${roundsOf('pve')}; all others are fights against players.`,
    `Augment tier chance when the encounter does not set it: ${AUGMENT_ROUNDS.map((r, slot) => `${r}: ${AUGMENT_TIERS.map((t) => `${TIER[t][lang]} ${Math.round(augmentTierChance(t, slot as 0 | 1 | 2))}%`).join(' / ')}`).join('; ')}`,
  ].join('\n');
}

interface Topics {
  xp: [from: number, to: number] | null;
  orbs: OrbColor[];
  encounters: typeof ENCOUNTERS;
  carousel: boolean;
  pve: boolean;
  augments: boolean;
  rewards: typeof TRAIT_REWARDS;
  stage: number | null;
}

const spaced = (text: string) => ` ${slugify(text).replace(/-/g, ' ')} `;

function stageOf(text: string): number | null {
  const m = /(?:giai\s*đoạn|giai\s*doan|gđ|gd|stage)\s*(\d)/i.exec(text) ?? /(?:^|\D)([1-7])-[1-7](?!\d)/.exec(text);
  return m ? Number(m[1]) : null;
}

function xpSpan(q: string): Topics['xp'] {
  if (!/ (xp|exp|kinh nghiem|ton|mat|can|cost|costs|need|bao nhieu vang|may vang|how much|how many) /.test(q)) return null;
  const lv = '(?:(?:cap|level|lv|lvl) )?';
  const pair = new RegExp(` ${lv}(\\d{1,2}) (?:len|toi|den|to) ${lv}(\\d{1,2}) `).exec(q);
  const one = new RegExp(` (?:len|reach|to|hit) ${lv}(\\d{1,2}) `).exec(q);
  const to = Number(pair?.[2] ?? one?.[1]);
  const from = pair ? Number(pair[1]) : to - 1;
  return from >= 3 && to <= 10 && from < to ? [from, to] : null;
}

function readTopics(text: string): Topics {
  const q = spaced(text);
  // Accents matter for these: "đi cho tướng nào" is not "đi chợ", "xong rồi đồ" is not "rơi đồ"
  const raw = text.normalize('NFC').toLowerCase();
  const orbWord = /( qua cau | trong cau | orbs? )/.test(q);
  const orbs = (
    [['silver', / cau bac | silver orbs? /], ['blue', / cau xanh | blue orbs? /], ['gold', / cau vang | gold(en)? orbs? /], ['prismatic', / cau (kim cuong|cau vong) | prismatic orbs? /]] as const
  ).filter(([, re]) => re.test(q)).map(([c]) => c);
  const asksEncounter = / (k[yi] ngo|encounters?) /.test(q);
  const named = ENCOUNTERS.filter((e) =>
    (e.host === 'Scuttle Crab' && / ((tiec|dam) cua|scuttle (party|puddle)) /.test(q)) ||
    [e.name.vi, e.name.en].some((n) => {
      const name = spaced(n);
      // A two-word name can be ordinary words ("siêu sao"), so it needs "kỳ ngộ" beside it
      return q.includes(name) && (asksEncounter || name.trim().split(' ').length >= 3 || / (beat drop|golden gala) /.test(name));
    }) || (asksEncounter && q.includes(spaced(e.host)))
  );
  const tierWord = / (bac|vang|kim cuong|silver|gold|prismatic) /.test(q);
  return {
    xp: xpSpan(q),
    orbs: orbs.length ? orbs : orbWord ? ORBS.map((o) => o.orb).filter((o, i, all) => all.indexOf(o) === i) : [],
    encounters: named.length ? named : asksEncounter ? ENCOUNTERS : [],
    carousel: /đi chợ/.test(raw) || / (vong di cho|di cho vong|di cho \d|carousels?) /.test(q),
    pve: /rơi đồ|đồ rơi|rớt đồ/.test(raw) || / (danh quai|vong quai|quai (roi|rot)|pve|krugs?|raptors?|(monster|minion) (loot|drops?|rounds?)) /.test(q),
    augments: / (loi|augments?) /.test(q) && tierWord && (/%/.test(text) || / (ti le|ty le|xac suat|phan tram|kha nang|chuoi|odds|chances?|tiep theo|lan sau|loi sau|next) /.test(q)),
    rewards: / (thuong|qua|moc|diem|phan khich|nhan|duoc gi|rewards?|score|excitement|hype|cashouts?) /.test(q)
      ? TRAIT_REWARDS.filter((t) => q.includes(spaced(t.traitEn)) || (t.traitEn === '8-Bit' && / 8bit /.test(q)))
      : [],
    stage: stageOf(text),
  };
}

const isEmpty = (t: Topics) => !t.xp && !t.orbs.length && !t.encounters.length && !t.carousel && !t.pve && !t.augments && !t.rewards.length;

/** The latest question's topics; a short follow-up ("còn giai đoạn 4?", "còn cầu xanh?") keeps the subject of the one before. */
function topicsOf(messages: AssistantChatMessage[]): Topics {
  const asked = messages.filter((m) => m.role === 'user').map((m) => m.content);
  const latest = asked[asked.length - 1] ?? '';
  const now = readTopics(latest);
  if (!isEmpty(now) || asked.length < 2 || latest.trim().split(/\s+/).length > 8 || now.stage === null) return now;
  return { ...readTopics(asked[asked.length - 2]), stage: now.stage };
}

export const asksCheatSheet = (messages: AssistantChatMessage[]): boolean => !isEmpty(topicsOf(messages));

/** "Stage 1–3" / "Stage 4+" of an orb table */
function coversStage(when: string, stage: number): boolean {
  const m = /(\d)(?:–(\d)|\+)/.exec(when);
  return !!m && stage >= Number(m[1]) && stage <= Number(m[2] ?? 99);
}

export function buildCheatSheetFocus(messages: AssistantChatMessage[], lang: Lang): string {
  const t = topicsOf(messages);
  if (isEmpty(t)) return '';
  const vi = lang === 'vi';
  const say = (a: string, b: string) => (vi ? a : b);
  const lines: string[] = [];
  if (t.xp) {
    const [from, to] = t.xp;
    const steps = Array.from({ length: to - from }, (_, i) => XP_TO_NEXT_LEVEL[from + i] ?? 0);
    const xp = steps.reduce((a, b) => a + b, 0);
    const gold = Math.ceil(xp / 4) * 4;
    lines.push(say(
      `- XP từ cấp ${from} lên cấp ${to}: ${steps.length > 1 ? `${steps.join(' + ')} = ` : ''}${xp} XP, mua hết tốn ${gold} vàng (chưa trừ XP đang có và 2 XP tự được mỗi vòng)`,
      `- XP from level ${from} to ${to}: ${steps.length > 1 ? `${steps.join(' + ')} = ` : ''}${xp} XP, ${gold} gold if all bought (before the XP already owned and the free 2 XP each round)`
    ));
  }
  for (const o of ORBS) {
    if (!t.orbs.includes(o.orb) || (t.stage !== null && !coversStage(o.when.en, t.stage))) continue;
    lines.push(`- ${ORB[o.orb][lang]}, ${o.when[lang].toLowerCase()} (${say('trị giá khoảng', 'worth about')} ${o.worth} ${say('vàng', 'gold')}): ${o.rewards.map(([p, r]) => `${p}% ${rewardText(r, lang)}`).join(' | ')}`);
  }
  if (t.encounters.length) {
    lines.push(say('- Kỳ Ngộ (mỗi trận 1 cái, mở ở vòng 1-1):', '- Encounters (one per game, opens at 1-1):'));
    lines.push(...t.encounters.map((e) => `  - ${e.name[lang]} (${e.host}): ${e.pct}%, ${e.effect[lang]}`));
  }
  if (t.carousel) {
    const at = t.stage === null ? CAROUSELS : CAROUSELS.filter((c) => c.rounds.includes(`${t.stage}-4`));
    for (const c of at.length ? at : CAROUSELS) lines.push(`- ${say('Vòng Đi Chợ', 'Carousel')} ${c.rounds}: ${c.offers.map(([p, o]) => `${p}% ${o[lang]}`).join(' | ')}`);
  }
  if (t.pve) {
    const count = (n: number, a: string, b: string) => (n ? [`${n} ${say(a, b)}`] : []);
    for (const p of PVE_DROPS) {
      if (t.stage !== null && t.stage !== p.stage && PVE_DROPS.some((x) => x.stage === t.stage)) continue;
      lines.push(`- ${say(`Đồ rơi khi đánh quái giai đoạn ${p.stage}, cả phòng giống nhau`, `Monster loot in stage ${p.stage}, the same for the whole lobby`)}: ${p.drops
        .map(([pct, c, s, b, g, k]) => `${pct}% ${[...count(c, 'mảnh trang bị', 'components'), ...count(s, 'cầu bạc', 'silver orbs'), ...count(b, 'cầu xanh', 'blue orbs'), ...count(g, 'cầu vàng', 'gold orbs'), ...count(k, 'cầu kim cương', 'prismatic orbs')].join(' + ')}`)
        .join(' | ')}`);
    }
  }
  if (t.augments) {
    const share = (runs: typeof AUGMENT_RUNS, slot: 1 | 2) => {
      const all = runs.reduce((a, r) => a + r.pct, 0);
      return AUGMENT_TIERS.map((tier) => `${TIER[tier][lang]} ${Math.round((runs.filter((r) => r.tiers[slot] === tier).reduce((a, r) => a + r.pct, 0) / all) * 100)}%`).join(' / ');
    };
    for (const first of AUGMENT_TIERS) {
      const runs = AUGMENT_RUNS.filter((r) => r.tiers[0] === first);
      lines.push(say(`- Lõi đầu bậc ${TIER[first].vi} thì Lõi thứ hai: ${share(runs, 1)}`, `- First augment ${TIER[first].en}, then the second: ${share(runs, 1)}`));
    }
    lines.push(`- ${say('Cả ba bậc Lõi trong một trận', 'All three augment tiers of a game')}: ${AUGMENT_RUNS.map((r) => `${r.tiers.map((x) => TIER[x][lang]).join(' → ')} ${r.pct}%`).join(' | ')}`);
  }
  for (const r of t.rewards) {
    lines.push(`- ${say('Thưởng', 'Rewards of')} ${r.traitEn} ${say('theo mốc', 'by')} ${r.score[lang]}: ${r.rewards.map(([at, w]) => `${at.toLocaleString(vi ? 'vi-VN' : 'en-US')} = ${rewardText(w, lang)}`).join(' | ')}`);
  }
  if (!t.xp || lines.length > 1) lines.push(say('- Tỉ lệ rơi đồ, Kỳ Ngộ, bậc Lõi do cộng đồng thống kê. Bảng đầy đủ: /cheat-sheet', '- Drop, encounter and augment tier odds are counted by players. Full tables: /cheat-sheet'));
  return lines.join('\n');
}
