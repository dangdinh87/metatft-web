import type { EmblemRole } from './types';

const DAMAGE_STATS = ['AD', 'AP', 'AS', 'CritChance', 'DamageAmp'] as const;
const DEFENSE_STATS = ['Health', 'BonusPercentHP', 'Armor', 'MagicResist', 'Durability'] as const;
const MANA_STATS = ['ManaRegen', 'CombatStartMana'] as const;
const SUSTAIN_STATS = ['Omnivamp', 'StatOmnivamp'] as const;
const ROLES: readonly EmblemRole[] = ['carry', 'tank', 'fighter', 'support'];

/**
 * Conservative role hints from the Item Lab stat-axis approach. The current static
 * catalog often has empty effects, so only explicit holder gains in tooltips back it up.
 * This is a planning heuristic, not a legality check or an observed item win rate.
 */
export function equipmentFitRoles(
  effects: Readonly<Record<string, number>>,
  descriptionEn = '',
): readonly EmblemRole[] {
  const hasStats = (ids: readonly string[]) => ids.some(id => Number.isFinite(effects[id]) && effects[id] > 0);
  const holderGrants = descriptionEn.split(/(?<=[.!?])\s+|\n+/)
    .map(clause => /^(?:combat start:\s*)?gain\s+([^.!?]+)/i.exec(clause)?.[1])
    .filter(grant => grant !== undefined);
  const explicitGrant = (pattern: RegExp) => holderGrants.some(grant => pattern.test(grant));

  const damage = hasStats(DAMAGE_STATS)
    || explicitGrant(/\b(?:attack damage|ability power|attack speed|damage amp|critical strike chance|precision)\b/i);
  const defense = hasStats(DEFENSE_STATS)
    || explicitGrant(/\b(?:max(?:imum)? health|armor|magic resist(?:ance)?|durability)\b/i);
  const mana = hasStats(MANA_STATS) || explicitGrant(/^(?:\d+(?:\.\d+)?\s+)?mana\b/i)
    || /(?:^|\n|[.!?]\s+)attacks grant \d+(?:\.\d+)? (?:bonus )?mana\b/i.test(descriptionEn);
  const sustain = hasStats(SUSTAIN_STATS) || explicitGrant(/\bomnivamp\b/i);

  const relevant: Readonly<Record<EmblemRole, boolean>> = {
    carry: damage || mana,
    tank: defense,
    fighter: damage || defense || sustain,
    support: mana,
    unknown: false,
  };
  return ROLES.filter(role => relevant[role]);
}
