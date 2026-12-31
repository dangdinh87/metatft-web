/**
 * The comps for the picked emblems: the tier list's own rows (CompLedgerRow: crests counted with the emblems on, wearers
 * on an amber plate, its Rất hợp / Hợp / Tạm chip, the drawer on click) with the Emblem Lab note under each lineup (6
 * rows, then "Xem thêm"), the comps the site suggests when no comp uses the picks, the notes the finder hands back
 * (numbers not built yet, no comp uses every pick, who cannot take an emblem), and the row-shaped skeleton of the first
 * load.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { champById, itemById, traitById } from '../../data/gameData';
import type { EmblemRules } from '../../lib/emblem-lab/emblem-rules';
import type { EmblemCompRow, EmblemFinderResult } from '../../lib/emblem-lab/types';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { joinNames } from '../../lib/i18n/join-names';
import { tx } from '../../lib/i18n/tx';
import { DelayedReveal, FrameProgressBar, LoadingStatus, Skeleton, SkeletonLine } from '../primitives/loading-states';
import { CompLedgerRow } from '../comps/MetaCompsPage';
import { useCompShare } from '../comps/use-comp-share';
import { EMBLEM_PLANNER_PARAMS } from '../../lib/emblem-lab/url-params';
import { buildSitePath } from '../../lib/seo/site-routes';
import { regionToUrlParam, type MetaComp, type StatsRegion } from '../../types/tft';
import { EmblemRowNote, emblemTraitMarks, emblemWearers, liftedTraits, type OpenBuilder } from './emblem-comp-row';
import { useAnswerAnnouncement } from './use-answer-announcement';

/** Rows before "Xem thêm": the first screen of a desktop list */
const FIRST_ROWS = 6;
/** Fewer rows than this under the button are not worth a tap: they show at once */
const MIN_HIDDEN_ROWS = 3;
/** history.state key: the list was opened in full, so Back from a comp or the builder finds the same rows */
const SHOW_ALL_STATE = 'emblemShowAll';

export const LIST_FRAME = 'relative overflow-hidden rounded-[10px] border border-white/[0.08] bg-[#181B22]';

const Note: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <p className="text-[12.5px] leading-snug text-[#9CA3AF]">
    {children}
  </p>
);

/** "Chưa có đội phổ biến nào dùng Ấn Pháp Sư ở máy chủ này." */
function noCompSentence(selection: readonly string[], name: (id: string) => string): string {
  const distinct = [...new Set(selection)];
  return distinct.length === 1
    ? tx('No popular comp uses {name} on this server yet.', 'Chưa có đội phổ biến nào dùng {name} ở máy chủ này.', {
        name: name(distinct[0]),
      })
    : tx('No popular comp uses these emblems on this server yet.', 'Chưa có đội phổ biến nào dùng các ấn này ở máy chủ này.');
}

