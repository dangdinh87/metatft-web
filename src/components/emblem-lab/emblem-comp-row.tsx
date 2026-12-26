/**
 * What Emblem Lab adds to a tier list row. The row itself is the tier list's own (CompLedgerRow), fed its own board
 * (its emblems kept) with the picked copies on their holders, so its crests count the emblem traits and its lineup
 * shows the emblem among the holder's items. This file gives it: the wearers (amber ring, framed emblem item), the
 * traits the emblems add to (the emblem's icon on the crest) and lift (the crest's activation pop), and the note
 * under the lineup: who wears each emblem (the tier list chip's wearer), the breakpoint it adds, how often players
 * do it, the emblems with no place here, and "Mở Xếp bài" with the emblems on. How well a data row fits is the tier
 * list's level chip in the row's header, not a label here.
 */
import React from 'react';
import { itemById, traitById } from '../../data/gameData';
import { builderBoard } from '../../lib/emblem-lab/emblem-finder';
import type { EmblemRules } from '../../lib/emblem-lab/emblem-rules';
import type { EmblemCompRow, EmblemFit, EmblemTraitStep } from '../../lib/emblem-lab/types';
import { useLanguage } from '../../lib/i18n/LanguageContext';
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
 * negative margin pushes out of the clipped box (a dot at a line's end read as a stray mark, 390px).
 */
export const NoteLine: React.FC<{ parts: React.ReactNode[] }> = ({ parts }) => (
  <li className="overflow-hidden">
    <span className="-ml-4 flex flex-wrap items-baseline">
      {parts.map((part, i) => (
        <span
          key={i}
          className="relative ml-4 min-w-0 before:absolute before:-left-[10px] before:text-[#848B98] before:content-['·']"
        >
          {part}
        </span>
      ))}
    </span>
  </li>
);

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
  showShare: boolean;
}

export const EmblemRowNote: React.FC<{
  row: EmblemCompRow;
  rules: EmblemRules;
  onOpenInBuilder: OpenBuilder;
}> = ({ row, rules, onOpenInBuilder }) => {
  const { locName } = useLanguage();
  const suggestion = row.kind === 'suggestion';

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
    const ownsSteps = onBoard(fit) && first((other) => onBoard(other) && traitOf(other) === traitOf(fit));
    placed.push({
      fit,
      key: `${fit.emblemId}-${i}`,
      steps: ownsSteps ? row.steps.filter((step) => step.traitId === traitOf(fit)) : [],
      showShare: fit.source === 'data' && first((other) => other.source === 'data' && other.emblemId === fit.emblemId),
    });
  });

  return (
    // One line of text beside the 32px button sits on its centre (top-aligned it rode 6px high)
    <div className="flex flex-col gap-2 rounded-[8px] bg-[#1F222B] px-3 py-2 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0 space-y-1">
        {/* A data row's fit is the level chip in its header (the tier list's own); a "Gợi ý" row sits under its
            section's own heading, so it carries no "Gợi ý" label of its own (the word read three times per row) */}
        <ul className="space-y-1 text-[13px] leading-snug text-[#D1D5DB]">
          {placed.map((line) => {
            const pct = Math.round((line.fit.share ?? 0) * 100);
            const holderId = line.fit.holderId;
            return (
              <NoteLine
                key={line.key}
                parts={[
                  <>
                    <EmblemName emblemId={line.fit.emblemId} className="text-[#E5E7EB]" />
                    {holderId && (
                      <>
                        <span className="mx-1.5 text-[#848B98]">→</span>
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
                  ...(line.showShare && line.fit.share !== undefined
                    ? [
                        <span key="share" className="whitespace-nowrap text-[#9CA3AF]">
                          {row.globalData
                            ? tx("on {pct}% of the comp's boards (all servers)", 'có ở {pct}% số trận của đội (số liệu toàn cầu)', { pct })
                            : tx("on {pct}% of the comp's boards", 'có ở {pct}% số trận của đội', { pct })}
                        </span>,
                      ]
                    : []),
                ]}
              />
            );
          })}
          {[...unplaced].map(([reason, emblemIds]) => (
            <li key={reason ?? 'few'} className="text-[12px] text-[#9CA3AF]">
              {noFitLabel(reason)}:{' '}
              {emblemIds.map((id, i) => (
                <React.Fragment key={id}>
                  {i > 0 && ', '}
                  <EmblemName emblemId={id} />
                </React.Fragment>
              ))}
            </li>
          ))}
        </ul>
        {suggestion && (
          <p className="text-[12px] leading-snug text-[#9CA3AF]">
            {/* Why the finder kept the copy: a new breakpoint, else the emblem's own bonus on a unit built for damage
                (the comp's carries, not always the one in its name). "Few players add it" is the section's own heading */}
            {row.steps.length > 0
              ? tx('Suggested from its trait breakpoints.', 'Gợi ý theo mốc tộc hệ.')
              : tx("Suggested for the emblem's own bonus on a damage dealer.", 'Gợi ý vì ấn có hiệu ứng riêng, hợp với tướng gây sát thương.')}
          </p>
        )}
      </div>
      {/* The board with the emblems on, in Team Builder (the drawer's own buttons open the comp without them) */}
      <button
        type="button"
        onClick={() => onOpenInBuilder(builderBoard(row), locName(row.comp))}
        className="inline-flex h-11 shrink-0 items-center gap-1.5 self-start rounded-[8px] bg-[#262A34] px-3 text-[12px] font-semibold text-[#E5E7EB] transition-colors duration-150 hover:bg-[#2E333F] sm:h-8 cursor-pointer"
      >
        <ExternalLinkIcon className="h-3.5 w-3.5 text-[#9CA3AF]" />
        {tx('Open in builder with emblems', 'Mở Xếp bài kèm ấn')}
      </button>
    </div>
  );
};
