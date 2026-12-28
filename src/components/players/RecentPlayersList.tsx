import React, { useEffect, useState } from 'react';
import { RegionFlag, regionName } from '../Navbar';
import { getRegaliaUrl } from '../../data/gameData';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { recentPlayerKey, type RecentPlayer } from '../../lib/players/recent-players';
import { formatTimeAgo } from '../../utils/timeAgo';
import { PlayerLink } from '../common/PlayerLink';
import { CloseIcon } from '../common/ui-icons';
import { PlayerIcon, RiotIdText } from './player-row-parts';
import { forgetPlayer, replaceRecentPlayers } from './use-recent-players';

/** "Xóa lịch sử" with the app's inline confirm, then "Hoàn tác" for a few seconds. */
const ClearHistory: React.FC<{ onClear: () => void; onUndo: (() => void) | null }> = ({ onClear, onUndo }) => {
  const [asking, setAsking] = useState(false);
  useEffect(() => {
    if (!asking) return;
    const timer = window.setTimeout(() => setAsking(false), 4000);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setAsking(false);
    window.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKey);
    };
  }, [asking]);

  const btn =
    'h-8 cursor-pointer rounded-[6px] px-2 text-[12px] outline-none transition-colors hover:text-white focus-visible:outline-1 focus-visible:outline-white/60';
  if (onUndo) {
    return (
      <span role="status" className="inline-flex items-center text-[12px] text-[#9CA3AF]">
        {tx('History cleared.', 'Đã xóa lịch sử.')}
        <button type="button" className={`${btn} font-semibold text-[#F3F4F6]`} onClick={onUndo}>
          {tx('Undo', 'Hoàn tác')}
        </button>
      </span>
    );
  }
  if (asking) {
    return (
      <span className="inline-flex items-center">
        <button
          type="button"
          className={`${btn} font-semibold text-[#FB7185]`}
          onClick={() => {
            setAsking(false);
            onClear();
          }}
        >
          {tx('Clear all?', 'Xóa hết?')}
        </button>
        <button type="button" className={`${btn} text-[#9CA3AF]`} onClick={() => setAsking(false)}>
          {tx('Cancel', 'Hủy')}
        </button>
      </span>
    );
  }
  return (
    <button type="button" className={`${btn} text-[#9CA3AF]`} onClick={() => setAsking(true)}>
      {tx('Clear history', 'Xóa lịch sử')}
    </button>
  );
};

/**
 * The lookup page before a search: the players this browser opened, newest first. Renders nothing without
 * history, `empty` (the "type a Riot ID" state) stands there instead.
 */
export const RecentPlayersList: React.FC<{
  players: readonly RecentPlayer[];
  onOpen: (player: RecentPlayer) => void;
  empty: React.ReactNode;
}> = ({ players, onOpen, empty }) => {
  const { t, locTierName } = useLanguage();
  const [cleared, setCleared] = useState<readonly RecentPlayer[] | null>(null);
  useEffect(() => {
    if (!cleared) return;
    const timer = window.setTimeout(() => setCleared(null), 7000);
    return () => window.clearTimeout(timer);
  }, [cleared]);

  if (players.length === 0 && !cleared) return <>{empty}</>;
  const lpUnit = tx('LP', 'ĐNG');

  return (
    <section className="overflow-hidden rounded-[12px] bg-[#15181F]">
      <div className="flex min-h-12 items-center justify-between gap-3 px-3 sm:px-4">
        <h2 className="font-tft-display text-[17px] text-[#F3F4F6]">{tx('Recently viewed', 'Đã xem gần đây')}</h2>
        <ClearHistory
          onClear={() => {
            setCleared(players);
            replaceRecentPlayers([]);
          }}
          onUndo={
            cleared && players.length === 0
              ? () => {
                  replaceRecentPlayers(cleared);
                  setCleared(null);
                }
              : null
          }
        />
      </div>
      {/* Two columns from md: one line per player would leave the middle of a wide screen empty */}
      <ul className="grid grid-cols-1 px-1.5 pb-1.5 md:grid-cols-2 md:gap-x-6">
        {players.map((p) => (
          <li
            key={recentPlayerKey(p)}
            className="relative flex h-[60px] items-center gap-3 rounded-[8px] pl-1.5 pr-1 transition-colors hover:bg-white/[0.04] sm:pl-2.5"
          >
            <PlayerIcon iconId={p.iconId} className="h-9 w-9 rounded-[8px]" />
            <div className="min-w-0 flex-1">
              {/* The link covers the row (after:), so the whole line opens the profile */}
              <PlayerLink
                region={p.region}
                riotId={p.riotId}
                onOpen={() => onOpen(p)}
                className="block truncate text-[14px] font-medium leading-5 text-[#F3F4F6] outline-none after:absolute after:inset-0 after:rounded-[8px] focus-visible:after:outline-1 focus-visible:after:-outline-offset-1 focus-visible:after:outline-white/55"
              >
                <RiotIdText riotId={p.riotId} />
              </PlayerLink>
              <p className="flex items-center gap-1.5 truncate text-[12px] leading-[18px] text-[#8B919C]">
                <RegionFlag region={p.region} />
                <span className="truncate">
                  {/* Phones: the flag names the server, the room goes to the time */}
                  <span className="max-sm:hidden">{regionName(t(`region.${p.region}`))} · </span>
                  {formatTimeAgo(new Date(p.at).toISOString(), 'vi')}
                </span>
              </p>
            </div>
            {p.tierKey && p.tierName && (
              <span className="flex shrink-0 items-center gap-2 text-[13px]">
                <span className="max-sm:hidden text-[#9CA3AF]">{locTierName(p.tierName)}</span>
                <img src={getRegaliaUrl(p.tierKey)} alt={locTierName(p.tierName)} className="h-7 w-7 object-contain sm:order-first" />
                <span className="whitespace-nowrap font-semibold tabular-nums text-[#F3F4F6]">
                  {p.lp}
                  <span className="max-sm:hidden"> {lpUnit}</span>
                </span>
              </span>
            )}
            <button
              type="button"
              onClick={() => forgetPlayer(p)}
              aria-label={tx('Remove {name} from history', 'Xóa {name} khỏi lịch sử', { name: p.riotId })}
              className="relative z-10 grid h-9 w-9 shrink-0 cursor-pointer place-items-center rounded-[8px] text-[#848B98] outline-none transition-colors hover:bg-white/[0.06] hover:text-white focus-visible:outline-1 focus-visible:outline-white/60"
            >
              <CloseIcon className="h-3.5 w-3.5" />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
};
