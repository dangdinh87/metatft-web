/**
 * What Emblem Lab adds to a tier list row. The row itself is the tier list's own (CompLedgerRow), fed its own board
 * (its emblems kept) with the picked copies on their holders, so its crests count the emblem traits and its lineup
 * shows the emblem among the holder's items. This file gives it: the wearers (amber ring, framed emblem item), the
 * traits the emblems add to (the emblem's icon on the crest) and lift (the crest's activation pop), and the note
 * under the lineup: who wears each emblem (the tier list chip's wearer), the breakpoint it adds or what else it is for,
 * how often players do it, the emblems with no place here, and "Mở Xếp bài" with the emblems on. How well a row fits is
 * the tier list's level chip in the row's header, not a label here.
 */
import React from 'react';
import { itemById, traitById } from '../../data/gameData';
import { builderBoard } from '../../lib/emblem-lab/emblem-finder';
import type { EmblemRules } from '../../lib/emblem-lab/emblem-rules';
import type { EmblemCompRow, EmblemFit, EmblemTraitStand, EmblemTraitStep } from '../../lib/emblem-lab/types';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { joinNames } from '../../lib/i18n/join-names';
import { tx } from '../../lib/i18n/tx';
import type { BoardUnit } from '../../types/tft';
import { ExternalLinkIcon } from '../common/ui-icons';
import { EmblemHolderName } from './emblem-holder';

export type OpenBuilder = (units: BoardUnit[], title?: string) => void;

type LocName = ReturnType<typeof useLanguage>['locName'];

/** "Pentakill 5 → 7"; a trait the emblem turns on reads "mở Đồ Tể 2" ("0 → 2" read as a unit count) */
export function stepText(step: EmblemTraitStep, traitName: string): string {
  return step.from === 0 ? tx('opens {trait} {n}', 'mở {trait} {n}', { trait: traitName, n: step.to }) : `${traitName} ${step.from} → ${step.to}`;
}

/**
 * What a placed emblem is for when it reaches no new breakpoint: the emblem's own bonus, the next breakpoint one unit
 * away ("Pentakill 6/7"), or a spare count that lets a unit of the trait go. Null = the crest says it all.
 */
export function standText(stand: EmblemTraitStand | undefined, rule: { own: boolean; countsStars: boolean }, traitName: string): string | null {
  if (rule.own) return tx("the emblem's own bonus", 'hiệu ứng riêng của ấn');
  if (!stand) return null;
  if (stand.next) return `${traitName} ${stand.count}/${stand.next}`;
  const spare = stand.count - stand.tier;
  // A trait counted in stars (K/DA) has no "one unit" to spare
  return stand.tier > 0 && spare > 0 && !rule.countsStars
    ? tx('{n} {trait} to spare, so {n} fewer unit needed', 'dư {n} {trait}, bớt được {n} tướng', { n: spare, trait: traitName })
    : null;
}

/** Why picked emblems have no place here, as the finder found it (never "few players use it" when nobody counted) */
function noFitLabel(reason: EmblemFit['reason']): string {
  switch (reason) {
    case 'not-measured':
      return tx('No numbers for this comp yet', 'Chưa có số liệu ở đội này');
    case 'no-holder':
      return tx('No unit left to take it', 'Không còn tướng nào nhận được');
    case 'no-extra-holder':
      // A repeat copy: the numbers name nobody else players give one to (legal units may well exist)
      return tx('No clear holder for an extra copy', 'Chưa rõ ai cầm ấn thêm');
    default:
      return tx('Few players use it in this comp', 'Ít người chơi đội này dùng');
  }
}

/** Units wearing a picked emblem → those emblems (CompLedgerRow `wearers`: ringed portrait, framed emblem item) */
export function emblemWearers(row: EmblemCompRow): Map<string, string[]> {
  const wearers = new Map<string, string[]>();
  for (const unit of row.board) if (unit.emblemIds.length > 0) wearers.set(unit.champId, [...unit.emblemIds]);
  return wearers;
}

/** Traits a worn emblem adds to → that emblem (icon on the crest's corner, CompLedgerRow `traitMarks`) */
export function emblemTraitMarks(row: EmblemCompRow, rules: EmblemRules, locName: LocName): Map<string, { icon: string; name: string }> {
  const marks = new Map<string, { icon: string; name: string }>();
  for (const fit of row.fits) {
    if (!fit.holderId || fit.offBoard) continue;
    const traitId = rules.emblemById.get(fit.emblemId)?.traitId;
    const emblem = itemById.get(fit.emblemId);
    if (traitId && emblem?.icon && !marks.has(traitId)) marks.set(traitId, { icon: emblem.icon, name: locName(emblem) });
  }
  return marks;
}

