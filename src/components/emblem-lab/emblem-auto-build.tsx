/**
 * Emblem Lab tab 2 "Tự xếp đội" (`?view=build`, lazy chunk): comps assembled for the picked emblems even when no comp
 * of the server runs them (owner 22/12/2026: "thêm 1 tab tự web sinh ra đội hình phù hợp, có thể dùng AI"; "thử cả 2").
 * Two blocks side by side in one list so the owner can compare:
 * - "Máy ráp": src/lib/emblem-lab/emblem-autobuild.ts in the browser, from the real comps of the page's server and
 *   rank, on every pick;
 * - "AI ráp": a button, POST /api/emblem-lab/ai-build (the model proposes, the server checks the rules and counts).
 * Rows are the tier list's own (CompLedgerRow `generated`: a "Ráp" / "AI" strip, no stats, no drawer), the holders
 * ringed and wearing the emblem, the crests counted after the emblems. Every row says it is a suggestion and what it is
 * built from (owner: a "Gợi ý" label says its source).
 */
import React, { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { champById, itemById, traitById } from '../../data/gameData';
import type { AiBuildResponse, AiBuiltComp } from '../../lib/emblem-lab/ai-build';
import { autoBuildComps, type AutoBuildComp, type AutoCopyEffect, type AutoSwap } from '../../lib/emblem-lab/emblem-autobuild';
import type { EmblemRules } from '../../lib/emblem-lab/emblem-rules';
import type { EmblemBoardUnit, EmblemTraitStep } from '../../lib/emblem-lab/types';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { COPIED_MS, copyText } from '../../lib/ui/copy-text';
import type { BoardUnit, MetaComp, StatsRegion } from '../../types/tft';
import { encodeRiotTeamCode } from '../../utils/boardCodec';
import { ExternalLinkIcon } from '../common/ui-icons';
import { TIER_STRIP_W } from '../comps/comp-list-ui';
import { CompLedgerRow } from '../comps/MetaCompsPage';
import { ButtonSpinner, FrameProgressBar, LoadingStatus, Skeleton } from '../primitives/loading-states';
import { EmblemName, NoteLine, stepText, type OpenBuilder } from './emblem-comp-row';
import { EmblemHolderName } from './emblem-holder';
import { track } from '../../lib/track';

/** One assembled comp, from either builder */
interface GeneratedRow {
  by: 'machine' | 'ai';
  comp: MetaComp;
  board: EmblemBoardUnit[];
  copies: Array<{ emblemId: string; holderId?: string; effect: AutoCopyEffect }>;
  steps: EmblemTraitStep[];
  /** The real comp it starts from */
  seedName?: string;
  swaps?: AutoSwap[];
  addAt9?: AutoBuildComp['addAt9'];
  explain?: string;
}

/** The client gives the AI this long, a little over the server's own deadline */
const AI_TIMEOUT_MS = 32_000;

/**
 * The row's comp: a MetaComp the tier list row can draw, named after the trait the emblems lift (else the frame's first
 * trait) and the first carry, so it never reads as the real comp it came from. No numbers: it has no games.
 */
function generatedComp(id: string, board: readonly EmblemBoardUnit[], steps: readonly EmblemTraitStep[], carries: readonly string[], seed?: MetaComp): MetaComp {
  const traitId = steps[0]?.traitId;
  const trait = traitId ? traitById.get(traitId) : undefined;
  const carryId = carries.find((c) => board.some((u) => u.champId === c))
    ?? [...board].sort((a, b) => (champById.get(b.champId)?.cost ?? 0) - (champById.get(a.champId)?.cost ?? 0))[0]?.champId;
  const carry = carryId ? champById.get(carryId) : undefined;
  const name = [trait?.name ?? seed?.tags[0], carry?.name].filter(Boolean).join(' ') || seed?.name || '';
  const nameEn = [trait?.nameEn ?? trait?.name, carry?.nameEn ?? carry?.name].filter(Boolean).join(' ') || seed?.nameEn || name;
  const units: BoardUnit[] = board.map(({ emblemIds: _e, ...unit }) => unit);
  return {
    id,
    name,
    nameEn,
    subtitle: '',
    tier: 'B',
    playstyle: seed?.playstyle ?? 'Fast 8',
    difficulty: seed?.difficulty ?? 'Trung bình',
    avgPlace: 0,
    top4Rate: 0,
    winRate: 0,
    pickRate: 0,
    units,
    earlyUnits: [],
    carouselPriority: [],
    bestAugments: [],
    guide: [],
    tags: [],
    gamesSampled: 0,
    // Every unit is part of the plan: none reads as "Có thể thay"
    coreUnits: units.map((unit) => ({ champId: unit.champId, share: 100 })),
  };
}

/**
 * The full board a suggestion ends on: the level-8 plan plus the unit it adds at 9, on the first free hex (owner
 * 22/12/2026: "ở gợi ý nên cần show đội hình khi full form chứ nhỉ"). The emblems stay where the plan put them.
 */
function fullBoard(comp: AutoBuildComp): EmblemBoardUnit[] {
  if (!comp.addAt9 || comp.board.some((unit) => unit.champId === comp.addAt9!.champId)) return comp.board;
  const taken = new Set(comp.board.map((unit) => `${unit.row}:${unit.col}`));
  const cells = [2, 1, 3, 0].flatMap((row) => Array.from({ length: 7 }, (_, col) => ({ row, col })));
  const cell = cells.find(({ row, col }) => !taken.has(`${row}:${col}`)) ?? { row: 2, col: 0 };
  return [...comp.board, { champId: comp.addAt9.champId, ...cell, stars: 1, items: [], emblemIds: [] }];
}

function machineRow(comp: AutoBuildComp): GeneratedRow {
  const board = fullBoard(comp);
  return {
    by: 'machine',
    comp: generatedComp(comp.id, board, comp.steps, comp.carries, comp.seed),
    board,
    copies: comp.copies,
    steps: comp.steps,
    seedName: comp.seed.name,
    swaps: comp.swaps,
    addAt9: comp.addAt9,
  };
}

function aiRow(comp: AiBuiltComp, i: number, pool: readonly MetaComp[], rules: EmblemRules): GeneratedRow {
  const held = new Map<string, string[]>();
  for (const { emblemId, holderId } of comp.emblems) held.set(holderId, [...(held.get(holderId) ?? []), emblemId]);
  const board: EmblemBoardUnit[] = comp.units.map((unit) => ({ ...unit, emblemIds: held.get(unit.champId) ?? [] }));
  const lifted = new Set(comp.steps.map((step) => step.traitId));
  const seed = comp.baseCompId ? pool.find((c) => c.id === comp.baseCompId) : undefined;
  return {
    by: 'ai',
    comp: generatedComp(`ai-${i}-${comp.units.map((u) => u.champId).join('-')}`, board, comp.steps, comp.carries, seed),
    board,
    copies: comp.emblems.map(({ emblemId, holderId }) => ({
      emblemId,
      holderId,
      effect: lifted.has(rules.emblemById.get(emblemId)?.traitId ?? '') ? 'breakpoint' : 'own',
    })),
    steps: comp.steps,
    seedName: seed?.name,
    explain: comp.explain,
  };
}

type LocName = ReturnType<typeof useLanguage>['locName'];

function decorations(row: GeneratedRow, rules: EmblemRules, locName: LocName) {
  const wearers = new Map<string, string[]>();
  for (const unit of row.board) if (unit.emblemIds.length) wearers.set(unit.champId, [...unit.emblemIds]);
  const traitMarks = new Map<string, { icon: string; name: string }>();
  for (const copy of row.copies) {
    const traitId = rules.emblemById.get(copy.emblemId)?.traitId;
    const emblem = itemById.get(copy.emblemId);
    if (copy.holderId && traitId && emblem?.icon && !traitMarks.has(traitId)) traitMarks.set(traitId, { icon: emblem.icon, name: locName(emblem) });
  }
  return { wearers, traitMarks, matchedTraits: row.steps.map((step) => step.traitId) };
}

const AutoRowNote: React.FC<{ row: GeneratedRow; rules: EmblemRules; onOpenInBuilder: OpenBuilder }> = ({ row, rules, onOpenInBuilder }) => {
  const { locName } = useLanguage();
  const unitName = (id: string) => locName(champById.get(id)) || id;
  const traitName = (id: string) => locName(traitById.get(id)) || id;
  const traitOf = (emblemId: string) => rules.emblemById.get(emblemId)?.traitId;
  const stepped = new Set<string>();
  const swaps = row.swaps ?? [];
  return (
    <div className="flex flex-col gap-2 rounded-[8px] bg-[#1F222B] px-3 py-2 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0 space-y-1">
        <ul className="space-y-1 text-[13px] leading-snug text-[#D1D5DB]">
          {row.copies.map((copy, i) => {
            const traitId = traitOf(copy.emblemId);
            // A trait's tiers are said once, on its first copy
            const steps = traitId && !stepped.has(traitId) ? row.steps.filter((step) => step.traitId === traitId) : [];
            if (traitId) stepped.add(traitId);
            return (
              <NoteLine
                key={`${copy.emblemId}-${i}`}
                parts={[
                  <>
                    <EmblemName emblemId={copy.emblemId} className="text-[#E5E7EB]" />
                    {copy.holderId && (
                      <>
                        <span className="mx-1.5 text-[#848B98]">→</span>
                        <EmblemHolderName holderId={copy.holderId} nameClassName="whitespace-nowrap font-semibold text-[#F5C451]" />
                      </>
                    )}
                  </>,
                  ...steps.map((step) => (
                    <span key={step.traitId} className="whitespace-nowrap tabular-nums text-[#F3F4F6]">
                      {stepText(step, traitName(step.traitId))}
                    </span>
                  )),
                  ...(copy.effect === 'own' && !steps.length
                    ? [<span key="own" className="whitespace-nowrap text-[#9CA3AF]">{tx("the emblem's own bonus", 'hiệu ứng riêng của ấn')}</span>]
                    : []),
                ]}
              />
            );
          })}
        </ul>
        {row.by === 'machine' && (
          <p className="text-[12.5px] leading-snug text-[#C3C8D0]">
            {swaps.length
              ? swaps.map((swap) =>
                  swap.outId
                    ? tx('Drop {out}, add {in}', 'Bỏ {out}, thêm {in}', { out: unitName(swap.outId), in: unitName(swap.inId) })
                    : tx('Add {unit}', 'Thêm {unit}', { unit: unitName(swap.inId) }),
                ).join('. ')
              : tx('No swaps needed', 'Không cần đổi tướng')}
            {row.addAt9 && (
              <>
                {'. '}
                {tx('{unit} joins at level 9', '{unit} vào khi lên cấp 9', { unit: unitName(row.addAt9.champId) })}
                {row.addAt9.steps.length > 0 && ` (${row.addAt9.steps.map((step) => stepText(step, traitName(step.traitId))).join(', ')})`}
              </>
            )}
          </p>
        )}
        {row.explain && <p className="text-[12.5px] leading-snug text-[#C3C8D0]">{row.explain}</p>}
      </div>
      <button
        type="button"
        onClick={() => onOpenInBuilder(row.board.map(({ emblemIds: _e, ...unit }) => unit), locName(row.comp))}
        className="inline-flex h-11 shrink-0 items-center gap-1.5 self-start rounded-[8px] bg-[#262A34] px-3 text-[12px] font-semibold text-[#E5E7EB] transition-colors duration-150 hover:bg-[#2E333F] sm:h-8 cursor-pointer"
      >
        <ExternalLinkIcon className="h-3.5 w-3.5 text-[#9CA3AF]" />
        {tx('Open in builder with emblems', 'Mở Xếp bài kèm ấn')}
      </button>
    </div>
  );
};

const noop = () => {};

/** Strip of a comp Emblem Lab assembled (no games, so no tier): "Gợi ý" for the site's own builder, "AI" for the model's */
const GeneratedStrip: React.FC<{ by: 'machine' | 'ai' }> = ({ by }) => (
  <span
    title={by === 'ai' ? tx('Built by AI: no games yet', 'AI gợi ý, chưa có trận thật') : tx('Suggested by the site, no games yet', 'Web gợi ý, chưa có trận thật')}
    className={`absolute inset-y-0 left-0 ${TIER_STRIP_W} flex items-center justify-center select-none px-0.5 text-center text-[11px] sm:text-[12px] font-bold leading-[1.15] text-[#15171C]`}
    style={{ backgroundColor: by === 'ai' ? '#93C5FD' : '#9CA3AF' }}
  >
    {/* w-min: one word a line, the strip is a tier letter's width */}
    <span className="w-min">{by === 'ai' ? 'AI' : tx('Idea', 'Gợi ý')}</span>
  </span>
);


const GeneratedList: React.FC<{
  rows: readonly GeneratedRow[];
  rules: EmblemRules;
  region: StatsRegion;
  onOpenInBuilder: OpenBuilder;
}> = ({ rows, rules, region, onOpenInBuilder }) => {
  const { lang, locName } = useLanguage();
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  // The game code carries champions only
  const onCopyCode = useCallback((comp: MetaComp) => {
    void copyText(encodeRiotTeamCode(comp.units)).then((ok) => {
      if (!ok) return;
      track('comp_copy_code', { place: 'emblem_lab', item: comp.id });
      setCopiedId(comp.id);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setCopiedId(null), COPIED_MS);
    });
  }, []);
  const extras = useMemo(() => new Map(rows.map((row) => [row.comp.id, decorations(row, rules, locName)])), [rows, rules, locName]);
  return (
    <ul className="space-y-1.5">
      {rows.map((row) => {
        const extra = extras.get(row.comp.id)!;
        return (
          <li key={row.comp.id} data-emblem-row={row.comp.id} data-emblem-kind={row.by}>
            <CompLedgerRow
              comp={row.comp}
              lang={lang}
              generatedStrip={<GeneratedStrip by={row.by} />}
              lineup={row.comp.units}
              wearers={extra.wearers}
              matchedTraits={extra.matchedTraits}
              traitMarks={extra.traitMarks}
              note={<AutoRowNote row={row} rules={rules} onOpenInBuilder={onOpenInBuilder} />}
              expanded={false}
              isCodeCopied={copiedId === row.comp.id}
              isShareCopied={false}
              onToggle={noop}
              onCopyCode={onCopyCode}
              onShareLink={noop}
              isPinned={false}
              onOpenInBuilder={onOpenInBuilder}
              region={region}
            />
          </li>
        );
      })}
    </ul>
  );
};

