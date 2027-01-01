/**
 * Player "leak finder" heuristic: radar scores + up to three findings (gold spending, utility items,
 * comp pool) from a profile's recent matches. One implementation shared by the Vite dev API
 * (server/apiPlugin.ts) and the production Worker (worker/index.ts), so both answer the same.
 *
 * Findings are canned copy picked by thresholds, not AI. A "good" finding carries no fix (there is
 * nothing to fix); weaknesses come first so a UI that shows only the top entries shows them.
 */
import { tftData } from '../../data/gameData';
import { localizeCompTitle } from '../clustering/meta-engine';
import type { LeakFinderResult, PlayerProfile, RadarScores } from '../../types/tft';

type Leak = LeakFinderResult['leaks'][number];

/** Anti-heal (Wound/Burn) items, base + Radiant, matched on the name inside any id prefix
 *  (TFT_Item_*, TFT5_Item_*Radiant, DA_*Radiant). Set 19: RedBuff = Sunfire Cape, RapidFireCannon = Red Buff. */
const ANTI_HEAL_ITEM = /(RedBuff|SunfireCape|Morellonomicon|RapidFireCannon)/i;
/** Armor / MR shred items, base + Radiant (StatikkShiv = Void Staff, SpectralGauntlet = Evenshroud). */
const SHRED_ITEM = /(LastWhisper|SpectralGauntlet|Evenshroud|IonicSpark|StatikkShiv|VoidStaff)/i;
/** Same-named ids that are other things: artifacts (DA_Artifact_StatikkShiv / _RapidFireCannon have
 *  no wound or shred in Set 19) and trait emblems (DA_IonicSpark19_Emblem). */
const NOT_UTILITY_ITEM = /(Artifact|Emblem)/i;
const isAntiHeal = (id: string) => ANTI_HEAL_ITEM.test(id) && !NOT_UTILITY_ITEM.test(id);
const isShred = (id: string) => SHRED_ITEM.test(id) && !NOT_UTILITY_ITEM.test(id);

/** Avg gold left in bottom-4 losses at or above this reads as "died holding gold". */
const GOLD_LEAK_THRESHOLD = 20;
/** Below this share of games with anti-heal (or shred), utility items are flagged as missing. */
const UTILITY_ITEM_MIN_PCT = 45;
/** With at least MIN_GAMES games, this few distinct comps reads as a narrow pool. */
const NARROW_POOL_MAX_COMPS = 4;
const NARROW_POOL_MIN_GAMES = 8;

const clamp = (lo: number, hi: number, v: number) => Math.max(lo, Math.min(hi, Math.round(v)));

