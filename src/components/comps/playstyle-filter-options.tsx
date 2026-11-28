/**
 * "Cách chơi" filter for the tier list: icon + label + count per option (no explanations: the labels are the game's own terms).
 * Fast / reroll icon and colour come from comp-badges.tsx so the menu and the row badges always match.
 */
import type { ReactNode } from 'react';
import type { TftSelectOption } from '../primitives/TftSelect';
import { FastGlyph, PLAYSTYLE_TOKENS, RerollGlyph } from './comp-badges';
import { itemById } from '../../data/gameData';
import { TftSpatulaIcon } from '../common/TftIcons';

export type ArchetypeFilter = 'ALL' | 'FAST' | 'REROLL' | 'EMBLEM' | 'EASY';

function Glyph({ children, color }: { children: ReactNode; color: string }) {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" fill="none" stroke={color} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      {children}
    </svg>
  );
}

function SpatulaIcon() {
  const src = itemById.get('TFT_Item_Spatula')?.icon;
  return src ? (
    <img src={src} alt="" aria-hidden="true" className="w-4 h-4 rounded-[3px] object-cover" draggable={false} />
  ) : (
    <TftSpatulaIcon className="w-4 h-4 text-[#C9CDD4]" />
  );
}

const ICONS: Record<ArchetypeFilter, ReactNode> = {
  // 2x2 grid: everything
  ALL: (
    <Glyph color="#9CA3AF">
      <rect x="2.5" y="2.5" width="4.5" height="4.5" rx="1" />
      <rect x="9" y="2.5" width="4.5" height="4.5" rx="1" />
      <rect x="2.5" y="9" width="4.5" height="4.5" rx="1" />
      <rect x="9" y="9" width="4.5" height="4.5" rx="1" />
    </Glyph>
  ),
  // Same icon + colour as the comp-row badges (comp-badges.tsx)
  FAST: (
    <span className="inline-flex" style={{ color: PLAYSTYLE_TOKENS.fast.text }}>
      <FastGlyph />
    </span>
  ),
  REROLL: (
    <span className="inline-flex" style={{ color: PLAYSTYLE_TOKENS.reroll.text }}>
      <RerollGlyph />
    </span>
  ),
  // The game's own Spatula (emblems are crafted from it)
  EMBLEM: <SpatulaIcon />,
  // Green check, same colour as the "Dễ" difficulty badge
  EASY: (
    <Glyph color="#4ADE80">
      <circle cx="8" cy="8" r="5.75" />
      <path d="m5.5 8.2 1.8 1.8 3.4-3.6" />
    </Glyph>
  ),
};

export function playstyleFilterOptions(
  counts: Record<ArchetypeFilter, number>,
  labels: Record<ArchetypeFilter, string>
): TftSelectOption<ArchetypeFilter>[] {
  return (['ALL', 'FAST', 'REROLL', 'EMBLEM', 'EASY'] as const)
    // An option that matches nothing is noise: hide it (the "all" row always stays)
    .filter((key) => key === 'ALL' || counts[key] > 0)
    .map((key) => ({
    value: key,
    textLabel: labels[key],
    icon: ICONS[key],
    label: labels[key],
    menuLabel: (
      <span className="flex items-baseline justify-between gap-3">
        <span>{labels[key]}</span>
        <span className="font-mono-num text-[12px] font-normal text-[#848B98]">{counts[key]}</span>
      </span>
    ),
  }));
}
