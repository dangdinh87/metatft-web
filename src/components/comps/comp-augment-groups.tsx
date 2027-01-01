/**
 * "Lõi nên lấy": the "Lõi" tab of an open comp and the comp page (owner 01/01/2027: "nghiên cứu lõi"): the kinds of
 * augment the comp wants, the reason, up to three examples. Kinds, not a ranked list of names: a player is offered 3 of
 * 361. No numbers: no source has any (lib/comp-augment-groups.ts).
 */
import React, { useMemo } from 'react';
import { augmentById, champById, itemById, tftData } from '../../data/gameData';
import { compAugmentGroups, type CompAugmentGroup } from '../../lib/comp-augment-groups';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { useDisabledAugments } from '../../lib/use-disabled-augments';
import type { MetaComp } from '../../types/tft';
import { EntityLink } from '../common/EntityLink';
import { AugmentTooltipTrigger } from '../common/TftTooltip';
import { DrawerSectionTitle } from './comp-list-ui';

/** Silver, Gold, Prismatic: the colour the game gives them */
const LEVEL_TEXT: Record<number, string> = { 3: 'text-[#D7B8F5]', 2: 'text-[#F5D388]', 1: 'text-[#CBD5E1]' };

type LocName = (entity?: { name: string; nameEn?: string } | null) => string;

/** What the row is for, and why this comp wants it */
export function augmentGroupText(g: CompAugmentGroup, locName: LocName, locale: string): { title: string; why: string } {
  const list = new Intl.ListFormat(locale, { style: 'long', type: 'conjunction' });
  const units = list.format(g.units.map((id) => locName(champById.get(id))));
  const n = g.n ?? 0;
  const handed = (g.handed ?? [])
    .map((h) => tx('{item} for {unit}', '{item} cho {unit}', { item: locName(itemById.get(h.itemId)), unit: locName(champById.get(h.champId)) }))
    .join(', ');
  const component = locName(itemById.get(g.component ?? ''));
  const trait = locName(tftData.traits.find((t) => t.apiName === g.trait));
  switch (g.kind) {
    case 'component':
      return { title: tx('More {component}', 'Thêm {component}', { component }), why: tx("{n} of the comp's items are made from it", '{n} món trong đội ghép từ mảnh này', { n }) };
    case 'items':
      return { title: tx('Gives a finished item', 'Nhận trang bị'), why: handed };
    case 'artifacts':
      return { title: tx('Gives an artifact', 'Nhận tạo tác'), why: handed };
    case 'emblems':
      return { title: tx('Gives an emblem', 'Nhận Ấn'), why: handed };
    case 'stars':
      return { title: tx('Easier 3 stars', 'Dễ lên 3 sao'), why: tx('3 stars needed: {units}', 'Cần 3 sao {units}', { units }) };
    case 'level':
      return { title: tx('Economy', 'Kinh tế'), why: tx('Level {n} to find {units}', 'Lên cấp {n} để tìm {units}', { n, units }) };
    case 'fiveCosts':
    case 'fourCosts':
    case 'threeCosts': {
      const cost = g.kind === 'fiveCosts' ? 5 : g.kind === 'fourCosts' ? 4 : 3;
      return { title: tx('More {cost}-costs', 'Thêm tướng {cost} vàng', { cost }), why: n > g.units.length ? tx('{n} on the board', 'Đội có {n} tướng {cost} vàng', { n, cost }) : tx('On the board: {units}', 'Đội có {units}', { units }) };
    }
    case 'front':
      return { title: tx('Tougher front line', 'Hàng trước trụ lâu'), why: tx('Up front: {units}', 'Đứng trước: {units}', { units }) };
    case 'back':
      return { title: tx('Stronger back line', 'Hàng sau đánh đau'), why: tx('In the back: {units}', 'Đứng sau: {units}', { units }) };
    case 'attack':
      return { title: tx('More attack damage', 'Tăng Sức Mạnh Công Kích'), why: tx('Used by {units}', 'Hợp với {units}', { units }) };
    case 'magic':
      return { title: tx('More ability power', 'Tăng Sức Mạnh Phép Thuật'), why: tx('Used by {units}', 'Hợp với {units}', { units }) };
    case 'trait':
      return { title: tx('{trait} augments', 'Lõi {trait}', { trait }), why: tx('{n} {trait} champions on the board', 'Đội có {n} tướng {trait}', { n, trait }) };
  }
}

const AugmentWord: React.FC<{ id: string; name: string }> = ({ id, name }) => {
  const aug = augmentById.get(id)!;
  return (
    <AugmentTooltipTrigger augmentId={id} className="inline-flex min-w-0 max-w-full">
      <EntityLink kind="augment" id={id} className="inline-flex min-w-0 cursor-pointer items-center gap-1.5 hover:brightness-125">
        <img data-tooltip-hotspot src={aug.icon} alt="" width={24} height={24} loading="lazy" className="size-6 shrink-0 rounded-[5px] bg-[#181B22] object-cover" />
        <span className={`truncate text-[12px] font-semibold ${LEVEL_TEXT[aug.tierLevel] ?? LEVEL_TEXT[1]}`}>{name}</span>
      </EntityLink>
    </AugmentTooltipTrigger>
  );
};

export const CompAugmentGroups: React.FC<{ comp: MetaComp; kinds?: 3 | 4; titled?: boolean; className?: string }> = ({
  comp,
  kinds = 3,
  // false: under a heading that says it already (the comp page)
  titled = true,
  className = '',
}) => {
  const { locale, locName } = useLanguage();
  // Augments Riot switched off this patch are not advice: the next one takes their place
  const { ids: off } = useDisabledAugments();
  const groups = useMemo(() => compAugmentGroups(comp, { kinds, off }), [comp, kinds, off]);
  if (groups.length === 0) return null;
  return (
    <section className={`space-y-2.5 ${className}`}>
      {titled && <DrawerSectionTitle>{tx('Augments to take', 'Lõi nên lấy')}</DrawerSectionTitle>}
      <ul className="grid grid-cols-1 gap-x-8 gap-y-3 md:grid-cols-2">
        {groups.map((g) => {
          const { title, why } = augmentGroupText(g, locName, locale);
          return (
            <li key={`${g.kind}-${g.trait ?? ''}`}>
              <p className="text-[12px] leading-snug text-[#8B919C]">
                <span className="text-[13px] font-semibold text-[#F3F4F6]">{title}</span> · {why}
              </p>
              <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1.5">
                {g.augmentIds.map((id) => (
                  <AugmentWord key={id} id={id} name={locName(augmentById.get(id)!)} />
                ))}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
};
