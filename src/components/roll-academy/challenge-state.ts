import type { AcademyChampion, AcademyDifficulty, AcademyRules, AcademyStars, LobbyPreset, TrainingScenario } from '../../lib/roll-academy/types';
import { CHALLENGES, challengeById, challengeForMode, pickTargets, type ChallengeDef, type ChallengeId } from './challenge-catalog';

export const MAX_TARGETS = 12;

export interface AcademyPreset {
  level?: number;
  championIds?: readonly string[];
  label?: string;
  excludedCount?: number;
}

export interface SetupState {
  level: number;
  gold: number;
  /** 0 = no time limit. */
  seconds: number;
  lobby: LobbyPreset;
  difficulty: AcademyDifficulty;
  contesting: number;
  stars: AcademyStars;
  targetIds: string[];
  ownedCopies: Record<string, number>;
  removedCopies: Record<string, number>;
  highlight: boolean;
  progressive: boolean;
  seed: string;
}

/** Linked comp units that exist in the practice roster (empty when none were passed). */
export function importedTargets(roster: readonly AcademyChampion[], preset: AcademyPreset | undefined): string[] {
  const eligible = new Set(roster.map((champion) => champion.id));
  return [...new Set(preset?.championIds)].filter((id) => eligible.has(id)).slice(0, MAX_TARGETS);
}

export function challengeState(def: ChallengeDef, roster: readonly AcademyChampion[], imported: readonly string[] = []): SetupState {
  const linked = def.mode === 'reroll' ? imported.slice(0, 1) : imported;
  return {
    level: def.level,
    gold: def.gold,
    seconds: def.seconds,
    lobby: def.lobby,
    difficulty: def.difficulty,
    contesting: def.contesting,
    stars: def.stars,
    targetIds: linked.length ? [...linked] : pickTargets(roster, def.targets),
    ownedCopies: {},
    removedCopies: {},
    highlight: def.difficulty === 'easy',
    progressive: false,
    seed: '',
  };
}

/** Opening state: the last run when coming back from a report, else a linked comp, else the first tile. */
export function initialSetup(
  rules: AcademyRules,
  roster: readonly AcademyChampion[],
  preset: AcademyPreset | undefined,
  previous: TrainingScenario | null,
  previousHighlight: boolean,
): { id: ChallengeId; state: SetupState } {
  const last = previous?.mode === 'daily' ? null : previous;
  const id = last ? challengeForMode(last.mode) : CHALLENGES[0].id;
  const imported = importedTargets(roster, preset);
  const clampLevel = (level: number) => Math.min(rules.maxLevel, Math.max(rules.minLevel, level));
  const base = challengeState(challengeById(id), roster, imported);
  if (!last) return { id, state: { ...base, level: clampLevel(preset?.level ?? base.level) } };
  const eligible = new Set(roster.map((champion) => champion.id));
  const kept = last.targetIds.filter((target) => eligible.has(target)).slice(0, MAX_TARGETS);
  return {
    id,
    state: {
      level: clampLevel(last.level),
      gold: last.gold,
      seconds: (last.durationMs ?? 0) / 1000,
      lobby: last.lobby,
      difficulty: last.difficulty,
      contesting: last.opponentCount,
      stars: last.targetStars,
      targetIds: kept.length ? kept : base.targetIds,
      ownedCopies: { ...last.ownedCopies },
      removedCopies: { ...last.removedCopies },
      highlight: previousHighlight,
      progressive: last.progressive,
      seed: last.seed,
    },
  };
}
