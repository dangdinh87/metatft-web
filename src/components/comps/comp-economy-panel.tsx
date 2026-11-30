/**
 * "Tiêu vàng" tab of an open comp: when to commit, carousel priority and the leveling stepper, as one
 * calm panel (no boxes: sections are separated by space, titles share one style).
 *  - Commit conditions: a plain checklist.
 *  - Carousel priority: one inline row of component icons, numbered 1..n, thin chevrons between;
 *    what each component builds into lives in its hover / focus tooltip.
 *  - Leveling: a stepper (thin line, one node per stage) like Mobalytics: stage, "Lv N · gold", one line of advice.
 */
import React, { useMemo } from 'react';
import { motion } from 'framer-motion';
import { itemById, resolveCanonicalItemId } from '../../data/gameData';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import type { MetaComp, TftItem } from '../../types/tft';
import { ItemIcon } from '../common/ItemIcon';
import { TftGoldCoinIcon } from '../common/TftIcons';
import { CheckIcon, ChevronIcon } from '../common/ui-icons';
import { HintTooltip } from '../primitives/HintTooltip';
import type { LevelTimingStep } from './CompQuickStartPanel';
import { DrawerSectionTitle } from './comp-list-ui';

const EASE_OUT = [0.22, 1, 0.36, 1] as const;

const SectionTitle = DrawerSectionTitle;

interface CarouselSlot {
  item: TftItem;
  buildsInto: TftItem[];
}

function buildCarouselSlots(comp: MetaComp): CarouselSlot[] {
  const slots: CarouselSlot[] = [];
  for (const raw of comp.carouselPriority) {
    const normId = resolveCanonicalItemId(raw);
    const item = itemById.get(normId);
    if (!item) continue;
    // Finished items this comp equips that are built from this component
    const buildsInto: TftItem[] = [];
    for (const unit of comp.units) {
      for (const rawEquipped of unit.items) {
        const equipped = itemById.get(resolveCanonicalItemId(rawEquipped));
        if (
          equipped &&
          equipped.composition.map(resolveCanonicalItemId).includes(normId) &&
          !buildsInto.includes(equipped)
        ) {
          buildsInto.push(equipped);
        }
      }
    }
    slots.push({ item, buildsInto: buildsInto.slice(0, 3) });
  }
  return slots;
}

export interface CompEconomyPanelProps {
  comp: MetaComp;
  /** Stage-by-stage plan for the comp's playstyle (5 steps) */
  timings: LevelTimingStep[];
  /** Localised "play this when…" lines */
  whenToPlay: string[];
}

