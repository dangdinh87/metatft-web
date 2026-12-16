import React from 'react';
import { getDeltaTextColor, getPlaceTextColor } from '../../data/gameData';
import { useLanguage, type Language } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { buildSitePath, type EntityHub } from '../../lib/seo/site-routes';
import { followSiteLink } from '../../lib/ui/follow-site-link';
import { HintTooltip } from '../common/TftTooltip';

/**
 * Shared building blocks for the five detail pages (champion, comp, item, trait, augment).
 * Sections sit on the page and are separated by space (owner rule: no borders or hairlines at all;
 * fills + spacing only).
 */

export const CARD = 'bg-[#181B22] rounded-[10px]';
/** A page section: separated by space, no hairline, no box. */
export const SECTION = 'pt-8';
/**
 * A section whose rows run edge to edge (tables with px-4 cells). It pulls itself out by
 * 16px so headings line up with other sections; separated by space like SECTION.
 */
export const SECTION_FLUSH = '-mx-3 sm:-mx-4 pt-8';
export const ROW_HOVER = 'cursor-pointer transition-colors hover:bg-white/[0.04]';

/** Avg place color: teal when strong, neutral around the mean, muted red when weak. */
export const placeColor = getPlaceTextColor;
/** Delta color: green places higher, red places lower, grey when flat. */
export const deltaColor = getDeltaTextColor;

/**
 * Muted "Gợi ý" tag for a block built by rule rather than read from games, with a tooltip saying what is made up
 * and what is real (owner 16/12/2026 "ko hiểu": the old "Ước tính" said only "partly estimated, not measured").
 */
export const SuggestedTag: React.FC<{ title: string; text: string }> = ({ title, text }) => (
  <HintTooltip title={title} text={text} className="inline-flex">
    <span
      tabIndex={0}
      className="text-[11px] font-normal text-[#848B98] whitespace-nowrap cursor-help underline decoration-dotted decoration-white/20 underline-offset-2"
    >
      {tx('Suggested', 'Gợi ý')}
    </span>
  </HintTooltip>
);

/** 13px title, optional 11px muted subtitle, optional right-side slot. */
export const SectionHead: React.FC<{
  title: React.ReactNode;
  sub?: React.ReactNode;
  /** Beside the title, e.g. a SuggestedTag */
  tag?: React.ReactNode;
  lang: Language;
  right?: React.ReactNode;
}> = ({ title, sub, tag, right }) => (
  <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
    <div className="min-w-0">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-[13px] font-semibold text-[#F3F4F6] leading-tight">{title}</h2>
        {tag}
      </div>
      {sub && <p className="mt-0.5 text-[11px] leading-snug text-[#8B919C]">{sub}</p>}
    </div>
    {right}
  </div>
);

/** A bordered section card with a SectionHead. */
export const Panel: React.FC<{
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  tag?: React.ReactNode;
  lang: Language;
  right?: React.ReactNode;
  children: React.ReactNode;
}> = ({ title, subtitle, tag, lang, right, children }) => (
  <section className={SECTION}>
    <div className="mb-3">
      <SectionHead title={title} sub={subtitle} tag={tag} lang={lang} right={right} />
    </div>
    {children}
  </section>
);

/** Label above a mono value, no box. */
export const Stat: React.FC<{
  label: string;
  value: React.ReactNode;
  unit?: string;
  color?: string;
}> = ({ label, value, unit, color }) => (
  <div className="min-w-0">
    <div className="text-[11px] leading-tight text-[#8B919C] whitespace-nowrap">{label}</div>
    <div className="mt-1 whitespace-nowrap leading-tight">
      <span className="font-mono-num text-[16px] font-semibold" style={{ color: color ?? '#F3F4F6' }}>
        {value}
      </span>
      {unit && <span className="ml-1 text-[11px] text-[#8B919C]">{unit}</span>}
    </div>
  </div>
);

/** Label above arbitrary content, no box (for values that are not plain numbers). */
export const StatBlock: React.FC<{ label: React.ReactNode; children: React.ReactNode; className?: string }> = ({
  label,
  children,
  className = '',
}) => (
  <div className={`min-w-0 ${className}`}>
    <div className="text-[11px] leading-none text-[#8B919C] whitespace-nowrap">{label}</div>
    <div className="mt-1.5 text-[15px] font-semibold leading-none text-[#F3F4F6] whitespace-nowrap">{children}</div>
  </div>
);

/** 1st amber, 2nd-4th light neutral, 5th-8th dim. No rainbow. */
const PLACE_BAR_COLORS: readonly string[] = [
  '#F5A623',
  '#9CA3AF',
  '#9CA3AF',
  '#9CA3AF',
  '#3A3F4B',
  '#3A3F4B',
  '#3A3F4B',
  '#3A3F4B',
];

/** Plain 1 to 8 placement bars; the share shows on hover. */
export const PlaceBars: React.FC<{ hist: number[] }> = ({ hist }) => {
  const max = Math.max(...hist, 1);
  return (
    <div className="grid grid-cols-8 gap-1.5 items-end">
      {hist.map((pct, idx) => (
        <div key={idx} className="flex flex-col items-stretch gap-1" title={`${idx + 1}: ${pct.toFixed(1)}%`}>
          <div className="h-10 flex items-end">
            <div
              className="w-full rounded-t-[2px]"
              style={{
                height: `${Math.max(4, Math.round((pct / max) * 100))}%`,
                backgroundColor: PLACE_BAR_COLORS[idx],
              }}
            />
          </div>
          <span className="text-center text-[10px] font-mono-num text-[#848B98] leading-none">{idx + 1}</span>
        </div>
      ))}
    </div>
  );
};

/**
 * Dataset text arrives with its numeric variables stripped ("% Giáp", "Tướng: , ,").
 * Drop orphan "%" tokens and lines that end in an empty template.
 */
export function cleanDescLines(text: string): string[] {
  return text
    .split(/\n+/)
    .map((l) => l.trim())
    .filter((l) => l && !/[:：]\s*[,;%][,;\s%]*$/.test(l) && !/(^|[\s(:])[+\-−]\s*%/u.test(l))
    .map((l) => l.replace(/(^|\s)%(?=\s|$)/g, '$1').replace(/\s{2,}/g, ' ').trim())
    .filter((l) => /\p{L}/u.test(l));
}

/** Breadcrumb link from a detail page back to its list (/augments, /traits, /items): a real link, in-app */
export const HubCrumb: React.FC<{ hub: EntityHub; label: string }> = ({ hub, label }) => {
  const { locale } = useLanguage();
  const href = buildSitePath({ tab: 'database', detail: null, hub, lang: locale }).pathname;
  return (
    <a
      href={href}
      onClick={(e) => followSiteLink(e, href)}
      className="shrink-0 whitespace-nowrap text-[#9CA3AF] underline-offset-2 hover:text-white hover:underline"
    >
      {label}
    </a>
  );
};