export const EmblemResults: React.FC<{
  result: EmblemFinderResult;
  selection: readonly string[];
  rules: EmblemRules;
  /** Another server or rank is loading: keep the rows, run the bar */
  reloading: boolean;
  onOpenInBuilder: OpenBuilder;
  region: StatsRegion;
  /** Shown under a one-line note when no comp runs the picks: the comps the site suggests for them */
  emptyFallback: React.ReactNode;
}> = ({ result, selection, rules, reloading, onOpenInBuilder, region, emptyFallback }) => {
  const { locName, lang, locale } = useLanguage();
  const [showAll, setShowAll] = useState(() => window.history.state?.[SHOW_ALL_STATE] === selection.join(','));
  const listRef = useRef<HTMLUListElement>(null);
  const showRest = () => {
    setShowAll(true);
    window.history.replaceState({ ...window.history.state, [SHOW_ALL_STATE]: selection.join(',') }, '');
  };
  // The button is gone once pressed: the first row it brought takes the focus it held
  const wasFull = useRef(showAll);
  useEffect(() => {
    if (!showAll || wasFull.current) return;
    wasFull.current = true;
    listRef.current?.children[FIRST_ROWS]?.querySelector<HTMLElement>('a, button')?.focus({ preventScroll: true });
  }, [showAll]);
  // The tier list row's own state: one open comp, "copied" ticks on the code and link buttons
  const [openId, setOpenId] = useState<string | null>(null);
  const { copiedId: copiedShareId, openShare, shareDialog } = useCompShare({ region, lang, place: 'emblem_lab' });
  const toggle = useCallback((id: string) => setOpenId((prev) => (prev === id ? null : id)), []);
  // The tier list's own "Chia sẻ" for the comp; stable, as CompLedgerRow is memoized. Its link is the comps page in
  // this locale's path, the rank kept from this page's URL (App writes it there), the server always named, VN2
  // included (audit 10/12/2026 P2-31: opened abroad, the visitor's IP default must not swap in another server's numbers)
  const onShareLink = useCallback(
    (comp: MetaComp) => {
      const url = new URL(window.location.href);
      url.pathname = buildSitePath({ lang: locale, tab: 'comps', detail: null }).pathname;
      url.hash = '';
      for (const key of EMBLEM_PLANNER_PARAMS) url.searchParams.delete(key);
      url.searchParams.set('tab', 'comps');
      url.searchParams.set('comp', comp.id);
      url.searchParams.set('region', regionToUrlParam(region) ?? region);
      if (lang === 'en') url.searchParams.set('lang', 'en');
      openShare(comp, url.toString());
    },
    [lang, locale, openShare, region],
  );
  const { rows, status, notes } = result;
  const emblemName = (id: string) => locName(itemById.get(id)) || id;
  const hasData = rows.length > 0;
  const shown = showAll || rows.length < FIRST_ROWS + MIN_HIDDEN_ROWS ? rows : rows.slice(0, FIRST_ROWS);
  const lead = rows[0];
  const leadHolder = lead?.fits.find((fit) => fit.holderId)?.holderId;
  // With no row, the suggested comps below say what they found (emblem-auto-build.tsx)
  useAnswerAnnouncement(
    lead
      ? [
          tx('{n} comps, first {name}', '{n} đội, đầu tiên {name}', { n: rows.length, name: locName(lead.comp) }),
          ...(leadHolder ? [tx('{unit} holds the emblem', '{unit} cầm ấn', { unit: locName(champById.get(leadHolder)) || leadHolder })] : []),
        ].join(', ')
      : null,
  );

  // Every unit of the set with the trait, so a name left out can be read as "this one can". The parenthesis stays whole
  // and with the last name (390px split it in two)
  const natives = notes.natives
    .filter((entry) => entry.unitIds.length > 0)
    .map((entry) => (
      <Note key={entry.emblemId}>
        {tx('Cannot hold {emblem}: {units} (already {trait})', 'Không cầm được {emblem}: {units}\u00a0(đã\u00a0có\u00a0sẵn\u00a0{trait})', {
          emblem: emblemName(entry.emblemId),
          units: joinNames(entry.unitIds.map((id) => locName(champById.get(id)) || id), locale),
          trait: locName(traitById.get(rules.emblemById.get(entry.emblemId)!.traitId)).replace(/ /g, '\u00a0'),
        })}
      </Note>
    ));

  // What Emblem Lab adds to each row, built once per answer (not on every open / copy tick)
  const decorations = useMemo(
    () =>
      new Map(
        rows.map((row) => [
          row.comp.id,
          {
            wearers: emblemWearers(row),
            matchedTraits: liftedTraits(row),
            traitMarks: emblemTraitMarks(row, rules, locName),
            note: <EmblemRowNote row={row} rules={rules} onOpenInBuilder={onOpenInBuilder} />,
          },
        ]),
      ),
    [rows, rules, locName, onOpenInBuilder],
  );

  // The tier list's row, with its fit chip for the same picks
  const ledgerRow = (row: EmblemCompRow) => {
    const extra = decorations.get(row.comp.id)!;
    return (
      <li key={row.comp.id} data-emblem-row={row.comp.id} data-emblem-kind="data">
        <CompLedgerRow
          comp={row.comp}
          lang={lang}
          itemFit={row.itemFit}
          lineup={row.board}
          wearers={extra.wearers}
          matchedTraits={extra.matchedTraits}
          traitMarks={extra.traitMarks}
          note={extra.note}
          expanded={openId === row.comp.id}
          isShareCopied={copiedShareId === row.comp.id}
          onToggle={toggle}
          copyPlace="emblem_lab"
          onShareLink={onShareLink}
          isPinned={false}
          onOpenInBuilder={onOpenInBuilder}
        />
      </li>
    );
  };

  return (
    <div className="space-y-2.5">
      {shareDialog}
      <h2 className="sr-only">{tx('Comps for your emblems', 'Đội hình hợp ấn đã chọn')}</h2>
      {/* Not built yet is never "no comp uses it": the bracket simply predates the item counts */}
      {status === 'no-data-yet' && <Note>{tx('Emblem numbers are being updated.', 'Số liệu ấn đang cập nhật.')}</Note>}
      {notes.noCompUsesAll && hasData && (
        <Note>
          {tx('No comp uses all {n} emblems. The best fits come first.', 'Chưa đội nào dùng cả {n} ấn. Đội hợp hơn xếp trước.', {
            // Distinct emblems: two Ấn Pentakill + Ấn Đồ Tể are 2 emblems
            n: new Set(selection).size,
          })}
        </Note>
      )}
      {hasData ? (
        <div className="relative">
          <FrameProgressBar active={reloading} label={tx('Loading comps', 'Đang tải đội hình')} />
          {/* The tier list's rows, each its own block as there (owner 21/12/2026: "tách bạch các đội hình") */}
          <ul ref={listRef} className="comp-rows space-y-1.5">{shown.map(ledgerRow)}</ul>
          {shown.length < rows.length && (
            <button
              type="button"
              onClick={showRest}
              className="mt-2 h-11 w-full rounded-[10px] border border-white/[0.08] bg-[#181B22] text-[13px] font-semibold text-[#E5E7EB] transition-colors hover:bg-[#1F222B] cursor-pointer"
            >
              {tx('Show {n} more comps', 'Xem thêm {n} đội', { n: rows.length - shown.length })}
            </button>
          )}
        </div>
      ) : (
        // No comp runs these emblems: say so in one line, then the comps the site suggests for them (owner 22/12: "nếu
        // ko có thì show gợi ý tự động chứ")
        <div className="space-y-3">
          {status !== 'no-data-yet' && <Note>{noCompSentence(selection, emblemName)}</Note>}
          {emptyFallback}
        </div>
      )}
      {natives}
    </div>
  );
};

/** First load: rows shaped like the real ones (tier, name, emblem line, lineup, two numbers) */
export const EmblemListSkeleton: React.FC = () => (
  <DelayedReveal className={LIST_FRAME}>
    <LoadingStatus label={tx('Loading comps', 'Đang tải đội hình')} />
    {[0, 1, 2, 3, 4].map((i) => (
      <div key={i} className="border-b border-white/[0.06] px-3 py-3 last:border-b-0 sm:px-4">
        <div className="flex items-start gap-3">
          <Skeleton className="h-8 w-8 rounded-[6px]" />
          <div className="min-w-0 flex-1 space-y-2 pt-0.5">
            <SkeletonLine className={['w-44', 'w-36', 'w-52', 'w-40', 'w-48'][i]} />
            <SkeletonLine className={['w-64', 'w-56', 'w-60', 'w-52', 'w-64'][i]} />
          </div>
          <Skeleton className="h-9 w-24 rounded-[6px]" />
        </div>
        <div className="mt-3 flex gap-1 sm:pl-11">
          {Array.from({ length: 8 }, (_, k) => (
            <Skeleton key={k} className="h-9 w-9 shrink-0 rounded-[6px]" />
          ))}
        </div>
      </div>
    ))}
  </DelayedReveal>
);
