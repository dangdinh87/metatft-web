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
import { EMBLEM_FINDER, emblemOverview, findEmblemComps } from '../../lib/emblem-lab/emblem-finder';
import { canonicalEmblemId, getEmblemRules, type EmblemRules } from '../../lib/emblem-lab/emblem-rules';
import { readEmblemSelection, readEmblemView, writeEmblemSelection, writeEmblemView, type EmblemLabView } from '../../lib/emblem-lab/url-state';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { EMBLEM_LAB_LABEL } from '../../lib/seo/emblem-lab-link';
import { useActiveSetNumber } from '../../lib/sets/use-active-set';
import { COPIED_MS, copyText } from '../../lib/ui/copy-text';
import type { StatsRegion } from '../../types/tft';
import { CheckIcon, LinkIcon } from '../common/ui-icons';
import type { RankFilter } from '../Navbar';
import { riseIn } from '../builder/builder-motion';
import { EmblemPoolContext, emblemLabPool } from '../comps/emblem-pool';
import { TacticalStateView } from '../primitives/TacticalStateView';
import { TftSegmented } from '../primitives/TftSegmented';
import type { OpenBuilder } from './emblem-comp-row';
import { EmblemOverview } from './emblem-overview';
import { copiesOf, EmblemGrid, EmblemRow, SelectedEmblemsBar, type PickerGroup } from './emblem-picker';
import { EmblemListSkeleton, EmblemResults, LIST_FRAME } from './emblem-results';
import { useItemPickRates, useLiveComps } from './use-emblem-lab-data';
import { track } from '../../lib/track';

export interface EmblemLabPageProps {
  region: StatsRegion;
  /** Server and rank are the tier list's (no picker here, owner 22/12: 'bỏ rank và hạng'); kept for the route's props */
  onRegionChange: (region: StatsRegion) => void;
  rankFilter: RankFilter;
  onRankFilterChange: (rank: RankFilter) => void;
  onOpenInBuilder: OpenBuilder;
}

/** Tab 2 "Tự xếp đội" (the generator, its rows and the AI call) loads only when opened */
const EmblemAutoBuild = lazy(() => import('./emblem-auto-build'));

/** The two-column layout starts here (Tailwind lg); below it the grid folds into one row after a pick */
const WIDE_QUERY = '(min-width: 1024px)';
/** How long "Tối đa 3 ấn" stays up */
const TOAST_MS = 1800;

/**
 * Picker groups in the set's order (Spatula, Frying Pan, drop only), each sorted by how often the emblem is built on
 * this server and rank, most first. The sort is stable, so ties and pick rates that did not load keep the rules' name
 * order.
 */
function orderGroups(rules: EmblemRules, rates: ReadonlyMap<string, number>): PickerGroup[] {
  const rate = new Map<string, number>();
  for (const [rawId, pickRate] of rates) {
    const id = canonicalEmblemId(rules, rawId);
    if (id) rate.set(id, Math.max(rate.get(id) ?? 0, pickRate));
  }
  return rules.groups.map((group) => ({
    componentId: group.componentId,
    emblems: [...group.emblems].sort((a, b) => (rate.get(b.id) ?? -1) - (rate.get(a.id) ?? -1)),
  }));
}

