import React, { useEffect, useMemo, useState } from 'react';
import { useLanguage } from '../lib/i18n/LanguageContext';
import { tx } from '../lib/i18n/tx';
import { RANK_LEVEL } from '../lib/rank-brackets';
import { filterForRankSet, rankSetOfFilter } from '../lib/rank-set';
import { useBusyUntilDataLands } from '../lib/use-busy-until-data-lands';
import { TftSelect } from './primitives/TftSelect';
import {
  DEFAULT_RANK_FLOOR,
  RANK_SELECT_OPTIONS,
  RankCrest,
  RankFilterIcon,
  rankScopeLabel,
  type RankFilter,
} from './Navbar';

export interface RankFilterSelectProps {
  value: RankFilter | string;
  onChange: (rank: RankFilter) => void;
  size?: 'sm' | 'md';
  /** Extra classes for the trigger (e.g. full width in the mobile filter grid) */
  className?: string;
  /** No ranked games to split by rank yet (e.g. a new set still on its PBE preview numbers) */
  disabled?: boolean;
  /**
   * Highest tier anyone has reached this season (RANK_LEVEL, from the API's sync.topRankLevel).
   * Tiers above it have no games yet: shown greyed out as "none yet".
   */
  maxLevel?: number;
  /** Brackets whose numbers stopped rebuilding (stale-tier-build.ts): marked "old data" in the menu (P1-6) */
  staleRanks?: ReadonlySet<string>;
}

/** Height of the "Mặc định / Áp dụng" footer (button 32 + padding 16 + border 1) */
const FOOTER_PX = 49;
const TOP_LEVEL = RANK_LEVEL.CHALLENGER;
/** The default pick: Gold to Challenger */
const DEFAULT_LEVELS: readonly number[] = range(RANK_LEVEL[DEFAULT_RANK_FLOOR], TOP_LEVEL);

function range(lo: number, hi: number): number[] {
  return Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
}

/** Ladder level of a picker row (the default AUTO row is Gold) */
function rowLevel(rank: RankFilter): number {
  return RANK_LEVEL[rank === 'AUTO' || rank === 'ALL' ? DEFAULT_RANK_FLOOR : rank] ?? 0;
}

/** Tiers a filter value covers: a free pick as is, a bracket from its tier up to Challenger */
function levelsOfFilter(value: string): number[] {
  const set = rankSetOfFilter(value);
  if (set) return set;
  const v = value.toUpperCase();
  const floor = v === 'AUTO' || v === 'ALL' || !(v in RANK_LEVEL) ? RANK_LEVEL[DEFAULT_RANK_FLOOR] : RANK_LEVEL[v];
  return range(floor, TOP_LEVEL);
}

const sameLevels = (a: ReadonlySet<number>, b: readonly number[]) => a.size === b.length && b.every((l) => a.has(l));

/**
 * Rank picker in a page's filter bar (comps, stats explorer). Owner 12/12/2026: every tier listed, each with its
 * own tick box ("cần select được hạng tôi muốn"), Vàng → Thách Đấu ticked by default (Bạch Kim until 14/12), an "Áp dụng" button.
 * Ticks only change a draft; Áp dụng loads it, closing the menu any other way drops it. A pick that runs from its
 * lowest tier up to Challenger is a precomputed bracket; any other pick is sent as `ranks` (src/lib/rank-set.ts).
 */
export const RankFilterSelect: React.FC<RankFilterSelectProps> = ({ value, onChange, size, className, disabled, maxLevel, staleRanks }) => {
  const { t } = useLanguage();
  const [busy, markBusy] = useBusyUntilDataLands();
  const committedValue = String(value || 'AUTO');
  const committed = useMemo(() => levelsOfFilter(committedValue), [committedValue]);
  const [draft, setDraft] = useState<Set<number>>(() => new Set(committed));
  useEffect(() => setDraft(new Set(committed)), [committed]);

  const locked = (level: number) => maxLevel != null && level > maxLevel;
  // A saved pick (URL / storage) whose tiers have no games this season yet falls back to the default
  const committedLocked = maxLevel != null && committed.every((l) => locked(l));
  useEffect(() => {
    if (committedLocked) onChange('AUTO');
  }, [committedLocked, onChange]);

  // Trigger: the bracket label ("Vàng+"), the tier names of a small free pick, or a count
  const triggerFilter = filterForRankSet(committed) as RankFilter;
  const triggerContent = (
    <>
      <RankFilterIcon rank={triggerFilter} />
      {rankScopeLabel(triggerFilter, t)}
    </>
  );

  return (
    <TftSelect<RankFilter>
      ariaLabel={tx('Rank', 'Rank')}
      // "Rank: Vàng+" — the dimension is named on the trigger so it can't be read as the comp tier (Định 08/12)
      prefix={tx('Rank', 'Rank')}
      value={triggerFilter}
      triggerContent={triggerContent}
      checked={(rank) => draft.has(rowLevel(rank))}
      onChange={(clicked) => {
        const level = rowLevel(clicked);
        setDraft((prev) => {
          const next = new Set(prev);
          if (next.has(level)) {
            if (next.size === 1) return prev; // at least one tier stays ticked
            next.delete(level);
          } else next.add(level);
          return next;
        });
      }}
      onOpenChange={(open) => {
        if (!open) setDraft(new Set(committed));
      }}
      busy={busy}
      disabled={disabled}
      size={size}
      className={className}
      menuMinWidth={240}
      menuMaxHeight={RANK_SELECT_OPTIONS.length * 42 + 12 + FOOTER_PX}
      footer={(close) => (
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            disabled={sameLevels(draft, DEFAULT_LEVELS)}
            onClick={() => setDraft(new Set(DEFAULT_LEVELS))}
            className="h-8 px-2.5 rounded-[7px] text-[13px] text-[#9AA1AD] hover:text-white hover:bg-white/[0.05] disabled:opacity-40 disabled:pointer-events-none transition-colors duration-150 cursor-pointer"
          >
            {tx('Default', 'Mặc định')}
          </button>
          <button
            type="button"
            onClick={() => {
              if (!sameLevels(draft, committed)) {
                markBusy();
                onChange(filterForRankSet([...draft]) as RankFilter);
              }
              close();
            }}
            className="h-8 px-4 rounded-[7px] text-[13px] font-semibold bg-[#D4A853] text-[#15171C] hover:bg-[#E0B866] active:scale-[0.97] transition-[background-color,transform] duration-150 cursor-pointer"
          >
            {tx('Apply', 'Áp dụng')}
          </button>
        </div>
      )}
      options={RANK_SELECT_OPTIONS.map((rank) => {
        const tierKey = rank === 'AUTO' || rank === 'ALL' ? DEFAULT_RANK_FLOOR : rank;
        const isLocked = locked(rowLevel(rank));
        return {
          value: rank,
          label: rankScopeLabel(rank, t),
          // Row: tick box | crest in a fixed 24 px square | tier name, every column on one line
          icon: <RankCrest tier={tierKey} className="w-5 h-5" />,
          menuLabel: (
            <span className="flex items-center justify-between gap-3">
              <span>{t(`rank.${tierKey}`)}</span>
              {isLocked && <span className="text-[12px] text-[#848B98]">{tx('none yet', 'chưa có')}</span>}
              {!isLocked && staleRanks?.has(rank) && (
                <span className="text-[12px] text-[#848B98]">{tx('old data', 'số liệu cũ')}</span>
              )}
            </span>
          ),
          disabled: isLocked,
          textLabel: t(`rank.${tierKey}`),
          // One brand colour for every tick (the crest already carries the tier colour)
          accent: '#D4A853',
        };
      })}
    />
  );
};
