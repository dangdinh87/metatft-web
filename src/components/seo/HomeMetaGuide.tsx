import React, { useMemo } from 'react';
import { ACTIVE_SET } from '../../data/set-registry';
import { tftData } from '../../data/gameData';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { homeMetaGuide } from '../../lib/seo/home-meta-guide';
import type { MetaComp } from '../../types/tft';
import { ChampPortrait } from '../common/ChampPortrait';
import { EntityLink } from '../common/EntityLink';
import { compCoreRoles } from '../comps/ItemBagOptimizer';
import { MetallicTierBadge } from '../primitives/MetallicTierBadge';

/**
 * Under the tier list, Vietnamese only: the same text the server renders (home-meta-guide.ts), over the comps on screen.
 *
 * Laid out like the big sites' foot-of-page guides (owner 23/12/2026: "gớm quá, rối, wording ko chuẩn" on the first
 * version, metatft.me as the reference): four stat tiles with the comp's carry, comps per play style as chips, the
 * column meanings as one table, the questions as an accordion (the answers stay in the page for crawlers).
 */
const H2 = 'font-tft-display text-[20px] leading-tight text-[#F3F4F6]';
const PANEL = 'rounded-[10px] border border-white/[0.06] bg-[#181B22]';

const carryOf = (comp: MetaComp) => compCoreRoles(comp).primaryCarry?.champId ?? comp.units[0]?.champId;

/** A comp as a chip: carry face, name, tier */
const CompChip: React.FC<{ comp: MetaComp }> = ({ comp }) => {
  const carry = carryOf(comp);
  return (
    <EntityLink
      kind="comp"
      id={comp.id}
      className="inline-flex h-9 max-w-full items-center gap-2 rounded-[8px] bg-[#1F222B] pr-2.5 pl-1 text-[13px] font-medium text-[#F5C451] transition-colors duration-150 hover:bg-[#262A34] hover:text-[#FBD38D] cursor-pointer"
    >
      {carry && <ChampPortrait champId={carry} size="xxs" shape="circle" link={false} />}
      <span className="min-w-0 truncate">{comp.name}</span>
      <MetallicTierBadge tier={comp.tier} size="sm" tone="soft" className="shrink-0" />
    </EntityLink>
  );
};

const ChevronDown: React.FC = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4 shrink-0 text-[#8B919C] transition-transform duration-200 group-open:rotate-180">
    <path d="m6 9 6 6 6-6" />
  </svg>
);

const HomeMetaGuideComponent: React.FC<{ comps: MetaComp[]; patch: string | null }> = ({ comps, patch }) => {
  const { locale } = useLanguage();
  const guide = useMemo(
    () => (locale === 'vi' && ACTIVE_SET.status === 'live' && patch ? homeMetaGuide(comps, patch, tftData.setNumber) : null),
    [comps, locale, patch]
  );
  if (!guide) return null;
  return (
    <section className="mt-12 space-y-10" data-home-meta-guide>
      {/* Today in four numbers */}
      <div>
        <h2 className={H2}>{guide.summaryHeading}</h2>
        <p className="mt-1.5 max-w-[760px] text-[14px] leading-relaxed text-[#9CA3AF]">{guide.summary}</p>
        <dl className="mt-4 grid grid-cols-2 gap-2 sm:gap-2.5 lg:grid-cols-4">
          {guide.picks.map((p) => {
            const carry = carryOf(p.comp);
            return (
              <div key={p.label} className={`${PANEL} flex flex-col items-start gap-2 px-3 py-3 sm:flex-row sm:items-center sm:gap-3 sm:px-3.5`}>
                {carry && <ChampPortrait champId={carry} size="sm" shape="circle" />}
                <div className="min-w-0 w-full">
                  <dt className="text-[12px] text-[#8B919C]">{p.label}</dt>
                  <dd className="mt-0.5 font-tft-display text-[22px] leading-none text-[#F3F4F6]">{p.value}</dd>
                  {p.note && <dd className="mt-1 text-[12px] text-[#8B919C]">{p.note}</dd>}
                  <dd className="mt-1 truncate text-[13px]">
                    <EntityLink kind="comp" id={p.comp.id} className="font-medium text-[#F5C451] hover:underline cursor-pointer">
                      {p.comp.name}
                    </EntityLink>
                  </dd>
                </div>
              </div>
            );
          })}
        </dl>
      </div>

      {/* Which comp for which play style: one row each, comps as chips */}
      <div>
        <h2 className={H2}>{guide.playHeading}</h2>
        <dl className={`${PANEL} mt-3 divide-y divide-white/[0.06]`}>
          {guide.plays.map((p) => (
            <div key={p.situation} className="flex flex-col gap-2 px-3.5 py-3 sm:flex-row sm:items-center sm:gap-4">
              <dt className="text-[13px] font-semibold text-[#D1D5DB] sm:w-[240px] sm:shrink-0">{p.situation}</dt>
              <dd className="flex min-w-0 flex-wrap gap-1.5">
                {p.comps.map((c) => (
                  <CompChip key={c.id} comp={c} />
                ))}
              </dd>
            </div>
          ))}
        </dl>
      </div>

      {/* What each column means: a table, as metatft.me does */}
      <div>
        <h2 className={H2}>{guide.readHeading}</h2>
        <table className={`${PANEL} mt-3 w-full overflow-hidden text-left text-[13.5px]`}>
          <tbody className="divide-y divide-white/[0.06]">
            {guide.read.map((r) => (
              <tr key={r.term}>
                <th scope="row" className="w-[96px] px-3.5 py-2.5 align-top font-semibold text-[#E4E7EC] sm:w-[120px]">
                  {r.term}
                </th>
                <td className="py-2.5 pr-3.5 leading-relaxed text-[#9CA3AF]">{r.meaning}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Questions as an accordion: the answers are in the DOM (crawlers read them), opened one by one */}
      <div>
        <h2 className={H2}>{guide.faqHeading}</h2>
        <div className="mt-3 grid gap-2 lg:grid-cols-2">
          {guide.faq.map((f) => (
            <details key={f.question} className={`${PANEL} group self-start`}>
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-3.5 py-3 text-[14px] font-semibold text-[#E4E7EC] [&::-webkit-details-marker]:hidden">
                <span>{f.question}</span>
                <ChevronDown />
              </summary>
              <p className="px-3.5 pb-3.5 text-[14px] leading-relaxed text-[#9CA3AF]">{f.answer}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
};

/** Memoized: it sits under the tier list, whose state changes on every tap */
export const HomeMetaGuide = React.memo(HomeMetaGuideComponent);
