import React, { useId, useState } from 'react';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import type { ActiveTrait } from '../../types/tft';
import { TraitTooltipTrigger } from './TftTooltip';
import { traitTierFill } from '../primitives/TraitTierChip';

export interface TraitBadgeProps {
  activeTrait: ActiveTrait;
  compact?: boolean;
  /** Blitz-style: hex crest + count only, no pill/border (comp card headers). */
  mini?: boolean;
  onClick?: () => void;
  className?: string;
}

interface HexTraitStyle {
  hexFill: string;
  hexStroke: string;
  pillBg: string;
  pillBorder: string;
  text: string;
  isPrismatic?: boolean;
}

function resolveHexTraitStyle(style: number): HexTraitStyle {
  switch (style) {
    case 6: // Prismatic iridescent cyan -> violet sheen
      return {
        hexFill: '#111827',
        hexStroke: '#38BDF8',
        pillBg: 'linear-gradient(135deg, rgba(56,189,248,0.16) 0%, rgba(192,132,252,0.18) 100%)',
        pillBorder: '#38BDF8',
        text: '#F0F9FF',
        isPrismatic: true,
      };
    case 5: // Gold #EAB308
      return {
        hexFill: '#241B0B',
        hexStroke: '#EAB308',
        pillBg: '#19140B',
        pillBorder: 'rgba(234,179,8,0.55)',
        text: '#FEF08A',
      };
    case 4: // Unique #EA580C
      return {
        hexFill: '#27130A',
        hexStroke: '#EA580C',
        pillBg: '#1C100B',
        pillBorder: 'rgba(234,88,12,0.55)',
        text: '#FED7AA',
      };
    case 3: // Silver #94A3B8
      return {
        hexFill: '#18202C',
        hexStroke: '#94A3B8',
        pillBg: '#121721',
        pillBorder: 'rgba(148,163,184,0.5)',
        text: '#E2E8F0',
      };
    case 1: // Bronze #A05A2C
      return {
        hexFill: '#22150D',
        hexStroke: '#A05A2C',
        pillBg: '#17100B',
        pillBorder: 'rgba(160,90,44,0.6)',
        text: '#FDE68A',
      };
    default: // Inactive
      return {
        hexFill: '#14161C',
        hexStroke: '#353A46',
        pillBg: '#14161C',
        pillBorder: '#262A34',
        text: '#64748B',
      };
  }
}

const HexEmblemCrest: React.FC<{
  icon?: string;
  alt: string;
  palette: HexTraitStyle;
  size: 'sm' | 'md' | 'lg';
  /** In-game look: hex filled with the tier color (bronze/silver/gold/prismatic), dark icon on top. */
  solidStyle?: number;
}> = ({ icon, alt, palette, size, solidStyle }) => {
  const [imgErr, setImgErr] = useState(false);
  const gradId = useId();
  const dims = size === 'sm' ? 'w-4 h-[18px]' : size === 'lg' ? 'w-[22px] h-[24px]' : 'w-6 h-[26px]';
  const iconDims = size === 'sm' ? 'w-2.5 h-2.5' : size === 'lg' ? 'w-[13px] h-[13px]' : 'w-3.5 h-3.5';

  if (solidStyle !== undefined) {
    const inactive = solidStyle === 0;
    const prismatic = solidStyle === 6;
    const fill = inactive ? '#3A3F4B' : prismatic ? `url(#${gradId})` : traitTierFill(solidStyle);
    return (
      <span className={`relative inline-flex items-center justify-center shrink-0 ${dims}`}>
        <svg viewBox="0 0 24 26" aria-hidden="true" className="absolute inset-0 w-full h-full">
          {prismatic && (
            <defs>
              <linearGradient id={gradId} x1="2" y1="2" x2="22" y2="24" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#FF9AD5" />
                <stop offset="40%" stopColor="#C9A7FF" />
                <stop offset="75%" stopColor="#8EC5FF" />
                <stop offset="100%" stopColor="#7EE8D8" />
              </linearGradient>
            </defs>
          )}
          <polygon points="12,0.5 23.5,6.75 23.5,19.25 12,25.5 0.5,19.25 0.5,6.75" fill={fill} />
        </svg>
        {!imgErr && icon ? (
          <img
            src={icon}
            alt={alt}
            onError={() => setImgErr(true)}
            className={`relative z-10 ${iconDims} object-contain pointer-events-none ${
              inactive ? 'opacity-70 brightness-150' : 'brightness-0 opacity-80'
            }`}
          />
        ) : (
          <span className="relative z-10 text-[10px] font-bold leading-none text-[#15171C]">
            {alt.charAt(0).toUpperCase()}
          </span>
        )}
      </span>
    );
  }

  return (
    <span className={`relative inline-flex items-center justify-center shrink-0 ${dims}`}>
      <svg
        viewBox="0 0 24 26"
        fill="none"
        aria-hidden="true"
        className="absolute inset-0 w-full h-full"
      >
        {palette.isPrismatic && (
          <defs>
            <linearGradient id={gradId} x1="2" y1="2" x2="22" y2="24" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#38BDF8" />
              <stop offset="52%" stopColor="#E0F2FE" />
              <stop offset="100%" stopColor="#C084FC" />
            </linearGradient>
          </defs>
        )}
        <polygon
          points="12,1 22.5,6.8 22.5,19.2 12,25 1.5,19.2 1.5,6.8"
          fill={palette.hexFill}
          stroke={palette.isPrismatic ? `url(#${gradId})` : palette.hexStroke}
          strokeWidth="1.7"
          strokeLinejoin="miter"
        />
      </svg>
      {!imgErr && icon ? (
        <img
          src={icon}
          alt={alt}
          onError={() => setImgErr(true)}
          className={`relative z-10 ${iconDims} object-contain brightness-125 pointer-events-none`}
        />
      ) : (
        <span className="relative z-10 text-[9px] font-bold leading-none">
          {alt.charAt(0).toUpperCase()}
        </span>
      )}
    </span>
  );
};

