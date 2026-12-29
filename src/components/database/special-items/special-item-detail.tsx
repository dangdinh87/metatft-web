/**
 * Everything about the picked item, next to the list on a wide screen and in a sheet below that: what it does, how it
 * places, who gains most from it. Same body in both.
 */
import React from 'react';
import { motion } from 'framer-motion';
import { champById, getPlaceTextColor } from '../../../data/gameData';
import { useLanguage } from '../../../lib/i18n/LanguageContext';
import { tx } from '../../../lib/i18n/tx';
import type { BaseHolder, SpecialItemStat } from '../../../lib/stats/special-item-tiers';
import type { TftItem } from '../../../types/tft';
import { EntityLink } from '../../common/EntityLink';
import { TftStatIcon } from '../../common/TftIcons';
import { cleanDescLines, PlaceBars } from '../../details/detail-ui';
import { CostPortrait } from '../../details/detail-game/game-primitives';
import { parseItemStatPills } from '../../details/item-page/item-stat-pills';
import { MetallicTierBadge } from '../../primitives/MetallicTierBadge';

const Figure: React.FC<{ label: string; value: string; color?: string }> = ({ label, value, color = '#F3F4F6' }) => (
  <div className="min-w-0">
    <dt className="whitespace-nowrap text-[12px] text-[#9CA3AF]">{label}</dt>
    <dd className="font-mono-num text-[17px] font-semibold leading-tight" style={{ color }}>{value}</dd>
  </div>
);

const HolderRow: React.FC<{ id: string; right: React.ReactNode }> = ({ id, right }) => {
  const { locName } = useLanguage();
  const champ = champById.get(id);
  if (!champ) return null;
  return (
    <li className="flex min-w-0 items-center gap-2.5">
      <CostPortrait champ={champ} size={34} />
      <EntityLink kind="unit" id={id} className="min-w-0 flex-1 truncate text-[13px] font-semibold text-[#F3F4F6] hover:text-white">
        {locName(champ)}
      </EntityLink>
      <span className="shrink-0 whitespace-nowrap text-[12px] text-[#9CA3AF]">{right}</span>
    </li>
  );
};

export const SpecialItemDetail: React.FC<{
  item: TftItem;
  stat: SpecialItemStat;
  /** Holders of the normal version, for a radiant without enough of its own */
  base?: readonly BaseHolder[];
  /** The sheet has the name in its title bar already */
  hideName?: boolean;
}> = ({ item, stat, base, hideName = false }) => {
  const { locName, locDesc, locale } = useLanguage();
  const pills = parseItemStatPills(item.effects);
  const lines = cleanDescLines(locDesc(item) || item.desc);
  const count = (n: number) => n.toLocaleString(locale === 'vi' ? 'vi-VN' : 'en-US');

  return (
    <div>
      <div className="flex items-center gap-3">
        <motion.img
          key={item.apiName}
          src={item.icon}
          alt=""
          width={72}
          height={72}
          initial={{ scale: 0.86 }}
          animate={{ scale: 1 }}
          transition={{ type: 'spring', stiffness: 520, damping: 26, mass: 0.7 }}
          className="block size-[72px] shrink-0 rounded-[12px]"
        />
        <div className="min-w-0 flex-1">
          {!hideName && <h2 className="font-tft-display text-[18px] leading-tight text-[#F3F4F6]">{locName(item)}</h2>}
          {pills.length > 0 && (
            <div className={`flex flex-wrap gap-x-3 gap-y-0.5 ${hideName ? '' : 'mt-1.5'}`}>
              {pills.map((p) => (
                <span key={p.key} className="inline-flex items-center gap-1 whitespace-nowrap text-[12px] text-[#9CA3AF]">
                  <TftStatIcon stat={p.stat} className="h-3.5 w-3.5" />
                  <b className="font-mono-num text-[13px] font-semibold text-[#F3F4F6]">{p.valueLabel}</b>
                </span>
              ))}
            </div>
          )}
        </div>
        {stat.tier && <MetallicTierBadge tier={stat.tier} size="xl" className="self-start" />}
      </div>

      <div className="mt-3 space-y-1 text-[13px] leading-snug text-[#C3C8D0]">
        {lines.map((line) => <p key={line}>{line}</p>)}
      </div>

      {stat.tier && stat.avgPlace !== null ? (
        <>
          <dl className="mt-4 flex justify-between gap-3">
            <Figure label={tx('Avg place', 'Hạng TB')} value={stat.avgPlace.toFixed(2)} color={getPlaceTextColor(stat.avgPlace)} />
            <Figure label="Top 4" value={`${Math.round(stat.top4Rate ?? 0)}%`} />
            <Figure label={tx('1st', 'Hạng 1')} value={`${Math.round(stat.winRate ?? 0)}%`} />
            <Figure label={tx('Games', 'Số trận')} value={count(stat.games)} />
          </dl>
          <div className="mt-3"><PlaceBars hist={stat.placeHist} /></div>
        </>
      ) : (
        <p className="mt-4 text-[13px] text-[#9CA3AF]">
          {tx('Not enough games yet', 'Chưa đủ trận')}: {tx('{n} games', '{n} trận', { n: count(stat.games) })}.
        </p>
      )}

      {(stat.holders.length > 0 || (base && base.length > 0)) && (
        <section className="mt-4">
          <h3 className="text-[14px] font-semibold text-[#F3F4F6]">{tx('Best holders', 'Tướng hợp cầm')}</h3>
          {stat.holders.length > 0 ? (
            <ul className="mt-2 space-y-1.5">
              {stat.holders.map((h) => (
                <HolderRow
                  key={h.id}
                  id={h.id}
                  right={
                    <>
                      <b className="mr-2 font-mono-num text-[14px] font-semibold" style={{ color: getPlaceTextColor(h.avgPlace) }}>{h.avgPlace.toFixed(2)}</b>
                      {tx('{n} games', '{n} trận', { n: count(h.games) })}
                    </>
                  }
                />
              ))}
            </ul>
          ) : (
            <>
              <p className="mt-0.5 text-[12px] leading-snug text-[#9CA3AF]">
                {tx('Going by the normal version: the radiant one has too few games per champion.', 'Tính theo bản thường, vì bản Ánh Sáng chưa đủ trận cho từng tướng.')}
              </p>
              <ul className="mt-2 space-y-1.5">
                {base?.map((h) => (
                  <HolderRow
                    key={h.id}
                    id={h.id}
                    right={<span className="text-[#34D399]">{tx('{n} places better', 'hơn {n} hạng', { n: Math.abs(h.delta).toFixed(2) })}</span>}
                  />
                ))}
              </ul>
            </>
          )}
        </section>
      )}

      <EntityLink
        kind="item"
        id={item.apiName}
        className="mt-4 flex h-9 items-center justify-center rounded-[8px] bg-white/[0.06] text-[13px] font-semibold text-[#E5E7EB] hover:bg-white/[0.1] hover:text-white"
      >
        {tx('Open its page', 'Mở trang của món này')}
      </EntityLink>
    </div>
  );
};
