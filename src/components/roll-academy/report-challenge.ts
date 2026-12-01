import { champById } from '../../data/gameData';
import { tx } from '../../lib/i18n/tx';
import type { TrainingMode } from '../../lib/roll-academy/types';
import { CHALLENGES, challengeText, type ChallengeDef } from './challenge-catalog';

/** The challenge tile a run belongs to: same mode, and for Roll Down the cost of the targets (4-cost vs Fast 9). */
export function challengeFor(mode: TrainingMode, targetIds: readonly string[]): ChallengeDef | null {
  if (mode === 'daily') return null;
  const same = CHALLENGES.filter((challenge) => challenge.mode === mode);
  const cost = champById.get(targetIds[0])?.cost;
  return same.find((challenge) => challenge.targets.cost === cost) ?? same[0] ?? null;
}

/** "30/11" for the day a daily seed was cut for (seeds read `daily:YYYY-MM-DD:...`), else null. */
export function dailyDay(mode: TrainingMode | string, seed: string | undefined): string | null {
  const iso = mode === 'daily' ? /^daily:(\d{4})-(\d{2})-(\d{2})/.exec(seed ?? '') : null;
  return iso ? `${iso[3]}/${iso[2]}` : null;
}

/** Plain-language challenge name, never a slug. */
export function challengeTitle(mode: TrainingMode, targetIds: readonly string[], day: string | null): string {
  if (mode === 'daily') return day ? tx('Daily challenge {day}', 'Thử thách ngày {day}', { day }) : tx('Daily challenge', 'Thử thách ngày');
  const challenge = challengeFor(mode, targetIds);
  return challenge ? challengeText(challenge.id).title : tx('Practice', 'Luyện tập');
}
