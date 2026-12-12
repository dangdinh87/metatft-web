import React, { useEffect, useState } from 'react';
import { useLanguage } from '../lib/i18n/LanguageContext';
import { tx } from '../lib/i18n/tx';
import { RANK_LEVEL } from '../lib/rank-brackets';
import { useBusyUntilDataLands } from '../lib/use-busy-until-data-lands';
import { TftSelect } from './primitives/TftSelect';
import {
  DEFAULT_RANK_FLOOR,
  RANK_SELECT_OPTIONS,
  RankCrest,
  rankScopeLabel,
  type RankFilter,
} from './Navbar';

export interface RankFilterSelectProps {
  value: RankFilter | string;
  onChange: (rank: RankFilter) => void;
  size?: 'sm' | 'md';
  /** No ranked games to split by rank yet (e.g. a new set still on its PBE preview numbers) */
  disabled?: boolean;
  /**
   * Highest tier anyone has reached this season (RANK_LEVEL, from the API's sync.topRankLevel).
   * Brackets above it have no games at that rank yet: shown greyed out as "none yet".
   */
  maxLevel?: number;
  /** Brackets whose numbers stopped rebuilding (stale-tier-build.ts): marked "old data" in the menu (P1-6) */
  staleRanks?: ReadonlySet<string>;
}

/** RANK_LEVEL of the lowest tier in a picker bracket ("Diamond+" → Diamond); 0 for the default, never locked */
function bracketLevel(rank: RankFilter): number {
  return RANK_LEVEL[rank] ?? 0;
}

/** Tick cascade: delay between neighbouring rows, cap, and when the delays are dropped again */
const CASCADE_STEP_MS = 35;
const CASCADE_MAX_MS = 210;
const CASCADE_CLEAR_MS = 700;
/** Height of the "Mặc định / Áp dụng" footer (button 32 + padding 16 + border 1) */
const FOOTER_PX = 49;

/** Ladder level of a picker row (the default AUTO row is Platinum) */
function rowLevel(rank: RankFilter): number {
  return RANK_LEVEL[rank === 'AUTO' || rank === 'ALL' ? DEFAULT_RANK_FLOOR : rank] ?? 0;
}

/**
 * Rank bracket picker that sits in a page's filter bar (comps, stats explorer). Multi-select look (owner 12/12/2026:
 * "select multi các rank", default Bạch Kim → Thách Đấu): every tier has a tick box, ticked from the chosen floor up
 * to Challenger, since stats exist only as "<tier> and above". Clicking a row makes it the floor; clicking the floor
 * again unticks it (the floor moves one tier up).
 */
