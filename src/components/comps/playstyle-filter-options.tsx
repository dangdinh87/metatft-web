/**
 * "Cách chơi" filter for the tier list: icon + label + count per option (no explanations: the labels are the game's own terms).
 * Fast / reroll icon and colour come from comp-badges.tsx so the menu and the row badges always match.
 */
import type { ReactNode } from 'react';
import { tx } from '../../lib/i18n/tx';
import type { TftSelectOption } from '../primitives/TftSelect';
import { ExodiaGlyph, FastGlyph, RerollGlyph } from './comp-badges';
import { augmentById, itemById } from '../../data/gameData';
import { TftSpatulaIcon } from '../common/TftIcons';
import { CheckCircleIcon } from '../common/ui-icons';
import { ContentIcon } from '../database/collection-ui';

export type ArchetypeFilter = 'ALL' | 'FAST' | 'EXODIA' | 'REROLL' | 'HERO' | 'EMBLEM' | 'EASY' | 'OFFBEAT';

function SpatulaIcon() {
  const src = itemById.get('TFT_Item_Spatula')?.icon;
  return src ? (
    <img src={src} alt="" aria-hidden="true" className="w-4 h-4 rounded-[3px] object-cover" draggable={false} />
  ) : (
    <TftSpatulaIcon className="w-4 h-4 text-[#C9CDD4]" />
  );
}

function HeroAugmentIcon() {
  const src = augmentById?.get('DA_Olaf19_HeroAugment')?.icon;
  return src ? (
    <img src={src} alt="" aria-hidden="true" className="w-4 h-4 rounded-[3px] border border-[#F5C451]/70 object-cover" draggable={false} />
  ) : null;
}

const ICONS: Record<ArchetypeFilter, ReactNode> = {
  // Everything: the header's crossed swords (ContentIcon, the game's own glyphs), not a generic 2x2 grid (owner
  // 24/12/2026: "đổi icon này phù hợp hơn, giống ở header")
  ALL: <ContentIcon kind="builder" className="w-4 h-4 text-[#9CA3AF]" />,
  // Same game icons as the comp-row badges (comp-badges.tsx), menu size
  FAST: <FastGlyph className="w-4 h-4 object-contain" />,
  EXODIA: <ExodiaGlyph className="w-4 h-4 object-contain" />,
  REROLL: <RerollGlyph className="w-4 h-4 object-contain" />,
  // Hero Augment comps (owner 16/12/2026: "thêm 1 filter lối chơi lõi anh hùng"): a Hero Augment's own icon
  HERO: <HeroAugmentIcon />,
  // The game's own Spatula (emblems are crafted from it)
  EMBLEM: <SpatulaIcon />,
  // Green check, same 2-cost hue as the "Dễ" difficulty badge
  EASY: <CheckCircleIcon className="w-4 h-4 text-[#11B288]" />,
  // "Bài dị": the same violet as the DỊ strip on those rows
  OFFBEAT: (
    <span className="w-4 h-4 rounded-[3px] bg-[#A78BFA] inline-flex items-center justify-center text-[8px] font-bold leading-none text-[#15171C]">
      DỊ
    </span>
  ),
};

export function playstyleFilterOptions(
  counts: Record<ArchetypeFilter, number>,
  labels: Record<ArchetypeFilter, string>
): TftSelectOption<ArchetypeFilter>[] {
  return (['ALL', 'FAST', 'EXODIA', 'REROLL', 'HERO', 'EMBLEM', 'EASY', 'OFFBEAT'] as const)
    // An option that matches nothing is noise: hide it (the "all" row always stays)
    .filter((key) => key === 'ALL' || counts[key] > 0)
    .map((key) => ({
    value: key,
    textLabel: labels[key],
    icon: ICONS[key],
    // The trigger carries a "Lối chơi" prefix, so "all" reads "Lối chơi: Tất cả" there; the menu keeps the full words
    label: key === 'ALL' ? tx('All', 'Tất cả') : labels[key],
    menuLabel: (
      <span className="flex items-baseline justify-between gap-3">
        <span>{labels[key]}</span>
        <span className="font-mono-num text-[12px] font-normal text-[#848B98]">{counts[key]}</span>
      </span>
    ),
  }));
}
