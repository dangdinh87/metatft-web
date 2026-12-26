import React, { useEffect, useMemo, useState } from 'react';
import type { Language } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { forgetPlayingComp, readPlayingComp, resolvePlayingComp, type PlayingComp } from '../../lib/playing-comp';
import { track } from '../../lib/track';
import type { BoardUnit, MetaComp } from '../../types/tft';
import { ChampPortrait } from '../common/ChampPortrait';
import { ChevronIcon, CloseIcon } from '../common/ui-icons';
import { Skeleton } from '../primitives/loading-states';
import { MetallicTierBadge } from '../primitives/MetallicTierBadge';
import { defaultBoardUnits } from './comp-default-board';
import { sortUnitsCarryFirst, splitCoreFlexUnits } from './comp-detail-data';
import { CompDetailTabs } from './comp-detail-tabs';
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

/** The board whose code was copied, in the order and split of the comp's own row (core first, swappable after) */
function stripUnits(comp: MetaComp): { units: BoardUnit[]; core: number } {
  const { primaryCarry, primaryTank } = compCoreRoles(comp);
  const sorted = sortUnitsCarryFirst(defaultBoardUnits(comp), primaryCarry?.champId);
  const { coreUnits, flexUnits } = splitCoreFlexUnits(comp, sorted, primaryCarry?.champId, primaryTank?.champId);
  return { units: [...coreUnits, ...flexUnits], core: coreUnits.length };
}

/**
 * "Đang chơi": the comp the player took into the game, on top of the tier list. Who is on the board and who holds what
 * reads without a tap; a tap anywhere opens the boards by level. Shown for one session (lib/playing-comp), until closed.
 * The first version (26/12/2026) had the name and three grey buttons, and more people closed it than opened it.
 */
export const PlayingCompStrip: React.FC<{
  comps: readonly MetaComp[];
  offbeat: readonly MetaComp[];
  /** The live list is still on its way: hold the strip's place */
  loading: boolean;
  lang: Language;
  textOf: (comp: MetaComp) => { name: string; whenToPlay: string[]; guide: string[] };
  sharedId: string | null;
  onShareLink: (comp: MetaComp) => void;
  onOpenInBuilder: (units: BoardUnit[], title?: string) => void;
}> = ({ comps, offbeat, loading, lang, textOf, sharedId, onShareLink, onOpenInBuilder }) => {
  const [playing, close] = usePlayingComp();
  const [open, setOpen] = useState(false);
  const [ready, setReady] = useState(false);
  const comp = playing ? resolvePlayingComp(playing.id, comps, offbeat) : undefined;
  const shown = comp !== undefined;
  const { units, core } = useMemo(() => (comp ? stripUnits(comp) : { units: [], core: 0 }), [comp]);

  useEffect(() => {
    if (shown) track('playing_show');
  }, [shown]);
  // The drawer's body is heavy: it mounts a frame after its skeleton, as in the list's rows
  useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(frame);
  }, [open]);

  if (!playing) return null;
  if (!comp) return loading ? <Skeleton className="h-[95px] sm:h-[109px] lg:h-[67px] rounded-[10px]" /> : null;

  const text = textOf(comp);
  const openLabel = comp.offbeat ? tx('Quick start', 'Bắt đầu nhanh') : tx('Boards by level', 'Bàn từng cấp');
  const toggle = () => {
    if (!open) track('playing_open', { item: comp.id });
    else setReady(false);
    setOpen(!open);
  };
  const portraits = (size: 'xxs' | 'sm', each: string) =>
    units.map((u, i) => (
      <ChampPortrait
        key={`${u.champId}-${u.row}-${u.col}`}
        champId={u.champId}
        stars={u.stars}
        items={u.items}
        luxElement={u.luxElement}
        size={size}
        shape="circle"
        starsFrom={3}
        link={false}
        // Units without items keep the room of the item row (7px of it shows under a portrait), so all portraits line up
        className={`${each} ${u.items.length > 0 ? '' : 'pb-[7px]'} ${i >= core ? 'opacity-70' : ''}`}
      />
    ));

  return (
    <section aria-label={tx('The comp you are playing', 'Đội hình đang chơi')} className="overflow-hidden rounded-[10px] bg-[#181B22]">
      {/* A tap anywhere toggles (as on the list's rows); keyboard and screen readers use the button, which says its state */}
      <div
        onClick={toggle}
        className="flex cursor-pointer flex-wrap items-center gap-x-4 gap-y-1.5 px-3 py-2 transition-colors duration-150 hover:bg-[#1D2028]"
      >
        <div className="flex min-w-0 flex-1 items-center gap-2 lg:max-w-[260px] lg:flex-none">
          {!comp.offbeat && <MetallicTierBadge tier={comp.tier} size="sm" className="shrink-0" />}
          <span className="min-w-0">
            <span className="block text-[11px] leading-snug text-[#9CA3AF]">{tx('Now playing', 'Đang chơi')}</span>
            <span className="block truncate text-[14px] font-semibold leading-snug text-[#F3F4F6]" title={text.name}>
              {text.name}
            </span>
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-0.5 lg:order-last lg:ml-auto">
          <button
            type="button"
            aria-expanded={open}
            aria-label={open ? undefined : openLabel}
            onClick={(e) => {
              e.stopPropagation();
              toggle();
            }}
            className="touch-hit inline-flex h-8 cursor-pointer items-center gap-1 rounded-[8px] px-2 text-[12px] font-semibold text-[#E5E7EB] whitespace-nowrap transition-colors duration-150 hover:bg-white/[0.06] outline-none focus-visible:ring-1 focus-visible:ring-white/55"
          >
            {/* Phones: one short word, so the comp's name keeps its room */}
            {open ? (
              tx('Collapse', 'Thu gọn')
            ) : (
              <>
                <span className="sm:hidden">{tx('View', 'Xem')}</span>
                <span className="max-sm:hidden">{openLabel}</span>
              </>
            )}
            <ChevronIcon direction={open ? 'up' : 'down'} className="h-3.5 w-3.5 text-[#9CA3AF]" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              track('playing_close');
              close();
            }}
            aria-label={tx('Hide this comp', 'Ẩn đội hình này')}
            title={tx('Hide this comp', 'Ẩn đội hình này')}
            className="touch-hit -mr-1 inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-[8px] text-[#9CA3AF] transition-colors duration-150 hover:bg-white/[0.06] hover:text-white outline-none focus-visible:ring-1 focus-visible:ring-white/55"
          >
            <CloseIcon className="h-4 w-4" />
          </button>
        </div>
        {/* Under the name until 1024px, beside it from there. On touch screens a tap on a unit goes to the strip: the unit's
            tooltip opened on top of the boards. Phones: equal columns, the whole board on one line, as in the list's rows */}
        <div className="grid w-full min-w-0 grid-flow-col items-end gap-[2px] [grid-auto-columns:minmax(0,1fr)] sm:hidden [@media(hover:none)]:pointer-events-none">
          {portraits('xxs', 'min-w-0 justify-self-stretch')}
        </div>
        <div className="flex items-end gap-1.5 max-lg:w-full max-sm:hidden [@media(hover:none)]:pointer-events-none">
          {portraits('sm', 'shrink-0')}
        </div>
      </div>
      {open && (
        <CompDetailTabs
          key={comp.id}
          comp={comp}
          lang={lang}
          localized={text}
          initialTab="quickstart"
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
