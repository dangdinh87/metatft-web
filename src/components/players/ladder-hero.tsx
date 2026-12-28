import type { ReactNode } from 'react';

export interface LadderHeroChip {
  icon?: string;
  label: string;
}

/** Head of the ladder panel: the top tier's crest, the title and one quiet line (set, freshness). */
export function LadderHero({
  crest,
  title,
  meta,
  subtitle,
  chips,
}: {
  crest?: string;
  title: string;
  /** "Mùa 19 · Cập nhật 2 phút trước" */
  meta: string;
  subtitle?: ReactNode;
  chips?: LadderHeroChip[];
}) {
  return (
    <div className="flex min-w-0 items-center gap-3 px-3 pb-4 pt-3.5 sm:px-5">
      {crest && <img src={crest} alt="" className="h-10 w-10 shrink-0 object-contain sm:h-11 sm:w-11" />}
      <div className="min-w-0">
        <h1 className="font-tft-display text-[22px] leading-[1.25] text-[#F3F4F6] sm:text-[24px]">{title}</h1>
        <p className="mt-0.5 text-[12px] text-[#9CA3AF] sm:text-[13px]">{meta}</p>
        {(subtitle || (chips && chips.length > 0)) && (
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5">
            {subtitle && <p className="text-[12px] text-[#C9CDD5] sm:text-[13px]">{subtitle}</p>}
            {chips?.map((c) => (
              <span
                key={c.label}
                className="inline-flex h-6 items-center gap-1.5 rounded-full bg-white/[0.07] pl-1.5 pr-2.5 text-[12px] text-[#E5E7EB]"
              >
                {c.icon && <img src={c.icon} alt="" className="h-4 w-4 object-contain" />}
                {c.label}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
