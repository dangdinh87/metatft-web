import { hashSeed } from './seed';
import type { AcademyChampion, AcademyRules, ScenarioDraft, TrainingScenario } from './types';

const durations = {
  reaction: 30_000,
  reroll: 60_000,
  rolldown: 45_000,
  contested: 45_000,
  daily: 45_000,
};

function checkInteger(value: number, min: number, max: number, name: string): number {
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new RangeError(`Invalid practice ${name}: expected an integer from ${min} to ${max}`);
  }
  return value;
}

export function buildScenario(rules: AcademyRules, draft: ScenarioDraft): TrainingScenario {
  const mode = draft.mode ?? 'rolldown';
  const lobby = draft.lobby ?? (mode === 'contested' ? 'contested' : 'realistic');
  const seed = draft.seed?.trim() || 'roll-academy';
  const targetIds = [...new Set(draft.targetIds)];
  const targetStars = draft.targetStars ?? (mode === 'reroll' ? 3 : mode === 'reaction' ? 1 : 2);
  if (seed.length > 128 || targetIds.length < 1 || targetIds.length > 12) {
    throw new RangeError('Practice requires one to twelve unique targets and a seed of up to 128 characters');
  }
  checkInteger(targetStars, 1, 3, 'target stars');

  const autoRefreshMs = draft.autoRefreshMs === undefined
    ? undefined
    : checkInteger(draft.autoRefreshMs, 400, 30_000, 'auto refresh interval');
  const defaultDuration = lobby === 'free' && !autoRefreshMs ? null : durations[mode];
  const requestedDuration = draft.durationMs === undefined ? defaultDuration : draft.durationMs;
  const durationMs = requestedDuration === null
    ? (autoRefreshMs ? durations[mode] : null)
    : checkInteger(requestedDuration, 1000, 300_000, 'duration');

  return {
    mode,
    lobby,
    seed,
    level: checkInteger(draft.level ?? Math.max(rules.minLevel, Math.min(8, rules.maxLevel)), rules.minLevel, rules.maxLevel, 'level'),
    gold: checkInteger(draft.gold ?? 50, 0, 999, 'gold'),
    targetIds,
    targetStars,
    ownedCopies: { ...draft.ownedCopies },
    removedCopies: { ...draft.removedCopies },
    durationMs,
    difficulty: draft.difficulty ?? 'standard',
    autoRefreshMs,
    progressive: mode === 'reaction' && Boolean(draft.progressive && autoRefreshMs),
    opponentCount: checkInteger(draft.opponentCount ?? (lobby === 'contested' ? 2 : 0), 0, 7, 'contesting opponents'),
    ...(draft.tacticianId ? { tacticianId: draft.tacticianId } : {}),
    ...(draft.itemSetup ? { itemSetup: { ...draft.itemSetup,
      ...(draft.itemSetup.arenaLoot ? { arenaLoot: Object.assign(Object.create(null), draft.itemSetup.arenaLoot) } : {}),
    } } : {}),
  };
}

/** The daily challenge turns over at midnight Vietnam time (UTC+7, no daylight saving), not UTC (07:00 VN). */
const DAILY_UTC_OFFSET_MS = 7 * 3_600_000;
const DAY_MS = 86_400_000;

/** The daily challenge's date (YYYY-MM-DD, Vietnam calendar) at `time`. */
export function dailyDate(time: number = Date.now()): string {
  return new Date(time + DAILY_UTC_OFFSET_MS).toISOString().slice(0, 10);
}

/** Epoch ms when the challenge of `isoDate` ends (the next Vietnam midnight). */
export function dailyEndsAt(isoDate: string): number {
  return Date.parse(`${isoDate}T00:00:00Z`) - DAILY_UTC_OFFSET_MS + DAY_MS;
}

/**
 * Today's shared challenge: three 4-cost targets at level 8 with 50 gold, each wanted once.
 * Tuned with a perfect-play bot (tests: "a perfect player clears the daily"): the earlier 2★ goal for
 * all three (9 copies) was cleared on 0 of 730 days; one copy of each is cleared on 466 of 730 days (64%).
 */
export const DAILY_TARGET_STARS = 1;
export const DAILY_GOLD = 50;

export function buildDailyScenario(
  rules: AcademyRules,
  champions: readonly AcademyChampion[],
  isoDate: string,
): TrainingScenario {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) throw new RangeError('Daily date must use YYYY-MM-DD');
  const level = Math.max(rules.minLevel, Math.min(8, rules.maxLevel));
  const odds = rules.oddsByLevel[level];
  const roster = champions.filter(champion => champion.setNumber === rules.setNumber && odds[champion.cost - 1] > 0);
  const carries = roster.filter(champion => champion.cost === 4);
  const seed = `daily:${isoDate}:${rules.setNumber}:${rules.patch}:${rules.version}`;
  const targetIds = (carries.length >= 3 ? carries : roster)
    .map(champion => champion.id)
    .sort()
    .sort((left, right) => hashSeed(`${seed}:${left}`) - hashSeed(`${seed}:${right}`))
    .slice(0, 3);
  return buildScenario(rules, {
    mode: 'daily', lobby: 'dynamic', seed, level, gold: DAILY_GOLD, targetIds, targetStars: DAILY_TARGET_STARS, opponentCount: 1,
  });
}
