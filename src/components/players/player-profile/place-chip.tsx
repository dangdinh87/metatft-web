import React from 'react';

/** Placement colours (owner-approved preview 03/12): 1 gold, 2 silver, 3 bronze, 4 blue; 5–8 neutral. */
export const PLACE_BG: Record<number, string> = {
  1: '#E9C86F',
  2: '#C9D1DC',
  3: '#C98B5B',
  4: '#7FA7CF',
};

interface Props {
  place: number;
  /** 'sm' 28px (strips, lobby), 'lg' 42px (match rows) */
  size?: 'sm' | 'md' | 'lg';
  title?: string;
}

const SIZE: Record<NonNullable<Props['size']>, string> = {
  sm: 'min-w-[28px] h-7 text-[14px] rounded-[6px]',
  md: 'min-w-[34px] h-[34px] text-[18px] rounded-[8px]',
  lg: 'min-w-[42px] h-[42px] text-[22px] rounded-[9px]',
};

/** Solid placement chip: top 4 in its colour with dark text, bottom 4 grey. */
export const PlaceChip: React.FC<Props> = ({ place, size = 'sm', title }) => {
  const top4 = place >= 1 && place <= 4;
  return (
    <span
      title={title}
      className={`font-display-num inline-grid place-items-center leading-none ${SIZE[size]} ${
        top4 ? 'text-[#191409]' : 'bg-[#2B303B] text-[#9CA3AF]'
      }`}
      style={top4 ? { background: PLACE_BG[place] } : undefined}
    >
      {place}
    </span>
  );
};
