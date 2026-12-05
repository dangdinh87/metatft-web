import React, { useState } from 'react';
import { TRAIT_HEX_RATIO, TRAIT_NEUTRAL_TEXTURE, traitTierTexture } from './game-textures';

/**
 * Trait crest for a trait as a whole (tier lists, database, search): solid dark hexagon (no rim: the
 * owner rejects outlines) and a white glyph, the way Blitz and MetaTFT draw an overall trait row. Tier colours belong to a
 * specific breakpoint (TraitBadge / TraitTierChip), not to this crest.
 * Drawn in SVG: a CSS border on a clip-path hexagon gets clipped to two dots at the tips.
 */
export const TraitHexCrest: React.FC<{
  icon?: string | null;
  /** Accessible name; its first letter is the fallback glyph when the icon is missing or fails. */
  label: string;
  /** Outer width in px (height follows the 24:26 hexagon). */
  size?: number;
  className?: string;
  /** Picked in a filter: the game's gold active-trait hex with a dark glyph, like a lit trait in game. */
  selected?: boolean;
}> = ({ icon, label, size = 32, className = '', selected = false }) => {
  const [failed, setFailed] = useState(false);
  const glyph = Math.round(size * 0.5);
  return (
    <span
      className={`relative inline-flex items-center justify-center shrink-0 ${className}`}
      // The game's own inactive trait hex (Riot texture) instead of a drawn polygon
      style={{ width: size, height: Math.round(size * TRAIT_HEX_RATIO), backgroundImage: `url(${selected ? traitTierTexture(5) : TRAIT_NEUTRAL_TEXTURE})`, backgroundSize: '100% 100%' }}
    >
      {icon && !failed ? (
        <img
          src={icon}
          alt={label}
          loading="lazy"
          decoding="async"
          draggable={false}
          onError={() => setFailed(true)}
          className={`relative object-contain brightness-0 ${selected ? '' : 'invert'}`}
          style={{ width: glyph, height: glyph }}
        />
      ) : (
        <span className="relative text-[10px] font-bold leading-none text-[#E2E8F0]" aria-label={label}>
          {label.charAt(0).toUpperCase()}
        </span>
      )}
    </span>
  );
};

export default TraitHexCrest;
