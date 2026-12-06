/** Base stats an item grants ("+15% SMCK", "+20 Kháng phép"), moved unchanged from the previous ItemDetailPage. */
import { tx } from '../../../lib/i18n/tx';
import type { TftStatKey } from '../../common/TftIcons';

export interface ParsedStatPill {
  key: string;
  valueLabel: string;
  statLabel: string;
  stat: TftStatKey;
}

function toPct(v: number, scaleMax: number): number {
  return v <= scaleMax ? Math.round(v * 100) : Math.round(v);
}

export function parseItemStatPills(effects: Record<string, number> | undefined): ParsedStatPill[] {
  if (!effects) return [];
  const pills: ParsedStatPill[] = [];
  const has = (v: unknown): v is number => typeof v === 'number' && v !== 0;

  if (has(effects.AD)) {
    pills.push({ key: 'AD', valueLabel: `+${toPct(effects.AD, 3)}%`, statLabel: tx('AD', 'SMCK'), stat: 'ad' });
  }
  if (has(effects.AP)) {
    pills.push({ key: 'AP', valueLabel: `+${toPct(effects.AP, 2)}`, statLabel: tx('AP', 'SMPT'), stat: 'ap' });
  }
  if (has(effects.AS)) {
    pills.push({ key: 'AS', valueLabel: `+${toPct(effects.AS, 2)}%`, statLabel: tx('AS', 'Tốc đánh'), stat: 'as' });
  }

  const mana = effects.CombatStartMana ?? effects.Mana;
  if (has(mana)) {
    pills.push({ key: 'Mana', valueLabel: `+${Math.round(mana)}`, statLabel: tx('Mana', 'Năng lượng'), stat: 'mana' });
  } else if (has(effects.ManaRegen)) {
    pills.push({
      key: 'ManaRegen',
      valueLabel: `+${Math.round(effects.ManaRegen)}`,
      statLabel: tx('Mana/s', 'Hồi NL'),
      stat: 'mana',
    });
  }

  if (has(effects.Armor)) {
    pills.push({ key: 'Armor', valueLabel: `+${Math.round(effects.Armor)}`, statLabel: tx('Armor', 'Giáp'), stat: 'armor' });
  }
  if (has(effects.MagicResist)) {
    pills.push({
      key: 'MR',
      valueLabel: `+${Math.round(effects.MagicResist)}`,
      statLabel: tx('MR', 'Kháng phép'),
      stat: 'mr',
    });
  }
  if (has(effects.Health)) {
    pills.push({ key: 'HP', valueLabel: `+${Math.round(effects.Health)}`, statLabel: tx('HP', 'Máu'), stat: 'hp' });
  }
  if (has(effects.CritChance)) {
    pills.push({
      key: 'Crit',
      valueLabel: `+${toPct(effects.CritChance, 1)}%`,
      statLabel: tx('Crit', 'Chí mạng'),
      stat: 'crit',
    });
  }
  if (has(effects.StatOmnivamp)) {
    pills.push({
      key: 'Omnivamp',
      valueLabel: `+${toPct(effects.StatOmnivamp, 1)}%`,
      statLabel: tx('Omnivamp', 'Hút máu toàn phần'),
      stat: 'omnivamp',
    });
  }

  const dmgAmp =
    effects.BonusDamage ??
    (typeof effects.DamageAmp === 'number' && effects.DamageAmp < 1 ? effects.DamageAmp : undefined);
  if (typeof dmgAmp === 'number' && dmgAmp > 0) {
    pills.push({
      key: 'DmgAmp',
      valueLabel: `+${toPct(dmgAmp, 1)}%`,
      statLabel: tx('Damage amp', 'Khuếch đại ST'),
      stat: 'dmgamp',
    });
  }

  return pills;
}

