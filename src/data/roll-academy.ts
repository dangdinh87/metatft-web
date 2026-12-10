import { SET19_ACADEMY_RULES } from '../lib/roll-academy/rules';
import type { AcademyChampion, AcademyCost } from '../lib/roll-academy/types';
import type { MetaComp } from '../types/tft';
import { playableChampions, tftData } from './gameData';
import { ACTIVE_SET } from './set-registry';

function isAcademyCost(cost: number): cost is AcademyCost {
  return Number.isInteger(cost) && cost >= 1 && cost <= 5;
}

/**
 * A versioned projection. The training pool has no connection to ranked match data.
 * Gated on the set only: the rules are a training configuration for the whole set, so a patch bump
 * (19.1 → 19.2, in SETS or adopted from live games) keeps the roster instead of emptying the page.
 */
export function getAcademyRoster(): AcademyChampion[] {
  const rules = SET19_ACADEMY_RULES;
  if (ACTIVE_SET.setNumber !== rules.setNumber || tftData.setNumber !== rules.setNumber) return [];

  const roster: AcademyChampion[] = [];
  for (const champion of playableChampions) {
    if (
      !isAcademyCost(champion.cost) ||
      (champion.slots ?? 1) !== 1 ||
      champion.unlockCondition ||
      champion.unlockConditionEn
    ) continue;
    roster.push({ id: champion.apiName, setNumber: rules.setNumber, cost: champion.cost });
  }
  return roster;
}

export function getAcademyCompPreset(comp: Pick<MetaComp, 'units' | 'playstyle'>, label: string) {
  const roster = new Map(getAcademyRoster().map((champion) => [champion.id, champion]));
  const compIds = Array.from(new Set(comp.units.map(({ champId }) => champId)));
  const targets = compIds.map((id) => roster.get(id)).filter((champion): champion is AcademyChampion => champion !== undefined);
  if (!targets.length) return null;

  const rules = SET19_ACADEMY_RULES;
  const suggestedLevel = Math.max(rules.minLevel, Math.min(rules.maxLevel, Number(comp.playstyle.match(/\d+$/)?.[0] ?? 8)));
  const level = Object.keys(rules.oddsByLevel).map(Number).find((candidate) =>
    candidate >= suggestedLevel && targets.every((target) => rules.oddsByLevel[candidate][target.cost - 1] > 0)
  ) ?? suggestedLevel;
  const championIds = targets.map(({ id }) => id);
  return { championIds, level, label, excludedCount: compIds.length - championIds.length };
}
