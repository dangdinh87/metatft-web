/**
 * "Nhật ký tier list": what moved on the tier list day by day (GET /api/tft/tier-changes, built from the
 * 06:00 daily snapshots in tier-history.ts). Comps that rose or fell a tier, joined or left the list,
 * with their average placement before → after when the snapshot kept it. Loads when scrolled near.
 *
 * Flat rows, no borders; dates are the snapshot days (never "last N days" wording).
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import type { MetaComp, StatsRegion } from '../../types/tft';
import type { TierChange, TierChangeDay, TierChangeKind } from '../../lib/stats/tier-history';
import { EntityLink } from '../common/EntityLink';
import { MetallicTierBadge } from '../primitives/MetallicTierBadge';

const DAYS_SHOWN = 3;

const KIND_STYLE: Record<TierChangeKind, { label: () => string; cls: string }> = {
  up: { label: () => tx('Up', 'Lên bậc'), cls: 'bg-[#10B981]/[0.14] text-[#6EE7B7]' },
  down: { label: () => tx('Down', 'Xuống bậc'), cls: 'bg-[#EF4444]/[0.14] text-[#FCA5A5]' },
  new: { label: () => tx('New', 'Mới vào bảng'), cls: 'bg-[#D4A853]/[0.16] text-[#E9C86F]' },
  gone: { label: () => tx('Left', 'Rời bảng'), cls: 'bg-white/[0.06] text-[#9CA3AF]' },
};

function dayLabel(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  const weekday = date.getUTCDay();
  const wd = weekday === 0 ? tx('Sun', 'Chủ nhật') : tx('Day {n}', 'Thứ {n}', { n: weekday + 1 });
  return `${wd}, ${d}/${m}`;
}

const ChangeRow: React.FC<{ c: TierChange }> = ({ c }) => {
  const { lang } = useLanguage();
  const style = KIND_STYLE[c.kind];
  const name = (lang === 'vi' ? c.name : c.nameEn) || c.name;
  const avg =
    c.avgFrom !== null && c.avgTo !== null
      ? `${c.avgFrom.toFixed(2)} → ${c.avgTo.toFixed(2)}`
      : c.avgTo !== null
        ? c.avgTo.toFixed(2)
        : c.avgFrom !== null
          ? c.avgFrom.toFixed(2)
          : null;
  const body = (
    <>
      <span className={`inline-flex items-center h-[22px] px-1.5 rounded-[4px] text-[12px] font-semibold whitespace-nowrap shrink-0 ${style.cls}`}>
        {style.label()}
      </span>
      <span className="inline-flex items-center gap-1 shrink-0 w-[68px]">
        {c.from && <MetallicTierBadge tier={c.from} size="sm" />}
        {c.from && c.to && <span className="text-[12px] text-[#6B7280]">→</span>}
        {c.to && <MetallicTierBadge tier={c.to} size="sm" />}
      </span>
      <span className="flex-1 min-w-0 truncate text-[13px] font-medium text-[#E5E7EB] group-hover:underline">{name}</span>
      {avg && (
        <span className="hidden sm:inline text-[12px] text-[#8B919C] whitespace-nowrap">
          {tx('Avg', 'TB')} <span className="font-mono-num text-[#C9CDD4]">{avg}</span>
        </span>
      )}
    </>
  );
  return c.kind === 'gone' ? (
    <div className="flex items-center gap-2.5 px-3 py-2 rounded-[8px] bg-[#181B22] opacity-70">{body}</div>
  ) : (
    <EntityLink kind="comp" id={c.id} className="group flex items-center gap-2.5 px-3 py-2 rounded-[8px] bg-[#181B22] hover:bg-[#1D2028] transition-colors cursor-pointer">
      {body}
    </EntityLink>
  );
};

export const TierChangeLog: React.FC<{ region: StatsRegion; comps: readonly MetaComp[] }> = ({ region, comps }) => {
  const ref = useRef<HTMLElement>(null);
  const [near, setNear] = useState(false);
  const [days, setDays] = useState<TierChangeDay[] | null>(null);
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setNear(true);
      return;
    }
    const io = new IntersectionObserver((e) => e.some((x) => x.isIntersecting) && setNear(true), { rootMargin: '600px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!near) return;
    let alive = true;
    fetch(`/api/tft/tier-changes?region=${encodeURIComponent(region)}`)
      .then((r) => (r.ok ? (r.json() as Promise<{ days: TierChangeDay[] }>) : { days: [] }))
      .then((d) => alive && setDays(d.days ?? []))
      .catch(() => alive && setDays([]));
    return () => {
      alive = false;
    };
  }, [near, region]);

  // Older snapshots kept no names: take them from the comps on the page
  const filled = useMemo(() => {
    if (!days) return null;
    const byId = new Map(comps.map((c) => [c.id, c]));
    return days
      .map((d) => ({
        ...d,
        changes: d.changes
          .map((c) => {
            const comp = byId.get(c.id);
            return c.name || !comp ? c : { ...c, name: comp.name, nameEn: comp.nameEn || comp.name };
          })
          .filter((c) => c.name),
      }))
      .filter((d) => d.changes.length > 0);
  }, [days, comps]);

  // Nothing logged yet (first days of a set): the section stays out of the page
  if (filled && filled.length === 0) return <section ref={ref} aria-hidden="true" />;
  const shown = filled ? (showAll ? filled : filled.slice(0, DAYS_SHOWN)) : [];

  return (
    <section ref={ref} aria-labelledby="tier-log-title" className="pt-10">
      <h2 id="tier-log-title" className="font-tft-display text-[22px] leading-tight text-[#F3F4F6]">
        {tx('Tier list changes', 'Nhật ký tier list')}
      </h2>
      <p className="mt-0.5 mb-3 text-[12px] text-[#8B919C]">
        {tx('What moved each morning, from ranked games.', 'Đội hình lên, xuống bậc mỗi sáng, tính từ trận rank.')}
      </p>
      {!filled && near && <div className="h-[120px] rounded-[8px] bg-[#181B22] animate-pulse" />}
      <div className="space-y-5">
        {shown.map((d) => (
          <div key={d.day}>
            <div className="mb-1.5 text-[13px] font-semibold text-[#C9CDD4]">{dayLabel(d.day)}</div>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-1">
              {d.changes.map((c) => (
                <ChangeRow key={`${d.day}-${c.id}`} c={c} />
              ))}
            </div>
          </div>
        ))}
      </div>
      {filled && filled.length > DAYS_SHOWN && (
        <button
          type="button"
          onClick={() => setShowAll((v) => !v)}
          className="mt-3 h-9 px-3 rounded-[8px] text-[13px] font-semibold text-[#C9CDD4] bg-white/[0.06] hover:bg-white/[0.1] transition-colors cursor-pointer"
        >
          {showAll ? tx('Show less', 'Thu gọn') : tx('Earlier days', 'Xem các ngày trước')}
        </button>
      )}
    </section>
  );
};

export default TierChangeLog;
