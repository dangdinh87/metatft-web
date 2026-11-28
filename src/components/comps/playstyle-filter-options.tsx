/**
 * "Cách chơi" filter for the tier list: icon + label + count per option (no explanations: the labels are the game's own terms).
 * Fast / reroll icon and colour come from comp-badges.tsx so the menu and the row badges always match.
 */
import type { ReactNode } from 'react';
import type { TftSelectOption } from '../primitives/TftSelect';
import { FastGlyph, PLAYSTYLE_TOKENS, RerollGlyph } from './comp-badges';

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
