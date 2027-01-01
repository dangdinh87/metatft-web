/**
 * "Cách chơi từng giai đoạn" of a bài dị, under its boards (owner 31/12/2026: "cần hướng dẫn user def đầu game, user ko
 * biết đầu game chơi gì"). The panel only had the level-9 board; the guide's own words sat in another tab.
 */
import React, { useMemo } from 'react';
import { champById } from '../../data/gameData';
import type { Language } from '../../lib/i18n/LanguageContext';
import type { MetaComp } from '../../types/tft';
import { StageStepList, UnitWord } from './comp-stage-steps';

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Champion names as the guide writes them, longest first ("Renata Glasc" is written "Renata", "Nunu & Willump" "Nunu") */
function champNames(lang: Language): Map<string, string> {
  const out = new Map<string, string>();
  for (const c of champById.values()) {
    if (c.isSummon) continue;
    const name = lang === 'vi' ? c.name : c.nameEn || c.name;
    if (!out.has(name)) out.set(name, c.apiName);
  }
  out.set('Renata', 'DA_RenataGlasc19');
  out.set('Akali', 'DA_Akali_TrueDamage19');
  out.set('Nunu', 'DA_Nunu19');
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
        return <UnitWord key={i} champId={id} name={part} portrait={first} />;
      })}
    </>
  );
};

export const OffbeatOpeningSteps: React.FC<{ comp: Pick<MetaComp, 'offbeat'>; lang: Language; className?: string }> = ({ comp, lang, className = '' }) => {
  const steps = comp.offbeat?.opening?.steps ?? [];
  const names = useMemo(() => champNames(lang), [lang]);
  const pattern = useMemo(
    () => new RegExp(`(${[...names.keys()].sort((a, b) => b.length - a.length).map(escapeRe).join('|')})${[...names.keys()].some((n) => /[^\u0000-\u024f]/.test(n)) ? '' : '(?![\\p{L}\\p{N}])'}`, 'u'),
    [names]
  );
  if (steps.length === 0) return null;
  return (
    <StageStepList
      className={className}
      steps={steps.map((s) => ({ stage: s.stage, body: <StepText text={lang === 'vi' ? s.vi : s.en} names={names} pattern={pattern} /> }))}
    />
  );
};
