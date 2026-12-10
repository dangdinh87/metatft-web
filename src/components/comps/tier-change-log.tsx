/**
 * "Nhật ký tier list": what moved on the tier list day by day (GET /api/tft/tier-changes, built from the
 * 06:00 daily snapshots in tier-history.ts). Comps that rose or fell a tier, joined or left the list,
 * with their average placement before → after when the snapshot kept it. Loads when scrolled near.
 *
 * One day at a time (day chips, newest first), its moves split into four groups (up, down, new, left) with a
 * fixed tier column so names line up; 4 compact rows a group before "+n", the four side by side on desktop
 * (Định 09/12/2026: the old 25-row wall of kind pills read as a mess; big cards then took too much room). Flat cards, no borders; dates are the snapshot days (never "last N days" wording).
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { langFromPathname } from '../../lib/seo/site-config';
import type { MetaComp, StatsRegion } from '../../types/tft';
import type { TierChange, TierChangeDay, TierChangeKind } from '../../lib/stats/tier-history';
import { EntityLink } from '../common/EntityLink';
import { MetallicTierBadge } from '../primitives/MetallicTierBadge';
import { TrendIcon } from '../primitives/smooth-icons';

/** Rows a group shows before "+n more"; a busy morning (25 moves) stays one screen tall. */
const GROUP_ROWS = 4;

const TIER_ORDER: Record<string, number> = { 'S+': -1, S: 0, A: 1, B: 2, C: 3, D: 4 };

/** The four groups of one day, in reading order: what to play more of on the left, less of on the right. */
const GROUPS: { kind: TierChangeKind; label: () => string; icon: string; tone: string }[] = [
  { kind: 'up', label: () => tx('Moved up', 'Lên bậc'), icon: '▲', tone: 'text-[#6EE7B7]' },
  { kind: 'down', label: () => tx('Moved down', 'Xuống bậc'), icon: '▼', tone: 'text-[#FCA5A5]' },
  { kind: 'new', label: () => tx('New on the list', 'Mới vào bảng'), icon: '+', tone: 'text-[#E9C86F]' },
  { kind: 'gone', label: () => tx('Left the list', 'Rời bảng'), icon: '−', tone: 'text-[#9CA3AF]' },
];

function dayLabel(day: string, short = false): string {
  const [y, m, d] = day.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  const locale = typeof window === 'undefined' ? 'vi' : langFromPathname(window.location.pathname);
  // Other languages: the weekday and date the way that language writes them ("Mon, 12/8", "12월 8일 (월)").
  // tx('Day {n}') with n = weekday + 1 is a Vietnamese convention and read as "Day 2" for Monday.
  if (locale !== 'vi') {
    try {
      return new Intl.DateTimeFormat(locale, {
        weekday: short ? 'short' : 'long', day: 'numeric', month: 'numeric', timeZone: 'UTC', calendar: 'gregory',
      }).format(date);
    } catch {
      // fall through to the Vietnamese form
    }
  }
  const weekday = date.getUTCDay();
  const wd = short
    ? weekday === 0
      ? tx('Sun', 'CN')
      : tx('Day {n}', 'T{n}', { n: weekday + 1 })
    : weekday === 0
      ? tx('Sun', 'Chủ nhật')
      : tx('Day {n}', 'Thứ {n}', { n: weekday + 1 });
  return `${wd}, ${d}/${m}`;
}

/** One tier slot of a fixed width, so every name in a group starts on the same line. */
const TierSlot: React.FC<{ tier: TierChange['from'] }> = ({ tier }) => (
  <span className="inline-flex w-[22px] justify-center">
    {tier ? <MetallicTierBadge tier={tier} size="sm" /> : <span className="text-[12px] text-[#4B5563]">—</span>}
  </span>
);

/** Average placement before → after; the new value green when it got better (lower), red when worse. */
const AvgCell: React.FC<{ c: TierChange }> = ({ c }) => {
  if (c.avgTo === null && c.avgFrom === null) return null;
  const to = c.avgTo ?? c.avgFrom!;
  const tone =
    c.avgFrom !== null && c.avgTo !== null
      ? c.avgTo < c.avgFrom - 0.005
        ? 'text-[#6EE7B7]'
        : c.avgTo > c.avgFrom + 0.005
          ? 'text-[#FCA5A5]'
          : 'text-[#C9CDD4]'
      : 'text-[#C9CDD4]';
  return (
    <span
      className={`shrink-0 whitespace-nowrap font-mono-num text-[12px] ${tone}`}
      title={c.avgFrom !== null && c.avgTo !== null ? `${c.avgFrom.toFixed(2)} → ${c.avgTo.toFixed(2)}` : undefined}
    >
      {to.toFixed(2)}
    </span>
  );
};