export function computeLeakHeuristic(profile: PlayerProfile, lang: 'vi' | 'en' = 'vi'): LeakFinderResult {
  const isEn = lang === 'en';
  const matches = profile.matches || [];
  const total = Math.max(1, matches.length);
  const bot4 = matches.filter((m) => m.placement >= 5);
  const top4Count = matches.filter((m) => m.placement <= 4).length;

  const avgGoldBot4 =
    bot4.length > 0 ? Math.round(bot4.reduce((a, m) => a + (m.goldLeft || 0), 0) / bot4.length) : 10;
  const uniqueComps = new Set(matches.map((m) => m.compName)).size;

  let antiHealGames = 0;
  let shredGames = 0;
  for (const m of matches) {
    const items = (m.units || []).flatMap((u) => u.items || []);
    if (items.some(isAntiHeal)) antiHealGames += 1;
    if (items.some(isShred)) shredGames += 1;
  }
  const antiHealPct = Math.round((antiHealGames / total) * 100);
  const shredPct = Math.round((shredGames / total) * 100);
  const highLevelRate = matches.filter((m) => m.level >= 8).length / total;

  const radar: RadarScores = {
    economy: clamp(25, 98, 88 - Math.max(0, avgGoldBot4 - 12) * 1.4),
    itemization: clamp(30, 98, (antiHealPct + shredPct) * 0.55 + 22),
    flexibility: clamp(28, 98, (uniqueComps / total) * 120 + 25),
    tempo: clamp(30, 98, profile.top4Rate * 1.15),
    endgame: clamp(25, 98, profile.winRate * 3.1 + highLevelRate * 35),
  };

  const leaks: Leak[] = [];

  // Gold: dying with unspent gold in losses
  if (avgGoldBot4 >= GOLD_LEAK_THRESHOLD) {
    leaks.push({
      kind: 'gold',
      numbers: { gold: avgGoldBot4, games: bot4.length },
      ...(isEn
        ? {
            severity: 'CAO' as const,
            title: 'Dying with unspent gold in bottom-4 games',
            evidence: `Averaged ${avgGoldBot4}g left unspent across ${bot4.length} bottom-4 (5th–8th) finishes.`,
            fix: 'Below 35 HP or by Stage 4-5, roll down to 0–10g for 2★ upgrades instead of saving for interest.',
          }
        : {
            severity: 'CAO' as const,
            title: 'Chết ôm vàng ở các trận Out Top',
            evidence: `Trung bình còn thừa ${avgGoldBot4} vàng khi bị loại trong ${bot4.length} trận hạng 5–8.`,
            fix: 'Khi máu dưới 35 hoặc vòng 4-5, hãy roll xuống 0–10 vàng tìm nâng cấp 2★ thay vì cố giữ lãi.',
          }),
    });
  } else {
    leaks.push({
      severity: 'TỐT',
      title: isEn ? 'Spends gold when it matters' : 'Biết xả vàng khi cần',
      evidence: isEn
        ? `Only ${avgGoldBot4}g left on average when eliminated.`
        : `Trung bình chỉ còn ${avgGoldBot4} vàng khi bị loại.`,
      fix: '',
    });
  }

  // Items: anti-heal and armor/MR shred coverage
  if (antiHealPct < UTILITY_ITEM_MIN_PCT || shredPct < UTILITY_ITEM_MIN_PCT) {
    leaks.push({
      kind: 'utility',
      numbers: { heal: antiHealPct, shred: shredPct },
      ...(isEn
        ? {
            severity: 'CAO' as const,
            title: 'Low anti-heal or armor/MR shred coverage',
            evidence: `Anti-heal in ${antiHealPct}% of games, armor/MR shred in ${shredPct}%.`,
            fix: 'Build Red Buff, Morellonomicon or Sunfire Cape, plus Last Whisper, Void Staff or Ionic Spark, so frontlines do not outlast your carry.',
          }
        : {
            severity: 'CAO' as const,
            title: 'Thiếu đồ giảm hồi máu / xuyên kháng',
            evidence: `Chỉ ${antiHealPct}% trận có đồ Vết Thương Sâu và ${shredPct}% trận có đồ Phân Tách/Cào Xé.`,
            fix: 'Ưu tiên một món Bùa Đỏ / Quỷ Thư Morello / Áo Choàng Lửa và một món Cung Xanh / Trượng Hư Vô / Nỏ Sét để không kẹt trước tuyến đầu.',
          }),
    });
  } else {
    leaks.push({
      severity: 'TỐT',
      title: isEn ? 'Builds utility items' : 'Có đồ giảm hồi máu và xuyên kháng',
      evidence: isEn
        ? `Anti-heal in ${antiHealPct}% of games, armor/MR shred in ${shredPct}%.`
        : `${antiHealPct}% trận có đồ Vết Thương Sâu, ${shredPct}% trận có đồ Phân Tách/Cào Xé.`,
      fix: '',
    });
  }

  // Comps: narrow pool is easy to contest
  if (uniqueComps <= NARROW_POOL_MAX_COMPS && matches.length >= NARROW_POOL_MIN_GAMES) {
    leaks.push({
      kind: 'pool',
      numbers: { comps: uniqueComps, games: matches.length },
      ...(isEn
        ? {
            severity: 'TRUNG BÌNH' as const,
            title: 'Narrow comp pool',
            evidence: `Only ${uniqueComps} distinct comps across your last ${matches.length} games.`,
            fix: 'Learn one AD line and one AP line so you can pivot off whatever items you open with.',
          }
        : {
            severity: 'TRUNG BÌNH' as const,
            title: 'Ít đội hình, dễ bị tranh bài',
            evidence: `Chỉ chơi ${uniqueComps} đội hình trong ${matches.length} trận gần nhất.`,
            fix: 'Luyện thêm một bài sát thương vật lý và một bài sát thương phép để đổi hướng theo mảnh đồ.',
          }),
    });
  } else {
    leaks.push({
      severity: 'TỐT',
      title: isEn ? 'Plays many comps' : 'Chơi được nhiều đội hình',
      evidence: isEn
        ? `${uniqueComps} distinct comps in ${matches.length} games, ${top4Count}/${matches.length} Top 4.`
        : `${uniqueComps} đội hình khác nhau trong ${matches.length} trận, ${top4Count}/${matches.length} lần Top 4.`,
      fix: '',
    });
  }

  // Weaknesses first (high, then medium), strengths last
  const rank = (s: Leak['severity']) => (s === 'CAO' ? 0 : s === 'TRUNG BÌNH' ? 1 : 2);
  leaks.sort((a, b) => rank(a.severity) - rank(b.severity));

  const counts = new Map<string, number>();
  for (const m of matches) counts.set(m.compName, (counts.get(m.compName) ?? 0) + 1);
  const rawTopComp =
    [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ||
    (isEn ? `Set ${tftData.setNumber} Flex` : `Flex Mùa ${tftData.setNumber}`);
  const topComp = isEn ? localizeCompTitle(rawTopComp, undefined, 'en') : rawTopComp;

  return {
    source: 'heuristic-set18',
    headline: isEn
      ? `${profile.riotId}: ${profile.avgPlace.toFixed(2)} avg place (${profile.top4Rate}% Top 4) · Most played "${topComp}"`
      : `${profile.riotId}: Hạng TB ${profile.avgPlace.toFixed(2)} (${profile.top4Rate}% Top 4) · Chơi nhiều nhất "${topComp}"`,
    radar,
    leaks,
    strongestStyle: topComp,
  };
}
