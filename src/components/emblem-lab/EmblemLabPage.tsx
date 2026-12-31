/**
 * Emblem Lab (/emblem-lab): "I have, or am about to build, these 1-3 emblems: which comp, and who holds them?"
 *
 * The answer updates on every pick (no search button). It reads the tier list's own comps for the server and rank
 * picked on the tier list (same App state, same cached request) and ranks them with the pure finder in
 * src/lib/emblem-lab (docs/emblem-lab.md). The picked emblems live in the URL (`?emblem=a,b`) so a link reopens them.
 */
import React, { lazy, Suspense, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { supportsEmblemLab } from '../../data/set19-verified-rules';
import { preloadQuietly } from '../../lib/chunk-reload';
import { EMBLEM_FINDER, emblemOverview, findEmblemComps } from '../../lib/emblem-lab/emblem-finder';
import { pickerGroups } from '../../lib/emblem-lab/emblem-order';
import { getEmblemRules, type EmblemRules } from '../../lib/emblem-lab/emblem-rules';
import type { EmblemLabView } from '../../lib/emblem-lab/url-state';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { EMBLEM_LAB_LABEL } from '../../lib/seo/emblem-lab-link';
import { useActiveSetNumber } from '../../lib/sets/use-active-set';
import { announce, prepareAnnouncer } from '../../lib/ui/announce';
import { COPIED_MS, copyText } from '../../lib/ui/copy-text';
import { regionToUrlParam, type StatsRegion } from '../../types/tft';
import { CheckIcon, LinkIcon } from '../common/ui-icons';
import type { RankFilter } from '../Navbar';
import { riseIn } from '../builder/builder-motion';
import { EmblemPoolContext, emblemLabPool } from '../comps/emblem-pool';
import { LoadFailedState, TacticalStateView } from '../primitives/TacticalStateView';
import { TftSegmented } from '../primitives/TftSegmented';
import { EmblemAnswerBoundary } from './emblem-answer-boundary';
import type { OpenBuilder } from './emblem-comp-row';
import { EmblemOverview } from './emblem-overview';
import { copiesOf, EmblemGrid, EmblemRow, SelectedEmblemsBar } from './emblem-picker';
import { EmblemListSkeleton, EmblemResults, LIST_FRAME } from './emblem-results';
import { AnswerIsNewContext } from './use-answer-announcement';
import { useLiveComps } from './use-emblem-lab-data';
import { useEmblemPicks } from './use-emblem-picks';
import { useFocusAfter } from './use-focus-after';
import { useSameSpotTap } from './use-same-spot-tap';
import { track } from '../../lib/track';

export interface EmblemLabPageProps {
  region: StatsRegion;
  /** Server and rank are the tier list's (no picker here, owner 22/12: 'bỏ rank và hạng'); kept for the route's props */
  onRegionChange: (region: StatsRegion) => void;
  rankFilter: RankFilter;
  onRankFilterChange: (rank: RankFilter) => void;
  onOpenInBuilder: OpenBuilder;
}

/** The suggested comps (tab 2, and tab 1 when no comp runs the picks) are a chunk of their own */
const loadAutoBuild = () => import('./emblem-auto-build');
const EmblemAutoBuild = lazy(loadAutoBuild);

/** From here the grid stays open beside its answer (Tailwind lg); below it folds into one row after a pick */
const WIDE_QUERY = '(min-width: 1024px)';
/** The site's sticky header, and what is left free under it when the page scrolls to the answer (scroll-mt-16) */
const HEADER_PX = 56;
/** The answer starts in the upper part of the screen, or the page scrolls to it */
const ANSWER_FROM = 0.45;
/** How long "Tối đa 3 ấn" stays up */
const LIMIT_MS = 1800;
const PANEL_ID = 'emblem-lab-answer';

const FIRST_TILE = '[data-emblem-option]';
const tileOf = (id: string) => `[data-emblem-option="${id}"]`;
const slotOf = (index: number) => `[data-emblem-slot="${index}"]`;

const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const isWide = () => window.matchMedia(WIDE_QUERY).matches;

function EmblemLab({
  rules,
  region,
  rankFilter,
  onOpenInBuilder,
}: EmblemLabPageProps & { rules: EmblemRules }) {
  const { lang } = useLanguage();
  const { selection, changeSelection, view, changeView, changed } = useEmblemPicks(rules);
  // One-column layouts: the grid opened again from the row after a pick
  const [gridOpen, setGridOpen] = useState(false);
  const [atLimit, setAtLimit] = useState(false);
  const limitTimer = useRef<number | undefined>(undefined);
  // Leaving the page with the message up: no state set after unmount
  useEffect(() => () => window.clearTimeout(limitTimer.current), []);
  const rootRef = useRef<HTMLDivElement>(null);
  const pickerRef = useRef<HTMLElement>(null);
  const slotsRef = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const resultsRef = useRef<HTMLDivElement>(null);
  const focusAfter = useFocusAfter(rootRef);

  const live = useLiveComps(region, rankFilter, lang);
  const groups = useMemo(() => pickerGroups(rules), [rules]);

  // The comps the tier list lists, in its order (the payload merged with the bundled guides as there, so ties keep the
  // same order and owner-picked comps count): a comp it hides (too few games, rarely played) is no answer here either.
  // The rows' drawers rank their "Ấn hay ghép" over this same list (emblem-pool.ts)
  const comps = useMemo(() => (live.view ? emblemLabPool(live.view.comps) : []), [live.view]);
  // The tile lights up in the tap's own frame; the answer (search + a list of comp rows) follows in a render that
  // taps can interrupt. In one go they held a phone 290–340 ms per emblem (4× CPU, 28/12/2026).
  const answered = useDeferredValue(selection);
  const working = answered !== selection;
  const result = useMemo(() => (answered.length > 0 ? findEmblemComps(comps, rules, answered) : null), [comps, rules, answered]);
  // The overview lists the emblems in the grid's order (those with a comp first), so an emblem is found where the
  // eye already knows it
  const overview = useMemo(() => {
    if (answered.length > 0 || !live.view) return null;
    const order = new Map(groups.flatMap((group) => group.emblems).map((emblem, i) => [emblem.id, i]));
    const { rows, status } = emblemOverview(comps, rules);
    return { status, rows: [...rows].sort((a, b) => (order.get(a.emblem.id) ?? 0) - (order.get(b.emblem.id) ?? 0)) };
  }, [comps, rules, answered.length, live.view, groups]);
  const counts = useMemo(() => copiesOf(selection), [selection]);

  const hasView = live.view !== null;
  // Fetched once the comps are in, so neither the tab nor an emblem without a comp waits for it (or fails offline)
  useEffect(() => {
    if (hasView) preloadQuietly(loadAutoBuild);
  }, [hasView]);

  /**
   * After a pick the answer must be on screen. One column: the picked emblems and the row just under the header, with
   * the list right below them; the list itself when the screen is too short for both (a phone on its side). Wide
   * screens: only when the pick came from the table far down the page, so a tile never moves from under the pointer.
   */
  const bringAnswerIntoView = (fromTable: boolean) => {
    window.requestAnimationFrame(() => {
      const picker = pickerRef.current;
      const results = resultsRef.current;
      if (!picker || !results) return;
      const height = window.innerHeight;
      const top = results.getBoundingClientRect().top;
      const pickerTop = picker.getBoundingClientRect().top;
      const offScreen = isWide() ? fromTable && (pickerTop < HEADER_PX || top > height * 0.6) : pickerTop < HEADER_PX || top > height * ANSWER_FROM;
      if (!offScreen) return;
      const target = top - pickerTop + HEADER_PX < height * ANSWER_FROM ? picker : results;
      target.scrollIntoView({ block: 'start', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
    });
  };

  const showLimit = () => {
    setAtLimit(true);
    announce(tx('Up to {n} emblems', 'Tối đa {n} ấn', { n: EMBLEM_FINDER.maxEmblems }));
    window.clearTimeout(limitTimer.current);
    limitTimer.current = window.setTimeout(() => setAtLimit(false), LIMIT_MS);
    if (prefersReducedMotion()) return;
    slotsRef.current?.animate([0, -3, 3, -2, 0].map((x) => ({ transform: `translateX(${x}px)` })), { duration: 260, easing: 'ease-out' });
  };

  const addFrom = (id: string, event: React.MouseEvent, fromTable: boolean) => {
    sameSpot.remember(id, event, !fromTable);
    if (selection.length >= EMBLEM_FINDER.maxEmblems) {
      showLimit();
      return;
    }
    changeSelection([...selection, id]);
    setGridOpen(false);
    // The last free slot taken, a phone shows no picker: the emblem's own slot
    focusAfter(tileOf(id), slotOf(selection.length));
    bringAnswerIntoView(fromTable);
  };
  const add = (id: string, event: React.MouseEvent) => addFrom(id, event, false);
  const sameSpot = useSameSpotTap(add);

  // Stable, so the overview below is not rebuilt with every pick
  const pickRef = useRef(addFrom);
  pickRef.current = addFrom;
  const pickFromTable = useCallback((id: string, event: React.MouseEvent) => pickRef.current(id, event, true), []);

  const removeAt = (index: number) => {
    const next = selection.filter((_, i) => i !== index);
    changeSelection(next);
    if (next.length === 0) setGridOpen(false);
    if (next.length > 0) focusAfter(slotOf(index));
    else focusAfter(FIRST_TILE);
  };

  const clearAll = () => {
    changeSelection([]);
    setGridOpen(false);
    focusAfter(FIRST_TILE);
  };

  const openGrid = () => {
    setGridOpen(true);
    focusAfter(FIRST_TILE);
  };

  /** "+ Chọn ấn": opens the grid where it is folded, points at it where it is already open */
  const showGrid = () => {
    if (folded && !isWide()) {
      openGrid();
      return;
    }
    const grid = gridRef.current;
    if (!grid) return;
    const { top, bottom } = grid.getBoundingClientRect();
    if (top < HEADER_PX || bottom > window.innerHeight) grid.scrollIntoView({ block: 'nearest', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
    grid.querySelector<HTMLElement>(FIRST_TILE)?.focus({ preventScroll: true });
    grid.animate([{ backgroundColor: 'rgb(255 255 255 / 0.09)' }, { backgroundColor: 'transparent' }], { duration: 700, easing: 'ease-out' });
  };

  // One column, something picked, grid not reopened: the row stands in for the grid (and leaves with the third pick:
  // nothing more to add, the space is the answer's)
  const folded = selection.length > 0 && !gridOpen;
  const full = selection.length >= EMBLEM_FINDER.maxEmblems;
  const reloading = live.loading && hasView;

  // One element per answer: a pick re-renders the picker, and this only when its own inputs change
  const { failed, retry } = live;
  // The first pick's answer is on its way: the prompt to pick would contradict the lit tile
  const firstPick = working && answered.length === 0 && view === 'build';
  const answer = useMemo(() => {
    if (failed) return <div className={LIST_FRAME}><LoadFailedState onRetry={retry} /></div>;
    if (!hasView || firstPick) return <EmblemListSkeleton />;
    const suggested = (
      <EmblemAnswerBoundary answerKey={answered.join(',')}>
        <Suspense fallback={<EmblemListSkeleton />}>
          <EmblemAutoBuild pool={comps} rules={rules} selection={answered} reloading={reloading} onOpenInBuilder={onOpenInBuilder} />
        </Suspense>
      </EmblemAnswerBoundary>
    );
    if (view === 'build') return suggested;
    if (!result) return overview && <EmblemOverview rows={overview.rows} status={overview.status} reloading={reloading} onPick={pickFromTable} />;
    return (
      <EmblemPoolContext.Provider value={comps}>
        <EmblemResults
          key={answered.join(',')}
          result={result}
          selection={answered}
          rules={rules}
          reloading={reloading}
          onOpenInBuilder={onOpenInBuilder}
          region={region}
          emptyFallback={suggested}
        />
      </EmblemPoolContext.Provider>
    );
  }, [failed, retry, hasView, firstPick, view, comps, rules, answered, region, reloading, onOpenInBuilder, result, overview, pickFromTable]);

  // One column at every width: the picker as a band on top (its three groups side by side on desktop), then the answer
  // at the tier list's full width, so its rows are the tier list's own rows
  return (
    <div ref={rootRef} onPointerDown={prepareAnnouncer} onClickCapture={sameSpot.onClickCapture} className="mt-2.5 flex flex-col gap-3">
      <aside ref={pickerRef} aria-label={tx('Pick emblems', 'Chọn ấn')} className="flex min-w-0 scroll-mt-16 flex-col gap-2.5">
        <div className="relative mx-auto w-full lg:max-w-[760px]">
          <SelectedEmblemsBar
            slotsRef={slotsRef}
            selection={selection}
            emblemById={rules.emblemById}
            onRemoveAt={removeAt}
            onClear={clearAll}
            onPickMore={showGrid}
            slots={EMBLEM_FINDER.maxEmblems}
          />
          <AnimatePresence>
            {atLimit && (
              // Over the emblems in hand, where the eye goes for "why not?"; read out by announce()
              <motion.p
                aria-hidden="true"
                {...riseIn}
                className="pointer-events-none absolute inset-x-0 bottom-full z-10 mx-auto mb-1.5 w-fit rounded-[8px] bg-[#2E333F] px-3 py-1.5 text-[13px] font-semibold text-[#F3F4F6] shadow-lg"
              >
                {tx('Up to {n} emblems', 'Tối đa {n} ấn', { n: EMBLEM_FINDER.maxEmblems })}
              </motion.p>
            )}
          </AnimatePresence>
        </div>
        {folded && !full && (
          <EmblemRow emblems={groups.flatMap((group) => group.emblems)} counts={counts} onAdd={add} onExpand={openGrid} className="lg:hidden" />
        )}
        <EmblemGrid
          gridRef={gridRef}
          groups={groups}
          counts={counts}
          onAdd={add}
          onCollapse={
            selection.length > 0
              ? () => {
                  setGridOpen(false);
                  focusAfter(tileOf(selection[selection.length - 1]));
                }
              : undefined
          }
          className={folded ? 'max-lg:hidden' : ''}
        />
      </aside>

      <div ref={resultsRef} className="min-w-0 scroll-mt-16">
        <TftSegmented<EmblemLabView>
          value={view}
          onChange={changeView}
          size="md"
          panelId={PANEL_ID}
          ariaLabel={tx('Results', 'Kết quả')}
          options={[
            { value: 'data', label: tx('Comps with stats', 'Đội có số liệu') },
            { value: 'build', label: tx('Suggested comps', 'Đội gợi ý') },
          ]}
          className="mb-2.5"
        />
        <div
          id={PANEL_ID}
          role="tabpanel"
          aria-labelledby={`${PANEL_ID}-${view}`}
          aria-busy={working || reloading}
          // The last answer dims only when the next one takes long enough to notice
          className={`transition-opacity ${working ? 'opacity-60 delay-200 duration-150' : 'duration-0'}`}
        >
          <AnswerIsNewContext value={changed}>{answer}</AnswerIsNewContext>
        </div>
      </div>
    </div>
  );
}

/** "Chép link": the address bar carries the picks, the tab and the rank; the server is named even when it is the default, or
 *  a friend abroad would see their own server's comps */
const CopyLinkButton: React.FC<{ region: StatsRegion }> = ({ region }) => {
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const copy = useCallback(async () => {
    const url = new URL(window.location.href);
    url.searchParams.set('region', regionToUrlParam(region) ?? region);
    if (!(await copyText(url.toString()))) return;
    track('emblem_share');
    setCopied(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setCopied(false), COPIED_MS);
  }, [region]);
  return (
    // Phones: icon only beside the title (DESIGN: "On phones Hướng dẫn / Chép link are icon-only")
    <button
      type="button"
      onClick={() => void copy()}
      className="touch-hit inline-flex h-11 w-11 shrink-0 items-center justify-center gap-1.5 rounded-[8px] bg-[#1F222B] text-[12px] font-semibold text-[#E5E7EB] transition-colors hover:bg-[#262A34] sm:h-9 sm:w-auto sm:px-3 cursor-pointer"
    >
      {copied ? <CheckIcon className="h-3.5 w-3.5 text-[#10B981]" /> : <LinkIcon className="h-3.5 w-3.5 text-[#9CA3AF]" />}
      <span className="max-sm:sr-only">{copied ? tx('Link copied', 'Đã chép link') : tx('Copy link', 'Chép link')}</span>
    </button>
  );
};

export default function EmblemLabPage(props: EmblemLabPageProps) {
  const { locale } = useLanguage();
  const setNumber = useActiveSetNumber();
  // getEmblemRules caches per loaded dataset, so asking on every render is a lookup
  const rules = supportsEmblemLab(setNumber) ? getEmblemRules(setNumber) : null;
  return (
    <section data-emblem-lab className="pb-2">
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-tft-display text-[22px] leading-tight text-[#F3F4F6] sm:text-[26px]">{EMBLEM_LAB_LABEL[locale]}</h1>
          <p className="mt-1 text-[13px] text-[#9CA3AF]">
            {tx(
              'Pick up to 3 emblems you have or are about to build: which comp to play, and who holds them.',
              'Chọn tối đa 3 ấn đang có hoặc sắp ghép để xem chơi đội nào, ai cầm ấn.'
            )}
          </p>
        </div>
        {rules && <CopyLinkButton region={props.region} />}
      </header>
      {rules ? (
        <EmblemLab key={setNumber} rules={rules} {...props} />
      ) : (
        <TacticalStateView variant="unavailable" title={tx('Emblem picks cover the live set only.', 'Chỉ có số liệu ấn cho mùa đang chạy.')} />
      )}
    </section>
  );
}
