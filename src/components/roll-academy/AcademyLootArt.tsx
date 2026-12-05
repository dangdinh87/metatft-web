import { memo, useId, type CSSProperties } from 'react';
import { lootPalette, type AcademyLootAppearance } from './academy-loot-appearance';
import './academy-loot-art.css';

const ORB_MARKS = {
  'orb-silver': 'M34 25 43 34 34 43 25 34Z',
  'orb-blue': 'm25 38 9-13 9 13-9 5z M34 28v13',
  'orb-gold': 'M29 26h10l4 5-9 13-9-13z M26 32h16m-8-5v15',
  'orb-prismatic': 'm34 23 11 19H23z M34 23v13l11 6m-11-6-11 6',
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

  return <svg className="ra3-drop-art ra-loot-ground-art" data-loot-art={appearance} style={color}
    viewBox="0 0 68 68" aria-hidden="true" focusable="false">
    <defs>
      <radialGradient id={`${id}-core`} cx=".33" cy=".26" r=".72">
        <stop stopColor={light} /><stop offset=".34" stopColor={glow} /><stop offset="1" stopColor={shade} />
      </radialGradient>
      <linearGradient id={`${id}-metal`} x1="0" x2=".83" y1="0" y2="1">
        <stop stopColor={light} /><stop offset=".34" stopColor={glow} /><stop offset="1" stopColor={shade} />
      </linearGradient>
    </defs>
    {shape === 'orb' && <>
      <path d="M17 33c0-11 7-19 17-19 11 0 19 8 19 19 0 12-9 21-19 21S17 45 17 33Z" fill={`url(#${id}-core)`} stroke={glow} strokeWidth="2" />
      {appearance === 'orb-prismatic' && <g opacity=".82">
        <path d="m34 15 17 12-7 20-10 7-1-20Z" fill="#f097b1" /><path d="m18 28 16-13-1 19 1 20-16-15Z" fill="#65e7e1" />
        <path d="m33 34 18-7-7 20-10 7Z" fill="#ba89f3" /><path d="m18 28 16-13 17 12-18 7Z" fill="#fce6b7" opacity=".56" />
      </g>}
      <path d="M17 41c5 7 22 8 32 0 4-4 4-8 3-9M13 37c-1-5 7-10 13-11m23 0c4 1 8 3 7 7" fill="none" stroke={light} strokeWidth="1.3" opacity=".63" />
      <path d={orbMark} fill={shade} fillOpacity=".42" stroke={light} strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M23 26c2-5 7-7 10-7" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" opacity=".75" />
    </>}
    {shape === 'anvil' && <>
      <path d="M10 27h47l-2 8-9 5-4 2v8l8 5v4H18v-4l9-5v-7l-7-2-7-5z" fill={shade} stroke="#172226" strokeWidth="2" />
      <g className="ra-loot-lid">
        <path d="m10 27 8-8h28l11 8-8 7H19z" fill={`url(#${id}-metal)`} stroke={glow} strokeWidth="1.5" />
        <path d="m13 28 9 5h26l8-5-9 11H22l-7-4z" fill={shade} stroke={glow} strokeWidth="1.25" />
      </g>
      <path d="M19 54h29l-5 4H22z" fill={glow} opacity=".62" />
      <path d={anvilMark} fill="none" stroke={light} strokeWidth="2.2" strokeLinejoin="round" />
      {appearance === 'anvil-artifact' && <path d="M33 14l2-5 3 5-3 3z M47 15l2-4 3 4-3 2z" fill={light} />}
    </>}
    {shape === 'chest' && <>
      <path d="M11 33l37-8 10 9v19l-9 6H19l-8-7z" fill={shade} stroke="#192125" strokeWidth="2" />
      <path d="M12 34h36v23H20l-8-6z" fill={`url(#${id}-metal)`} stroke={glow} strokeWidth="1.25" />
      <path d="m48 34 9-1v19l-9 5z" fill={shade} stroke={glow} strokeWidth="1.2" />
      <g className="ra-loot-lid">
        <path d="m11 32 8-11h28l10 11-9 7H19z" fill={`url(#${id}-metal)`} stroke={light} strokeWidth="1.3" />
        <path d="M22 22 17 36m26-13 7 13" fill="none" stroke={shade} strokeWidth="2.5" opacity=".8" />
        <path d={ornate ? 'm33 24 7 11-7 8-7-8z' : 'M28 33h10v10H28z'} fill={shade} stroke={light} strokeWidth="1.7" />
      </g>
      <path d="M19 41v11m22-12v13" fill="none" stroke={shade} strokeWidth="1.7" opacity=".75" />
      {ornate && <path d="M33 10v8m-4-4h8M47 17l3-4 2 4-2 3z" fill={light} stroke={light} strokeWidth="1.3" />}
    </>}
  </svg>;
});

export const AcademyGroundLoot = memo(function AcademyGroundLoot({ appearance }: { appearance: AcademyLootAppearance }) {
  return <>
    <span className="ra3-drop-spark" aria-hidden="true" />
    <span className="ra-loot-burst" aria-hidden="true" />
    <AcademyLootArt appearance={appearance} />
  </>;
});
