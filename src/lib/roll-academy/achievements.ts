import type { AcademyDifficulty } from './types';
import type { Grade } from './report';

/** Player badges, earned from finished runs and kept on this device. Pure rules: storage and wording live in the UI. */
export const BADGE_IDS = ['firstS', 'perfect', 'rerollStar3', 'allFive', 'daily3', 'daily7', 'swift', 'keepInterest'] as const;
export type BadgeId = typeof BADGE_IDS[number];

export const CHALLENGE_KEYS = ['rolldown', 'reroll', 'fast9', 'contested', 'reaction'] as const;
export type ChallengeKey = typeof CHALLENGE_KEYS[number];

/** Best grades that count as "cleared" a challenge for the all-five badge: B (65) or better. */
const CLEARED_GRADES: readonly Grade[] = ['S', 'A', 'B'];
/** A median reaction under this, over at least `SWIFT_MIN_BUYS` target buys. */
export const SWIFT_MS = 500;
export const SWIFT_MIN_BUYS = 5;
export const PERFECT_MIN_BUYS = 4;
/** Daily days kept for streaks; older days cannot matter for a 7-day streak. */
const DAILY_DAYS_KEPT = 30;

export interface BadgeProgress {
  /** Badge id -> the time (ms since epoch) it was earned. */
  earned: Partial<Record<BadgeId, number>>;
  /** UTC days (YYYY-MM-DD) the daily challenge was played, ascending. */
  dailyDays: string[];
  /** Challenges cleared at grade B or better. */
  cleared: ChallengeKey[];
}

/** What a finished run says about the player, already boiled down by the UI. */
export interface RunFacts {
  /** The tile the run belongs to, 'daily' for the daily, null when it matches none. */
  challenge: ChallengeKey | 'daily' | null;
  /** The run was played at the challenge's own setup or a harder one (see `isStandardRun`). */
  standard: boolean;
  grade: Grade | null;
  score: number | null;
  completed: boolean;
  targetStars: number;
  targetsBought: number;
  medianReactionMs: number | null;
  interestLost: number;
  /** Interest the starting gold would pay next round. */
  startInterest: number;
  /** UTC day the run counts for (the daily's own day for daily runs). */
  day: string;
}

export function emptyBadgeProgress(): BadgeProgress {
  return { earned: {}, dailyDays: [], cleared: [] };
}

export interface RunSetup {
  level: number;
  gold: number;
  /** 0 = no time limit. */
  seconds: number;
  difficulty: AcademyDifficulty;
  stars: number;
  targets: number;
  /** Copies the player started with. */
  owned: number;
}

const DIFFICULTY_RANK: Record<AcademyDifficulty, number> = { easy: 0, standard: 1, hard: 2 };

/** Same level, no more gold, no shorter goal, no easier difficulty, no more time, no head start: so a badge cannot come from an easier-than-advertised setup. */
export function isStandardRun(preset: RunSetup, run: RunSetup): boolean {
  const limit = (seconds: number) => (seconds === 0 ? Infinity : seconds);
  return run.level === preset.level
    && run.gold <= preset.gold
    && run.stars >= preset.stars
    && run.targets >= preset.targets
    && run.owned <= preset.owned
    && DIFFICULTY_RANK[run.difficulty] >= DIFFICULTY_RANK[preset.difficulty]
    && limit(run.seconds) <= limit(preset.seconds);
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const dayNumber = (day: string) => Math.round(Date.parse(`${day}T00:00:00Z`) / 86_400_000);

/** Longest run of consecutive days in the list. */
export function dailyStreak(days: readonly string[]): number {
  const numbers = [...new Set(days.filter((day) => DAY.test(day)).map(dayNumber))].sort((a, b) => a - b);
  let best = 0;
  let run = 0;
  numbers.forEach((value, index) => {
    run = index > 0 && value === numbers[index - 1] + 1 ? run + 1 : 1;
    best = Math.max(best, run);
  });
  return best;
}

/** Folds one finished run into the progress and says which badges it unlocked. Pure: `now` is passed in. */
export function evaluateRun(progress: BadgeProgress, run: RunFacts, now: number): { progress: BadgeProgress; unlocked: BadgeId[] } {
  if (!run.standard) return { progress, unlocked: [] };
  const next: BadgeProgress = { earned: { ...progress.earned }, dailyDays: [...progress.dailyDays], cleared: [...progress.cleared] };

  if (run.challenge === 'daily' && DAY.test(run.day) && !next.dailyDays.includes(run.day)) {
    next.dailyDays = [...next.dailyDays, run.day].sort().slice(-DAILY_DAYS_KEPT);
  }
  if (run.challenge && run.challenge !== 'daily' && run.grade && CLEARED_GRADES.includes(run.grade) && !next.cleared.includes(run.challenge)) {
    next.cleared = [...next.cleared, run.challenge];
  }

  const streak = dailyStreak(next.dailyDays);
  const met: Record<BadgeId, boolean> = {
    firstS: run.grade === 'S',
    perfect: run.score === 100 && run.targetsBought >= PERFECT_MIN_BUYS,
    rerollStar3: run.challenge === 'reroll' && run.targetStars === 3 && run.completed,
    allFive: CHALLENGE_KEYS.every((key) => next.cleared.includes(key)),
    daily3: streak >= 3,
    daily7: streak >= 7,
    swift: run.medianReactionMs !== null && run.medianReactionMs < SWIFT_MS && run.targetsBought >= SWIFT_MIN_BUYS,
    keepInterest: run.completed && run.challenge !== 'reaction' && run.startInterest > 0 && run.interestLost === 0,
  };
  const unlocked = BADGE_IDS.filter((id) => met[id] && next.earned[id] === undefined);
  for (const id of unlocked) next.earned[id] = now;
  return { progress: next, unlocked };
}
