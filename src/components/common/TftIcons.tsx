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
 * THE gold glyph of the site (Định 08/12/2026: "đồng nhất"): two flat round coins overlapping, the shape
 * Riot uses in the client (CommunityDragon ux/tft/regionportals/icon/gold.png) and every big TFT site uses
 * (MetaTFT, Mobalytics, tftactics, lolchess, Blitz, OP.GG). currentColor, so cost pills can tint it.
 * A thin gap is cut around the front coin so the two coins read apart at 10-14px.
 */
export const TftGoldStackIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => {
  const maskId = `tftGoldGap_${React.useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <defs>
        <mask id={maskId}>
          <rect width="24" height="24" fill="white" />
          <circle cx="15" cy="14.5" r="8.4" fill="black" />
        </mask>
      </defs>
      <circle cx="9" cy="9.5" r="7" mask={`url(#${maskId})`} opacity="0.75" />
      <circle cx="15" cy="14.5" r="7" />
      <circle cx="15" cy="14.5" r="4.2" fill="none" stroke="black" strokeOpacity="0.22" strokeWidth="1.3" />
    </svg>
  );
};

/** Gold-coloured version of the same glyph, for places that show "gold" without a cost tint. */
export const TftGoldCoinIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <span className="inline-flex shrink-0 text-[#F5C451]">
    <TftGoldStackIcon className={className} />
  </span>
);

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
