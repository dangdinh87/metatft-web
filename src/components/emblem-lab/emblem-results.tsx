/**
 * The comps for the picked emblems: the tier list's own rows (CompLedgerRow: crests counted with the emblems on, wearers
 * on an amber plate, its Rất hợp / Hợp / Tạm chip, the drawer on click) with the Emblem Lab note under each lineup (6
 * rows, then "Xem thêm"), then the "Gợi ý" rows in a section of their own, the notes the finder hands back (numbers not
 * built yet, no comp uses every pick, who cannot take an emblem), and the row-shaped skeleton of the first load.
 */
import React, { useCallback, useMemo, useState } from 'react';
import { champById, itemById } from '../../data/gameData';
import type { EmblemRules } from '../../lib/emblem-lab/emblem-rules';
import type { EmblemCompRow, EmblemFinderResult } from '../../lib/emblem-lab/types';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { DelayedReveal, FrameProgressBar, LoadingStatus, Skeleton, SkeletonLine } from '../primitives/loading-states';
import { TacticalStateView } from '../primitives/TacticalStateView';
import { CompLedgerRow } from '../comps/MetaCompsPage';
import { EMBLEM_PLANNER_PARAMS } from '../../lib/emblem-lab/url-params';
import { buildSitePath } from '../../lib/seo/site-routes';
import { COPIED_MS, copyText } from '../../lib/ui/copy-text';
import { regionToUrlParam, type MetaComp, type StatsRegion } from '../../types/tft';
import { encodeRiotTeamCode } from '../../utils/boardCodec';
import { EmblemRowNote, emblemTraitMarks, emblemWearers, liftedTraits, type OpenBuilder } from './emblem-comp-row';
import { track } from '../../lib/track';
import { rememberPlayingComp } from '../../lib/playing-comp';

/** Rows before "Xem thêm": the first screen of a desktop list */
const FIRST_ROWS = 6;
/** Names in the "Không nhận …" line: enough to recognize the trait's units */
const MAX_NATIVE_NAMES = 6;

export const LIST_FRAME = 'relative overflow-hidden rounded-[10px] border border-white/[0.08] bg-[#181B22]';

