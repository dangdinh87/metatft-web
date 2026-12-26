import React, { useState } from 'react';
import { augmentById, calculateSynergies, tftData } from '../../../data/gameData';
import { useLanguage } from '../../../lib/i18n/LanguageContext';
import { tx } from '../../../lib/i18n/tx';
import { orderTraits } from '../../../lib/trait-order';
import type { BoardUnit, MatchParticipant, RegionCode } from '../../../types/tft';
import { calculateBoardGoldCost } from '../../../utils/tftGold';
import { ChampPortrait } from '../../common/ChampPortrait';
import { EntityLink } from '../../common/EntityLink';
import { PlayerLink } from '../../common/PlayerLink';
import { TraitBadge } from '../../common/TraitBadge';
import { AugmentTooltipTrigger } from '../../common/TftTooltip';
import { TftGoldCoinIcon } from '../../common/TftIcons';
import { PlaceChip } from './place-chip';

export interface MatchListHelpers {
  normalizeUnits: (units: BoardUnit[]) => BoardUnit[];
  matchSetNumber: (m: MatchParticipant) => number;
  compName: (raw: string, units: BoardUnit[]) => string;
  timeAgo: (raw: string) => string;
  handle: (riotId: string) => string;
  setKnown: (set: number) => boolean;
  switchSet: (set: number) => void;
}

interface Props {
  matches: MatchParticipant[];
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

/** Match history: one row per game, a click opens all 8 boards with a smooth height transition. */
export const ProfileMatchList: React.FC<Props> = ({ matches, region, ownerRiotId, helpers, onInspect, onOpenInBuilder }) => {
  const { locName } = useLanguage();
  const [openIdx, setOpenIdx] = useState<number | null>(null);
  // Rows opened once keep their lobby mounted, so closing animates instead of popping
  const [mounted, setMounted] = useState<Set<number>>(() => new Set());
  const goldSuffix = tx('g', 'v');

  const toggle = (idx: number) => {
    setMounted((s) => (s.has(idx) ? s : new Set(s).add(idx)));
    setOpenIdx((p) => (p === idx ? null : idx));
  };

  return (
    <div className="flex flex-col gap-1.5">
      {matches.map((m, idx) => {
        const set = helpers.matchSetNumber(m);
        const otherSet = set !== tftData.setNumber;
        const units = otherSet ? [] : helpers.normalizeUnits(m.units);
        const syns = orderTraits(calculateSynergies(units)).filter((s) => s.style > 0);
        const shown = syns.slice(0, 3);
        const rest = syns.slice(3);
        const lobby = !otherSet && m.lobby ? [...m.lobby].sort((a, b) => a.placement - b.placement) : [];
        const hasLobby = lobby.length > 0;
        const open = openIdx === idx;
        const name = otherSet ? tx('Set {set} game', 'Trận Mùa {set}', { set }) : helpers.compName(m.compName, units);
        const onRowClick = (e: React.MouseEvent) => {
          // Portraits, traits and buttons inside the row keep their own click
          if ((e.target as HTMLElement).closest('a,button')) return;
          if (hasLobby) toggle(idx);
        };

        return (
          <article
            key={m.matchId ?? idx}
            className="anim-rise overflow-hidden rounded-[12px] bg-[#181B22] transition-colors hover:bg-[#1C1F27]"
            style={{ ['--i' as string]: Math.min(idx, 10) + 2 }}
          >
            <div className={`flex ${hasLobby ? 'cursor-pointer' : ''}`} onClick={onRowClick}>
              <div className="flex w-[52px] shrink-0 flex-col items-center justify-center gap-1 bg-[#14161C] md:w-[74px]">
                <span className="md:hidden">
                  <PlaceChip place={m.placement} size="md" />
                </span>
                <span className="hidden md:inline-grid">
                  <PlaceChip place={m.placement} size="lg" />
                </span>
                <span className="hidden text-[12px] text-[#848B98] md:block">
                  {m.queueId === 1100 ? tx('Ranked', 'Xếp hạng') : m.queueType}
                </span>
              </div>

              <div className="flex min-w-0 flex-1 flex-col gap-2.5 py-3 pl-3 pr-1.5 md:flex-row md:items-center md:gap-3.5 md:pl-4">
                <div className="min-w-0 md:w-[210px] md:shrink-0">
                  <h3 className="text-[15px] font-bold leading-snug text-[#F3F4F6]">{name}</h3>
                  <div className="mt-1 flex flex-wrap gap-x-2.5 gap-y-0.5 text-[12px] text-[#9CA3AF] font-mono-num">
                    <span>
                      {tx('Lv', 'Cấp')} <b className="font-semibold text-[#D1D5DB]">{m.level}</b>
                    </span>
                    <span title={tx('Unspent gold at the end', 'Vàng dư cuối trận')}>
                      <b className="font-semibold text-[#D1D5DB]">{m.goldLeft}</b> {tx('gold left', 'vàng dư')}
                    </span>
                    {m.damageDealt > 0 && (
                      <span>
                        <b className="font-semibold text-[#D1D5DB]">{m.damageDealt}</b> {tx('damage', 'sát thương')}
                      </span>
                    )}
                    <span>{m.duration}</span>
                    <span>{helpers.timeAgo(m.timeAgo)}</span>
                  </div>
                  {!otherSet && (
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <Augments ids={m.augments} size="h-5 w-5" />
                      {shown.map((s) => (
                        <EntityLink key={s.trait.apiName} kind="trait" id={s.trait.apiName} className="inline-flex">
                          <TraitBadge activeTrait={s} compact className="cursor-pointer hover:text-white" />
                        </EntityLink>
                      ))}
                      {rest.length > 0 && (
                        <span
                          className="text-[12px] text-[#9CA3AF]"
                          title={rest.map((s) => `${s.count} ${locName(s.trait)}`).join(', ')}
                        >
                          +{rest.length}
                        </span>
                      )}
                    </div>
                  )}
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
                  <div className="flex min-w-0 flex-1 flex-wrap items-start gap-1">
                    {units.map((u, i) => (
                      <ChampPortrait
                        key={`${u.champId}-${i}`}
                        champId={u.champId}
                        stars={u.stars}
                        items={u.items}
                        luxElement={u.luxElement}
                        size="xs"
                      />
                    ))}
                  </div>
                )}
              </div>

              {hasLobby && (
                <div className="flex shrink-0 items-start pr-1.5 pt-2.5 md:items-center md:pr-2.5 md:pt-0">
                  <button
                    type="button"
                    aria-expanded={open}
                    aria-label={open ? tx('Hide the lobby', 'Ẩn 8 người chơi') : tx('Show all 8 players', 'Xem cả 8 người chơi')}
                    onClick={() => toggle(idx)}
                    className="grid h-8 w-8 place-items-center rounded-[8px] text-[#9CA3AF] transition-colors hover:bg-[#1F222B] hover:text-[#F3F4F6] cursor-pointer"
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
                </div>
              )}
            </div>

            {hasLobby && (
              <div
                className={`grid transition-[grid-template-rows] duration-300 ease-[cubic-bezier(.2,.7,.2,1)] ${
                  open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'
                }`}
              >
                <div className="overflow-hidden">
                  {mounted.has(idx) && (
                    <div className="bg-[#14161C] px-3 pb-3 pt-1.5 md:pl-[90px] md:pr-4">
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
                                  <TraitBadge key={s.trait.apiName} activeTrait={s} mini />
                                ))}
                              </span>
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
      })}
    </div>
  );
};