export const TraitBadge: React.FC<TraitBadgeProps> = ({
  activeTrait,
  compact = false,
  mini = false,
  onClick,
  className = '',
}) => {
  const { locName } = useLanguage();
  const { trait, count, style, nextBreakpoint } = activeTrait;
  const displayName = locName(trait);
  const palette = resolveHexTraitStyle(style);

  if (mini) {
    return (
      <TraitTooltipTrigger traitNameOrId={trait.apiName || trait.name} activeCount={count}>
        <span
          aria-label={`${count} ${displayName}`}
          className={`inline-flex items-center gap-1 select-none text-[13px] font-mono-num font-semibold text-[#E5E7EB] cursor-help ${className}`}
        >
          <HexEmblemCrest icon={trait.icon} alt={displayName} palette={palette} size="lg" solidStyle={style} />
          {count}
        </span>
      </TraitTooltipTrigger>
    );
  }

  if (compact) {
    return (
      <TraitTooltipTrigger traitNameOrId={trait.apiName || trait.name} activeCount={count}>
        <div
          onClick={onClick}
          className={`inline-flex items-center gap-1 text-[11px] font-semibold text-[#D1D5DB] select-none ${
            onClick ? 'cursor-pointer hover:text-white' : ''
          } ${className}`}
        >
          <HexEmblemCrest icon={trait.icon} alt={displayName} palette={palette} size="sm" solidStyle={style} />
          <span className="font-mono-num font-bold">{count}</span>
          <span className="truncate max-w-[86px]">{displayName}</span>
        </div>
      </TraitTooltipTrigger>
    );
  }

  return (
    <TraitTooltipTrigger traitNameOrId={trait.apiName || trait.name} activeCount={count}>
      {/* Plain row: the crest carries the tier color, the text stays neutral. */}
      <div
        onClick={onClick}
        className={`flex items-center justify-between gap-2 px-1.5 py-1 rounded-[6px] hover:bg-white/[0.04] transition-colors select-none ${
          style === 0 ? 'opacity-55' : ''
        } ${onClick ? 'cursor-pointer' : ''} ${className}`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <HexEmblemCrest icon={trait.icon} alt={displayName} palette={palette} size="md" solidStyle={style} />
          <div className="min-w-0">
            <div className="text-[12px] font-semibold text-[#E5E7EB] truncate leading-tight">{displayName}</div>
            {trait.effects.length > 1 && (
            <div className="text-[10px] font-mono-num leading-tight mt-0.5">
              {trait.effects.map((e, i) => (
                <React.Fragment key={e.minUnits}>
                  {i > 0 && <span className="text-[#4B5160]"> · </span>}
                  <span className={count >= e.minUnits && !e.questOnly ? 'text-[#E5E7EB]' : 'text-[#848B98]'}>{e.minUnits}</span>
                </React.Fragment>
              ))}
            </div>
            )}
          </div>
        </div>
        <div className="flex items-center gap-0.5 shrink-0 font-mono-num">
          <span className="text-[12px] font-bold text-[#F3F4F6]">{count}</span>
          {nextBreakpoint !== null && (
            <span className="text-[10px] text-[#848B98]">/{nextBreakpoint}</span>
          )}
        </div>
      </div>
    </TraitTooltipTrigger>
  );
};
