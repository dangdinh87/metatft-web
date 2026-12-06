/**
 * Identity marks in reader comments:
 *   - AdminBadge: solid gold pill with a shield check (same gold as btn-primary), on the site's own replies;
 *   - AdminAvatar: the MetaTFT crest beside the admin's name;
 *   - RankPill: the site's rank crest + tier in that tier's colour, for a verified Riot ID.
 * Flat fills only (no borders, no shadows), text never below 12px.
 */
import React from 'react';
import brandMarkSrc from '../../assets/brand-mark.svg?inline';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { TIER_LABEL_EN, TIER_LABEL_VI } from '../../lib/players/rank-score';
import { RankCrest } from '../Navbar';
import { RANK_ACCENT } from '../rank-filter-select';

const ShieldCheck: React.FC<{ className?: string }> = ({ className = '' }) => (
  <svg viewBox="0 0 16 16" aria-hidden="true" className={className} fill="currentColor">
    <path d="M8 1.2 2.6 3.1v4.2c0 3.3 2.3 6.2 5.4 7.1 3.1-.9 5.4-3.8 5.4-7.1V3.1L8 1.2Zm-.9 9.4L4.6 8.1l1-1 1.5 1.5 3.3-3.3 1 1-4.3 4.3Z" />
  </svg>
);

export const AdminBadge: React.FC = () => (
  <span className="inline-flex items-center gap-1 h-5 pl-1 pr-1.5 rounded-[5px] bg-[#E9C86F] text-[12px] font-bold leading-none text-[#191409]">
    <ShieldCheck className="w-3.5 h-3.5" />
    Admin
  </span>
);

export const AdminAvatar: React.FC<{ size?: number }> = ({ size = 20 }) => (
  <img src={brandMarkSrc} alt="" aria-hidden="true" width={size} height={size} draggable={false} className="shrink-0 select-none" />
);

/** Small check before a verified Riot ID */
export const VerifiedMark: React.FC<{ className?: string }> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg viewBox="0 0 16 16" aria-hidden="true" className={`${className} text-[#6EE7B7] shrink-0`} fill="currentColor">
    <path d="M8 1a7 7 0 1 0 0 14A7 7 0 0 0 8 1Zm-1 10.1L3.9 8l1.1-1.1 2 2 4-4L12.1 6 7 11.1Z" />
  </svg>
);

export const RankPill: React.FC<{ tier: string; division?: string; lp?: number }> = ({ tier, division, lp }) => {
  const { lang } = useLanguage();
  const accent = RANK_ACCENT[tier] ?? '#C9CDD4';
  const label = `${(lang === 'vi' ? TIER_LABEL_VI : TIER_LABEL_EN)[tier] ?? tier}${division ? ` ${division}` : ''}`;
  return (
    <span
      className="inline-flex items-center gap-1 h-5 pl-0.5 pr-1.5 rounded-[5px] text-[12px] font-semibold leading-none whitespace-nowrap"
      style={{ backgroundColor: `${accent}26`, color: accent }}
    >
      <RankCrest tier={tier} className="w-4 h-4" />
      {label}
      {lp !== undefined && <span className="font-mono-num font-medium opacity-75">{lp} LP</span>}
    </span>
  );
};
