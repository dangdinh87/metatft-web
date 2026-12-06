import type { AcademyLootAppearance } from './academy-loot-appearance';

const light = 'var(--loot-light)';
const glow = 'var(--loot-glow)';
const shade = 'var(--loot-shade)';
const edge = '#101a20';

/** Ground silhouettes share a 68-unit view box and a base near y=57. */
export function AcademyLootVessel({ appearance, metalId }: { appearance: AcademyLootAppearance; metalId: string }) {
  const metal = `url(#${metalId})`;

  switch (appearance) {
    case 'anvil-component':
      return <g data-loot-vessel={appearance} strokeLinejoin="round">
        <path d="M17 32h34l-5 9-8 3v6l8 4v4H22v-4l7-4v-6l-8-3Z" fill={shade} stroke={edge} strokeWidth="2.4" />
        <path d="m28 43 5 3v7h12M23 56h22" fill="none" stroke={glow} strokeWidth="1.8" />
        <g className="ra-loot-lid">
          <path d="m8 28 13-9h29l9 6-5 10-10 4H24L13 34Z" fill={shade} stroke={edge} strokeWidth="2.4" />
          <path d="m8 28 13-9h29l9 6-13 7H23Z" fill={metal} stroke={glow} strokeWidth="1.7" />
          <path d="m31 25 4-3m-1 6 5-4" fill="none" stroke={light} strokeWidth="1.8" strokeLinecap="round" />
        </g>
      </g>;

    case 'anvil-completed':
      return <g data-loot-vessel={appearance} strokeLinejoin="round">
        <path d="M15 49h7l4-8v-7h19v8l5 7h4v8H15Z" fill={shade} stroke={edge} strokeWidth="2.4" />
        <path d="m29 43 6 3 6-3v7l7 2H21l8-2Z" fill={metal} opacity=".68" />
        <path d="M17 54h35" fill="none" stroke={glow} strokeWidth="2" />
        <g className="ra-loot-lid">
          <path d="M10 21h15l6-4h16l14 8-8 7-10 7H25l-6-7h-9Z" fill={shade} stroke={edge} strokeWidth="2.4" />
          <path d="M10 21h15l6-4h16l14 8-13 4H16Z" fill={metal} stroke={glow} strokeWidth="1.7" />
          <path d="M31 32h11m-12 4h8" fill="none" stroke={light} strokeWidth="1.8" strokeLinecap="round" />
        </g>
      </g>;

    case 'anvil-artifact':
      return <g data-loot-vessel={appearance} strokeLinejoin="round">
        <path d="m19 35 15-3 15 3-9 14 4 3 8 1v5H16v-5l8-1 4-3Z" fill={shade} stroke={edge} strokeWidth="2.4" />
        <path d="m26 43 8 8 8-8-8 4Z" fill={glow} />
        <path d="M19 55h30" fill="none" stroke={glow} strokeWidth="1.8" />
        <g className="ra-loot-lid">
          <path d="m9 17 11 5 4-7 10 5 10-5 4 7 11-5-4 16-10 7H23l-10-7Z" fill={shade} stroke={edge} strokeWidth="2.4" />
          <path d="m9 17 11 5 4-7 10 5 10-5 4 7 11-5-7 11-8 5H24l-8-5Z" fill={metal} stroke={glow} strokeWidth="1.7" />
          <path d="m34 23 6 5-6 5-6-5Z" fill={shade} stroke={light} strokeWidth="1.9" />
        </g>
      </g>;

    case 'training-crate':
      return <g data-loot-vessel={appearance} strokeLinejoin="round">
        <path d="m10 30 39-4 8 5v21l-8 6H17l-7-5Z" fill={shade} stroke={edge} strokeWidth="2.4" />
        <path d="M14 35h35v18H18l-4-3Z" fill="#202e33" stroke={glow} strokeWidth="1.35" />
        <path d="m49 35 8-4v21l-8 6Z" fill={shade} stroke={edge} strokeWidth="1.5" />
        <path d="M19 37v14m23-14v14m-21-7h19" fill="none" stroke={glow} strokeWidth="1.5" opacity=".72" />
        <g className="ra-loot-lid">
          <path d="m10 30 9-10h31l7 6v7l-8 4H16l-6-3Z" fill={metal} stroke={edge} strokeWidth="2.4" />
          <path d="m13 31 6 2h29l7-4m-32-9-8 11m31-11-5 11" fill="none" stroke={light} strokeWidth="1.5" opacity=".76" />
          <path d="M28 31h8v8h-8Z" fill={shade} stroke={light} strokeWidth="1.5" />
        </g>
      </g>;

    case 'chest-lucky':
      return <g data-loot-vessel={appearance} strokeLinejoin="round">
        <path d="m8 33 42-5 10 7-4 17-10 6H20l-9-6Z" fill={shade} stroke={edge} strokeWidth="2.4" />
        <path d="M12 37h38l-4 17H22l-7-5Z" fill={metal} stroke={glow} strokeWidth="1.5" />
        <path d="m50 37 10-2-4 17-10 6Z" fill={shade} stroke={edge} strokeWidth="1.5" />
        <path d="m22 40 3 12m15-12-2 12" fill="none" stroke={shade} strokeWidth="2" />
        <g className="ra-loot-lid">
          <path d="M8 33q4-12 17-15h20q11 2 15 15l-11 5H18Z" fill={metal} stroke={edge} strokeWidth="2.4" />
          <path d="M10 32q21 6 47 0M19 34q2-9 9-15m14 0q7 6 8 15" fill="none" stroke={light} strokeWidth="1.6" />
          <circle cx="33" cy="36" r="6" fill={shade} stroke={light} strokeWidth="1.9" />
          <path d="M33 34v4" fill="none" stroke={light} strokeWidth="1.7" strokeLinecap="round" />
        </g>
      </g>;

    case 'chest-radiant':
      return <g data-loot-vessel={appearance} strokeLinejoin="round">
        <path d="m13 30 21-8 21 8v16l-7 10-8 2H27l-8-2-6-10Z" fill={shade} stroke={edge} strokeWidth="2.4" />
        <path d="m15 36 7 3 4 11 7 4 7-4 5-11 8-3-5 16-8 4H27l-8-4Z" fill={metal} stroke={glow} strokeWidth="1.7" />
        <path d="M24 53h18" fill="none" stroke={light} strokeWidth="1.6" />
        <g className="ra-loot-lid">
          <path d="m12 33 5-12 8-3 9-8 9 8 8 3 5 12-11 6H22Z" fill={metal} stroke={edge} strokeWidth="2.4" />
          <path d="m15 32 8-5 5-1 6-9 6 9 5 1 8 5" fill="none" stroke={light} strokeWidth="1.9" />
          <path d="m34 25 6 10-6 8-6-8Z" fill={shade} stroke={light} strokeWidth="1.9" />
          <path d="m34 30 2.5 5-2.5 4-2.5-4Z" fill={light} />
        </g>
      </g>;

    default:
      return null;
  }
}
