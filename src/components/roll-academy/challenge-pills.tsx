import type { CSSProperties } from 'react';
import { getCostColor } from '../../data/gameData';
import { tx } from '../../lib/i18n/tx';
import type { AcademyDifficulty } from '../../lib/roll-academy/types';
import { TftGoldStackIcon } from '../common/TftIcons';

type PillStyle = CSSProperties & { '--pill-bg': string; '--pill-fg': string };

export function difficultyName(difficulty: AcademyDifficulty): string {
  if (difficulty === 'easy') return tx('Easy', 'Dễ');
  if (difficulty === 'hard') return tx('Hard', 'Khó');
  return tx('Standard', 'Trung bình');
}

/** Solid pill in a cost colour (flat gold-stack glyph + number), never a frame. */
export function CostPill({ cost }: { cost: number }) {
  const hue = getCostColor(cost);
  const style: PillStyle = { '--pill-bg': hue.border, '--pill-fg': hue.badgeText };
  return (
    <span className="ra-pill font-mono-num" style={style} data-cost={cost}>
      <TftGoldStackIcon className="size-3" />
      {cost}
    </span>
  );
}

/** Difficulty tiers borrow the 2 / 3 / 4-cost hues so every pill colour comes from one palette. */
const DIFFICULTY_HUE: Record<AcademyDifficulty, number> = { easy: 2, standard: 3, hard: 4 };

export function DifficultyPill({ difficulty }: { difficulty: AcademyDifficulty }) {
  const hue = getCostColor(DIFFICULTY_HUE[difficulty]);
  const style: PillStyle = { '--pill-bg': hue.border, '--pill-fg': hue.badgeText };
  return <span className="ra-pill" style={style}>{difficultyName(difficulty)}</span>;
}

export function DailyPill({ children }: { children: string }) {
  return <span className="ra-pill ra-pill-gold">{children}</span>;
}
