import { champById } from '../../data/gameData';
import { isStandardRun, type RunFacts, type RunSetup } from '../../lib/roll-academy/achievements';
import type { createSession } from '../../lib/roll-academy/engine';
import { interestFor } from '../../lib/roll-academy/rules';
import type { buildReport } from '../../lib/roll-academy/report';
import type { ChallengeDef } from './challenge-catalog';
import { challengeFor } from './report-challenge';

type Session = ReturnType<typeof createSession>;
type Report = ReturnType<typeof buildReport>;

const presetOf = (def: ChallengeDef): RunSetup => ({
  level: def.level, gold: def.gold, seconds: def.seconds, difficulty: def.difficulty, stars: def.stars, targets: def.targets.count, owned: 0,
});

/** UTC day a daily seed was cut for (`daily:YYYY-MM-DD:...`), else the day of `now`. */
function dayOf(seed: string, now: number): string {
  return /^daily:(\d{4}-\d{2}-\d{2})/.exec(seed)?.[1] ?? new Date(now).toISOString().slice(0, 10);
}

/** Boils a finished run down to what the badge rules need. */
export function runFactsFor(session: Session, report: Report, now = Date.now()): RunFacts {
  const { scenario } = session;
  const daily = scenario.mode === 'daily';
  const def = daily ? null : challengeFor(scenario.mode, scenario.targetIds);
  const costMatches = def !== null && scenario.targetIds.every((id) => champById.get(id)?.cost === def.targets.cost);
  const setup: RunSetup = {
    level: scenario.level,
    gold: scenario.gold,
    seconds: (scenario.durationMs ?? 0) / 1000,
    difficulty: scenario.difficulty,
    stars: scenario.targetStars,
    targets: scenario.targetIds.length,
    owned: Object.values(scenario.ownedCopies).reduce((sum, copies) => sum + copies, 0),
  };
  return {
    challenge: daily ? 'daily' : def?.id ?? null,
    // The daily is one fixed setup; a tile counts only at its own setup (or harder) and with targets of its own cost
    standard: daily || (def !== null && costMatches && isStandardRun(presetOf(def), setup)),
    grade: report.grade,
    score: report.score,
    completed: report.completed,
    targetStars: scenario.targetStars,
    targetsBought: report.targetsBought,
    medianReactionMs: report.medianReactionMs,
    interestLost: report.interestLost,
    startInterest: interestFor(scenario.gold, session.rules),
    day: dayOf(scenario.seed, now),
  };
}