const ChangeRow: React.FC<{ c: TierChange }> = ({ c }) => {
  const { lang } = useLanguage();
  const name = (lang === 'vi' ? c.name : c.nameEn) || c.name;
  const body = (
    <>
      <span className="inline-flex shrink-0 items-center">
        <TierSlot tier={c.from} />
        <span className="w-2.5 text-center text-[10px] text-[#4B5563]">→</span>
        <TierSlot tier={c.to} />
      </span>
      <span className="min-w-0 flex-1 truncate text-[12.5px] font-medium text-[#E5E7EB] group-hover:underline" title={name}>
        {name}
      </span>
      <AvgCell c={c} />
    </>
  );
  const row = 'flex h-7 items-center gap-2 rounded-[5px] px-1.5';
  return c.kind === 'gone' ? (
    <div className={`${row} opacity-70`}>{body}</div>
  ) : (
    <EntityLink kind="comp" id={c.id} className={`group ${row} cursor-pointer transition-colors hover:bg-white/[0.04]`}>
      {body}
    </EntityLink>
  );
};

/** One kind of move for the chosen day: small coloured heading with its count, then up to GROUP_ROWS rows. */
const ChangeGroup: React.FC<{ group: (typeof GROUPS)[number]; changes: TierChange[] }> = ({ group, changes }) => {
  const [open, setOpen] = useState(false);
  const shown = open ? changes : changes.slice(0, GROUP_ROWS);
  const more = changes.length - GROUP_ROWS;
  return (
    <div className="min-w-0 rounded-[8px] bg-[#181B22] p-1.5">
      <div className="flex items-center gap-1.5 px-1.5 pb-0.5 text-[12px] font-semibold">
        <span aria-hidden="true" className={`flex w-3 justify-center ${group.tone}`}>
          {group.kind === 'up' || group.kind === 'down' ? <TrendIcon dir={group.kind} className="h-2.5 w-2.5" /> : group.icon}
        </span>
        <span className={group.tone}>{group.label()}</span>
        <span className="font-mono-num text-[#6B7280]">{changes.length}</span>
        <span className="ml-auto font-normal text-[11px] text-[#6B7280]">{tx('Avg', 'TB')}</span>
      </div>
      {shown.map((c) => (
        <ChangeRow key={c.id} c={c} />
      ))}
      {more > 0 && (
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="h-6 w-full rounded-[5px] text-[11.5px] font-semibold text-[#9CA3AF] transition-colors hover:bg-white/[0.04] hover:text-[#E5E7EB] cursor-pointer"
        >
          {open ? tx('Show less', 'Thu gọn') : tx('+{n} more', '+{n} đội hình', { n: more })}
        </button>
      )}
    </div>
  );
};

export const TierChangeLog: React.FC<{ region: StatsRegion; comps: readonly MetaComp[] }> = ({ region, comps }) => {
  const ref = useRef<HTMLElement>(null);
  const [near, setNear] = useState(false);
  const [days, setDays] = useState<TierChangeDay[] | null>(null);
  const [picked, setPicked] = useState<string | null>(null);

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
  const day = filled ? (filled.find((d) => d.day === picked) ?? filled[0]) : null;
  const byKind = (kind: TierChangeKind) =>
    (day?.changes ?? [])
      .filter((c) => c.kind === kind)
      .sort(
        (a, b) =>
          (TIER_ORDER[a.to ?? a.from ?? 'D'] ?? 9) - (TIER_ORDER[b.to ?? b.from ?? 'D'] ?? 9) ||
          (a.avgTo ?? a.avgFrom ?? 9) - (b.avgTo ?? b.avgFrom ?? 9)
      );
  const groups = GROUPS.map((g) => ({ g, changes: byKind(g.kind) })).filter((x) => x.changes.length > 0);


  return (
    <section ref={ref} aria-labelledby="tier-log-title" className="pt-10">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 id="tier-log-title" className="font-tft-display text-[20px] leading-tight text-[#F3F4F6]">
          {tx('Tier list changes', 'Nhật ký tier list')}
          <span className="ml-2 align-middle font-sans text-[12px] font-normal text-[#8B919C]">
            {tx('each morning, from ranked games', 'mỗi sáng, từ trận rank')}
          </span>
        </h2>
        {filled && filled.length > 1 && (
          <div role="group" aria-label={tx('Day', 'Ngày')} className="flex gap-1 overflow-x-auto scroll-row">
            {filled.map((d) => {
              const active = d.day === day?.day;
              return (
                <button
                  key={d.day}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setPicked(d.day)}
                  className={`h-7 shrink-0 rounded-full px-2.5 text-[12px] font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                    active ? 'bg-[#E9C86F] text-[#14161C]' : 'bg-white/[0.06] text-[#C9CDD4] hover:bg-white/[0.1]'
                  }`}
                >
                  {dayLabel(d.day, true)}
                  <span className={`ml-1.5 font-mono-num ${active ? 'text-[#14161C]/70' : 'text-[#6B7280]'}`}>{d.changes.length}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
      {!filled && near && <div className="h-[150px] rounded-[8px] bg-[#181B22] animate-pulse" />}
      {day && (
        <div key={day.day} className="grid grid-cols-1 items-start gap-1.5 sm:grid-cols-2 xl:grid-cols-4">
          {groups.map(({ g, changes }) => (
            <ChangeGroup key={g.kind} group={g} changes={changes} />
          ))}
        </div>
      )}
    </section>
  );
};

export default TierChangeLog;