/** Traits the placed emblems lift to a new breakpoint: their crests get the tier list's activation mark */
export function liftedTraits(row: EmblemCompRow): string[] {
  return row.steps.map((step) => step.traitId);
}

/**
 * One note line: its parts side by side with a "·" between them. A part that wraps to a new line starts it without
 * the dot: each dot sits in its part's left margin, and the margin of a part opening a line falls in the strip the
 * negative margin pushes out of the clipped box (a dot at a line's end read as a stray mark, 390px). It takes no width
 * and stays on the text's own baseline (placed absolutely it rode up beside a link with padding).
 */
export const NoteLine: React.FC<{ parts: React.ReactNode[] }> = ({ parts }) => (
  <li className="overflow-hidden">
    <span className="-ml-4 flex flex-wrap items-baseline">
      {parts.map((part, i) => (
        <span
          key={i}
          className="ml-4 min-w-0 max-w-[calc(100%-1rem)] before:inline-block before:w-0 before:-translate-x-[10px] before:text-[#848B98] before:content-['·']"
        >
          {part}
        </span>
      ))}
    </span>
  </li>
);

/** "46% số trận của đội có ấn này": the emblem's share, on whoever wears it (never the holder's own) */
export const EmblemShare: React.FC<{ share: number; global?: boolean }> = ({ share, global = false }) => {
  const pct = Math.round(share * 100);
  return (
    <span className="text-[#9CA3AF]">
      {global
        ? tx("{pct}% of the comp's games have this emblem (all servers)", '{pct}% số trận của đội có ấn này (số liệu toàn cầu)', { pct })
        : tx("{pct}% of the comp's games have this emblem", '{pct}% số trận của đội có ấn này', { pct })}
    </span>
  );
};

/**
 * The row's board, emblems on, in Team Builder (the drawer's own buttons open the comp without them). An icon beside the
 * note on phones, where a button on a line of its own took a sixth of the row. `worn` false = no picked emblem sits on the
 * board, so the button does not promise one.
 */
export const OpenWithEmblemsButton: React.FC<{ onClick: () => void; worn?: boolean }> = ({ onClick, worn = true }) => (
  <button
    type="button"
    onClick={onClick}
    title={worn ? tx('Open in builder with emblems', 'Mở Xếp bài kèm ấn') : tx('Open in builder', 'Mở Xếp bài')}
    className="touch-hit inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-[8px] bg-[#262A34] text-[12px] font-semibold text-[#E5E7EB] transition-colors duration-150 hover:bg-[#2E333F] max-sm:w-8 sm:px-3 cursor-pointer"
  >
    <ExternalLinkIcon className="h-3.5 w-3.5 text-[#9CA3AF]" />
    <span className="max-sm:sr-only">
      {worn ? tx('Open in builder with emblems', 'Mở Xếp bài kèm ấn') : tx('Open in builder', 'Mở Xếp bài')}
    </span>
  </button>
);

/** The block under a lineup: the note's lines, then the row's buttons */
export const NOTE_BLOCK = 'flex items-start justify-between gap-2 rounded-[8px] bg-[#1F222B] px-3 py-2 sm:items-center sm:gap-3';

export const EmblemName: React.FC<{ emblemId: string; className?: string }> = ({ emblemId, className = '' }) => {
  const { locName } = useLanguage();
  const emblem = itemById.get(emblemId);
  return (
    <span className={`whitespace-nowrap ${className}`}>
      {emblem?.icon && (
        <img
          src={emblem.icon}
          alt=""
          width={18}
          height={18}
          loading="lazy"
          className="mr-1.5 inline-block h-[18px] w-[18px] rounded-[4px] align-[-4px]"
        />
      )}
      {locName(emblem) || emblemId}
    </span>
  );
};

/** A placed emblem copy with the steps and share it speaks for (each said once per trait / per emblem) */
interface PlacedLine {
  fit: EmblemFit;
  key: string;
  steps: readonly EmblemTraitStep[];
  /** What it does without a step */
  stand: string | null;
  showShare: boolean;
}

