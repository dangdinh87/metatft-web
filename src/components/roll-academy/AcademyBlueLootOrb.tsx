import { useId, type CSSProperties } from 'react';

/** Original ground art. Transparent layers let the arena show through the blue shell. */
export function AcademyBlueLootOrb({ style }: { style: CSSProperties }) {
  const id = useId();
  const glass = `${id}-glass`;
  const rim = `${id}-rim`;
  const current = `${id}-current`;
  const mark = `${id}-mark`;
  const shell = 'M34 5C49 5 61 16 61 31c0 15-12 27-27 27S7 46 7 31C7 16 19 5 34 5Z';
  const question = 'M24 22c.6-5 5.4-8.3 10.4-8.3 5.8 0 10.2 3.9 10.2 8.8 0 4.5-2.9 6.5-6.2 8.8-2.7 1.9-4.4 3.8-4.4 7';

  return <svg className="ra3-drop-art ra-loot-ground-art ra-loot-blue-art" data-loot-art="orb-blue" style={style}
    viewBox="0 0 68 68" aria-hidden="true" focusable="false">
    <defs>
      <radialGradient id={glass} cx=".44" cy=".38" r=".64" fx=".32" fy=".22">
        <stop stopColor="#9bd5ff" stopOpacity=".16" />
        <stop offset=".42" stopColor="#26329e" stopOpacity=".39" />
        <stop offset=".74" stopColor="#153370" stopOpacity=".56" />
        <stop offset=".92" stopColor="#1384d5" stopOpacity=".7" />
        <stop offset="1" stopColor="#48dcff" stopOpacity=".86" />
      </radialGradient>
      <linearGradient id={rim} x1=".19" y1="0" x2=".82" y2="1">
        <stop stopColor="#bdfffc" /><stop offset=".34" stopColor="#30dfff" />
        <stop offset=".61" stopColor="#2f83e9" /><stop offset=".89" stopColor="#65ffe9" />
        <stop offset="1" stopColor="#8bcaff" />
      </linearGradient>
      <linearGradient id={current} x1="0" y1=".2" x2="1" y2=".83">
        <stop stopColor="#3ba8fe" stopOpacity=".1" /><stop offset=".32" stopColor="#73ffef" />
        <stop offset=".6" stopColor="#3ccfff" stopOpacity=".48" /><stop offset="1" stopColor="#7b8cff" stopOpacity=".03" />
      </linearGradient>
      <linearGradient id={mark} x2=".36" y2="1">
        <stop stopColor="#c7fffa" /><stop offset=".48" stopColor="#5ef5f5" /><stop offset="1" stopColor="#24c7f4" />
      </linearGradient>
    </defs>
    <g className="ra-loot-orb-body">
      <path d={shell} fill={`url(#${glass})`} stroke={`url(#${rim})`} strokeWidth="1.8" data-blue-orb-shell="" />
      <g className="ra-loot-blue-current" fill={`url(#${current})`} aria-hidden="true">
        <path d="M8 34C12 22 24 12 38 11c8-.6 14 1.4 18 5-9-4-19-1.5-28 3.3C19 24 14 30 13 38c-.7 3.1.9 6.7 3.5 8.7C11 44 7 39 8 34Z" />
        <path d="M11 32c4 10 16 13 27 12 10-.8 17.5-5 22-11-4 9-11 15-22 18-13 3-25-3-27-12-.6-2.2-.6-4.5 0-7Z" />
        <path d="M43 14c8 3 13 9 14 15 1 4-1 8-3.8 10 1.8-8.1-5-16.2-10.2-25Z" opacity=".52" />
      </g>
      <path d="M10.4 23.6A25 25 0 0 1 25.1 7.1m15.7 49.2A25 25 0 0 0 56 44.9"
        fill="none" stroke="#b7fff9" strokeWidth="1.45" strokeLinecap="round" opacity=".85" />
      <g fill="none" strokeLinecap="round" data-blue-orb-mark="">
        <path d={question} stroke="#073368" strokeOpacity=".7" strokeWidth="6.7" />
        <path d={question} stroke={`url(#${mark})`} strokeWidth="4.2" />
        <circle cx="33.9" cy="45.3" r="2.65" fill="#82faf7" stroke="#113379" strokeWidth="1.2" />
      </g>
      <path d="M17 24l1-3m36 21 1-3M21 49l3 1" stroke="#a6efff" strokeLinecap="round" strokeWidth="1.25" opacity=".6" />
    </g>
  </svg>;
}
