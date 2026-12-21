/**
 * The Hero Augment a Hero Augment comp is played off (hero-comp-id.ts): icon, name and what it does, at the top of the
 * open comp's "Bắt đầu nhanh" and "Lõi & Bùa" tabs. The name icon alone (24px) did not tell players the comp needs
 * the augment offer (owner 21/12/2026: "cần làm sao nhận biết được").
 * Only for `live-hero-*` comps: their boards are the hero built as the carry, which only the augment does. Other comps
 * that merely show a hero holding items keep the name icon (compHeroAugment), not a "needs" line.
 */
import React, { useMemo } from 'react';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { compHeroAugment } from '../../lib/hero-augment';
import { isHeroCompId } from '../../lib/hero-comp-id';
import type { MetaComp } from '../../types/tft';
import { AugmentTooltipTrigger } from '../common/TftTooltip';

export function compNeededHeroAugment(comp: Pick<MetaComp, 'id' | 'units'>) {
  return isHeroCompId(comp.id) ? compHeroAugment(comp.units)?.augment ?? null : null;
}

export const CompHeroAugmentNeed: React.FC<{ comp: Pick<MetaComp, 'id' | 'units'>; className?: string }> = ({ comp, className = '' }) => {
  const { locName, locDesc } = useLanguage();
  const aug = useMemo(() => compNeededHeroAugment(comp), [comp]);
  if (!aug) return null;
  return (
    <div className={className}>
      <AugmentTooltipTrigger augmentId={aug.apiName} className="block">
        <div className="flex items-center gap-3 rounded-[8px] border border-[#F5D388]/30 bg-[#181B22] px-3 py-2.5">
          <img
            data-tooltip-hotspot
            src={aug.icon}
            alt={locName(aug)}
            className="cursor-help w-10 h-10 rounded-[6px] object-cover shrink-0"
          />
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-[#F5D388] shrink-0">
                {tx('Hero Augment', 'Lõi Anh Hùng')}
              </span>
              <span className="text-[13px] font-semibold text-white truncate">{locName(aug)}</span>
            </div>
            <div className="mt-0.5 text-[12px] leading-snug text-[#8B93A5] line-clamp-2">{locDesc(aug)}</div>
          </div>
        </div>
      </AugmentTooltipTrigger>
    </div>
  );
};
