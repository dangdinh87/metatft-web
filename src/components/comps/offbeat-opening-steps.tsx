/**
 * "Cách chơi từng giai đoạn" of a bài dị, under its boards (owner 31/12/2026: "cần hướng dẫn user def đầu game, user ko
 * biết đầu game chơi gì"). The panel only had the level-9 board; the guide's own words sat in another tab.
 */
import React, { useMemo } from 'react';
import { champById } from '../../data/gameData';
import type { Language } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import type { MetaComp } from '../../types/tft';
import { ChampionImage } from '../common/ChampionImage';
import { DrawerSectionTitle } from './comp-list-ui';

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Champion names as the guide writes them, longest first ("Renata Glasc" is written "Renata") */
function champNames(lang: Language): Map<string, string> {
  const out = new Map<string, string>();
  for (const c of champById.values()) {
    if (c.isSummon) continue;
    const name = lang === 'vi' ? c.name : c.nameEn || c.name;
    if (!out.has(name)) out.set(name, c.apiName);
  }
  out.set('Renata', 'DA_RenataGlasc19');
  out.set('Akali', 'DA_Akali_TrueDamage19');
  return out;
}

const StepText: React.FC<{ text: string; names: Map<string, string>; pattern: RegExp }> = ({ text, names, pattern }) => {
  const seen = new Set<string>();
  return (
    <>
      {text.split(pattern).map((part, i) => {
        const id = i % 2 === 1 ? names.get(part) : undefined;
        if (!id) return part;
        const first = !seen.has(id);
        seen.add(id);
        return (
          <span key={i} className="whitespace-nowrap font-semibold text-[#F3F4F6]">
            {first && <ChampionImage championId={id} alt="" className="mr-1 inline-block h-[18px] w-[18px] rounded-[4px] object-cover align-[-4px]" />}
            {part}
          </span>
        );
      })}
    </>
  );
};

export const OffbeatOpeningSteps: React.FC<{ comp: Pick<MetaComp, 'offbeat'>; lang: Language; className?: string }> = ({ comp, lang, className = '' }) => {
  const steps = comp.offbeat?.opening?.steps ?? [];
  const names = useMemo(() => champNames(lang), [lang]);
  const pattern = useMemo(
    () => new RegExp(`(${[...names.keys()].sort((a, b) => b.length - a.length).map(escapeRe).join('|')})(?![\\p{L}\\p{N}])`, 'u'),
    [names]
  );
  if (steps.length === 0) return null;
  return (
    <section className={`space-y-3 lg:pt-3 ${className}`}>
      <DrawerSectionTitle>{tx('How to play each stage', 'Cách chơi từng giai đoạn')}</DrawerSectionTitle>
      <ol className="space-y-3.5">
        {steps.map((s) => (
          <li key={s.stage} className="grid grid-cols-1 gap-x-4 gap-y-1 sm:grid-cols-[84px_minmax(0,1fr)]">
            <span className="text-[13px] font-semibold leading-[1.6] text-[#F5C451]">{tx('Stage {n}', 'Giai đoạn {n}', { n: s.stage })}</span>
            <p className="min-w-0 text-[13px] leading-[1.6] text-[#C9CDD4]">
              <StepText text={lang === 'vi' ? s.vi : s.en} names={names} pattern={pattern} />
            </p>
          </li>
        ))}
      </ol>
    </section>
  );
};