function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function EmblemLab({
  rules,
  region,
  rankFilter,
  onOpenInBuilder,
}: EmblemLabPageProps & { rules: EmblemRules }) {
  const { lang } = useLanguage();
  const [selection, setSelection] = useState<string[]>(() => readEmblemSelection(window.location.search, rules));
  // "Đội có số liệu" (real games, tab 1) or "Tự xếp đội" (assembled, tab 2): `?view=build`, kept by "Chép link"
  const [view, setView] = useState<EmblemLabView>(() => readEmblemView(window.location.search));
  const changeView = (next: EmblemLabView) => {
    setView(next);
    window.history.replaceState(window.history.state, '', writeEmblemView(new URL(window.location.href), next));
  };
  // One-column layouts: the grid opened again from the row after a pick
  const [gridOpen, setGridOpen] = useState(false);
  const [toast, setToast] = useState(false);
  const toastTimer = useRef<number | undefined>(undefined);
  // Leaving the page with the toast up: no state set after unmount
  useEffect(() => () => window.clearTimeout(toastTimer.current), []);
  const pickerRef = useRef<HTMLElement>(null);
  const resultsRef = useRef<HTMLDivElement>(null);

  const live = useLiveComps(region, rankFilter, lang);
  const pickRates = useItemPickRates(region, rankFilter, lang);
  // The grid order is frozen at the first pick: pick rates landing (or a server switch) must not move a tile
  // from under a finger that is about to tap it
  const [frozenRates, setFrozenRates] = useState<ReadonlyMap<string, number> | null>(null);
  const groups = useMemo(() => orderGroups(rules, frozenRates ?? pickRates), [rules, frozenRates, pickRates]);

  // The comps the tier list lists, in its order (the payload merged with the bundled guides as there, so ties keep the
  // same order and owner-picked comps count): a comp it hides (too few games, rarely played) is no answer here either.
  // The rows' drawers rank their "Ấn hay ghép" over this same list (emblem-pool.ts)
  const comps = useMemo(() => (live.view ? emblemLabPool(live.view.comps) : []), [live.view]);
  // The tile lights up in the tap's own frame; the answer (search + a list of comp rows) follows in a render that
  // taps can interrupt. In one go they held a phone 290–340 ms per emblem (4× CPU, 28/12/2026).
  const answered = useDeferredValue(selection);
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

  /** The URL follows the picks, and only them (replace: picking is not navigation) */
  const changeSelection = (next: string[]) => {
    setSelection(next);
    window.history.replaceState(window.history.state, '', writeEmblemSelection(new URL(window.location.href), next));
  };

  // After the first pick the answer must be on screen: on one column the picker (folded to a row) with the list
  // right under it, on two columns the list (the picker column stays put). A pick from the overview table, far
  // down the page, needs this most.
  const bringAnswerIntoView = () => {
    window.requestAnimationFrame(() => {
      const target = window.matchMedia(WIDE_QUERY).matches ? resultsRef.current : pickerRef.current;
      if (!target) return;
      const { top } = target.getBoundingClientRect();
      if (top < 0 || top > window.innerHeight * 0.6) {
        target.scrollIntoView({ block: 'start', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
      }
    });
  };

  const add = (id: string) => {
    if (selection.length >= EMBLEM_FINDER.maxEmblems) {
      setToast(true);
      window.clearTimeout(toastTimer.current);
      toastTimer.current = window.setTimeout(() => setToast(false), TOAST_MS);
      return;
    }
    if (!frozenRates) setFrozenRates(pickRates);
    changeSelection([...selection, id]);
    if (selection.length === 0) bringAnswerIntoView();
  };

  // Stable, so the overview below is not rebuilt with every pick
  const addRef = useRef(add);
  addRef.current = add;
  const pick = useCallback((id: string) => addRef.current(id), []);

  const removeOne = (id: string) => {
    const at = selection.lastIndexOf(id);
    const next = selection.filter((_, i) => i !== at);
    changeSelection(next);
    if (next.length === 0) setGridOpen(false);
  };

  const clearAll = () => {
    changeSelection([]);
    setGridOpen(false);
  };

  // One column, something picked, grid not reopened: the row stands in for the grid
  const folded = selection.length > 0 && !gridOpen;
  const reloading = live.loading && live.view !== null;

  // One element per answer: a pick re-renders the picker, and this only when its own inputs change
  const { failed, retry } = live;
  const hasView = live.view !== null;
  const answer = useMemo(
    () =>
      failed ? (
        <div className={LIST_FRAME}>
          <TacticalStateView
            variant="unavailable"
            title={tx('Could not load comp stats.', 'Chưa tải được số liệu đội hình.')}
            actionLabel={tx('Retry', 'Thử lại')}
            onAction={retry}
          />
        </div>
      ) : !hasView ? (
        <EmblemListSkeleton />
      ) : view === 'build' ? (
        <Suspense fallback={<EmblemListSkeleton />}>
          <EmblemAutoBuild pool={comps} rules={rules} selection={answered} region={region} rankFilter={rankFilter} reloading={reloading} onOpenInBuilder={onOpenInBuilder} />
        </Suspense>
      ) : result ? (
        <EmblemPoolContext.Provider value={comps}>
          <EmblemResults
            key={answered.join(',')}
            result={result}
            selection={answered}
            rules={rules}
            reloading={reloading}
            onOpenInBuilder={onOpenInBuilder}
            region={region}
            emptyFallback={
              <Suspense fallback={<EmblemListSkeleton />}>
                <EmblemAutoBuild pool={comps} rules={rules} selection={answered} region={region} rankFilter={rankFilter} reloading={reloading} onOpenInBuilder={onOpenInBuilder} />
              </Suspense>
            }
          />
        </EmblemPoolContext.Provider>
      ) : (
        overview && <EmblemOverview rows={overview.rows} status={overview.status} reloading={reloading} onPick={pick} />
      ),
    [failed, retry, hasView, view, comps, rules, answered, region, rankFilter, reloading, onOpenInBuilder, result, overview, pick]
  );

  return (
    <>
      {/* One column at every width: the picker as a band on top (its three groups side by side on desktop), then the
          answer at the tier list's full width, so its rows are the tier list's own rows */}
      <div className="mt-2.5 flex flex-col gap-3">
        <aside ref={pickerRef} aria-label={tx('Pick emblems', 'Chọn ấn')} className="min-w-0 space-y-2.5 scroll-mt-28">
          <div className="mx-auto w-full lg:max-w-[760px]">
            <SelectedEmblemsBar
              selection={selection}
              emblemById={rules.emblemById}
              onRemoveOne={removeOne}
              onClear={clearAll}
              slots={EMBLEM_FINDER.maxEmblems}
            />
          </div>
          {folded && (
            <EmblemRow
              emblems={groups.flatMap((group) => group.emblems)}
              counts={counts}
              onAdd={add}
              onExpand={() => setGridOpen(true)}
              className="lg:hidden"
            />
          )}
          <EmblemGrid
            groups={groups}
            counts={counts}
            onAdd={add}
            onCollapse={selection.length > 0 ? () => setGridOpen(false) : undefined}
            className={folded ? 'max-lg:hidden' : ''}
          />
        </aside>

        <div ref={resultsRef} className="min-w-0 scroll-mt-28">
          <div className="mb-2.5 flex flex-wrap items-center gap-x-5 gap-y-2">
            <TftSegmented<EmblemLabView>
              value={view}
              onChange={changeView}
              size="md"
              ariaLabel={tx('Results', 'Kết quả')}
              options={[
                { value: 'data', label: tx('Comps with games', 'Đội có số liệu') },
                { value: 'build', label: tx('Build a comp', 'Tự xếp đội') },
              ]}
            />
          </div>
          {answer}
        </div>
      </div>

      <AnimatePresence>
        {toast && (
          <motion.p
            role="status"
            {...riseIn}
            className="fixed bottom-6 left-1/2 z-40 -translate-x-1/2 rounded-[8px] bg-[#1F222B] px-3 py-2 text-[13px] text-[#E5E7EB] shadow-lg"
          >
            {tx('Up to {n} emblems', 'Tối đa {n} ấn', { n: EMBLEM_FINDER.maxEmblems })}
          </motion.p>
        )}
      </AnimatePresence>
    </>
  );
}

/** "Chép link": the address bar already carries the picks, the server and the rank */
const CopyLinkButton: React.FC = () => {
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const copy = useCallback(async () => {
    if (!(await copyText(window.location.href))) return;
    track('emblem_share');
    setCopied(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setCopied(false), COPIED_MS);
  }, []);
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
    <section data-emblem-lab className="pb-10">
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-tft-display text-[22px] leading-tight text-[#F3F4F6] sm:text-[26px]">{EMBLEM_LAB_LABEL[locale]}</h1>
          <p className="mt-1 text-[13px] text-[#9CA3AF]">
            {tx(
              'Pick the emblems you have, up to 3. Comps are ranked by recent ranked games.',
              'Chọn ấn đang có, tối đa 3. Đội hình xếp theo trận rank gần đây.'
            )}
          </p>
        </div>
        {rules && <CopyLinkButton />}
      </header>
      {rules ? (
        <EmblemLab key={setNumber} rules={rules} {...props} />
      ) : (
        <TacticalStateView variant="unavailable" title={tx('Emblem picks cover the live set only.', 'Chỉ có số liệu ấn cho mùa đang chạy.')} />
      )}
    </section>
  );
}
