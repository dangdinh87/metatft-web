import React from 'react';
import { tx } from '../../lib/i18n/tx';

/**
 * Riot's own "unlockable champion" marker from the TFT Team Planner (CommunityDragon:
 * game/assets/ux/tft/teamplanner/teameditor/unlockableindicator_unlocked_v3.png), self-hosted.
 * Sits on the portrait's top-left corner, as in the game and on MetaTFT.
 */
export const UnlockBadge: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <img
    src="/ui/tft-unlockable.png"
    alt={tx('Unlock required', 'Cần mở khóa')}
    width={64}
    height={64}
    draggable={false}
    className={`pointer-events-none select-none shrink-0 ${className}`}
  />
);
