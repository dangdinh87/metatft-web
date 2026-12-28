import React from 'react';
import { getRegaliaUrl } from '../../data/gameData';
import { tx } from '../../lib/i18n/tx';
import type { LeaderboardEntry, RegionCode } from '../../types/tft';
import { PlayerLink } from '../common/PlayerLink';
import { Skeleton, SkeletonLine } from '../primitives/loading-states';
import type { LadderCompsAnswer } from '../../lib/players/ladder-comps';
import { PlayerComps } from './ladder-comps-view';
import { PlayerIcon, RiotIdText } from './player-row-parts';

export interface LadderTableProps {
  rows: readonly LeaderboardEntry[];
  region: RegionCode;
  /** "Thách Đấu", "Kim Cương II" */
  tierLabel: (row: LeaderboardEntry) => string;
  /** The server could not read this player's Riot ID yet: no name, no profile to open */
  isUnresolved: (row: LeaderboardEntry) => boolean;
  onOpen: (row: LeaderboardEntry) => void;
  /** What each player plays: undefined = on its way, null = did not load (no such column then) */
  comps: LadderCompsAnswer | null | undefined;
}

/** Places 1 to 3: gold, silver, bronze of the client's trait tiers */
const TOP_COLORS = ['#E9C86F', '#C5CCD8', '#C98B5F'];

const PlayerName: React.FC<Pick<LadderTableProps, 'region' | 'isUnresolved' | 'onOpen'> & { row: LeaderboardEntry; className: string }> = ({
  row,
  region,
  isUnresolved,
  onOpen,
  className,
}) =>
  isUnresolved(row) ? (
    <span className={`${className} text-[#848B98]`}>{tx('Name not loaded', 'Chưa có tên')}</span>
  ) : (
    <PlayerLink
      region={region}
      riotId={row.riotId}
      onOpen={() => onOpen(row)}
      className={`${className} font-medium text-[#F3F4F6] outline-none focus-visible:underline`}
    >
      <RiotIdText riotId={row.riotId} stack="sm" />
    </PlayerLink>
  );

/**
 * Column widths are shares of the panel: with fixed ones the name column took all the slack and left 600px of nothing
 * between a name and its numbers (owner 28/12/2026: "bảng xếp hạng hơi xấu"). A phone row is a grid instead: the
 * numbers on the first line, what the player plays under the name.
 */
const COLS = {
  rank: 'md:w-[5%] pl-3 md:pl-5',
  name: 'md:w-[19%] lg:max-xl:w-[23%] px-2',
  tier: 'md:w-[9%] px-2 max-md:text-right',
  games: 'max-md:hidden md:w-[7%] px-2 text-right',
  top4: 'md:w-[7%] pl-2 pr-3 text-right md:px-2',
  avg: 'max-md:hidden md:w-[10%] px-2 text-right',
  comps: 'pb-2.5 pl-2 max-md:pt-2 pr-3 max-md:col-span-3 max-md:col-start-2 md:pb-0 md:pl-6 md:pr-4',
};
/** Without the comps column the numbers share its room */
const WIDE = { tier: 'md:w-[24%]', games: 'md:w-[20%]', top4: 'md:w-[22%] md:pr-5' };
const PHONE_ROW = 'max-md:grid max-md:grid-cols-[36px_minmax(0,1fr)_auto_62px] max-md:items-center';

const LadderHead: React.FC<{ withComps: boolean; days?: number }> = ({ withComps, days }) => (
  <thead className="max-md:block">
    <tr className={`h-9 text-[12px] text-[#8B919C] [&>th]:font-medium ${PHONE_ROW}`}>
      <th className={COLS.rank}>#</th>
      <th className={COLS.name}>{tx('Player', 'Kỳ thủ')}</th>
      <th className={`${COLS.tier} ${withComps ? '' : WIDE.tier}`}>{tx('LP', 'ĐNG')}</th>
      <th className={`${COLS.games} ${withComps ? '' : WIDE.games}`}>{tx('Games', 'Số trận')}</th>
      <th className={`${COLS.top4} ${withComps ? '' : WIDE.top4}`}>Top 4</th>
      {withComps && (
        <th className={COLS.avg}>
          {tx('Avg place', 'Hạng TB')}
          {days && <span className="max-xl:hidden"> {tx('{days} days', '{days} ngày', { days })}</span>}
        </th>
      )}
      {withComps && (
        <th className={`${COLS.comps} max-md:hidden`}>
          {days ? tx('Playing, last {days} days', 'Đang chơi, {days} ngày qua', { days }) : tx('Playing', 'Đang chơi')}
        </th>
      )}
    </tr>
  </thead>
);

/**
 * The ladder: one line per player, the numbers and what they play (owner 28/12/2026: "ko cần to như vậy, người ta quan
 * trọng là các chỉ số và user top chơi bài gì"). Every row has the same height and the same picture on the line of the text:
 * the ranked wings around places 1 to 3 pushed the picture below it (owner, same day: "bị lệch quá nên ko đẹp").
 */
