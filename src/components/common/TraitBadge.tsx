import React, { useState } from 'react';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import type { ActiveTrait } from '../../types/tft';
import { TraitTooltipTrigger } from './TftTooltip';
import { TRAIT_HEX_RATIO, traitTierTexture } from '../primitives/game-textures';

export interface TraitBadgeProps {
  activeTrait: ActiveTrait;
  compact?: boolean;
  /** Blitz-style: hex crest + count only, no pill/border (comp card headers). */
  mini?: boolean;
  /** With `mini`: crest only, for one-unit traits whose count is always 1 */
  hideCount?: boolean;
  /**
   * Big game-style crest only (no count, no name): the tier texture already tells the breakpoint and the
   * tooltip gives the count. Comp rows (Định 08/12: "show như này to đẹp").
   */
  crest?: boolean;
  /** Full row without the line of breakpoints: count / next only, the full list in the title (team builder) */
  plain?: boolean;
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
  size: 'sm' | 'md' | 'lg' | 'xl';
  /** Breakpoint style to draw; falls back to the palette's own tier. */
  solidStyle?: number;
}> = ({ icon, alt, palette, size, solidStyle }) => {
  const [imgErr, setImgErr] = useState(false);
  // Same hexes as the game: Riot's trait tier textures, dark glyph on a reached tier, light glyph when inactive
  const style = solidStyle ?? (palette.isPrismatic ? 6 : undefined) ?? 0;
  const inactive = !style;
  const width = size === 'sm' ? 16 : size === 'lg' ? 22 : size === 'xl' ? 34 : 24;
  const glyph = size === 'sm' ? 10 : size === 'lg' ? 13 : size === 'xl' ? 20 : 14;
  return (
    <span
      className="relative inline-flex items-center justify-center shrink-0 bg-no-repeat bg-center"
      style={{ width, height: Math.round(width * TRAIT_HEX_RATIO), backgroundImage: `url(${traitTierTexture(style)})`, backgroundSize: '100% 100%' }}
    >
      {!imgErr && icon ? (
        <img
          src={icon}
          alt={alt}
          onError={() => setImgErr(true)}
          className={`relative z-10 object-contain pointer-events-none ${inactive ? 'brightness-0 invert opacity-80' : 'brightness-0 opacity-85'}`}
          style={{ width: glyph, height: glyph }}
        />
      ) : (
        <span className={`relative z-10 text-[10px] font-bold leading-none ${inactive ? 'text-[#E2E8F0]' : 'text-[#15171C]'}`}>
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
  hideCount = false,
  crest = false,
  plain = false,
  onClick,
  className = '',
}) => {
  const { locName } = useLanguage();
  const { trait, count, style, nextBreakpoint } = activeTrait;
  const displayName = locName(trait);
  const palette = resolveHexTraitStyle(style);

  if (crest) {
    return (
      <TraitTooltipTrigger traitNameOrId={trait.apiName || trait.name} activeCount={count}>
        <span aria-label={`${count} ${displayName}`} className={`inline-flex select-none cursor-help ${className}`}>
          <span data-tooltip-hotspot className="contents">
            <HexEmblemCrest icon={trait.icon} alt={displayName} palette={palette} size="xl" solidStyle={style} />
          </span>
        </span>
      </TraitTooltipTrigger>
    );
  }

  if (mini) {
    return (
      <TraitTooltipTrigger traitNameOrId={trait.apiName || trait.name} activeCount={count}>
        <span
          aria-label={`${count} ${displayName}`}
          className={`inline-flex items-center gap-1 select-none text-[13px] font-mono-num font-semibold text-[#E5E7EB] cursor-help ${className}`}
        >
          <span data-tooltip-hotspot className="contents">
            <HexEmblemCrest icon={trait.icon} alt={displayName} palette={palette} size="lg" solidStyle={style} />
          </span>
          {!hideCount && count}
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
          <span data-tooltip-hotspot className="contents">
            <HexEmblemCrest icon={trait.icon} alt={displayName} palette={palette} size="sm" solidStyle={style} />
          </span>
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
        title={plain && trait.effects.length > 1 ? trait.effects.map((e) => e.minUnits).join(' · ') : undefined}
        className={`flex items-center justify-between gap-2 px-1.5 py-1 rounded-[6px] hover:bg-white/[0.04] transition-colors select-none ${
          style === 0 ? 'opacity-55' : ''
        } ${onClick ? 'cursor-pointer' : ''} ${className}`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span data-tooltip-hotspot className="contents">
            <HexEmblemCrest icon={trait.icon} alt={displayName} palette={palette} size="md" solidStyle={style} />
          </span>
          <div className="min-w-0">
            <div className="text-[12px] font-semibold text-[#E5E7EB] truncate leading-tight">{displayName}</div>
            {!plain && trait.effects.length > 1 && (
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
