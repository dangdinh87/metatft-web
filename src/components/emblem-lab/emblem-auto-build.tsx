/**
 * Emblem Lab tab 2 "Tự xếp đội" (`?view=build`, lazy chunk): comps assembled for the picked emblems even when no comp
 * of the server runs them (owner 22/12/2026: "thêm 1 tab tự web sinh ra đội hình phù hợp"), by
 * src/lib/emblem-lab/emblem-autobuild.ts in the browser, from the real comps of the page's server and rank, on every
 * pick. A block where an AI model built comps was tried and removed (owner 31/12/2026: "bỏ tính năng AI đi, vì chưa
 * tốt, mà hãy cải thiện thủ công đã").
 * Rows are the tier list's own (CompLedgerRow `generated`: a "Gợi ý" strip, no stats, no drawer), the holders ringed and
 * wearing the emblem, the crests counted after the emblems.
 */
import React, { useMemo } from 'react';
import { champById, itemById, traitById } from '../../data/gameData';
import { autoBuildComps, type AutoBuildComp } from '../../lib/emblem-lab/emblem-autobuild';
import type { EmblemRules } from '../../lib/emblem-lab/emblem-rules';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { joinNames } from '../../lib/i18n/join-names';
import { tx } from '../../lib/i18n/tx';
import type { BoardUnit, MetaComp } from '../../types/tft';
import { EntityLink } from '../common/EntityLink';
import { TIER_STRIP_W } from '../comps/comp-list-ui';
import { CompLedgerRow } from '../comps/MetaCompsPage';
import { FrameProgressBar } from '../primitives/loading-states';
import { EmblemName, EmblemShare, NOTE_BLOCK, NoteLine, OpenWithEmblemsButton, stepText, type OpenBuilder } from './emblem-comp-row';
import { EmblemHolderName } from './emblem-holder';
import { useAnswerAnnouncement } from './use-answer-announcement';

/** One suggested comp, as its row draws it */
interface GeneratedRow {
  plan: AutoBuildComp;
  comp: MetaComp;
}

/**
 * The row's comp: a MetaComp the tier list row can draw, on the board to play for (level 9: owner 22/12/2026: "ở gợi ý
 * nên cần show đội hình khi full form chứ nhỉ"). It keeps the name of the real comp it starts from, so a player finds
 * it on the tier list; the search never swaps out a unit of that name. No numbers: with these emblems it has no games.
 */
