import React from 'react';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { homeWhy } from '../../lib/seo/home-why';

/**
 * Foot of the home page: four selling points, each under a Choncc pose (no card: art, title, text, as the big sites
 * do). Same text as the server HTML (home-why.ts → page-seo), in every site language. Phones: art left, text right
 * (two columns of centred text were cramped at 390px); wider: art over text.
 */
const HomeWhySectionComponent: React.FC = () => {
  const { locale } = useLanguage();
  const why = homeWhy(locale);
  return (
    <section className="mt-14" aria-labelledby="home-why-heading" data-home-why>
      <h2 id="home-why-heading" className="text-center font-tft-display text-[20px] leading-tight text-[#F3F4F6] sm:text-[22px]">
        {why.heading}
      </h2>
      <ul className="mt-6 grid grid-cols-1 gap-y-5 sm:grid-cols-2 sm:gap-x-6 sm:gap-y-8 lg:grid-cols-4 lg:gap-x-8">
        {why.points.map((p) => (
          <li key={p.key} className="flex items-start gap-3.5 text-left sm:flex-col sm:items-center sm:gap-0 sm:text-center">
            <img
              src={p.image}
              alt=""
              width={512}
              height={512}
              loading="lazy"
              decoding="async"
              draggable={false}
              className="h-24 w-24 shrink-0 select-none object-contain sm:h-36 sm:w-36"
            />
            <div className="min-w-0 sm:mt-3">
              <h3 className="text-[15px] font-semibold leading-snug text-[#F3F4F6] sm:text-[16px]">{p.title}</h3>
              <p className="mt-1 max-w-[300px] text-[13px] leading-relaxed text-[#9CA3AF] sm:mx-auto sm:mt-1.5 sm:text-[14px]">{p.text}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
};

/** Memoized: it sits under the tier list, whose state changes on every tap */
export const HomeWhySection = React.memo(HomeWhySectionComponent);