export const LadderTable: React.FC<LadderTableProps> = ({ rows, comps, ...rest }) => {
  const withComps = comps !== null;
  return (
    <table className="w-full table-fixed border-collapse whitespace-nowrap text-left text-[13px] max-md:block">
      <LadderHead withComps={withComps} days={comps?.days} />
      <tbody className="max-md:block">
        {rows.map((row, i) => {
          const unresolved = rest.isUnresolved(row);
          const top = i < 3;
          const plays = comps?.byPlayer[row.riotId.toLowerCase()];
          return (
            <tr
              key={`${row.rank}-${row.riotId}`}
              onClick={() => rest.onOpen(row)}
              className={`transition-colors ${PHONE_ROW} max-md:pt-2 md:h-14 ${i % 2 === 0 ? 'bg-white/[0.025]' : ''} ${unresolved ? '' : 'cursor-pointer hover:bg-white/[0.06]'}`}
            >
              <td
                className={`${COLS.rank} font-display-num ${top ? 'text-[22px]' : 'text-[16px] text-[#9CA3AF]'}`}
                style={top ? { color: TOP_COLORS[i] } : undefined}
              >
                {row.rank}
              </td>
              <td className={COLS.name}>
                <span className="flex min-w-0 items-center gap-3">
                  <PlayerIcon iconId={row.profileIconId} />
                  <PlayerName {...rest} row={row} className="block min-w-0 truncate text-[14px] max-sm:leading-[18px]" />
                </span>
              </td>
              <td className={`${COLS.tier} ${withComps ? '' : WIDE.tier}`}>
                <span className="flex items-center gap-2 max-md:justify-end max-md:gap-1.5">
                  <img
                    src={getRegaliaUrl(row.tierKey)}
                    alt={rest.tierLabel(row)}
                    title={rest.tierLabel(row)}
                    className="h-5 w-5 shrink-0 object-contain lg:h-6 lg:w-6"
                  />
                  <span className="font-semibold tabular-nums text-[#F3F4F6]">{row.lp}</span>
                </span>
              </td>
              <td className={`${COLS.games} ${withComps ? '' : WIDE.games} tabular-nums text-[#D1D5DB]`}>{row.wins + row.losses}</td>
              <td
                className={`${COLS.top4} ${withComps ? '' : WIDE.top4} font-semibold tabular-nums text-[#F3F4F6]`}
                title={tx('{top} games in the top 4, {bottom} in the bottom 4', '{top} trận Top 4, {bottom} trận Bot 4', {
                  top: row.wins,
                  bottom: row.losses,
                })}
              >
                {row.winRate.toFixed(1)}%
              </td>
              {withComps && (
                <td
                  className={`${COLS.avg} font-semibold tabular-nums ${plays && plays.avgPlace <= 3.5 ? 'text-[#E9C86F]' : 'text-[#F3F4F6]'}`}
                  title={plays && comps ? tx('{n} games in the last {days} days', '{n} trận trong {days} ngày qua', { n: plays.games, days: comps.days }) : undefined}
                >
                  {comps ? plays ? plays.avgPlace.toFixed(2) : <span className="font-normal text-[#5B6270]">—</span> : <SkeletonLine className="ml-auto w-9" />}
                </td>
              )}
              {withComps && (
                <td className={COLS.comps}>
                  {comps ? <PlayerComps comps={plays?.comps ?? []} /> : <SkeletonLine className="w-3/4" />}
                </td>
              )}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
};

/** First load: the same rows, empty. */
export const LadderSkeleton: React.FC = () => (
  <table aria-hidden="true" className="w-full table-fixed border-collapse max-md:block">
    <LadderHead withComps />
    <tbody className="max-md:block">
      {['w-40', 'w-32', 'w-44', 'w-28', 'w-36', 'w-24', 'w-40', 'w-32', 'w-36', 'w-28'].map((w, i) => (
        <tr key={i} className={`${PHONE_ROW} max-md:h-[88px] md:h-14 ${i % 2 === 0 ? 'bg-white/[0.025]' : ''}`}>
          <td className={COLS.rank}>
            <SkeletonLine className="w-5" />
          </td>
          <td className={COLS.name}>
            <span className="flex items-center gap-3">
              <Skeleton className="h-8 w-8 shrink-0 rounded-[8px]" />
              <SkeletonLine className={`${w} max-w-full`} />
            </span>
          </td>
          <td className={COLS.tier}>
            <SkeletonLine className="w-14 max-w-full" />
          </td>
          <td className={COLS.games}>
            <SkeletonLine className="ml-auto w-8" />
          </td>
          <td className={COLS.top4}>
            <SkeletonLine className="ml-auto w-10" />
          </td>
          <td className={COLS.avg}>
            <SkeletonLine className="ml-auto w-9" />
          </td>
          <td className={COLS.comps}>
            <SkeletonLine className="w-3/4" />
          </td>
        </tr>
      ))}
    </tbody>
  </table>
);
