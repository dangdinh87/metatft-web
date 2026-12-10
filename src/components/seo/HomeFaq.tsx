/**
 * /faq page (linked from the footer). Uses the same generator as the server-rendered FAQPage
 * JSON-LD (lib/seo/home-faq.ts), so the structured data always matches what users read. Heading and
 * intro follow the page locale (tx; the server copy is INFO_PAGE_COPY); the answers are VI/EN, so
 * other locales read the English ones, marked lang="en".
 */
import React, { useEffect, useState } from 'react';
import { PBE_SET } from '../../data/set-registry';
import { META_COMPS } from '../../data/metaComps';
import { tftData } from '../../data/gameData';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { buildHomeFaq, isPbePreview, type FaqEntry } from '../../lib/seo/home-faq';
import { fetchEntityStats, fetchMetaComps } from '../../utils/apiClient';
import type { StatsRegion } from '../../types/tft';

/** Read per render: the active set can switch in place. */
const currentPatch = () => /\d+\.\d+/.exec(tftData.patchLabel)?.[0] ?? '';

export const FaqPage: React.FC<{ region: StatsRegion }> = ({ region }) => {
  const { locale } = useLanguage();
  const lang = locale === 'vi' ? 'vi' : 'en';
  const [faq, setFaq] = useState<FaqEntry[] | null>(() =>
    buildHomeFaq({ lang, comps: META_COMPS, patch: currentPatch(), pbeSet: PBE_SET?.setNumber ?? null })
  );
  // Ranked games behind the numbers (undefined until the sync status arrives)
  const [matchesSampled, setMatchesSampled] = useState<number | undefined>(undefined);
  const preview = isPbePreview(matchesSampled);

  useEffect(() => {
    let cancelled = false;
    // The FAQ describes the VN2 all-ranks data the server renders, whatever region is selected
    const rowsOf = (type: 'units' | 'items' | 'augments') =>
      fetchEntityStats({ type, region: 'VN2', lang })
        .then((r) => r.rows)
        .catch(() => []);
    Promise.all([fetchMetaComps({ region: 'VN2', lang }), rowsOf('units'), rowsOf('items'), rowsOf('augments')])
      .then(([{ comps, sync }, units, items, augments]) => {
        if (cancelled) return;
        const live = (sync?.matchesSampled ?? 0) > 0;
        setMatchesSampled(sync?.matchesSampled ?? 0);
        setFaq(
          buildHomeFaq({
            lang,
            comps: comps.length ? comps : META_COMPS,
            patch: currentPatch(),
            matchesSampled: sync?.matchesSampled,
            windowDays: sync?.windowDays ?? null,
            // Names the server like the FAQPage JSON-LD the worker renders ('…ở máy chủ VN2…')
            region: 'VN2',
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
  }, [lang, region]);

  return (
    <article className="max-w-[760px] py-4">
      <h1 className="text-[22px] font-bold text-[#F3F4F6]">{tx('Frequently asked questions', 'Câu hỏi thường gặp')}</h1>
      <p className="mt-2 text-[13px] leading-relaxed text-[#9CA3AF]">
        {preview
          ? tx(
              'Answers use the PBE preview numbers until ranked games of the new set come in.',
              'Câu trả lời dùng số liệu xem trước từ PBE cho tới khi có trận xếp hạng của mùa mới.'
            )
          : tx(
              'Answers use the latest ranked data and refresh with every sync.',
              'Câu trả lời dùng số liệu xếp hạng mới nhất và tự cập nhật sau mỗi lần đồng bộ.'
            )}
      </p>
      {faq?.length ? (
        <dl lang={lang === locale ? undefined : lang} className="mt-8 grid gap-7">
          {faq.map((f) => (
            <div key={f.question}>
              <dt className="text-[15px] font-semibold text-[#E4E7EC]">{f.question}</dt>
              <dd className="mt-2 text-[14px] leading-relaxed text-[#9CA3AF]">{f.answer}</dd>
            </div>
          ))}
        </dl>
      ) : null}
    </article>
  );
};
