/**
 * "Ưu tiên đi chợ": the comp's carousel components in order, one inline row of icons numbered 1..n with thin
 * chevrons between (MetaTFT's "Ưu Tiên Vòng Đi Chợ"). What each component builds into in this comp lives in
 * its hover / focus tooltip, not on the row. Order comes from `compCarouselPriority` (the items the comp's
 * holders really build), the one source every surface reads.
 */
import React, { useMemo } from 'react';
import { itemById, resolveCanonicalItemId } from '../../data/gameData';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import type { MetaComp, TftItem } from '../../types/tft';
import { ItemIcon } from '../common/ItemIcon';
import { ChevronIcon } from '../common/ui-icons';
import { HintTooltip } from '../primitives/HintTooltip';
import { compCarouselPriority } from './ItemBagOptimizer';
import { DrawerSectionTitle } from './comp-list-ui';

interface CarouselSlot {
  item: TftItem;
  /** Finished items of this comp built from the component (up to 3) */
  buildsInto: TftItem[];
}

export function buildCarouselSlots(comp: MetaComp): CarouselSlot[] {
  const slots: CarouselSlot[] = [];
  for (const raw of compCarouselPriority(comp)) {
    const normId = resolveCanonicalItemId(raw);
    const item = itemById.get(normId);
    if (!item) continue;
    const buildsInto: TftItem[] = [];
    for (const unit of comp.units) {
      for (const rawEquipped of unit.items) {
        const equipped = itemById.get(resolveCanonicalItemId(rawEquipped));
        if (equipped && equipped.composition.map(resolveCanonicalItemId).includes(normId) && !buildsInto.includes(equipped)) {
          buildsInto.push(equipped);
        }
      }
    }
    slots.push({ item, buildsInto: buildsInto.slice(0, 3) });
  }
  return slots;
}

/** Renders nothing when the comp has no carousel order (so the caller's section title never stands alone) */
export const CompCarouselPriority: React.FC<{ comp: MetaComp; title: React.ReactNode; className?: string }> = ({
  comp,
  title,
  className = '',
}) => {
  const { locName } = useLanguage();
  const slots = useMemo(() => buildCarouselSlots(comp), [comp]);
  if (slots.length === 0) return null;
  return (
    <section className={`space-y-2.5 ${className}`}>
    <DrawerSectionTitle>{title}</DrawerSectionTitle>
    <ol className="flex flex-wrap items-center gap-y-3 pt-1">
      {slots.map(({ item, buildsInto }, idx) => {
        const name = locName(item);
        return (
          <li key={`${item.apiName}-${idx}`} className="flex items-center">
            {idx > 0 && <ChevronIcon direction="right" className="w-3 h-3 mx-1 shrink-0 text-[#6B7280]" />}
            <HintTooltip
              label={name}
              description={
                buildsInto.length > 0
                  ? tx('Builds into: {items}', 'Ghép thành: {items}', { items: buildsInto.map((b) => locName(b)).join(', ') })
                  : undefined
              }
            >
              <span
                tabIndex={0}
                role="img"
                aria-label={`${idx + 1}. ${name}`}
                className="relative inline-flex rounded-[4px] outline-none focus-visible:ring-2 focus-visible:ring-[#D4A853]"
              >
                <ItemIcon itemId={item.apiName} size="md" showTooltip={false} />
                <span
                  aria-hidden="true"
                  className="absolute -top-1.5 -left-1.5 min-w-[16px] h-4 px-1 rounded-full bg-[#D4A853] text-[#111318] text-[10px] font-bold font-mono-num leading-none inline-flex items-center justify-center pointer-events-none"
                >
                  {idx + 1}
                </span>
              </span>
            </HintTooltip>
          </li>
        );
      })}
    </ol>
    </section>
  );
};
