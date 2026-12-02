import React, { useState } from 'react';

/**
 * Trait crest for a trait as a whole (tier lists, database, search): dark hexagon with a closed light
 * rim and a white glyph, the way Blitz and MetaTFT draw an overall trait row. Tier colours belong to a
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
}> = ({ icon, label, size = 32, className = '' }) => {
  const [failed, setFailed] = useState(false);
  const glyph = Math.round(size * 0.5);
  return (
    <span
      className={`relative inline-flex items-center justify-center shrink-0 ${className}`}
      style={{ width: size, height: Math.round((size * 26) / 24) }}
    >
      <svg viewBox="0 0 24 26" aria-hidden="true" className="absolute inset-0 w-full h-full">
        <polygon
          points="12,1 22.6,7 22.6,19 12,25 1.4,19 1.4,7"
          fill="#15171C"
          stroke="#C9CFD9"
          strokeWidth="1.3"
          strokeLinejoin="round"
        />
      </svg>
      {icon && !failed ? (
        <img
          src={icon}
          alt={label}
          loading="lazy"
          decoding="async"
          draggable={false}
          onError={() => setFailed(true)}
          className="relative object-contain brightness-0 invert"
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
