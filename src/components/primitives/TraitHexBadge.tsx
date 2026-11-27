import React, { useMemo } from 'react';
import { traitById, traitByName } from '../../data/gameData';
import type { ActiveTrait } from '../../types/tft';
import { TraitBadge, type TraitBadgeProps } from '../common/TraitBadge';

export interface TraitHexBadgeProps {
  activeTrait?: ActiveTrait;
  traitNameOrId?: string;
  count?: number;
  style?: number;
  compact?: boolean;
  onClick?: () => void;
  className?: string;
}

export type { TraitBadgeProps };

export const TraitHexBadge: React.FC<TraitHexBadgeProps> = ({
  activeTrait,
  traitNameOrId,
  count = 1,
  style,
  compact = false,
  onClick,
  className = '',
}) => {
  const resolved = useMemo<ActiveTrait | null>(() => {
    if (activeTrait) return activeTrait;
    if (!traitNameOrId) return null;
    const trait = traitByName.get(traitNameOrId) ?? traitById.get(traitNameOrId);
    if (!trait) return null;

    let computedStyle = style ?? 0;
    let currentMin = 0;
    let nextBreakpoint: number | null = null;

    for (const eff of trait.effects) {
      if (count >= eff.minUnits) {
        if (style === undefined) computedStyle = eff.style;
        currentMin = eff.minUnits;
      } else if (nextBreakpoint === null) {
        nextBreakpoint = eff.minUnits;
      }
    }

    return {
      trait,
      count,
      style: computedStyle,
      currentMin,
      nextBreakpoint,
    };
  }, [activeTrait, traitNameOrId, count, style]);

  if (!resolved) return null;

  return (
    <TraitBadge
      activeTrait={resolved}
      compact={compact}
      onClick={onClick}
      className={className}
    />
  );
};