const Note: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <p role="status" className="text-[12.5px] leading-snug text-[#9CA3AF]">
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
  /** Shown under a one-line note when no comp runs the picks: the comps the site builds for them */
  emptyFallback?: React.ReactNode;
}> = ({ result, selection, rules, reloading, onOpenInBuilder, region, emptyFallback }) => {
  const { locName, lang, locale } = useLanguage();
  const [showAll, setShowAll] = useState(false);
  // The tier list row's own state: one open comp, "copied" ticks on the code and link buttons
  const [openId, setOpenId] = useState<string | null>(null);
  const [copiedCodeId, setCopiedCodeId] = useState<string | null>(null);
  const [copiedShareId, setCopiedShareId] = useState<string | null>(null);
  const toggle = useCallback((id: string) => setOpenId((prev) => (prev === id ? null : id)), []);
  // Stable callbacks and per-row props (below): CompLedgerRow is memoized, and a "Đã chép" tick or an opened row
  // should re-render that row only, as on the tier list
  const flash = useCallback((set: React.Dispatch<React.SetStateAction<string | null>>, id: string) => {
    set(id);
    window.setTimeout(() => set((prev) => (prev === id ? null : prev)), COPIED_MS);
  }, []);
  // The game code carries champions only, so the comp's own board gives the same code as the emblem board
  const onCopyCode = useCallback(
    (comp: MetaComp) => {
      void copyText(encodeRiotTeamCode(comp.units)).then((ok) => {
        if (!ok) return;
        track('comp_copy_code', { place: 'emblem_lab', item: comp.id });
        rememberPlayingComp(comp.id);
        flash(setCopiedCodeId, comp.id);
      });
    },
    [flash],
  );
  // The tier list's own "Chép link" for the comp: the comps page in this locale's path, the rank kept from this page's
  // URL (App writes it there), the server always named, VN2 included (audit 10/12/2026 P2-31: opened abroad, the
  // visitor's IP default must not swap in another server's numbers)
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
      void copyText(url.toString()).then((ok) => {
        if (!ok) return;
        track('comp_share', { place: 'emblem_lab', item: comp.id });
        flash(setCopiedShareId, comp.id);
      });
    },
    [flash, lang, locale, region],
  );
  const { rows, suggestions, status, notes } = result;
  const emblemName = (id: string) => locName(itemById.get(id)) || id;
  const hasData = rows.length > 0;
  const shown = showAll ? rows : rows.slice(0, FIRST_ROWS);

  // The parenthesis stays whole and with the last name (390px split it as "(đã có" / "tộc)")
  const natives = notes.natives
    .filter((entry) => entry.unitIds.length > 0)
    .map((entry) => (
      <Note key={entry.emblemId}>
        {tx('Cannot take {emblem}: {units} (already have the trait)', 'Không nhận {emblem}: {units}\u00a0(đã\u00a0có\u00a0tộc)', {
          emblem: emblemName(entry.emblemId),
          units: entry.unitIds
            .slice(0, MAX_NATIVE_NAMES)
            .map((id) => locName(champById.get(id)) || id)
            .join(', '),
        })}
      </Note>
    ));

  // What Emblem Lab adds to each row, built once per answer (not on every open / copy tick)
  const decorations = useMemo(
    () =>
      new Map(
        [...rows, ...suggestions].map((row) => [
          row.comp.id,
          {
            wearers: emblemWearers(row),
            matchedTraits: liftedTraits(row),
            traitMarks: emblemTraitMarks(row, rules, locName),
            note: <EmblemRowNote row={row} rules={rules} onOpenInBuilder={onOpenInBuilder} />,
          },
        ]),
      ),
    [rows, suggestions, rules, locName, onOpenInBuilder],
  );

  // The tier list's row; a data row also gets the tier list's fit chip for the same picks
  const ledgerRow = (row: EmblemCompRow) => {
    const extra = decorations.get(row.comp.id)!;
    return (
      <li key={row.comp.id} data-emblem-row={row.comp.id} data-emblem-kind={row.kind}>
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
          isCodeCopied={copiedCodeId === row.comp.id}
          isShareCopied={copiedShareId === row.comp.id}
          onToggle={toggle}
          onCopyCode={onCopyCode}
          onShareLink={onShareLink}
          isPinned={false}
          onOpenInBuilder={onOpenInBuilder}
          region={region}
        />
      </li>
    );
  };

  return (
    <div className="space-y-2.5">
      <h2 className="sr-only">{tx('Comps for your emblems', 'Đội hình hợp ấn đã chọn')}</h2>
      {/* Not built yet is never "no comp uses it": the bracket simply predates the item counts */}
      {status === 'no-data-yet' && (hasData || suggestions.length > 0) && (
        <Note>{tx('Emblem numbers are being updated.', 'Số liệu ấn đang cập nhật.')}</Note>
      )}
      {status === 'ok' && !hasData && <Note>{noCompSentence(selection, emblemName)}</Note>}
      {notes.noCompUsesAll && hasData && (
        <Note>
          {tx('No comp uses all {n} emblems. The best fits come first.', 'Chưa đội nào dùng cả {n} ấn. Đội hợp hơn xếp trước.', {
            // Distinct emblems: two Ấn Pentakill + Ấn Đồ Tể are 2 emblems
            n: new Set(selection).size,
          })}
        </Note>
      )}

      {!hasData && suggestions.length === 0 && status !== 'no-data-yet' && emptyFallback ? (
        // No comp runs these emblems: say so in one line, then the comps the site builds for them (owner 22/12: "nếu
        // ko có thì show gợi ý tự động chứ")
        <div className="space-y-3">
          <Note>{noCompSentence(selection, emblemName)}</Note>
          {emptyFallback}
        </div>
      ) : !hasData && suggestions.length === 0 ? (
        <div className={LIST_FRAME}>
          <FrameProgressBar active={reloading} />
          {status === 'no-data-yet' ? (
            <TacticalStateView variant="empty-cache" title={tx('Emblem numbers are being updated.', 'Số liệu ấn đang cập nhật.')} />
          ) : (
            <TacticalStateView variant="empty-search" title={noCompSentence(selection, emblemName)} />
          )}
        </div>
      ) : (
        <div className="relative space-y-4">
          <FrameProgressBar active={reloading} label={tx('Loading comps', 'Đang tải đội hình')} />
          {hasData && (
            // The tier list's rows, each its own block as there (owner 21/12/2026: "tách bạch các đội hình")
            <div>
              <ul className="space-y-1.5">{shown.map(ledgerRow)}</ul>
              {!showAll && rows.length > FIRST_ROWS && (
                <button
                  type="button"
                  onClick={() => setShowAll(true)}
                  className="mt-2 h-11 w-full rounded-[10px] border border-white/[0.08] bg-[#181B22] text-[13px] font-semibold text-[#E5E7EB] transition-colors hover:bg-[#1F222B] cursor-pointer"
                >
                  {tx('Show more', 'Xem thêm')}
                </button>
              )}
            </div>
          )}
          {/* Rule rows never mix with the numbers: their own section, below every data row */}
          {suggestions.length > 0 && (
            <section className="space-y-1.5">
              <h3 className="text-[12px] font-semibold text-[#9CA3AF]">
                {tx('Suggested from traits, not from game numbers', 'Gợi ý theo tộc hệ, không dựa trên số liệu trận')}
              </h3>
              <ul className="space-y-1.5">{suggestions.map(ledgerRow)}</ul>
            </section>
          )}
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
