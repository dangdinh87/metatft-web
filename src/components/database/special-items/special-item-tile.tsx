/**
 * One artifact or radiant in the tier list: big art, name, its average place, who holds it best. A plain click selects
 * it (detail column or sheet); the link itself is the item's page, so a new tab and search engines get there too.
 */
import React from 'react';
import { motion } from 'framer-motion';
import { COST7_PRISMATIC, champById, getCostColor, getPlaceTextColor } from '../../../data/gameData';
import { entityHref, isModifiedClick } from '../../../lib/seo/entity-link';
import type { TftItem } from '../../../types/tft';
import { ChampionImage } from '../../common/ChampionImage';

/** Champion square in its cost colour, no link of its own: it sits inside a tile or a button that is one */
export const ChampionFace: React.FC<{ id: string; className: string }> = ({ id, className }) => {
  const champ = champById.get(id);
  if (!champ) return null;
  const color = getCostColor(champ.cost).border;
  return (
    <span
      className={`block shrink-0 rounded-[4px] p-[1.5px] ${className}`}
      style={{ background: champ.cost === 7 ? COST7_PRISMATIC : color }}
    >
      <ChampionImage championId={id} kind="square" alt="" className="block h-full w-full rounded-[2.5px] object-cover" />
    </span>
  );
};

export interface SpecialItemTileProps {
  item: TftItem;
  name: string;
  /** Under the name: the average place, or what the row counts instead */
  value: React.ReactNode;
  valueColor?: string;
  /** Small line under the value (how many games it rests on) */
  note?: string;
  /** Champion ids; undefined: this row does not show holders */
  holders?: readonly string[];
  selected: boolean;
  /** Slides the white ring between tiles; one id per page */
  ringId: string;
  onSelect: (id: string) => void;
}

export const SpecialItemTile = React.memo<SpecialItemTileProps>(
  ({ item, name, value, valueColor = '#9CA3AF', note, holders, selected, ringId, onSelect }) => (
    <a
      href={entityHref('item', item.apiName)}
      aria-current={selected || undefined}
      onClick={(e) => {
        if (isModifiedClick(e)) return;
        e.preventDefault();
        onSelect(item.apiName);
      }}
      className="group flex min-w-0 cursor-pointer select-none flex-col items-center rounded-[10px] px-0.5 py-1.5 text-center sm:px-1"
    >
      <span className="relative block size-[54px] transition-transform duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] group-active:scale-[0.92] group-active:duration-75 motion-safe:group-hover:-translate-y-0.5 motion-safe:group-hover:scale-[1.06] sm:size-[64px]">
        <img
          src={item.icon}
          alt=""
          width={64}
          height={64}
          loading="lazy"
          decoding="async"
          draggable={false}
          className="block h-full w-full rounded-[10px] object-cover"
        />
        {selected && (
          <motion.span
            layoutId={ringId}
            aria-hidden="true"
            className="absolute -inset-[3px] rounded-[13px] outline outline-2 outline-white"
            transition={{ type: 'spring', stiffness: 520, damping: 40, mass: 0.6 }}
          />
        )}
      </span>
      {/* Two lines kept free for every name, so the numbers of a row stand on one line */}
      <span className="mt-1.5 line-clamp-2 w-full group-not-only:min-h-[2.4em] text-[12px] font-medium leading-[1.2] text-[#E5E7EB] group-hover:text-white sm:text-[13px]">
        {name}
      </span>
      <span className="mt-0.5 font-mono-num text-[14px] font-semibold leading-tight" style={{ color: valueColor }}>
        {value}
      </span>
      {note && <span className="text-[12px] leading-tight text-[#9CA3AF]">{note}</span>}
      {holders && (
        <span className="mt-1 flex h-[22px] items-center justify-center gap-[3px] sm:h-6">
          {holders.slice(0, 3).map((id) => (
            <ChampionFace key={id} id={id} className="size-[20px] sm:size-6" />
          ))}
        </span>
      )}
    </a>
  )
);
SpecialItemTile.displayName = 'SpecialItemTile';

/** The average place in the site's colours; "—" when nobody held it */
export const placeValue = (avgPlace: number | null): { value: string; valueColor: string } =>
  avgPlace === null ? { value: '—', valueColor: '#848B98' } : { value: avgPlace.toFixed(2), valueColor: getPlaceTextColor(avgPlace) };
