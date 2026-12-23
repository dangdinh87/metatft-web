import React, { useMemo } from 'react';
import { ACTIVE_SET } from '../../data/set-registry';
import { tftData } from '../../data/gameData';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { homeMetaGuide } from '../../lib/seo/home-meta-guide';
import type { MetaComp } from '../../types/tft';
import { EntityLink } from '../common/EntityLink';

const H2 = 'font-tft-display text-[20px] leading-tight text-[#F3F4F6]';
const CompName: React.FC<{ comp: MetaComp }> = ({ comp }) => (
  <EntityLink kind="comp" id={comp.id} className="font-medium text-[#E4E7EC] hover:text-white hover:underline cursor-pointer">
    {comp.name}
  </EntityLink>
);

/** Under the tier list, Vietnamese only: the same text the server renders (home-meta-guide.ts), over the comps on screen. */
export const HomeMetaGuide: React.FC<{ comps: MetaComp[]; patch: string | null }> = ({ comps, patch }) => {
  const { locale } = useLanguage();
  const guide = useMemo(
    () => (locale === 'vi' && ACTIVE_SET.status === 'live' && patch ? homeMetaGuide(comps, patch, tftData.setNumber) : null),
    [comps, locale, patch]
  );
  if (!guide) return null;
  return (
    <section className="mt-12 space-y-9" data-home-meta-guide>
      <div>
        <h2 className={H2}>{guide.summaryHeading}</h2>
        <p className="mt-2 max-w-[760px] text-[14px] leading-relaxed text-[#9CA3AF]">{guide.summary}</p>
        <dl className="mt-4 grid grid-cols-2 gap-2.5 lg:grid-cols-4">
          {guide.picks.map((p) => (
            <div key={p.label} className="rounded-[10px] bg-[#181B22] px-3.5 py-3">
              <dt className="text-[12px] text-[#8B919C]">{p.label}</dt>
              <dd className="mt-1 font-tft-display text-[22px] leading-none text-[#F3F4F6]">{p.value}</dd>
              <dd className="mt-1.5 text-[13px] leading-snug"><CompName comp={p.comp} /></dd>
            </div>
          ))}
        </dl>
      </div>
      <div className="grid gap-9 lg:grid-cols-2 lg:gap-10">
        <div>
          <h2 className={H2}>{guide.playHeading}</h2>
          <dl className="mt-3 grid gap-3">
            {guide.plays.map((p) => (
              <div key={p.situation}>
                <dt className="text-[13px] text-[#8B919C]">{p.situation}</dt>
                <dd className="mt-0.5 text-[14px] leading-relaxed text-[#9CA3AF]">
                  {p.comps.map((c, i) => (
                    <React.Fragment key={c.id}>
                      {i > 0 && ', '}
                      <CompName comp={c} />
                    </React.Fragment>
                  ))}
                </dd>
              </div>
            ))}
          </dl>
        </div>
        <div>
          <h2 className={H2}>{guide.readHeading}</h2>
          {guide.read.map((t) => (
            <p key={t} className="mt-2.5 text-[14px] leading-relaxed text-[#9CA3AF]">{t}</p>
          ))}
        </div>
      </div>
      <div>
        <h2 className={H2}>{guide.faqHeading}</h2>
        <dl className="mt-3 grid gap-x-10 gap-y-5 lg:grid-cols-2">
          {guide.faq.map((f) => (
            <div key={f.question}>
              <dt className="text-[14px] font-semibold text-[#E4E7EC]">{f.question}</dt>
              <dd className="mt-1 text-[14px] leading-relaxed text-[#9CA3AF]">{f.answer}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
};
