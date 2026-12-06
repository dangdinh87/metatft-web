/**
 * "Lõi & Bùa" tab of an open comp: recommended augments and the set's wisps / instruments as compact
 * rows (icon, name, tier, one-line description), one column, no boxes. A section only renders when it
 * has content: never a heading over nothing.
 */
import React from 'react';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import type { Augment, TftWisp } from '../../types/tft';
import { AugmentTooltipTrigger } from '../common/TftTooltip';
import { MetallicTierBadge } from '../primitives/MetallicTierBadge';
import { DrawerSectionTitle } from './comp-list-ui';
import { DisabledAugmentPill } from '../common/disabled-augment-note';
import { useDisabledAugments } from '../../lib/use-disabled-augments';

const AUGMENT_LEVEL_TEXT: Record<number, string> = {
  3: 'text-[#D7B8F5]',
  2: 'text-[#F5D388]',
  1: 'text-[#CBD5E1]',
};

/**
 * Guide lines minus the generated ones that only repeat the leveling stepper ("Lên cấp: Cấp 4 @ 2-1, …")
 * and the carousel row ("Ưu tiên đồ: …"). What is left is hand-written coaching, if any.
 */
export function uniqueGuideNotes(guide: string[]): string[] {
  return guide.filter((line) => !/^(Lên cấp|Ưu tiên đồ|Leveling|Item priority)\s*:/i.test(line.trim()) && !line.includes(' @ '));
}

/** Row surface: no fill at rest, a very faint lift on hover (never a colour change). */
const ROW = 'flex items-center gap-3 px-2.5 py-2 -mx-2.5 rounded-[6px] transition-colors duration-150 hover:bg-white/[0.03]';

export interface CompAugmentsPanelProps {
  augments: Augment[];
  wisps: TftWisp[];
  /** Extra coaching lines that are not already shown by the stepper / carousel row */
  notes: string[];
  /** Bundled numbers are provisional (PBE): say so quietly next to the title */
  provisional: boolean;
}

export const CompAugmentsPanel: React.FC<CompAugmentsPanelProps> = ({ augments, wisps, notes, provisional }) => {
  const { t, locName, locDesc } = useLanguage();
  // Augments Riot switched off this patch stay listed (players look for them) but go last, marked
  const { ids: disabledIds } = useDisabledAugments();
  const ordered = disabledIds.size
    ? [...augments].sort((a, b) => Number(disabledIds.has(a.apiName)) - Number(disabledIds.has(b.apiName)))
    : augments;

  return (
    <div className="p-4 space-y-7">
      {augments.length > 0 && (
        <section>
          <DrawerSectionTitle
            note={provisional ? tx('PBE data, may change', 'Dữ liệu PBE, có thể thay đổi') : undefined}
          >
            {t('comps.drawer.augments')} ({tx('Silver · Gold · Prismatic', 'Bạc · Vàng · Kim Cương')})
          </DrawerSectionTitle>
          <ul className="mt-2.5">
            {ordered.map((aug) => {
              const off = disabledIds.has(aug.apiName);
              return (
              <li key={aug.apiName}>
                <AugmentTooltipTrigger augmentId={aug.apiName} className="block">
                  <div className={ROW}>
                    <img data-tooltip-hotspot src={aug.icon} alt={locName(aug)} className={`cursor-help w-8 h-8 rounded-[6px] object-cover bg-[#181B22] shrink-0 ${off ? 'opacity-40' : ''}`} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline gap-2">
                        <span className="text-[12px] font-semibold text-white truncate">{locName(aug)}</span>
                        <span className={`text-[10px] font-semibold shrink-0 ${AUGMENT_LEVEL_TEXT[aug.tierLevel] ?? AUGMENT_LEVEL_TEXT[1]}`}>
                          {t(`aug.level.${aug.tierLevel}` as const)}
                        </span>
                        {off && <DisabledAugmentPill className="self-center" />}
                      </div>
                      <div className="mt-0.5 text-[11px] leading-snug text-[#8B93A5] truncate">{locDesc(aug)}</div>
                    </div>
                  </div>
                </AugmentTooltipTrigger>
              </li>
              );
            })}
          </ul>
        </section>
      )}

      {wisps.length > 0 && (
        <section>
          <DrawerSectionTitle>{t('db.sub.wisps')}</DrawerSectionTitle>
          <ul className="mt-2.5">
            {wisps.map((wisp) => (
              <li key={wisp.apiName} className={ROW}>
                <img src={wisp.icon} alt={locName(wisp)} className="w-8 h-8 rounded-[6px] object-cover bg-[#181B22] shrink-0" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-[12px] font-semibold text-white truncate">{locName(wisp)}</span>
                    <MetallicTierBadge tier={wisp.tier} size="sm" tone="soft" />
                  </div>
                  <div className="mt-0.5 text-[11px] leading-snug text-[#8B93A5] truncate">{locDesc(wisp)}</div>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {notes.length > 0 && (
        <section>
          <DrawerSectionTitle>{t('comps.drawer.guide')}</DrawerSectionTitle>
          <ol className="mt-2.5 space-y-2">
            {notes.map((step, idx) => (
              <li key={idx} className="flex items-start gap-2.5 text-[12px] leading-relaxed text-[#CBD5E1]">
                <span className="w-4 shrink-0 text-right font-mono-num text-[11px] leading-relaxed text-[#8B919C]">{idx + 1}</span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
};
