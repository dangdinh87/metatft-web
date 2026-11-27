import React from 'react';
import { itemById } from '../../data/gameData';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { ItemTooltipTrigger, useResilientImg } from './TftTooltip';

export interface ItemIconProps {
  itemId: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  showTooltip?: boolean;
  onClick?: () => void;
  className?: string;
}

const SIZE_CLS: Record<'xs' | 'sm' | 'md' | 'lg', string> = {
  xs: 'w-5 h-5',
  sm: 'w-7 h-7',
  md: 'w-8 h-8',
  lg: 'w-11 h-11',
};

export const ItemIcon: React.FC<ItemIconProps> = ({
  itemId,
  size = 'md',
  showTooltip = true,
  onClick,
  className = '',
}) => {
  const { locName } = useLanguage();
  const item = itemById.get(itemId);
  const { resolvedSrc, err, retrying, retryCount, handleError } = useResilientImg(item?.icon);
  if (!item) return null;

  const displayName = locName(item);

  return (
    <ItemTooltipTrigger itemId={itemId} disabled={!showTooltip}>
      <div
        onClick={onClick}
        className={`relative inline-block rounded-[3px] overflow-hidden border border-white/[0.14] bg-[#181B22] shrink-0 select-none ${
          SIZE_CLS[size]
        } ${onClick ? 'cursor-pointer hover:border-[#D4A853] transition-colors' : ''} ${className}`}
      >
        {!err && !retrying && resolvedSrc ? (
          <img
            key={retryCount}
            src={resolvedSrc}
            alt={displayName}
            loading="lazy"
            decoding="async"
            onError={handleError}
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-[10px] font-bold text-[#94A3B8]">
            {displayName.slice(0, 2)}
          </div>
        )}
      </div>
    </ItemTooltipTrigger>
  );
};
