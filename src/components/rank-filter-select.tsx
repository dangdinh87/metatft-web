import React from 'react';
import { useLanguage } from '../lib/i18n/LanguageContext';
import { tx } from '../lib/i18n/tx';
import { useBusyUntilDataLands } from '../lib/use-busy-until-data-lands';
import { TftSelect } from './primitives/TftSelect';
import {
  AllRanksCrest,
  RANK_SELECT_OPTIONS,
  RankCrest,
  RankFilterIcon,
  rankScopeLabel,
  type RankFilter,
} from './Navbar';

/** Tier colour of each rank crest: tints the selected row of the rank picker */
const RANK_ACCENT: Partial<Record<string, string>> = {
  CHALLENGER: '#F3C969',
  GRANDMASTER: '#E0525A',
  MASTER: '#B06BE6',
  DIAMOND: '#7C8CF5',
  EMERALD: '#34B870',
  PLATINUM: '#55C2BA',
  GOLD: '#D9A441',
  SILVER: '#A7B2BD',
  BRONZE: '#B07A52',
  IRON: '#8E8A84',
};

export interface RankFilterSelectProps {
  value: RankFilter | string;
  onChange: (rank: RankFilter) => void;
  size?: 'sm' | 'md';
  /** No ranked games to split by rank yet (e.g. a new set still on its PBE preview numbers) */
  disabled?: boolean;
}

/** Rank bracket picker that sits in a page's filter bar (comps, stats explorer). */
export const RankFilterSelect: React.FC<RankFilterSelectProps> = ({ value, onChange, size, disabled }) => {
  const { t } = useLanguage();
  const [busy, markBusy] = useBusyUntilDataLands();
  const current: RankFilter =
    value === 'ALL' || !(RANK_SELECT_OPTIONS as readonly string[]).includes(String(value))
      ? 'AUTO'
      : (value as RankFilter);

  return (
    <TftSelect<RankFilter>
      ariaLabel={tx('Rank', 'Rank')}
      value={current}
      onChange={(next) => {
        markBusy();
        onChange(next);
      }}
      busy={busy}
      disabled={disabled}
      size={size}
      menuMinWidth={190}
      options={RANK_SELECT_OPTIONS.map((rank) => {
        const label = rankScopeLabel(rank, t);
        return {
          value: rank,
          label: (
            <span className="inline-flex items-center gap-1.5">
              <RankFilterIcon rank={rank} />
              <span>{label}</span>
            </span>
          ),
          menuLabel: (
            <span className="inline-flex items-center gap-2.5">
              {rank === 'AUTO' || rank === 'ALL' ? (
                <AllRanksCrest className="w-5" />
              ) : (
                <RankCrest tier={rank} className="w-5 h-5" />
              )}
              <span>{label}</span>
            </span>
          ),
          textLabel: label,
          accent: RANK_ACCENT[rank] ?? '#D4A853',
        };
      })}
    />
  );
};