export const RankFilterSelect: React.FC<RankFilterSelectProps> = ({ value, onChange, size, disabled, maxLevel, staleRanks }) => {
  const { t } = useLanguage();
  const [busy, markBusy] = useBusyUntilDataLands();
  const committed: RankFilter =
    value === 'ALL' || !(RANK_SELECT_OPTIONS as readonly string[]).includes(String(value))
      ? 'AUTO'
      : (value as RankFilter);
  // Ticks change only the draft; "Áp dụng" loads the stats (owner 12/12: "có nút áp dụng để áp dụng").
  // Closing the menu any other way drops the draft.
  const [draft, setDraft] = useState<RankFilter>(committed);
  useEffect(() => setDraft(committed), [committed]);
  const current = draft;
  // Rows that changed with the last click tick one after another, from the old floor outwards; the delays
  // are dropped shortly after so hovering those rows later is not slowed down
  const [cascade, setCascade] = useState<{ from: number; to: number } | null>(null);
  useEffect(() => {
    if (!cascade) return;
    const t = setTimeout(() => setCascade(null), CASCADE_CLEAR_MS);
    return () => clearTimeout(t);
  }, [cascade]);
  const tickDelayMs = (rank: RankFilter) => {
    if (!cascade) return 0;
    const i = RANK_SELECT_OPTIONS.indexOf(rank);
    const lo = Math.min(cascade.from, cascade.to);
    const hi = Math.max(cascade.from, cascade.to);
    if (i <= lo || i > hi) return 0;
    // ticking down: top changed row first; unticking up: bottom changed row first
    const step = cascade.to > cascade.from ? i - lo - 1 : hi - i;
    return Math.min(step * CASCADE_STEP_MS, CASCADE_MAX_MS);
  };
  const locked = (rank: RankFilter) => maxLevel != null && bracketLevel(rank) > maxLevel;

  // A saved pick (URL / storage) that has no games this season yet falls back to all ranks
  const currentLocked = locked(current);
  useEffect(() => {
    if (currentLocked) {
      setDraft('AUTO');
      onChange('AUTO');
    }
  }, [currentLocked, onChange]);

  return (
    <TftSelect<RankFilter>
      ariaLabel={tx('Rank', 'Rank')}
      // "Rank: Bạch Kim+" — the dimension is named on the trigger so it can't be read as the comp tier (Định 08/12)
      prefix={tx('Rank', 'Rank')}
      value={current}
      checked={(rank) => rowLevel(rank) >= rowLevel(current)}
      tickDelayMs={tickDelayMs}
      onChange={(clicked) => {
        let next = clicked;
        if (clicked === current) {
          const i = RANK_SELECT_OPTIONS.indexOf(clicked);
          const above = i > 0 ? RANK_SELECT_OPTIONS[i - 1] : null;
          if (!above || locked(above)) return;
          next = above;
        }
        setCascade({ from: RANK_SELECT_OPTIONS.indexOf(current), to: RANK_SELECT_OPTIONS.indexOf(next) });
        setDraft(next);
      }}
      onOpenChange={(open) => {
        if (!open) setDraft(committed);
      }}
      menuMaxHeight={RANK_SELECT_OPTIONS.length * 42 + 12 + FOOTER_PX}
      footer={(close) => (
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            disabled={draft === 'AUTO'}
            onClick={() => setDraft('AUTO')}
            className="h-8 px-2.5 rounded-[7px] text-[13px] text-[#9AA1AD] hover:text-white hover:bg-white/[0.05] disabled:opacity-40 disabled:pointer-events-none transition-colors duration-150 cursor-pointer"
          >
            {tx('Default', 'Mặc định')}
          </button>
          <button
            type="button"
            onClick={() => {
              if (draft !== committed) {
                markBusy();
                onChange(draft);
              }
              close();
            }}
            className="h-8 px-4 rounded-[7px] text-[13px] font-semibold bg-[#D4A853] text-[#15171C] hover:bg-[#E0B866] active:scale-[0.97] transition-[background-color,transform] duration-150 cursor-pointer"
          >
            {tx('Apply', 'Áp dụng')}
          </button>
        </div>
      )}
      busy={busy}
      disabled={disabled}
      size={size}
      menuMinWidth={240}
      options={RANK_SELECT_OPTIONS.map((rank) => {
        const label = rankScopeLabel(rank, t);
        // Menu rows name one tier each ("Bạch Kim"), the trigger names the whole range ("Bạch Kim+")
        const rowName = t(`rank.${rank === 'AUTO' || rank === 'ALL' ? DEFAULT_RANK_FLOOR : rank}`);
        const isLocked = locked(rank);
        return {
          value: rank,
          // The trigger draws `icon` before this label, so the label carries no crest of its own
          label,
          // Row: tick box | crest in a fixed 24 px square | tier name, every column on one line
          icon: <RankCrest tier={rank === 'AUTO' || rank === 'ALL' ? DEFAULT_RANK_FLOOR : rank} className="w-5 h-5" />,
          menuLabel: (
            <span className="flex items-center justify-between gap-3">
              <span>{rowName}</span>
              {isLocked && <span className="text-[12px] text-[#848B98]">{tx('none yet', 'chưa có')}</span>}
              {!isLocked && staleRanks?.has(rank) && (
                <span className="text-[12px] text-[#848B98]">{tx('old data', 'số liệu cũ')}</span>
              )}
            </span>
          ),
          disabled: isLocked,
          textLabel: label,
          // One brand colour for every tick (the crest already carries the tier colour)
          accent: '#D4A853',
        };
      })}
    />
  );
};
