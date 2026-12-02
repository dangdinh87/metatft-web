import '@fontsource/oswald/latin-700.css';
import '@fontsource/oswald/vietnamese-700.css';
import type { ReactNode } from 'react';
import { liveSetArt } from '../common/SetBackdrop';

export interface LadderHeroChip {
  icon?: string;
  label: string;
}

/**
 * Ladder header band, styled like the in-game ranked screen: live-set key art on the right, a dark
 * fade on the left for text, the top tier's crest and a poster title (Oswald, the wordmark face).
 */
export function LadderHero({
  crest,
  kicker,
  title,
  subtitle,
  chips,
  aside,
}: {
  crest?: string;
  kicker: string;
  title: string;
  subtitle?: ReactNode;
  chips?: LadderHeroChip[];
  /** Right-aligned note (e.g. "Cập nhật 2 giờ trước") */
  aside?: ReactNode;
}) {
  const art = liveSetArt();
  return (
    <div className="relative overflow-hidden rounded-[14px] bg-[#0B0D11] min-h-[168px] sm:min-h-[196px] flex items-end px-4 py-5 sm:px-7 sm:py-6">
      <picture aria-hidden="true">
        <source media="(min-width: 1280px)" srcSet={art.wide} />
        <img src={art.narrow} alt="" className="absolute inset-0 w-full h-full object-cover object-[center_30%]" />
      </picture>
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-[linear-gradient(90deg,rgba(11,13,17,0.96)_0%,rgba(11,13,17,0.82)_40%,rgba(11,13,17,0.25)_78%,rgba(11,13,17,0.1)_100%),linear-gradient(0deg,rgba(11,13,17,0.85)_0%,transparent_55%)]"
      />
      {aside && <div className="absolute right-4 top-3.5 sm:right-6 text-[12px] text-[#C9CDD5]">{aside}</div>}
      <div className="relative flex items-center gap-4 sm:gap-5 min-w-0">
        {crest && <img src={crest} alt="" className="w-16 h-16 sm:w-[104px] sm:h-[104px] object-contain shrink-0" />}
        <div className="min-w-0">
          <p className="text-[11px] sm:text-[12px] font-semibold tracking-[0.04em] text-[#E9C86F]">{kicker}</p>
          <h2 className="mt-0.5 mb-1 font-['Oswald','Be_Vietnam_Pro',sans-serif] font-bold uppercase leading-none tracking-[0.02em] text-white text-[30px] sm:text-[44px]">
            {title}
          </h2>
          {subtitle && <p className="text-[12px] sm:text-[13px] text-[#C9CDD5]">{subtitle}</p>}
          {chips && chips.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {chips.map((c) => (
                <span
                  key={c.label}
                  className="inline-flex items-center gap-1.5 h-[26px] pl-1.5 pr-2.5 rounded-full bg-white/[0.08] text-[12px] text-[#E5E7EB]"
                >
                  {c.icon && <img src={c.icon} alt="" className="w-[18px] h-[18px] object-contain" />}
                  {c.label}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