export const EmblemRowNote: React.FC<{
  row: EmblemCompRow;
  rules: EmblemRules;
  onOpenInBuilder: OpenBuilder;
}> = ({ row, rules, onOpenInBuilder }) => {
  const { locName, locale } = useLanguage();
  const itemName = (id: string) => locName(itemById.get(id)) || id;

  // A trait step belongs to the first placed copy granting that trait, the share to the first copy of each emblem;
  // a copy with no place is said once per emblem, grouped by reason
  const traitOf = (fit: EmblemFit) => rules.emblemById.get(fit.emblemId)?.traitId;
  const placed: PlacedLine[] = [];
  const unplaced = new Map<EmblemFit['reason'], string[]>();
  // A copy on the board (not one named off it) speaks for its trait's steps
  const onBoard = (fit: EmblemFit) => Boolean(fit.holderId) && !fit.offBoard;
  row.fits.forEach((fit, i) => {
    const first = (match: (other: EmblemFit) => boolean) => row.fits.findIndex(match) === i;
    if (fit.source === 'none') {
      if (first((other) => other.source === 'none' && other.emblemId === fit.emblemId)) {
        unplaced.set(fit.reason, [...(unplaced.get(fit.reason) ?? []), fit.emblemId]);
      }
      return;
    }
    // A copy nobody is named for says its emblem once (like the tier list's chip without a face)
    if (!fit.holderId && !first((other) => !other.holderId && other.source !== 'none' && other.emblemId === fit.emblemId)) return;
    const ownsTrait = onBoard(fit) && first((other) => onBoard(other) && traitOf(other) === traitOf(fit));
    const steps = ownsTrait ? row.steps.filter((step) => step.traitId === traitOf(fit)) : [];
    const emblem = rules.emblemById.get(fit.emblemId);
    const trait = emblem && rules.traits.get(emblem.traitId);
    const stand = row.stands.find((entry) => entry.traitId === emblem?.traitId);
    const own = Boolean(emblem?.ownEffect && (!emblem.ownNeedsTrait || (stand?.tier ?? 0) > 0));
    placed.push({
      fit,
      key: `${fit.emblemId}-${i}`,
      steps,
      stand: ownsTrait && !steps.length ? standText(stand, { own, countsStars: trait?.countsStars ?? false }, locName(traitById.get(emblem!.traitId))) : null,
      showShare: fit.source === 'data' && first((other) => other.source === 'data' && other.emblemId === fit.emblemId),
    });
  });

  return (
    <div className={NOTE_BLOCK}>
      {/* A row's fit is the level chip in its header (the tier list's own) */}
      <ul className="min-w-0 space-y-1 text-[13px] leading-snug text-[#D1D5DB]">
        {placed.map((line) => {
          const holderId = line.fit.holderId;
          return (
            <NoteLine
              key={line.key}
              parts={[
                <>
                  <EmblemName emblemId={line.fit.emblemId} className="text-[#E5E7EB]" />
                  {holderId && (
                    <>
                      <span className="mx-1.5 text-[#848B98]">→</span>{' '}
                      <EmblemHolderName
                        holderId={holderId}
                        offBoard={line.fit.offBoard}
                        lateGame={line.fit.lateGame}
                        earlyHolderId={line.fit.earlyHolderId}
                        nameClassName="whitespace-nowrap font-semibold text-[#F5C451]"
                      />
                    </>
                  )}
                </>,
                ...line.steps.map((step) => (
                  <span key={step.traitId} className="whitespace-nowrap tabular-nums text-[#F3F4F6]">
                    {stepText(step, locName(traitById.get(step.traitId)))}
                  </span>
                )),
                ...(line.stand ? [<span key="stand" className="tabular-nums text-[#C3C8D0]">{line.stand}</span>] : []),
                ...(line.showShare && line.fit.share !== undefined ? [<EmblemShare key="share" share={line.fit.share} global={row.globalData} />] : []),
              ]}
            />
          );
        })}
        {[...unplaced].map(([reason, emblemIds]) => (
          <li key={reason ?? 'few'} className="text-[12px] text-[#9CA3AF]">
            {noFitLabel(reason)}: {joinNames(emblemIds.map(itemName), locale)}
          </li>
        ))}
      </ul>
      <OpenWithEmblemsButton
        worn={row.board.some((unit) => unit.emblemIds.length > 0)}
        onClick={() => onOpenInBuilder(builderBoard(row), locName(row.comp))}
      />
    </div>
  );
};
