import React, { useEffect, useState } from 'react';
import type { Language } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { forgetPlayingComp, isPlayingNow, readPlayingComp, resolvePlayingComp, type PlayingComp } from '../../lib/playing-comp';
import { track } from '../../lib/track';
import type { BoardUnit, MetaComp } from '../../types/tft';
import { ChampPortrait } from '../common/ChampPortrait';
import { EntityLink } from '../common/EntityLink';
import { CheckIcon, ChevronIcon, CloseIcon, CopyIcon } from '../common/ui-icons';
import { Skeleton } from '../primitives/loading-states';
import { MetallicTierBadge } from '../primitives/MetallicTierBadge';
import { CompDetailTabs, type DrawerTab } from './comp-detail-tabs';
import { compCoreRoles } from './ItemBagOptimizer';

/** Coming back this close to the top, the strip may appear; further down it would push what is being read */
const NEAR_TOP_PX = 200;

/** The comp whose code was copied last, read when the page opens and when the player comes back to it from the game. */
function usePlayingComp(): [PlayingComp | null, () => void] {
  const [playing, setPlaying] = useState(readPlayingComp);
  useEffect(() => {
    const onReturn = () => {
      if (document.visibilityState === 'visible' && window.scrollY < NEAR_TOP_PX) {
        setPlaying((prev) => {
          const next = readPlayingComp();
          return prev?.id === next?.id && prev?.at === next?.at ? prev : next;
        });
      }
    };
    document.addEventListener('visibilitychange', onReturn);
    window.addEventListener('focus', onReturn);
    return () => {
      document.removeEventListener('visibilitychange', onReturn);
      window.removeEventListener('focus', onReturn);
    };
  }, []);
  const close = () => {
    forgetPlayingComp();
    setPlaying(null);
  };
  return [playing, close];
}

const ICON_BTN =
  'touch-hit h-8 w-8 shrink-0 inline-flex items-center justify-center rounded-[8px] text-[#9CA3AF] hover:text-white hover:bg-white/[0.06] cursor-pointer transition-colors duration-150 outline-none focus-visible:ring-1 focus-visible:ring-white/55';
const TAB_BTN =
  'h-8 px-3 inline-flex items-center justify-center rounded-[8px] bg-[#262A34] text-[12px] font-semibold text-[#E5E7EB] whitespace-nowrap hover:bg-[#2B303C] active:scale-[0.98] transition-[background-color,transform] duration-150 cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-white/55 max-sm:flex-1 max-sm:px-1';

/**
 * "Đang chơi": the comp the player took into the game, on top of the tier list, with its boards by level, items and
 * positions one tap away (owner 26/12/2026). Shown from the visit after the code was copied, for a week, until closed.
 */
