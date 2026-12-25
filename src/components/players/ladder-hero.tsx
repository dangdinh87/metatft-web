import '@fontsource/oswald/latin-700.css';
import '@fontsource/oswald/vietnamese-700.css';
import type { ReactNode } from 'react';

/**
 * Pengu with the Golden Spatula and a Little Legend: the foreground of the TFT client's own "Ranked"
 * queue card (CommunityDragon TFT export, mode_frontend t_modeselect_ranked_banner, top half cut out).
 */
const RANKED_ART = '/art/ranked/ranked-pengu.webp';

export interface LadderHeroChip {
  icon?: string;
  label: string;
}

/**
 * Compact ladder header in the in-game ranked look: the top tier's crest, a poster title (Oswald, the
 * wordmark face) and the client's Ranked art on the right. Kept short so the ladder starts high.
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
  /** Right-aligned note (e.g. "Cập nhật 2 phút trước") */
  aside?: ReactNode;
}) {
  return (
    <div className="relative overflow-hidden rounded-[14px] bg-[linear-gradient(90deg,#14161C_0%,#181B22_55%,#1F2330_100%)] px-4 py-4 sm:px-6 sm:py-5">
      {/* Art bleeds off the right/bottom edge; hidden on phones where the text needs the width */}
      <img
        src={RANKED_ART}
        alt=""
        aria-hidden="true"
        className="hidden sm:block absolute right-2 -bottom-6 h-[150%] w-auto object-contain pointer-events-none select-none [mask-image:linear-gradient(90deg,transparent_0%,#000_35%)]"
      />
      <div className="relative flex items-center gap-4 min-w-0 sm:pr-56">
        {crest && <img src={crest} alt="" className="w-14 h-14 sm:w-[72px] sm:h-[72px] object-contain shrink-0" />}
        <div className="min-w-0">
          <p className="text-[11px] font-semibold tracking-[0.04em] text-[#E9C86F]">
            {kicker}
            {aside && (
              // Phones: a line of its own; sharing the kicker's line it broke in the middle of the phrase
              <span className="max-sm:block sm:ml-2 font-normal tracking-normal text-[#9CA3AF]">
                <span className="max-sm:hidden">· </span>
                {aside}
              </span>
            )}
          </p>
          <h1 className="mt-2 sm:mt-0.5 font-['Oswald','Be_Vietnam_Pro',sans-serif] font-bold uppercase leading-none tracking-[0.02em] text-white text-[26px] sm:text-[32px]">
            {title}
          </h1>
          {(subtitle || (chips && chips.length > 0)) && (
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5">
              {subtitle && <p className="text-[12px] sm:text-[13px] text-[#C9CDD5]">{subtitle}</p>}
              {chips?.map((c) => (
                <span
                  key={c.label}
                  className="inline-flex items-center gap-1.5 h-6 pl-1.5 pr-2.5 rounded-full bg-white/[0.07] text-[12px] text-[#E5E7EB]"
                >
                  {c.icon && <img src={c.icon} alt="" className="w-4 h-4 object-contain" />}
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
