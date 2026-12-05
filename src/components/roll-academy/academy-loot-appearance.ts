import type { AcademyArmoryKind, AcademyLootOrb } from '../../lib/roll-academy/types';

export const LOOT_APPEARANCES = {
  'orb-silver': { en: 'Silver Orb', vi: 'Cầu bạc', shape: 'orb', light: '#f3f9fa', glow: '#b9d6dc', shade: '#536571' },
  'orb-blue': { en: 'Blue Orb', vi: 'Cầu xanh', shape: 'orb', light: '#e3ffff', glow: '#55c9fd', shade: '#2154a6' },
  'orb-gold': { en: 'Gold Orb', vi: 'Cầu vàng', shape: 'orb', light: '#fff3c4', glow: '#ffc45b', shade: '#9f4b25' },
  'orb-prismatic': { en: 'Prismatic Orb', vi: 'Cầu lăng kính', shape: 'orb', light: '#fff0fb', glow: '#ed9cf4', shade: '#7447ad' },
  'anvil-component': { en: 'Component Anvil', vi: 'Đe linh kiện', shape: 'anvil', light: '#e2fff0', glow: '#64d4b5', shade: '#2f6062' },
  'anvil-completed': { en: 'Completed Item Anvil', vi: 'Đe đồ hoàn chỉnh', shape: 'anvil', light: '#fff0bc', glow: '#edaf5f', shade: '#825432' },
  'anvil-artifact': { en: 'Artifact Anvil', vi: 'Đe Tạo Tác', shape: 'anvil', light: '#f2e7ff', glow: '#c396f3', shade: '#59438b' },
  'chest-lucky': { en: 'Lucky Item Chest', vi: 'Rương đồ may mắn', shape: 'chest', light: '#ffecbd', glow: '#eaa85f', shade: '#814d3c' },
  'chest-radiant': { en: 'Radiant Lucky Item Chest', vi: 'Rương đồ Ánh Sáng may mắn', shape: 'chest', light: '#fff7d4', glow: '#f5d482', shade: '#8b58a4' },
} as const;

const trainingCrate = { en: 'Practice supply crate', vi: 'Hòm tiếp tế luyện tập', shape: 'chest', light: '#e4f0ed', glow: '#8eaaa4', shade: '#384f54' } as const;
export type AcademyLootAppearance = keyof typeof LOOT_APPEARANCES | 'training-crate';

export function lootPalette(appearance: AcademyLootAppearance) {
  return appearance === 'training-crate' ? trainingCrate : LOOT_APPEARANCES[appearance];
}

const ARMORY_APPEARANCES = {
  component: 'anvil-component',
  completed: 'anvil-completed',
  artifact: 'anvil-artifact',
  radiant: 'chest-radiant',
  support: 'training-crate',
  special: 'training-crate',
} satisfies Record<AcademyArmoryKind, AcademyLootAppearance>;

export function armoryLootAppearance(kind: AcademyArmoryKind): AcademyLootAppearance {
  return ARMORY_APPEARANCES[kind];
}

/** Colors describe the exercise's known drop presentation. They carry no probability or Live-tier guarantee. */
export function rewardLootAppearance(orb: AcademyLootOrb): AcademyLootAppearance {
  if (orb.kind === 'box') return 'training-crate';
  if (orb.reward.gold > 0 && orb.reward.itemIds.length === 0) return 'orb-gold';
  return orb.reward.itemIds.length > 1 ? 'orb-blue' : 'orb-silver';
}
