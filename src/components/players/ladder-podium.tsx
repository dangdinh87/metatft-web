import type { LeaderboardEntry } from '../../types/tft';
import { getRegaliaUrl } from '../../data/gameData';

/**
 * Top 3 of the ladder on a podium (#2 · #1 · #3), the in-game way: big tier crest, poster rank
 * number, name, LP and top-4 rate. #1 sits a step higher on a warm gold wash.
 */
export function LadderPodium({
  rows,
  tierLabel,
  lpUnit,
  isUnresolved,
  unresolvedLabel,
  onOpen,
}: {
  rows: LeaderboardEntry[];
  tierLabel: (row: LeaderboardEntry) => string;
  lpUnit: string;
  isUnresolved: (row: LeaderboardEntry) => boolean;
  unresolvedLabel: string;
  onOpen: (row: LeaderboardEntry) => void;
}) {
  // Display order 2 · 1 · 3; the podium needs all three
  if (rows.length < 3) return null;
  const ordered = [rows[1], rows[0], rows[2]];
  return (
    <div className="grid grid-cols-[1fr_1.12fr_1fr] items-end gap-2 sm:gap-2.5">
      {ordered.map((row) => {
        const first = row.rank === 1;
        const crest = getRegaliaUrl(row.tierKey);
        const unresolved = isUnresolved(row);
        return (
          <button
            key={`${row.rank}-${row.riotId}`}
            type="button"
            disabled={unresolved}
            onClick={() => onOpen(row)}
            className={`relative overflow-hidden rounded-[12px] px-2 sm:px-4 pb-3.5 flex flex-col items-center text-center min-w-0 transition-colors ${
              first
                ? 'pt-5 sm:pt-6 bg-[linear-gradient(180deg,#2A2412_0%,#181B22_70%)] hover:bg-[linear-gradient(180deg,#30291A_0%,#1C1F27_70%)]'
                : 'pt-4 bg-[#181B22] hover:bg-[#1C1F27]'
            } ${unresolved ? 'cursor-default' : 'cursor-pointer'}`}
          >
            <span
              aria-hidden="true"
              className={`absolute left-2.5 top-1.5 sm:left-3.5 font-['Oswald','Be_Vietnam_Pro',sans-serif] font-bold leading-none ${
                first ? 'text-[40px] sm:text-[52px] text-[#E9C86F]/55' : 'text-[30px] sm:text-[40px] text-white/[0.16]'
              }`}
            >
              {row.rank}
            </span>
            {crest && (
              <img
                src={crest}
                alt=""
                className={`object-contain ${first ? 'w-16 h-16 sm:w-[92px] sm:h-[92px]' : 'w-12 h-12 sm:w-[72px] sm:h-[72px]'}`}
              />
            )}
            <span className="sr-only">#{row.rank}</span>
            <span
              className={`mt-1.5 max-w-full truncate font-bold text-[13px] sm:text-[15px] ${unresolved ? 'text-[#848B98]' : 'text-white'}`}
            >
              {unresolved ? unresolvedLabel : row.riotId}
            </span>
            <span className="text-[11px] sm:text-[12px] text-[#9CA3AF]">{tierLabel(row)}</span>
            <span className="mt-2 flex gap-3 sm:gap-3.5 text-[11px] sm:text-[12px] text-[#8B919C]">
              <span>
                <b className={`block font-mono-num text-[16px] sm:text-[18px] ${first ? 'text-[#E9C86F]' : 'text-white'}`}>{row.lp}</b>
                {lpUnit}
              </span>
              <span>
                <b className="block font-mono-num text-[16px] sm:text-[18px] text-white">{row.winRate}%</b>
                Top 4
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
