/**
 * Visible FAQ under the tier list. Uses the same generator as the server-rendered FAQPage JSON-LD
 * (lib/seo/home-faq.ts), so the structured data always matches what users read. VI/EN only.
 */
import React, { useEffect, useRef, useState } from 'react';
import { PBE_SET } from '../../data/set-registry';
import { META_COMPS } from '../../data/metaComps';
import { tftData } from '../../data/gameData';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { buildHomeFaq, type FaqEntry } from '../../lib/seo/home-faq';
import { fetchEntityStats, fetchMetaComps } from '../../utils/apiClient';
import type { StatsRegion } from '../../types/tft';

/** Read per render: the active set can switch in place. */
const currentPatch = () => /\d+\.\d+/.exec(tftData.patchLabel)?.[0] ?? '';

export const HomeFaq: React.FC<{ region: StatsRegion }> = ({ region }) => {
  const { locale } = useLanguage();
  const [faq, setFaq] = useState<FaqEntry[] | null>(() =>
    buildHomeFaq({ lang: locale, comps: META_COMPS, patch: currentPatch(), pbeSet: PBE_SET?.setNumber ?? null })
  );

  // The FAQ sits at the bottom of the tier list: fetch its live numbers only when the reader
  // scrolls near it (4 requests that used to compete with the first paint on every visit).
  const sectionRef = useRef<HTMLElement>(null);
  const [nearView, setNearView] = useState(false);
  useEffect(() => {
    const el = sectionRef.current;
    if (!el || nearView) return;
    if (typeof IntersectionObserver === 'undefined') {
      setNearView(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setNearView(true);
          io.disconnect();
        }
      },
      { rootMargin: '600px 0px' }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [nearView, faq]);

  useEffect(() => {
    if (!nearView || (locale !== 'vi' && locale !== 'en')) return;
    let cancelled = false;
    // The FAQ describes the VN2 all-ranks data the server renders, whatever region is selected
    const rowsOf = (type: 'units' | 'items' | 'augments') =>
      fetchEntityStats({ type, region: 'VN2', lang: locale })
        .then((r) => r.rows)
        .catch(() => []);
    Promise.all([fetchMetaComps({ region: 'VN2', lang: locale }), rowsOf('units'), rowsOf('items'), rowsOf('augments')])
      .then(([{ comps, sync }, units, items, augments]) => {
        if (cancelled) return;
        const live = (sync?.matchesSampled ?? 0) > 0;
        setFaq(
          buildHomeFaq({
            lang: locale,
            comps: comps.length ? comps : META_COMPS,
            patch: currentPatch(),
            matchesSampled: sync?.matchesSampled,
            windowDays: sync?.windowDays ?? null,
            ladderPlayers: sync?.ladderPlayers,
            lastSyncAt: sync?.lastSyncAt,
            pbeSet: PBE_SET?.setNumber ?? null,
            // Same rule as the server: never quote synthetic bootstrap rows
            ...(live ? { units, items, augments } : {}),
          })
        );
      })
      .catch(() => {
        // keep the static FAQ
      });
    return () => {
      cancelled = true;
    };
  }, [locale, region, nearView]);

  if (!faq?.length) return null;
  return (
    <section ref={sectionRef} aria-labelledby="home-faq" className="mt-8 pt-6 border-t border-white/[0.06]">
      <h2 id="home-faq" className="text-[15px] font-semibold text-[#E4E7EC]">
        {locale === 'en' ? 'Frequently asked questions' : 'Câu hỏi thường gặp'}
      </h2>
      <dl className="mt-3 grid gap-4 md:grid-cols-2">
        {faq.map((f) => (
          <div key={f.question}>
            <dt className="text-[13px] font-semibold text-[#E4E7EC]">{f.question}</dt>
            <dd className="mt-1 text-[13px] leading-relaxed text-[#9CA3AF]">{f.answer}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
};
