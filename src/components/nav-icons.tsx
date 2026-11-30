/**
 * 15px line icons for the main tabs (currentColor, 1.6 stroke). The active tab tints its icon brass
 * in Navbar; inactive icons inherit the muted label color.
 */
import type { ReactNode } from 'react';

export type NavIconId = 'comps' | 'set19' | 'explorer' | 'builder' | 'players' | 'database' | 'tools' | 'news';

function Svg({ children }: { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 16 16"
      width="15"
      height="15"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="shrink-0"
    >
      {children}
    </svg>
  );
}

const ICONS: Record<NavIconId, ReactNode> = {
  // Stacked tiers: tier list
  comps: (
    <Svg>
      <path d="M3 4h10M3 8h7M3 12h4" />
    </Svg>
  ),
  // Music note: Prismatic Tour
  set19: (
    <Svg>
      <path d="M6 12V3.5l7-1.5V10.5" />
      <circle cx="4.5" cy="12" r="1.5" />
      <circle cx="11.5" cy="10.5" r="1.5" />
    </Svg>
  ),
  // Bars: stats
  explorer: (
    <Svg>
      <path d="M3 13V8M8 13V3M13 13V6" />
    </Svg>
  ),
  // Hex: board / team builder
  builder: (
    <Svg>
      <path d="M8 2 13.2 5v6L8 14 2.8 11V5z" />
      <path d="M8 6.5v3M6.5 8h3" />
    </Svg>
  ),
  // Person: player lookup
  players: (
    <Svg>
      <circle cx="8" cy="5.5" r="2.5" />
      <path d="M3 13.5c.8-2.4 2.7-3.5 5-3.5s4.2 1.1 5 3.5" />
    </Svg>
  ),
  // Grid of cells: database
  database: (
    <Svg>
      <rect x="2.5" y="2.5" width="4.5" height="4.5" rx="1" />
      <rect x="9" y="2.5" width="4.5" height="4.5" rx="1" />
      <rect x="2.5" y="9" width="4.5" height="4.5" rx="1" />
      <rect x="9" y="9" width="4.5" height="4.5" rx="1" />
    </Svg>
  ),
  // Dice face: roll odds and tools
  tools: (
    <Svg>
      <rect x="2.5" y="2.5" width="11" height="11" rx="2.5" />
      <circle cx="5.75" cy="5.75" r=".6" fill="currentColor" />
      <circle cx="10.25" cy="10.25" r=".6" fill="currentColor" />
      <circle cx="8" cy="8" r=".6" fill="currentColor" />
    </Svg>
  ),
  // Page with lines: articles
  news: (
    <Svg>
      <path d="M4 2.5h6l2.5 2.5v8.5H4z" />
      <path d="M6 7.5h4.5M6 10h4.5" />
    </Svg>
  ),
};

export function NavIcon({ id }: { id: NavIconId }) {
  return <>{ICONS[id]}</>;
}