export const PlayingCompStrip: React.FC<{
  comps: readonly MetaComp[];
  offbeat: readonly MetaComp[];
  /** The live list is still on its way: hold the strip's place */
  loading: boolean;
  lang: Language;
  textOf: (comp: MetaComp) => { name: string; whenToPlay: string[]; guide: string[] };
  copiedId: string | null;
  sharedId: string | null;
  onCopyCode: (comp: MetaComp, place: string) => void;
  onShareLink: (comp: MetaComp) => void;
  onOpenInBuilder: (units: BoardUnit[], title?: string) => void;
}> = ({ comps, offbeat, loading, lang, textOf, copiedId, sharedId, onCopyCode, onShareLink, onOpenInBuilder }) => {
  const [playing, close] = usePlayingComp();
  const [tab, setTab] = useState<DrawerTab | null>(null);
  const [ready, setReady] = useState(false);
  const comp = playing ? resolvePlayingComp(playing.id, comps, offbeat) : undefined;
  const shown = comp !== undefined;

  useEffect(() => {
    if (shown) track('playing_show');
  }, [shown]);
  // The drawer's body is heavy: it mounts a frame after its skeleton, as in the list's rows
  useEffect(() => {
    if (tab === null) return;
    const frame = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(frame);
  }, [tab]);

  if (!playing) return null;
  if (!comp) return loading ? <Skeleton className="h-[98px] sm:h-[58px] rounded-[10px]" /> : null;

  const text = textOf(comp);
  const { primaryCarry } = compCoreRoles(comp);
  const open = (next: DrawerTab) => {
    track('playing_open', { place: next, item: comp.id });
    setTab(next);
  };
  const tabs: Array<[DrawerTab, string]> = [
    ['quickstart', comp.offbeat ? tx('Quick start', 'Bắt đầu nhanh') : tx('Boards by level', 'Bàn từng cấp')],
    ['bis', tx('Items', 'Trang bị')],
    ['board', tx('Positioning', 'Xếp vị trí')],
  ];
  const copied = copiedId === comp.id;
  const name = (
    <span className="block truncate text-[14px] font-semibold leading-snug text-[#F3F4F6]" title={text.name}>
      {text.name}
    </span>
  );

  return (
    <section aria-label={tx('The comp you are playing', 'Đội hình đang chơi')} className="overflow-hidden rounded-[10px] bg-[#181B22]">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <span className="relative shrink-0">
            {primaryCarry && <ChampPortrait champId={primaryCarry.champId} size="xs" className="shrink-0" />}
            {!comp.offbeat && <MetallicTierBadge tier={comp.tier} size="sm" className="absolute -bottom-1.5 -right-1.5 ring-2 ring-[#181B22]" />}
          </span>
          <span className="min-w-0 flex-1 pl-0.5">
            <span className="block text-[11px] leading-snug text-[#9CA3AF]">
              {isPlayingNow(playing, Date.now()) ? tx('Now playing', 'Đang chơi') : tx('Played recently', 'Chơi gần đây')}
            </span>
            {comp.offbeat ? name : <EntityLink kind="comp" id={comp.id} className="block min-w-0 hover:underline underline-offset-2">{name}</EntityLink>}
          </span>
          </div>
        <div className="flex shrink-0 items-center sm:order-last sm:-mr-1">
          <button
            type="button"
            onClick={() => onCopyCode(comp, 'playing')}
            aria-label={copied ? tx('Code copied', 'Đã chép mã') : tx('Copy game code', 'Chép mã game')}
            title={tx('Copy game code', 'Chép mã game')}
            className={`${ICON_BTN} ${copied ? 'text-[#10B981]' : ''}`}
          >
            {copied ? <CheckIcon className="h-4 w-4" /> : <CopyIcon className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={() => {
              track('playing_close');
              close();
            }}
            aria-label={tx('Hide this comp', 'Ẩn đội hình này')}
            title={tx('Hide this comp', 'Ẩn đội hình này')}
            className={ICON_BTN}
          >
            <CloseIcon className="h-4 w-4" />
          </button>
        </div>
        <div className="flex gap-1.5 max-sm:w-full">
          {tab === null ? (
            tabs.map(([key, label]) => (
              <button key={key} type="button" onClick={() => open(key)} className={TAB_BTN}>
                {label}
              </button>
            ))
          ) : (
            <button
              type="button"
              aria-expanded
              onClick={() => {
                setTab(null);
                setReady(false);
              }}
              className={`${TAB_BTN} gap-1.5`}
            >
              {tx('Collapse', 'Thu gọn')}
              <ChevronIcon direction="up" className="h-3.5 w-3.5 text-[#9CA3AF]" />
            </button>
          )}
        </div>
      </div>
      {tab !== null && (
        <CompDetailTabs
          key={comp.id}
          comp={comp}
          lang={lang}
          localized={text}
          initialTab={tab}
          ready={ready}
          isShareCopied={sharedId === comp.id}
          onShareLink={onShareLink}
          onOpenInBuilder={onOpenInBuilder}
          variant="strip"
        />
      )}
    </section>
  );
};
