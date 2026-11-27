import React from 'react';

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

export const TftRerollIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <path
      d="M4 8V4H15L12 1.5M16 12V16H5L8 18.5"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="square"
      strokeLinejoin="miter"
    />
  </svg>
);

export const TftAnvilIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <path
      d="M2.5 6H17.5L15.5 10H12.5L13.5 15H16V17H4V15H6.5L7.5 10H4.5L2.5 6Z"
      fill="currentColor"
      fillOpacity="0.16"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinejoin="miter"
    />
  </svg>
);

/* ==================== MINIMAL FUNCTIONAL CONTROL GLYPHS ==================== */

export const SearchGlyph: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 18 18" fill="none" className={className} aria-hidden="true">
    <polygon points="7.5,2 12.2,4.7 12.2,10.3 7.5,13 2.8,10.3 2.8,4.7" stroke="currentColor" strokeWidth="1.5" />
    <path d="M11.5 11.5L15.5 15.5" stroke="currentColor" strokeWidth="1.75" strokeLinecap="square" />
  </svg>
);

export const CopyGlyph: React.FC<IconProps> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
    <rect x="5" y="5" width="8.5" height="8.5" stroke="currentColor" strokeWidth="1.4" />
    <path d="M3 10.5V2.5H11" stroke="currentColor" strokeWidth="1.4" strokeLinecap="square" />
  </svg>
);

export const CheckGlyph: React.FC<IconProps> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
    <path d="M2.5 8.5L6.2 12.2L13.5 4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="square" strokeLinejoin="miter" />
  </svg>
);

export const ImportGlyph: React.FC<IconProps> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
    <path d="M8 2V10.5M4.5 7.5L8 11L11.5 7.5M2.5 13.5H13.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="square" />
  </svg>
);

export const CompareGlyph: React.FC<IconProps> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
    <path d="M2 5H13.5L10.5 2M14 11H2.5L5.5 14" stroke="currentColor" strokeWidth="1.5" strokeLinecap="square" strokeLinejoin="miter" />
  </svg>
);

export const ChevronGlyph: React.FC<IconProps & { direction?: 'up' | 'down' | 'right' }> = ({
  className = 'w-3.5 h-3.5',
  direction = 'down',
}) => {
  const path =
    direction === 'up'
      ? 'M3.5 10.5L8 5.5L12.5 10.5'
      : direction === 'right'
        ? 'M5.5 3.5L10.5 8L5.5 12.5'
        : 'M3.5 5.5L8 10.5L12.5 5.5';
  return (
    <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
      <path d={path} stroke="currentColor" strokeWidth="1.6" strokeLinecap="square" strokeLinejoin="miter" />
    </svg>
  );
};

export const CloseGlyph: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
    <path d="M3.5 3.5L12.5 12.5M12.5 3.5L3.5 12.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="square" />
  </svg>
);

export const TrashGlyph: React.FC<IconProps> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
    <path d="M2.5 4.5H13.5M6 2.5H10M4.5 4.5V13.5H11.5V4.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="square" />
  </svg>
);

export const ExternalBoardGlyph: React.FC<IconProps> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
    <path d="M9.5 2.5H13.5V6.5M13.5 2.5L7 9M6.5 3.5H2.5V13.5H12.5V9.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="square" />
  </svg>
);

export const BookmarkGlyph: React.FC<IconProps> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
    <path d="M4 2.5H12V13.5L8 10.5L4 13.5V2.5Z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="miter" />
  </svg>
);

export const PlusGlyph: React.FC<IconProps> = ({ className = 'w-3 h-3' }) => (
  <svg viewBox="0 0 14 14" fill="none" className={className} aria-hidden="true">
    <path d="M7 2.5V11.5M2.5 7H11.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="square" />
  </svg>
);

export const ResetGlyph: React.FC<IconProps> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
    <path d="M3 8A5 5 0 1 1 5.2 12.1M3 4V8H7" stroke="currentColor" strokeWidth="1.5" strokeLinecap="square" />
  </svg>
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

export const MirrorHorizGlyph: React.FC<IconProps> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
    <path d="M8 2V14" stroke="#d4a853" strokeWidth="1.3" strokeDasharray="2 2" />
    <polygon points="2.5,8 6,4.5 6,11.5" stroke="currentColor" strokeWidth="1.3" fill="currentColor" fillOpacity="0.2" />
    <polygon points="13.5,8 10,4.5 10,11.5" stroke="currentColor" strokeWidth="1.3" />
  </svg>
);

export const RadarHexGlyph: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 18 18" fill="none" className={className} aria-hidden="true">
    <polygon points="9,2 15.5,5.8 15.5,12.2 9,16 2.5,12.2 2.5,5.8" stroke="currentColor" strokeWidth="1.3" />
    <polygon points="9,5 13,7.3 12,11.5 9,13.5 5.5,11 6,7" fill="currentColor" fillOpacity="0.22" stroke="#d4a853" strokeWidth="1.2" />
  </svg>
);

export const CameraFrameGlyph: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 18 18" fill="none" className={className} aria-hidden="true">
    <path d="M2.5 6V2.5H6M12 2.5H15.5V6M15.5 12V15.5H12M6 15.5H2.5V12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="square" />
    <polygon points="9,5.5 12.2,9 9,12.5 5.8,9" stroke="#d4a853" strokeWidth="1.3" />
  </svg>
);

export const KeyStatusGlyph: React.FC<IconProps> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
    <polygon points="5.5,3 9,5.5 9,10.5 5.5,13 2,10.5 2,5.5" stroke="currentColor" strokeWidth="1.4" />
    <path d="M9 8H14.5M12.5 8V10.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="square" />
  </svg>
);

export const CrownLadderGlyph: React.FC<IconProps> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
    <path d="M2 12.5H14M2.5 10.5L4 4.5L8 7.5L12 4.5L13.5 10.5H2.5Z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="miter" />
  </svg>
);