export const CompEconomyPanel: React.FC<CompEconomyPanelProps> = ({ comp, timings, whenToPlay }) => {
  const { t, locName } = useLanguage();
  const slots = useMemo(() => buildCarouselSlots(comp), [comp]);

  return (
    <div className="p-4 grid grid-cols-1 gap-x-12 gap-y-7 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-start">
      {/* Carousel priority */}
      {slots.length > 0 && (
        <section>
          <SectionTitle>{t('comps.drawer.carousel')}</SectionTitle>
          <ol className="mt-3.5 flex flex-wrap items-center gap-y-3">
            {slots.map(({ item, buildsInto }, idx) => {
              const name = locName(item);
              return (
                <li key={`${item.apiName}-${idx}`} className="flex items-center">
                  {idx > 0 && <ChevronIcon direction="right" className="w-3 h-3 mx-1.5 shrink-0 text-[#6B7280]" />}
                  <HintTooltip
                    label={name}
                    description={
                      buildsInto.length > 0
                        ? tx('Builds into: {items}', 'Ghép thành: {items}', { items: buildsInto.map((b) => locName(b)).join(', ') })
                        : undefined
                    }
                  >
                    <span
                      tabIndex={0}
                      role="img"
                      aria-label={`${idx + 1}. ${name}`}
                      className="relative inline-flex rounded-[4px] outline-none"
                    >
                      <ItemIcon itemId={item.apiName} size="md" showTooltip={false} />
                      <span
                        aria-hidden="true"
                        className="absolute -top-1.5 -left-1.5 min-w-[16px] h-4 px-1 rounded-full bg-[#D4A853] text-[#111318] text-[10px] font-bold font-mono-num leading-none inline-flex items-center justify-center pointer-events-none"
                      >
                        {idx + 1}
                      </span>
                    </span>
                  </HintTooltip>
                </li>
              );
            })}
          </ol>
        </section>
      )}

      {/* When to commit: a plain checklist */}
      {whenToPlay.length > 0 && (
        <section className="lg:row-start-1 lg:col-start-2">
          <SectionTitle>{t('comps.drawer.whenToPlay')}</SectionTitle>
          <ul className="mt-3 space-y-2">
            {whenToPlay.map((cond, idx) => (
              <li key={idx} className="flex items-start gap-2 text-[12px] leading-relaxed text-[#CBD5E1]">
                <CheckIcon className="w-3.5 h-3.5 shrink-0 mt-[3px] text-[#10B981]" />
                <span>{cond}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Leveling & economy stepper */}
      {timings.length > 0 && (
        <section className="lg:col-span-2">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <SectionTitle>
              {tx('Leveling & Economy Curve ({style})', 'Lộ trình Kinh tế & Lên cấp ({style})', {
                // Same words as the row badges: "Slow Roll 6" reads "Cấp 6" in Vietnamese
                style: comp.playstyle.startsWith('Slow Roll ')
                  ? tx('Lv {n} reroll', 'Cấp {n}', { n: comp.playstyle.slice('Slow Roll '.length) })
                  : comp.playstyle,
              })}
            </SectionTitle>
            <span className="inline-flex items-center gap-1 text-[11px] text-[#8B919C]">
              <TftGoldCoinIcon className="w-3 h-3 shrink-0" />
              {tx('50g interest standard', 'Chuẩn lợi tức 50 vàng')}
            </span>
          </div>

          <ol className="mt-4 grid grid-cols-1 gap-y-4 sm:grid-cols-5 sm:gap-x-4">
            {timings.map((tm, idx) => {
              const last = idx === timings.length - 1;
              return (
                <motion.li
                  key={`${tm.stage}-${idx}`}
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.22, ease: EASE_OUT, delay: 0.05 + idx * 0.05 }}
                  className="relative pl-6 sm:pl-0 sm:pt-6 min-w-0"
                >
                  {/* Node: hollow ring, the last stage (board complete) is filled */}
                  <span
                    aria-hidden="true"
                    className={`absolute left-0 top-[3px] sm:top-0 w-[11px] h-[11px] rounded-full ring-2 ring-[#D4A853] ${
                      last ? 'bg-[#D4A853]' : 'bg-[#171A20]'
                    }`}
                  />
                  {/* Thin line to the next node: grows in left→right (down on phones) as the steps appear */}
                  {!last && (
                    <>
                      <motion.span
                        aria-hidden="true"
                        initial={{ scaleX: 0 }}
                        animate={{ scaleX: 1 }}
                        transition={{ duration: 0.3, ease: EASE_OUT, delay: 0.1 + idx * 0.05 }}
                        style={{ originX: 0 }}
                        className="hidden sm:block absolute top-[5px] left-[18px] -right-4 h-px bg-[#D4A853]/35"
                      />
                      <motion.span
                        aria-hidden="true"
                        initial={{ scaleY: 0 }}
                        animate={{ scaleY: 1 }}
                        transition={{ duration: 0.3, ease: EASE_OUT, delay: 0.1 + idx * 0.05 }}
                        style={{ originY: 0 }}
                        className="sm:hidden absolute left-[5px] top-[18px] -bottom-4 w-px bg-[#D4A853]/35"
                      />
                    </>
                  )}

                  <div className="text-[13px] font-semibold font-mono-num leading-tight text-[#F3F4F6]">{tm.stage}</div>
                  <div className="mt-0.5 text-[11px] font-mono-num leading-snug text-[#9CA3AF]">
                    {tm.lv} · {tm.gold}
                  </div>
                  <p className="mt-1 text-[11px] leading-snug text-[#8B919C]">{tm.note}</p>
                </motion.li>
              );
            })}
          </ol>
        </section>
      )}
    </div>
  );
};
