/**
 * "Cách chơi" filter for the tier list: icon + label + count per option (no explanations: the labels are the game's own terms).
 * Colors match the playstyle badges in the comp rows (Fast amber, Slow Roll teal); the rest neutral.
 */
import type { ReactNode } from 'react';
import type { TftSelectOption } from '../primitives/TftSelect';

export type ArchetypeFilter = 'ALL' | 'FAST' | 'REROLL' | 'EMBLEM' | 'EASY';

function Glyph({ children, color }: { children: ReactNode; color: string }) {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" fill="none" stroke={color} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      {children}
    </svg>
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
  // Double chevron up: push levels
  FAST: (
    <Glyph color="#F5C451">
      <path d="M4 8.5 8 4.5l4 4" />
      <path d="M4 12.5 8 8.5l4 4" />
    </Glyph>
  ),
  // Circular arrows: reroll the shop
  REROLL: (
    <Glyph color="#5EEAD4">
      <path d="M12.8 6.2A5 5 0 0 0 3.6 5" />
      <path d="M3.4 2.6V5.2H6" />
      <path d="M3.2 9.8a5 5 0 0 0 9.2 1.2" />
      <path d="M12.6 13.4v-2.6H10" />
    </Glyph>
  ),
  // Crest: needs an emblem
  EMBLEM: (
    <Glyph color="#C9CDD4">
      <path d="M8 2 13 4v4.2c0 2.9-2.1 4.9-5 5.8-2.9-.9-5-2.9-5-5.8V4z" />
      <path d="m6 8 1.5 1.5L10.2 6.8" />
    </Glyph>
  ),
  // Target: straightforward to execute
  EASY: (
    <Glyph color="#C9CDD4">
      <circle cx="8" cy="8" r="5.5" />
      <circle cx="8" cy="8" r="2" />
    </Glyph>
  ),
};

export function playstyleFilterOptions(
  counts: Record<ArchetypeFilter, number>,
  labels: Record<ArchetypeFilter, string>
): TftSelectOption<ArchetypeFilter>[] {
  return (['ALL', 'FAST', 'REROLL', 'EMBLEM', 'EASY'] as const).map((key) => ({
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