const SectionHead: React.FC<{ title: string; hint: string }> = ({ title, hint }) => (
  <div className="space-y-0.5">
    <h3 className="text-[13px] font-semibold text-[#E5E7EB]">{title}</h3>
    <p className="text-[12px] leading-snug text-[#9CA3AF]">{hint}</p>
  </div>
);

const Note: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <p role="status" className="rounded-[10px] bg-[#181B22] px-3 py-3 text-[13px] leading-snug text-[#9CA3AF]">
    {children}
  </p>
);

function aiErrorText(error: string, retryAfter?: number): string {
  switch (error) {
    case 'rate':
      return tx('Too many requests. Try again in {n} s.', 'Bạn hỏi nhanh quá, thử lại sau {n} giây.', { n: retryAfter ?? 60 });
    case 'busy':
      return tx('The AI is busy. Try again in a few minutes.', 'AI đang bận, thử lại sau ít phút.');
    case 'timeout':
      return tx('The AI took too long. Try again.', 'AI trả lời lâu quá, thử lại nha.');
    case 'invalid':
      return tx("The AI's comp broke the game rules. Try again, or use Auto build above.", 'AI xếp sai luật game, thử lại hoặc xem đội gợi ý ở trên.');
    default:
      return tx('Could not reach the AI. Try again later.', 'Chưa gọi được AI, thử lại sau.');
  }
}

