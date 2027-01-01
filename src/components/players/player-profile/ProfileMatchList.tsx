import React, { useEffect, useState } from 'react';
import { augmentById, calculateSynergies } from '../../../data/gameData';
import { useLanguage } from '../../../lib/i18n/LanguageContext';
import { tx } from '../../../lib/i18n/tx';
import { isUniqueTrait } from '../../../lib/trait-kind';
import { orderTraits } from '../../../lib/trait-order';
import type { BoardUnit, MatchParticipant, RegionCode } from '../../../types/tft';
import { calculateBoardGoldCost } from '../../../utils/tftGold';
import { ChampPortrait } from '../../common/ChampPortrait';
import { CopyTeamCodeButton } from '../../common/copy-team-code-button';
import { EntityLink } from '../../common/EntityLink';
import { PlayerLink } from '../../common/PlayerLink';
import { TraitBadge } from '../../common/TraitBadge';
import { AugmentTooltipTrigger } from '../../common/TftTooltip';
import { TftGoldCoinIcon } from '../../common/TftIcons';
import { groupByDay, roundLabel, summarizeGames, type ListedGame } from './match-filter';
import { PLACE_BG, PlaceChip } from './place-chip';

export interface MatchListHelpers {
  normalizeUnits: (units: BoardUnit[]) => BoardUnit[];
  matchSetNumber: (m: MatchParticipant) => number;
  timeAgo: (raw: string) => string;
  handle: (riotId: string) => string;
  setKnown: (set: number) => boolean;
  switchSet: (set: number) => void;
}

interface Props {
  /** The games to show, newest first */
  games: ListedGame[];
  region: RegionCode;
  ownerRiotId: string;
  helpers: MatchListHelpers;
  onInspect: (riotId: string) => void;
  onOpenInBuilder: (units: BoardUnit[], title?: string) => void;
}

const BoardIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
    <path d="M12 2 21 7v10l-9 5-9-5V7z" />
    <path d="M12 22V12M21 7l-9 5-9-5" />
  </svg>
);

const quietBtn =
  'inline-flex h-8 items-center gap-1.5 rounded-[8px] px-2.5 text-[13px] text-[#9CA3AF] transition-colors hover:bg-[#1F222B] hover:text-[#F3F4F6] active:scale-[0.97] cursor-pointer';

/** Traits a phone row shows before "+n" */
const PHONE_TRAITS = 6;

