import { memo, useId, type CSSProperties } from 'react';
import { AcademyBlueLootOrb } from './AcademyBlueLootOrb';
import { lootPalette, type AcademyLootAppearance } from './academy-loot-appearance';
import { AcademyLootVessel } from './AcademyLootVessels';
import './academy-loot-art.css';

const ORB_MARKS = {
  'orb-silver': 'M38 24a9 9 0 1 0 0 17 7 7 0 1 1 0-17Z M40 29v7m-3.5-3.5h7',
  'orb-blue': 'M34 23c3 6 9 11 9 16a9 7 0 0 1-18 0c0-5 6-10 9-16Z M29 39c0 3 3 3 5 3',
  'orb-gold': 'M34 25v-3m0 22v-3m8-9h4m-24 0h4m14-6 3-3m-18 18 3-3m12 0 3 3M25 23l3 3 M40 33a6 6 0 1 1-12 0 6 6 0 1 1 12 0Z',
  'orb-prismatic': 'M34 23c0 8 2 10 11 11-9 1-11 3-11 11-1-8-3-10-11-11 8-1 10-3 11-11Z M43 23v6m-3-3h6',
} as const;
const isOrb = (value: AcademyLootAppearance): value is keyof typeof ORB_MARKS => value in ORB_MARKS;

const ANVIL_MARKS = {
  'anvil-component': 'M34 30v12m-6-6h12',
  'anvil-completed': 'M27 38h14m-14-5h14',
  'anvil-artifact': 'm34 29 6 6-6 7-6-7z',
} as const;
const isAnvil = (value: AcademyLootAppearance): value is keyof typeof ANVIL_MARKS => value in ANVIL_MARKS;

/** Original Academy vectors. Ground art has material and a moving lid; item marks are flat and high contrast. */
export const AcademyLootArt = memo(function AcademyLootArt({ appearance, form = 'ground' }: {
  appearance: AcademyLootAppearance;
  form?: 'ground' | 'inventory';
}) {
  const id = useId();
  const { shape, light, glow, shade } = lootPalette(appearance);
  const color = { '--loot-light': light, '--loot-glow': glow, '--loot-shade': shade } as CSSProperties;
  const orbMark = isOrb(appearance) ? ORB_MARKS[appearance] : '';
  const anvilMark = isAnvil(appearance) ? ANVIL_MARKS[appearance] : '';
  const ornate = appearance === 'chest-radiant';
  if (form === 'inventory') return <svg className="ra-loot-inventory-art" data-loot-art={appearance} style={color}
    viewBox="0 0 68 68" aria-hidden="true" focusable="false">
    <path d="M12 4h44l8 8v44l-8 8H12l-8-8V12z" fill="#182125" stroke={shade} strokeWidth="2" />
    <g fill="none" stroke={light} strokeWidth="2.8" strokeLinejoin="round">
      {shape === 'orb' && <><circle cx="34" cy="34" r="17" stroke={glow} /><path d={orbMark} /></>}
      {shape === 'anvil' && <><path d="M14 27h42l-6 7-9 2v6l5 5H22l5-5v-6l-8-2z" stroke={glow} /><path d={anvilMark} /></>}
      {shape === 'chest' && <><path d="M16 31l5-8h26l5 8v17H16zm0 1h36" stroke={glow} /><path d={ornate ? 'm34 27 5 9-5 7-5-7z' : 'M30 31h8v9h-8z'} /></>}
    </g>
  </svg>;

  if (appearance === 'orb-blue') return <AcademyBlueLootOrb style={color} />;

  return <svg className="ra3-drop-art ra-loot-ground-art" data-loot-art={appearance} style={color}
    viewBox="0 0 68 68" aria-hidden="true" focusable="false">
    <defs>
      <radialGradient id={`${id}-core`} cx=".33" cy=".26" r=".72">
        <stop stopColor="#faffff" /><stop offset=".2" stopColor={light} /><stop offset=".56" stopColor={glow} />
        <stop offset=".87" stopColor={shade} /><stop offset="1" stopColor="#121e2b" />
      </radialGradient>
      <radialGradient id={`${id}-rim`} cx=".46" cy=".37" r=".64">
        <stop offset=".63" stopColor={glow} stopOpacity="0" /><stop offset=".94" stopColor={glow} stopOpacity=".7" />
        <stop offset="1" stopColor={light} />
      </radialGradient>
      <linearGradient id={`${id}-spectrum`} x1="0" x2="1" y1="1" y2="0">
        <stop stopColor="#5bf6da" /><stop offset=".33" stopColor="#7198ff" /><stop offset=".61" stopColor="#e7a0ff" />
        <stop offset=".82" stopColor="#ffa8c6" /><stop offset="1" stopColor="#fff6be" />
      </linearGradient>
      <linearGradient id={`${id}-metal`} x1="0" x2=".83" y1="0" y2="1">
        <stop stopColor={light} /><stop offset=".34" stopColor={glow} /><stop offset="1" stopColor={shade} />
      </linearGradient>
    </defs>
    {shape === 'orb' ? <g className="ra-loot-orb-body">
      <circle cx="34" cy="34" r="20" fill={`url(#${id}-core)`} stroke={glow} strokeWidth="1.25" />
      {appearance === 'orb-prismatic' && <circle cx="34" cy="34" r="19.4" fill={`url(#${id}-spectrum)`} opacity=".75" />}
      <circle cx="34" cy="34" r="19.4" fill={`url(#${id}-rim)`} />
      <path d="M17.5 41a19 19 0 0 0 32 4" fill="none" stroke={shade} strokeWidth="1.7" opacity=".65" strokeLinecap="round" />
      <path d="M23 21c3-3 8-5 12-5M18.5 30c.7-2.3 1.6-4.2 2.8-5.6M45 49.1c3-2.4 5.4-5.6 6.6-9" fill="none" stroke={light}
        strokeWidth="2.05" strokeLinecap="round" opacity=".78" />
      <ellipse cx="25.5" cy="23.3" rx="4.1" ry="2.0" transform="rotate(-36 25.5 23.3)" fill="#fff" opacity=".82" />
      <path d={orbMark} fill="none" stroke={shade} strokeWidth="4" opacity=".53" strokeLinejoin="round" strokeLinecap="round" />
      <path d={orbMark} fill="none" stroke={light} strokeWidth="1.75" strokeLinejoin="round" strokeLinecap="round" />
    </g> : <AcademyLootVessel appearance={appearance} metalId={`${id}-metal`} />}
  </svg>;
});

export const AcademyGroundLoot = memo(function AcademyGroundLoot({ appearance }: { appearance: AcademyLootAppearance }) {
  return <>
    <span className="ra3-drop-spark" aria-hidden="true" />
    <span className="ra-loot-motes" aria-hidden="true" />
    <span className="ra-loot-flare" aria-hidden="true" />
    <span className="ra-loot-burst" aria-hidden="true" />
    <AcademyLootArt appearance={appearance} />
  </>;
});