type AiState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'done'; rows: GeneratedRow[] }
  | { status: 'error'; message: string };

/** "AI ráp": nothing is spent until the button; a new pick (the block is keyed by it) starts over */
const AiBlock: React.FC<{
  selection: readonly string[];
  region: StatsRegion;
  /** The page's rank filter ('AUTO', 'GOLD', 'RANKS:4,7'): the AI builds from that rank's comps */
  rankFilter: string;
  pool: readonly MetaComp[];
  rules: EmblemRules;
  onOpenInBuilder: OpenBuilder;
}> = ({ selection, region, rankFilter, pool, rules, onOpenInBuilder }) => {
  const { lang } = useLanguage();
  const [state, setState] = useState<AiState>({ status: 'idle' });
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);

  const ask = async () => {
    abort.current?.abort();
    const controller = new AbortController();
    abort.current = controller;
    const timer = window.setTimeout(() => controller.abort(), AI_TIMEOUT_MS);
    setState({ status: 'loading' });
    try {
      const res = await fetch('/api/emblem-lab/ai-build', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ emblems: selection, region, tier: rankFilter, lang }),
        signal: controller.signal,
      });
      const body = (await res.json().catch(() => null)) as AiBuildResponse | null;
      // A newer question owns the state
      if (abort.current !== controller) return;
      if (body?.ok) setState({ status: 'done', rows: body.comps.map((comp, i) => aiRow(comp, i, pool, rules)) });
      else setState({ status: 'error', message: aiErrorText(body?.ok === false ? body.error : 'unavailable', body?.ok === false ? body.retryAfter : undefined) });
    } catch {
      // Left the page / picked again: the new block owns the state
      if (abort.current !== controller) return;
      setState({ status: 'error', message: aiErrorText(controller.signal.aborted ? 'timeout' : 'unavailable') });
    } finally {
      window.clearTimeout(timer);
    }
  };

  const loading = state.status === 'loading';
  return (
    <section className="space-y-2" aria-busy={loading}>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <SectionHead title={tx('AI suggestion', 'AI gợi ý')} hint={tx('The AI picks the units, the site checks the rules and counts the traits.', 'AI chọn tướng, web kiểm luật và tự đếm tộc hệ.')} />
        <button
          type="button"
          onClick={() => void ask()}
          disabled={loading}
          className="btn-primary h-9 shrink-0 gap-2 px-3.5 text-[13px] disabled:cursor-wait"
        >
          {loading && <ButtonSpinner />}
          {loading ? tx('The AI is building…', 'AI đang xếp đội…') : tx('Ask the AI to build', 'Nhờ AI xếp đội')}
        </button>
      </div>
      {loading && (
        <div className="relative overflow-hidden rounded-[10px] bg-[#181B22] p-3">
          <LoadingStatus label={tx('The AI is building…', 'AI đang xếp đội…')} />
          <Skeleton className="h-5 w-48 rounded-[6px]" />
          <div className="mt-3 flex gap-1">
            {Array.from({ length: 8 }, (_, k) => (
              <Skeleton key={k} className="h-9 w-9 shrink-0 rounded-[6px]" />
            ))}
          </div>
        </div>
      )}
      {state.status === 'error' && <Note>{state.message}</Note>}
      {state.status === 'done' && <GeneratedList rows={state.rows} rules={rules} region={region} onOpenInBuilder={onOpenInBuilder} />}
    </section>
  );
};