/** Bigger portraits where the row has room for ten of them on one line (xl: list column of 814px) */
const WIDE_ROW = '(min-width: 1280px)';
function useWideRow(): boolean {
  const [wide, setWide] = useState(() => typeof window !== 'undefined' && window.matchMedia(WIDE_ROW).matches);
  useEffect(() => {
    const mq = window.matchMedia(WIDE_ROW);
    const on = () => setWide(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return wide;
}

const Augments: React.FC<{ ids: string[]; size: string }> = ({ ids, size }) => {
  const { locName } = useLanguage();
  return (
    <>
      {ids.map((aid) => {
        const aug = augmentById.get(aid);
        if (!aug) return null;
        return (
          <AugmentTooltipTrigger key={aid} augmentId={aid}>
            <EntityLink
              kind="augment"
              id={aid}
              aria-label={locName(aug)}
              className={`inline-block ${size} shrink-0 overflow-hidden rounded-[4px] bg-[#111318] cursor-pointer`}
            >
              <img src={aug.icon} alt="" className="h-full w-full object-cover" />
            </EntityLink>
          </AugmentTooltipTrigger>
        );
      })}
    </>
  );
};

/** Match history: games of a day under one line, one row per game; a click opens all 8 boards. */
export const ProfileMatchList: React.FC<Props> = ({ games, region, ownerRiotId, helpers, onInspect, onOpenInBuilder }) => {
  const { locName } = useLanguage();
  const [openId, setOpenId] = useState<string | null>(null);
  // Rows opened once keep their lobby mounted, so closing animates instead of popping
  const [mounted, setMounted] = useState<Set<string>>(() => new Set());
  const goldSuffix = tx('g', 'v');
  const wide = useWideRow();

  const toggle = (id: string) => {
    setMounted((s) => (s.has(id) ? s : new Set(s).add(id)));
    setOpenId((p) => (p === id ? null : id));
  };

  const row = ({ match: m, set, otherSet, units, traits }: ListedGame, idx: number) => {
    const id = m.matchId ?? `${m.timeAgo}-${idx}`;
    const lobby = !otherSet && m.lobby ? [...m.lobby].sort((a, b) => a.placement - b.placement) : [];
    const hasLobby = lobby.length > 0;
    const open = openId === id;
    const top4 = m.placement <= 4;
    const color = top4 ? PLACE_BG[m.placement] : '#6B7280';
    const round = roundLabel(m.lastRound);
    const boardGold = calculateBoardGoldCost(units);
    const onRowClick = (e: React.MouseEvent) => {
      // Portraits, traits and buttons inside the row keep their own click
      if ((e.target as HTMLElement).closest('a,button')) return;
      if (hasLobby) toggle(id);
    };

    return (
          <article
            key={id}
            className="anim-rise overflow-hidden rounded-[10px] bg-[#181B22] transition-colors hover:bg-[#1C1F27]"
            style={{ ['--i' as string]: Math.min(idx, 10) + 2 }}
          >
            <div className={`relative flex ${hasLobby ? 'cursor-pointer' : ''}`} onClick={onRowClick} data-copy-scope="">
              {/* The number alone carries the place: no colour strip or tint on the row (owner 28/12/2026) */}
              <div className="flex w-11 shrink-0 flex-col items-center justify-center md:w-[60px]">
                <span className="font-display-num text-[26px] leading-none md:text-[32px]" style={{ color }} title={tx('Place {place}', 'Hạng {place}', { place: m.placement })}>
                  {m.placement}
                </span>
                {m.queueId !== undefined && m.queueId !== 1100 && (
                  <span className="mt-1 px-0.5 text-center text-[11px] leading-tight text-[#848B98]">{m.queueType}</span>
                )}
              </div>

              <div className="flex min-w-0 flex-1 flex-col gap-2 py-2.5 pl-2 pr-2 md:flex-row md:items-center md:gap-4 md:pl-2.5">
                <div className="min-w-0 max-md:pr-[72px] md:w-[168px] md:shrink-0">
                  {/* No comp name: metatft.com and lolchess give none in a match history either, the board says it (owner 28/12/2026) */}
                  <h4 className="text-[13px] font-semibold leading-snug text-[#F3F4F6]">
                    {otherSet && `${tx('Set {set} game', 'Trận Mùa {set}', { set })} · `}
                    {helpers.timeAgo(m.timeAgo)}
                  </h4>
                  <p className="mt-1 flex flex-wrap gap-x-2 text-[12px] leading-[18px] text-[#9CA3AF] font-mono-num md:flex-col">
                    <span className="flex gap-x-2">
                      <span>
                        {tx('Lv', 'Cấp')} <b className="font-semibold text-[#E5E7EB]">{m.level}</b>
                      </span>
                      {!otherSet && (
                        <span className="inline-flex items-center gap-1" title={tx('Board value: {gold} gold', 'Giá đội hình: {gold} vàng', { gold: boardGold })}>
                          <TftGoldCoinIcon className="h-3 w-3 shrink-0" />
                          <b className="font-semibold text-[#E5E7EB]">{boardGold}</b>
                        </span>
                      )}
                      <span title={tx('Unspent gold at the end', 'Vàng dư cuối trận')}>
                        {m.goldLeft} {tx('gold left', 'vàng dư')}
                      </span>
                    </span>
                    <span className="flex gap-x-2 whitespace-nowrap text-[#848B98]">
                      <span>{m.duration}</span>
                      {round && <span title={tx('Last round', 'Vòng cuối')}>{round}</span>}
                    </span>
                  </p>
                </div>

                {otherSet ? (
                  helpers.setKnown(set) ? (
                    <button type="button" className={quietBtn} onClick={() => helpers.switchSet(set)}>
                      {tx('View this board in Set {set}', 'Xem đội hình này ở Mùa {set}', { set })}
                    </button>
                  ) : (
                    <p className="text-[13px] text-[#9CA3AF]">
                      {tx('No Set {set} data on this site', 'Trang chưa có dữ liệu Mùa {set}', { set })}
                    </p>
                  )
                ) : (
                  <div className="min-w-0 flex-1">
                    <div className="mb-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                      <Augments ids={m.augments} size="h-5 w-5" />
                      {traits.map((s, i) => (
                        <EntityLink
                          key={s.trait.apiName}
                          kind="trait"
                          id={s.trait.apiName}
                          className={`inline-flex ${i >= PHONE_TRAITS ? 'max-md:hidden' : ''}`}
                        >
                          <TraitBadge activeTrait={s} mini hideCount={isUniqueTrait(s.trait)} className="cursor-pointer" />
                        </EntityLink>
                      ))}
                      {traits.length > PHONE_TRAITS && (
                        <span className="text-[12px] text-[#9CA3AF] md:hidden">+{traits.length - PHONE_TRAITS}</span>
                      )}
                    </div>
                    <div className="flex min-w-0 flex-wrap items-start gap-1">
                      {units.map((u, i) => (
                        <ChampPortrait
                          key={`${u.champId}-${i}`}
                          champId={u.champId}
                          stars={u.stars}
                          items={u.items}
                          luxElement={u.luxElement}
                          size={wide ? 'sm' : 'xs'}
                        />
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {(units.length > 0 || hasLobby) && (
                <div className="flex shrink-0 items-center pr-2 max-md:absolute max-md:right-0 max-md:top-2">
                  {units.length > 0 && (
                    <CopyTeamCodeButton units={units} place="player_match" variant="icon" title={tx('Copy game code', 'Chép mã game')} />
                  )}
                  {hasLobby && (
                  <button
                    type="button"
                    aria-expanded={open}
                    aria-label={open ? tx('Hide the lobby', 'Ẩn 8 người chơi') : tx('Show all 8 players', 'Xem cả 8 người chơi')}
                    onClick={() => toggle(id)}
                    className="grid h-8 w-8 place-items-center rounded-[8px] text-[#9CA3AF] transition-colors hover:bg-[#262A34] hover:text-[#F3F4F6] cursor-pointer"
                  >
                    <svg
                      width="18"
                      height="18"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      aria-hidden="true"
                      className={`transition-transform duration-300 ease-[cubic-bezier(.2,.7,.2,1)] ${open ? 'rotate-180' : ''}`}
                    >
                      <path d="m6 9 6 6 6-6" />
                    </svg>
                  </button>
                  )}
                </div>
              )}
            </div>

            {hasLobby && (
              <div
                // The grid clips, not its item: half way, a 0.5fr row is half the content high but the item only a quarter,
                // so clipping there hid the lobby early. Inert while closed: Tab must not land on hidden buttons.
                inert={!open}
                className={`grid overflow-hidden transition-[grid-template-rows] duration-300 ease-[cubic-bezier(.2,.7,.2,1)] ${
                  open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'
                }`}
              >
                <div className="min-h-0">
                  {mounted.has(id) && (
                    <div className="bg-[#14161C] px-3 pb-3 pt-1.5 md:pl-[76px] md:pr-4">
                      <div className="flex items-center justify-between gap-2 py-1.5 text-[12px] text-[#848B98]">
                        <span>{tx('All 8 players', 'Cả 8 người chơi')}</span>
                        <button
                          type="button"
                          className={quietBtn}
                          onClick={() => onOpenInBuilder(units, `${name} (${ownerRiotId})`)}
                        >
                          <BoardIcon />
                          {tx('Open in Team Builder', 'Mở trong Xếp đội hình')}
                        </button>
                      </div>
                      {lobby.map((p, i) => {
                        const pUnits = helpers.normalizeUnits(p.units);
                        const pSyns = orderTraits(calculateSynergies(pUnits)).filter((s) => s.style > 0).slice(0, 4);
                        const canLookup = p.riotId.includes('#');
                        const handle = helpers.handle(p.riotId);
                        return (
                          <div
                            key={`${p.placement}-${p.puuid ?? p.riotId}`}
                            data-copy-scope=""
                            className={`anim-rise -mx-2 grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-2.5 gap-y-1.5 rounded-[8px] px-2 py-2 transition-[opacity,transform,background-color] duration-300 xl:grid-cols-[auto_200px_minmax(0,1fr)_auto] ${
                              open ? 'translate-y-0 opacity-100' : 'translate-y-1.5 opacity-0'
                            } ${p.isMe ? 'bg-[#D4A853]/[0.08]' : 'hover:bg-[#1C1F27]'}`}
                            style={{ ['--i' as string]: i, transitionDelay: open ? `${i * 30}ms` : '0ms' }}
                          >
                            <PlaceChip place={p.placement} />
                            <div className="min-w-0">
                              {canLookup ? (
                                <PlayerLink
                                  region={region}
                                  riotId={p.riotId}
                                  onOpen={() => onInspect(p.riotId)}
                                  className={`block max-w-full truncate text-left text-[14px] font-semibold hover:underline cursor-pointer ${
                                    p.isMe ? 'text-[#E9C86F]' : 'text-[#F3F4F6]'
                                  }`}
                                >
                                  {handle}
                                </PlayerLink>
                              ) : (
                                <div className="truncate text-[14px] font-medium text-[#9CA3AF]">{handle}</div>
                              )}
                              <div className="mt-0.5 flex items-center gap-2 truncate text-[12px] text-[#9CA3AF] font-mono-num">
                                <span>
                                  {tx('Lv', 'Cấp')} {p.level}
                                </span>
                                {roundLabel(p.lastRound) && <span title={tx('Last round', 'Vòng cuối')}>{roundLabel(p.lastRound)}</span>}
                                <span
                                  className="inline-flex items-center gap-0.5"
                                  title={tx('Board value: {gold} gold', 'Giá đội hình: {gold} vàng', {
                                    gold: calculateBoardGoldCost(pUnits),
                                  })}
                                >
                                  <TftGoldCoinIcon className="h-3 w-3 shrink-0" />
                                  <span className="text-[#F5A623]">{calculateBoardGoldCost(pUnits)}</span>
                                </span>
                                <span>
                                  {p.goldLeft}
                                  {goldSuffix} {tx('left', 'dư')}
                                </span>
                              </div>
                            </div>
                            <div className="col-span-3 flex min-w-0 flex-wrap items-start gap-1 xl:col-span-1">
                              {pUnits.map((u, ui) => (
                                <ChampPortrait
                                  key={`${u.champId}-${ui}`}
                                  champId={u.champId}
                                  stars={u.stars}
                                  items={u.items}
                                  luxElement={u.luxElement}
                                  size="xs"
                                />
                              ))}
                            </div>
                            <div className="col-start-3 row-start-1 flex items-center gap-1 xl:col-start-4">
                              <span className="hidden items-center gap-1 2xl:flex">
                                <Augments ids={p.augments} size="h-4 w-4" />
                                {pSyns.map((s) => (
                                  <TraitBadge key={s.trait.apiName} activeTrait={s} mini hideCount={isUniqueTrait(s.trait)} />
                                ))}
                              </span>
                              {pUnits.length > 0 && (
                                <CopyTeamCodeButton units={pUnits} place="player_lobby" variant="icon" title={tx('Copy game code', 'Chép mã game')} />
                              )}
                              <button
                                type="button"
                                title={tx('Open in Team Builder', 'Mở trong Xếp đội hình')}
                                aria-label={tx('Open in Team Builder', 'Mở trong Xếp đội hình')}
                                className="grid h-8 w-8 place-items-center rounded-[8px] text-[#9CA3AF] transition-colors hover:bg-[#1F222B] hover:text-[#F3F4F6] cursor-pointer"
                                onClick={() => {
                                  const sum = pSyns
                                    .slice(0, 2)
                                    .map((s) => `${s.count} ${locName(s.trait)}`)
                                    .join(' ');
                                  onOpenInBuilder(pUnits, `${p.placement}. ${handle}${sum ? ` (${sum})` : ''}`);
                                }}
                              >
                                <BoardIcon />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}
          </article>
    );
  };

  let index = 0;
  return (
    <div className="space-y-4">
      {groupByDay(games).map((group) => {
        const sum = summarizeGames(group.games)!;
        return (
          <section key={`${group.days}-${group.timeAgo}`}>
            <h3 className="mb-1.5 flex flex-wrap items-baseline gap-x-2 px-1 text-[13px] text-[#9CA3AF]">
              <span className="font-semibold text-[#E5E7EB]">
                {group.days === 0 ? tx('Last 24 hours', '24 giờ qua') : helpers.timeAgo(group.timeAgo)}
              </span>
              <span className="font-mono-num">
                {tx('{n} games · avg place {avg} · {top4} top 4', '{n} trận · hạng TB {avg} · {top4} lần top 4', {
                  n: sum.games,
                  avg: sum.avgPlace.toFixed(2),
                  top4: sum.top4,
                })}
              </span>
            </h3>
            <div className="flex flex-col gap-1.5">{group.games.map((g) => row(g, index++))}</div>
          </section>
        );
      })}
    </div>
  );
};