function generatedComp({ id, seed, full }: AutoBuildComp): MetaComp {
  const units: BoardUnit[] = full.map(({ emblemIds: _e, ...unit }) => unit);
  return {
    id,
    name: seed.name,
    nameEn: seed.nameEn,
    subtitle: '',
    tier: 'B',
    playstyle: seed.playstyle,
    difficulty: seed.difficulty,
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

type LocName = ReturnType<typeof useLanguage>['locName'];

function decorations({ full, copies, steps }: AutoBuildComp, rules: EmblemRules, locName: LocName) {
  const wearers = new Map<string, string[]>();
  for (const unit of full) if (unit.emblemIds.length) wearers.set(unit.champId, [...unit.emblemIds]);
  const traitMarks = new Map<string, { icon: string; name: string }>();
  for (const copy of copies) {
    const traitId = rules.emblemById.get(copy.emblemId)?.traitId;
    const emblem = itemById.get(copy.emblemId);
    if (copy.holderId && traitId && emblem?.icon && !traitMarks.has(traitId)) traitMarks.set(traitId, { icon: emblem.icon, name: locName(emblem) });
  }
  return { wearers, traitMarks, matchedTraits: steps.map((step) => step.traitId) };
}

const AutoRowNote: React.FC<{ row: GeneratedRow; rules: EmblemRules; onOpenInBuilder: OpenBuilder }> = ({ row, rules, onOpenInBuilder }) => {
  const { locName, locale } = useLanguage();
  const unitName = (id: string) => locName(champById.get(id)) || id;
  const traitName = (id: string) => locName(traitById.get(id)) || id;
  const traitOf = (emblemId: string) => rules.emblemById.get(emblemId)?.traitId;
  const { copies, steps, stepsAt9, swaps, addAt9, seed } = row.plan;
  const stepped = new Set<string>();
  const back = swaps.some((swap) => swap.outId === addAt9?.champId);
  const opened = joinNames((addAt9?.steps ?? []).map((step) => stepText(step, traitName(step.traitId))), locale);
  return (
    <div className={NOTE_BLOCK}>
      <div className="min-w-0 space-y-1">
        <ul className="space-y-1 text-[13px] leading-snug text-[#D1D5DB]">
          {copies.map((copy, i) => {
            const traitId = traitOf(copy.emblemId);
            // A trait's tiers are said once, on its first copy; how often players do it once per emblem
            const own = traitId && !stepped.has(traitId) ? steps.filter((step) => step.traitId === traitId) : [];
            if (traitId) stepped.add(traitId);
            const firstCopy = copies.findIndex((other) => other.emblemId === copy.emblemId) === i;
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
                  ...own.map((step) => (
                    <span key={step.traitId} className="whitespace-nowrap tabular-nums text-[#F3F4F6]">
                      {stepText(step, traitName(step.traitId))}
                      {stepsAt9.includes(step.traitId) && ` (${tx('at level 9', 'ở cấp 9')})`}
                    </span>
                  )),
                  ...(copy.effect === 'own' && !own.length
                    ? [<span key="own" className="whitespace-nowrap text-[#C3C8D0]">{tx("the emblem's own bonus", 'hiệu ứng riêng của ấn')}</span>]
                    : []),
                  ...(copy.share !== undefined && firstCopy ? [<EmblemShare key="share" share={copy.share} />] : []),
                ]}
              />
            );
          })}
        </ul>
        <ul className="text-[12.5px] leading-snug text-[#C3C8D0]">
          <NoteLine
            parts={[
              swaps.length
                ? tx('Level 8: {changes}', 'Cấp 8: {changes}', {
                    changes: joinNames(
                      swaps.map((swap) => tx('{in} for {out}', 'thay {out} bằng {in}', { out: unitName(swap.outId), in: unitName(swap.inId) })),
                      locale,
                    ),
                  })
                : tx('No units to change', 'Giữ nguyên tướng'),
              ...(addAt9 ? [`${back
                ? tx('Level 9: bring back {unit}', 'Cấp 9: thêm lại {unit}', { unit: unitName(addAt9.champId) })
                : tx('Level 9: add {unit}', 'Cấp 9: thêm {unit}', { unit: unitName(addAt9.champId) })}${opened ? ` (${opened})` : ''}`] : []),
              <EntityLink
                key="seed"
                kind="comp"
                id={seed.id}
                className="inline-block whitespace-nowrap py-1 font-semibold text-[#E5E7EB] underline decoration-white/25 underline-offset-4 transition-colors duration-150 hover:text-white hover:decoration-white/60"
              >
                {tx('See the comp', 'Xem đội gốc')}
              </EntityLink>,
            ]}
          />
        </ul>
      </div>
      <OpenWithEmblemsButton worn={copies.some((copy) => copy.holderId)} onClick={() => onOpenInBuilder(row.comp.units, locName(row.comp))} />
    </div>
  );
};

const noop = () => {};

/** Strip of a comp Emblem Lab assembled (no games, so no tier) */
const GeneratedStrip: React.FC = () => (
  <span
    title={tx('Suggested by the site, no games yet', 'Web gợi ý, chưa có trận thật')}
    className={`absolute inset-y-0 left-0 ${TIER_STRIP_W} flex items-center justify-center select-none whitespace-nowrap font-display-num text-[13px] sm:text-[14px] font-bold leading-none text-[#15171C] [&:lang(th)]:text-[11px] sm:[&:lang(th)]:text-[12px]`}
    style={{ backgroundColor: '#9CA3AF' }}
  >
    {/* The tier letters' narrow face: two words on one line of a strip as wide as a letter */}
    {tx('Idea', 'Gợi ý')}
  </span>
);