export interface EmblemAutoBuildProps {
  pool: readonly MetaComp[];
  rules: EmblemRules;
  selection: readonly string[];
  region: StatsRegion;
  rankFilter: string;
  reloading: boolean;
  onOpenInBuilder: OpenBuilder;
}

export default function EmblemAutoBuild({ pool, rules, selection, region, rankFilter, reloading, onOpenInBuilder }: EmblemAutoBuildProps) {
  // A pick paints at once; the build (a few tens of ms) follows
  const picks = useDeferredValue(selection);
  const result = useMemo(() => (picks.length ? autoBuildComps(pool, rules, picks) : null), [pool, rules, picks]);
  const rows = useMemo(() => (result?.comps ?? []).map(machineRow), [result]);
  if (!selection.length) return <Note>{tx('Pick 1 to 3 emblems and the site builds comps around them.', 'Chọn 1 đến 3 ấn để xem nên xếp đội nào.')}</Note>;
  const distinct = new Set(selection).size;
  return (
    <div className="relative space-y-5">
      <h2 className="sr-only">{tx('Comps built for your emblems', 'Đội gợi ý cho ấn đã chọn')}</h2>
      <FrameProgressBar active={reloading || picks !== selection} />
      <section className="space-y-2">
        <SectionHead
          title={tx('Suggested comps', 'Đội gợi ý cho bộ ấn này')}
          hint={tx('Strong comps from the tier list, with as few units changed as possible so every emblem does something.', 'Lấy đội mạnh trên tier list, thay ít tướng nhất để ấn nào cũng có tác dụng.')}
        />
        {result?.status === 'none' ? (
          <Note>{tx('No comp fits all {n} emblems. Drop one and try again.', 'Chưa tìm được đội dùng hết {n} ấn. Bỏ bớt 1 ấn rồi thử lại.', { n: distinct })}</Note>
        ) : result?.status === 'no-data' ? (
          <Note>{tx('No live comps to build from yet.', 'Chưa có số liệu đội hình để gợi ý.')}</Note>
        ) : (
          <GeneratedList rows={rows} rules={rules} region={region} onOpenInBuilder={onOpenInBuilder} />
        )}
      </section>
      <AiBlock key={`${selection.join(',')}|${region}|${rankFilter}`} selection={selection} region={region} rankFilter={rankFilter} pool={pool} rules={rules} onOpenInBuilder={onOpenInBuilder} />
    </div>
  );
}
