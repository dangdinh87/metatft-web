/** The four numbers of a tier list row (TB, TL chọn, Top 1, Top 4), memoized apart from the row like its face. */
import React from 'react';
import { isRealPatchTrend } from '../../lib/clustering/comp-signals';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { hasObservedSample } from '../../lib/observed-stats';
import type { MetaComp } from '../../types/tft';
import { HintTooltip } from '../primitives/HintTooltip';
import { PatchTrendChip } from './comp-signals-ui';

const COMP_KPI_COLS = 'grid-cols-4 gap-x-3 sm:gap-x-5 xl:grid-cols-[repeat(4,62px)] xl:gap-x-2.5';

const CompRowStatsComponent: React.FC<{ comp: MetaComp; generated: boolean }> = ({ comp, generated }) => {
  // tx() reads the language at call time: subscribing here is what redraws the labels when it changes
  useLanguage();
  // Seeded comps with no ranked boards behind them carry placeholder numbers: the row shows dashes
  const observed = hasObservedSample(comp);
  // Until an owner-picked (S+) comp has a reliable ranked sample its stats block is hidden (dashes, or "100% top 4" off
  // two games, under a gold S+ read as broken). A bài dị has no comp stats: its column stays empty (width kept)
  const showKpis = comp.offbeat === undefined && !generated && (comp.curated !== true || (observed && !comp.lowSample));
  const avgPlaceColor = observed && comp.avgPlace <= 4.15 ? '#D4A853' : '#E5E7EB';
  return (
    <div
      aria-hidden={showKpis ? undefined : true}
      className={`grid shrink-0 ${COMP_KPI_COLS} font-mono-num ${showKpis ? '' : 'invisible max-xl:hidden'}`}
      title={observed ? undefined : tx('Waiting for ranked games this set', 'Đang chờ trận rank mùa này')}
    >
      {[
        {
          k: tx('Avg', 'TB'),
          v: observed ? comp.avgPlace.toFixed(2) : '—',
          color: avgPlaceColor,
          bold: true,
          // Under the avg place it qualifies (owner 16/12/2026: "nên để dưới số trung bình và show hợp lý"),
          // only when the change beats placement noise (isRealPatchTrend)
          sub: observed && isRealPatchTrend(comp.patchTrend) ? <PatchTrendChip trend={comp.patchTrend} /> : null,
          hint: tx('Average placement', 'Hạng trung bình'),
          why: `${tx(
            'Average finishing place with this comp, from 1 (first) to 8 (last). Lower is better; 4.5 is an average game.',
            'Hạng trung bình khi kết thúc trận với đội này, từ 1 (nhất) tới 8 (bét). Càng thấp càng tốt; 4.5 là mức trung bình.'
          )}${
            observed && isRealPatchTrend(comp.patchTrend)
              ? ` ${tx('Patch {prev}: {a} → {cur}: {b}.', 'Bản {prev}: {a} → bản {cur}: {b}.', {
                  prev: comp.patchTrend.prevPatch,
                  a: comp.patchTrend.prevAvgPlace.toFixed(2),
                  cur: comp.patchTrend.patch,
                  b: comp.patchTrend.avgPlace.toFixed(2),
                })}`
              : ''
          }`,
        },
        {
          k: tx('Pick', 'TL chọn'),
          v: observed ? `${comp.pickRate.toFixed(1)}%` : '—',
          hint: tx('Pick rate', 'Tỉ lệ chọn'),
          why: tx(
            'Share of players who play this comp. High means many players go for it, so its champions get contested.',
            'Phần trăm người chơi chọn đội này. Càng cao càng nhiều người chơi, dễ bị tranh tướng.'
          ),
        },
        {
          k: tx('Win', 'Top 1'),
          v: observed ? `${comp.winRate.toFixed(1)}%` : '—',
          hint: tx('Win rate', 'Tỉ lệ về nhất'),
          why: tx('Share of games this comp finishes first.', 'Phần trăm số trận đội này về nhất.'),
        },
        {
          k: 'Top 4',
          v: observed ? `${comp.top4Rate.toFixed(1)}%` : '—',
          hint: tx('Top 4 rate', 'Tỉ lệ Top 4'),
          why: tx(
            'Share of games this comp finishes in the top 4, the places that gain rank points.',
            'Phần trăm số trận đội này lọt Top 4, tức là được cộng điểm rank.'
          ),
        },
      ].map((m) => (
        <div key={m.k} className="xl:text-right">
          {/* Hover (or tap) a number for what it means (owner 12/12/2026: "giải thích nó là gì") */}
          <HintTooltip label={m.hint} description={m.why}>
            <span className="block cursor-help">
              <span className="block text-[12px] max-sm:text-[11px] text-[#8B919C] font-sans whitespace-nowrap">{m.k}</span>
              <span
                className={`block leading-tight ${m.bold ? 'text-[19px] max-sm:text-[16px] font-bold' : 'text-[17px] max-sm:text-[15px] font-semibold text-[#E5E7EB]'}`}
                style={m.color ? { color: m.color } : undefined}
              >
                {m.v}
              </span>
              {'sub' in m && m.sub && <span className="block leading-none mt-0.5">{m.sub}</span>}
            </span>
          </HintTooltip>
        </div>
      ))}
    </div>
  );
};

export const CompRowStats = React.memo(CompRowStatsComponent);