const GeneratedList: React.FC<{
  rows: readonly GeneratedRow[];
  rules: EmblemRules;
  onOpenInBuilder: OpenBuilder;
}> = ({ rows, rules, onOpenInBuilder }) => {
  const { lang, locName } = useLanguage();
  const extras = useMemo(() => new Map(rows.map((row) => [row.comp.id, decorations(row.plan, rules, locName)])), [rows, rules, locName]);
  return (
    <ul className="comp-rows space-y-1.5">
      {rows.map((row) => {
        const extra = extras.get(row.comp.id)!;
        return (
          <li key={row.comp.id} data-emblem-row={row.comp.id} data-emblem-kind="machine">
            <CompLedgerRow
              comp={row.comp}
              lang={lang}
              generatedStrip={<GeneratedStrip />}
              lineup={row.comp.units}
              wearers={extra.wearers}
              matchedTraits={extra.matchedTraits}
              traitMarks={extra.traitMarks}
              note={<AutoRowNote row={row} rules={rules} onOpenInBuilder={onOpenInBuilder} />}
              expanded={false}
              isShareCopied={false}
              onToggle={noop}
              copyPlace="emblem_lab"
              onShareLink={noop}
              isPinned={false}
              onOpenInBuilder={onOpenInBuilder}
            />
          </li>
        );
      })}
    </ul>
  );
};

const Note: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <p className="rounded-[10px] bg-[#181B22] px-3 py-3 text-[13px] leading-snug text-[#C3C8D0]">{children}</p>
);

export interface EmblemAutoBuildProps {
  pool: readonly MetaComp[];
  rules: EmblemRules;
  selection: readonly string[];
  reloading: boolean;
  onOpenInBuilder: OpenBuilder;
}

export default function EmblemAutoBuild({ pool, rules, selection, reloading, onOpenInBuilder }: EmblemAutoBuildProps) {
  const result = useMemo(() => (selection.length ? autoBuildComps(pool, rules, selection) : null), [pool, rules, selection]);
  const rows = useMemo(() => (result?.comps ?? []).map((plan): GeneratedRow => ({ plan, comp: generatedComp(plan) })), [result]);
  const { locName } = useLanguage();
  const first = rows[0]?.comp;
  useAnswerAnnouncement(
    result && (first ? tx('{n} suggested comps, first {name}', '{n} đội gợi ý, đầu tiên {name}', { n: rows.length, name: locName(first) }) : tx('No comp found', 'Không có đội phù hợp')),
  );
  if (!result) return <Note>{tx('Pick 1 to 3 emblems to see which comp to play.', 'Chọn 1 đến 3 ấn để xem nên xếp đội nào.')}</Note>;
  return (
    <section className="relative space-y-2">
      <FrameProgressBar active={reloading} />
      <div className="space-y-0.5">
        <h2 className="text-[13px] font-semibold text-[#E5E7EB]">{tx('Suggested comps', 'Đội gợi ý cho bộ ấn này')}</h2>
        <p className="text-[12px] leading-snug text-[#9CA3AF]">
          {tx(
            'Comps from the tier list, with as few units changed as possible so every emblem does something.',
            'Lấy đội trên tier list, thay ít tướng nhất để ấn nào cũng có tác dụng.',
          )}
        </p>
      </div>
      {result.status === 'no-data' ? (
        <Note>{tx('No live comps to build from yet.', 'Chưa có số liệu đội hình để gợi ý.')}</Note>
      ) : rows.length === 0 ? (
        <Note>
          {selection.length === 1
            ? tx('No comp fits this emblem. Try another one.', 'Chưa có đội nào hợp ấn này. Thử ấn khác.')
            : tx('No comp fits all {n} emblems. Drop one and try again.', 'Chưa tìm được đội dùng hết {n} ấn. Bỏ bớt 1 ấn rồi thử lại.', { n: selection.length })}
        </Note>
      ) : (
        <GeneratedList rows={rows} rules={rules} onOpenInBuilder={onOpenInBuilder} />
      )}
    </section>
  );
}
