import React from 'react';

// Navbar and TftSearchInput (another session's files) still import these two names; they now
// resolve to the shared ui-icons family. New code imports from ui-icons directly.
export { SearchIcon as SearchGlyph, RefreshIcon as TftRerollIcon } from './ui-icons';

interface IconProps {
  className?: string;
}

/* ==================== BRAND MARK ==================== */

export const HexCrestLogo: React.FC<IconProps> = ({ className = 'w-6 h-6' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <polygon
      points="12,2 21,7 21,17 12,22 3,17 3,7"
      stroke="#d4a853"
      strokeWidth="1.75"
      strokeLinejoin="miter"
    />
    <polygon
      points="12,6 17,9 17,15 12,18 7,15 7,9"
      fill="#d4a853"
      fillOpacity="0.14"
      stroke="#e4e7ec"
      strokeWidth="1.25"
      strokeLinejoin="miter"
    />
    <path d="M12 6V18M7 9L12 12L17 9" stroke="#d4a853" strokeWidth="1.25" />
  </svg>
);

/* ==================== TFT GAME STAT & DOMAIN ICONS ==================== */

/**
 * Stack of three coins (flat, currentColor), the gold glyph TFT sites use on cost pills.
 * Reads cleanly at 12-16px where the beveled hex coin turns to mush.
 */
export const TftGoldStackIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <ellipse cx="9" cy="17.5" rx="6.5" ry="3" opacity="0.7" />
    <ellipse cx="9" cy="13.5" rx="6.5" ry="3" opacity="0.85" />
    <ellipse cx="15" cy="9" rx="6.5" ry="3" />
  </svg>
);

export const TftGoldCoinIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => {
  const rawId = React.useId().replace(/[^a-zA-Z0-9]/g, '');
  const bevelId = `tftCoinBevel_${rawId}`;
  const wellId = `tftCoinWell_${rawId}`;

  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={bevelId} x1="3" y1="1.5" x2="21" y2="21.2" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="48%" stopColor="#F59E0B" />
          <stop offset="100%" stopColor="#B45309" />
        </linearGradient>
        <linearGradient id={wellId} x1="5.3" y1="4.1" x2="18.7" y2="18.6" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#78350F" />
          <stop offset="55%" stopColor="#92400E" />
          <stop offset="100%" stopColor="#B45309" />
        </linearGradient>
      </defs>
      {/* Lower 3D coin thickness */}
      <polygon points="21,6.5 21,17.9 12,22.8 3,17.9 3,6.5 12,21.2" fill="#78350F" />
      {/* Outer 3D hexagonal gold bevel */}
      <polygon
        points="12,1.4 21,6.5 21,16.2 12,21.2 3,16.2 3,6.5"
        fill={`url(#${bevelId})`}
        stroke="#B45309"
        strokeWidth="0.6"
        strokeLinejoin="round"
      />
      {/* Top-left sunlit bevel gleam */}
      <polyline
        points="3.7,15.8 3.7,6.9 12,2.2 20.3,6.9"
        stroke="#FEF9C3"
        strokeWidth="0.85"
        strokeOpacity="0.85"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Recessed warm bronze-amber inner hexagon */}
      <polygon
        points="12,4.1 18.6,7.8 18.6,14.9 12,18.6 5.4,14.9 5.4,7.8"
        fill={`url(#${wellId})`}
        stroke="#D97706"
        strokeWidth="0.95"
        strokeLinejoin="round"
      />
      {/* Stamped angled 3-slot TFT Golden Spatula */}
      <g transform="rotate(42 12 11.4)">
        <path
          d="M9.1 6.1H14.9L14.5 11.7H12.9V16.6H11.1V11.7H9.5L9.1 6.1Z"
          fill="#78350F"
          fillOpacity="0.75"
        />
        <path d="M9.0 5.5H15.0L14.55 11.2H9.45L9.0 5.5Z" fill="#FDE047" />
        <line x1="9.2" y1="5.8" x2="14.8" y2="5.8" stroke="#FEF9C3" strokeWidth="0.65" strokeLinecap="round" />
        <rect x="10.05" y="6.5" width="0.9" height="3.5" rx="0.35" fill="#78350F" />
        <rect x="11.55" y="6.5" width="0.9" height="3.5" rx="0.35" fill="#78350F" />
        <rect x="13.05" y="6.5" width="0.9" height="3.5" rx="0.35" fill="#78350F" />
        <rect x="10.6" y="10.95" width="2.8" height="1.05" rx="0.3" fill="#FEF08A" />
        <rect x="11.1" y="11.85" width="1.8" height="4.4" rx="0.55" fill="#FDE047" />
        <circle cx="12" cy="16.45" r="1.15" fill="#FDE047" />
        <circle cx="12" cy="16.45" r="0.45" fill="#92400E" />
      </g>
    </svg>
  );
};

export const TftSpatulaIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <path
      d="M11.5 2.5L17.5 8.5L13 13L7 7L11.5 2.5Z"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinejoin="miter"
    />
    <path d="M11 6L14 9M9 11L3.5 16.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="square" />
  </svg>
);

/** Official Riot tooltip stat glyphs (CommunityDragon texticons/lol/statsicon), served from /public/icons/stats. */
export type TftStatKey =
  | 'ap' | 'ad' | 'as' | 'hp' | 'armor' | 'mr' | 'mana' | 'crit' | 'critdmg'
  | 'range' | 'omnivamp' | 'dmgamp' | 'durability';

export const TftStatIcon: React.FC<IconProps & { stat: TftStatKey }> = ({ stat, className = 'w-3.5 h-3.5' }) => (
  <img
    src={`/icons/stats/${stat}.png`}
    alt=""
    aria-hidden="true"
    draggable={false}
    className={`${className} object-contain shrink-0 select-none`}
  />
);

export const TftStatHpIcon: React.FC<IconProps> = ({ className = 'w-3.5 h-3.5' }) => (
  <TftStatIcon stat="hp" className={className} />
);

export const TftStatAdIcon: React.FC<IconProps> = ({ className = 'w-3.5 h-3.5' }) => (
  <TftStatIcon stat="ad" className={className} />
);

export const TftStatApIcon: React.FC<IconProps> = ({ className = 'w-3.5 h-3.5' }) => (
  <TftStatIcon stat="ap" className={className} />
);

export const TftStatArmorIcon: React.FC<IconProps> = ({ className = 'w-3.5 h-3.5' }) => (
  <TftStatIcon stat="armor" className={className} />
);

export const TftStatManaIcon: React.FC<IconProps> = ({ className = 'w-3.5 h-3.5' }) => (
  <TftStatIcon stat="mana" className={className} />
);

export const TftStatAsIcon: React.FC<IconProps> = ({ className = 'w-3.5 h-3.5' }) => (
  <TftStatIcon stat="as" className={className} />
);

export const TftStatRangeIcon: React.FC<IconProps> = ({ className = 'w-3.5 h-3.5' }) => (
  <TftStatIcon stat="range" className={className} />
);

export const TftWispIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <polygon
      points="10,2 15.5,6.5 14,14 10,18 6,14 4.5,6.5"
      fill="#34d399"
      fillOpacity="0.18"
      stroke="#34d399"
      strokeWidth="1.4"
      strokeLinejoin="miter"
    />
    <polygon points="10,6 12.5,9.5 10,13.5 7.5,9.5" fill="#d4a853" />
  </svg>
);
