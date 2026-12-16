/**
 * "Mạnh lên khi có X" blocks (data in comp-item-signals.ts):
 *   - CompItemBoostsSection: a comp's items that lift it a tier or two (comp drawer, Trang bị tab);
 *   - CompsLiftedByItem: comps an item lifts (item detail page);
 *   - CompBoostIcons: compact icons + "+1" for the hover peek card.
 * Flat fills, no borders; tiers shown as from → to, placements as gameplay numbers (no board counts).
 */
import React, { useMemo } from 'react';
import { itemById } from '../../data/gameData';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import type { MetaComp } from '../../types/tft';
import { EntityLink } from '../common/EntityLink';
import { ItemIcon } from '../common/ItemIcon';
import { MetallicTierBadge } from '../primitives/MetallicTierBadge';
import { compItemBoosts, tierAfter, type CompItemBoost } from './comp-item-signals';
import { DrawerSectionTitle } from './comp-list-ui';

const TierStep: React.FC<{ comp: MetaComp; boost: CompItemBoost }> = ({ comp, boost }) => (
  <span className="inline-flex items-center gap-1 shrink-0">
    <MetallicTierBadge tier={comp.tier} size="sm" />
    <span className="text-[12px] text-[#8B919C]">→</span>
    <MetallicTierBadge tier={tierAfter(comp.tier, boost.steps)} size="sm" />
  </span>
);

export const CompItemBoostsSection: React.FC<{ comp: MetaComp; className?: string }> = ({ comp, className = '' }) => {
  const { locName } = useLanguage();
  const boosts = useMemo(() => compItemBoosts(comp), [comp]);
  if (boosts.length === 0) return null;
  return (
    <section className={`space-y-3 ${className}`}>
      <DrawerSectionTitle note={tx('from ranked boards', 'theo trận rank')}>{tx('Stronger with', 'Mạnh lên khi có')}</DrawerSectionTitle>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-1">
        {boosts.map((b) => {
          const item = itemById.get(b.itemId);
          if (!item) return null;
          return (
            <div key={b.itemId} className="flex items-center gap-2.5 rounded-[8px] bg-[#1F222B] px-3 py-2">
              <ItemIcon itemId={item.apiName} size="sm" />
              <div className="min-w-0 flex-1">
                <div className="text-[13px] font-medium text-[#E4E7EC] truncate">{locName(item)}</div>
                <div className="text-[12px] text-[#8B919C]">
                  {tx('Avg {avg} with it', 'Hạng TB {avg} khi có', { avg: b.avgPlace.toFixed(2) })}
                </div>
              </div>
              <TierStep comp={comp} boost={b} />
            </div>
          );
        })}
      </div>
    </section>
  );
};

/** Item page: comps this item lifts by a tier or more, biggest lift first. */
export const CompsLiftedByItem: React.FC<{ itemId: string; comps: readonly MetaComp[]; className?: string; title: React.ReactNode }> = ({
  itemId,
  comps,
  className = '',
  title,
}) => {
  const { locName } = useLanguage();
  const rows = useMemo(
    () =>
      comps
        .flatMap((comp) => {
          const b = compItemBoosts(comp, 20).find((x) => x.itemId === itemId);
          return b ? [{ comp, boost: b }] : [];
        })
        .sort((a, b) => b.boost.gain - a.boost.gain)
        .slice(0, 6),
    [comps, itemId]
  );
  if (rows.length === 0) return null;
  return (
    <div className={className}>
      {title}
      <div className="mt-2 grid grid-cols-1 md:grid-cols-2 gap-1">
        {rows.map(({ comp, boost }) => (
          <EntityLink
            key={comp.id}
            kind="comp"
            id={comp.id}
            className="group flex items-center gap-3 rounded-[8px] bg-[#181B22] px-3 py-2 hover:bg-[#1D2028] transition-colors cursor-pointer"
          >
            <div className="min-w-0 flex-1">
              <div className="text-[13px] font-semibold text-[#F3F4F6] truncate group-hover:underline">{locName(comp)}</div>
              <div className="text-[12px] text-[#8B919C]">
                {tx('Avg {avg} with it, {base} without', 'TB {avg} khi có, {base} bình thường', {
                  avg: boost.avgPlace.toFixed(2),
                  base: comp.avgPlace.toFixed(2),
                })}
              </div>
            </div>
            <TierStep comp={comp} boost={boost} />
          </EntityLink>
        ))}
      </div>
    </div>
  );
};

/** Peek card: up to three lifting items with their tier step. */
export const CompBoostIcons: React.FC<{ comp: MetaComp }> = ({ comp }) => {
  const { locName } = useLanguage();
  const boosts = useMemo(() => compItemBoosts(comp, 3), [comp]);
  if (boosts.length === 0) return null;
  return (
    <div>
      <div className="mb-1.5 text-[12px] text-[#8B919C]">{tx('Stronger with', 'Mạnh lên khi có')}</div>
      <div className="flex flex-wrap gap-x-3 gap-y-1.5">
        {boosts.map((b) => {
          const item = itemById.get(b.itemId);
          if (!item?.icon) return null;
          return (
            <span key={b.itemId} className="inline-flex items-center gap-1.5" title={locName(item)}>
              <img src={item.icon} alt={locName(item)} width={24} height={24} className="w-6 h-6 rounded-[4px] object-cover bg-[#0F1218]" />
              <span className="text-[12px] font-semibold text-[#6EE7B7]">+{b.steps} {tx('tier', 'bậc')}</span>
            </span>
          );
        })}
      </div>
    </div>
  );
};
