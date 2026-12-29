import NumberFlow from '@number-flow/react';
import { AltArrowDownIcon } from '@solar-icons/react/bold/alt-arrow-down';
import { AltArrowUpIcon } from '@solar-icons/react/bold/alt-arrow-up';
import { motion } from 'framer-motion';
import { useId, useState, type ReactNode } from 'react';
import type { UseQueryResult } from '@tanstack/react-query';
import { TIER_FILL } from '../../../src/lib/ui/tier-fill';
import { art, SITE } from '../lib/art';
import { num, pct, type Change } from '../lib/format';
import type { CompCard } from '../lib/types';

export const cx = (...c: Array<string | false | null | undefined>) => c.filter(Boolean).join(' ');

/** Same art addresses the site uses; a unit without art keeps its box */
export function Face({ id, size = 40, className }: { id: string; size?: number; className?: string }) {
  return <img src={art(id, 'square')} alt="" width={size} height={size} loading="lazy" onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} className={cx('shrink-0 rounded-md bg-raised object-cover', className)} style={{ width: size, height: size }} />;
}
export function Tier({ tier, size = 22 }: { tier: string; size?: number }) {
  return <span className="inline-grid shrink-0 place-items-center rounded font-extrabold text-[#15171c]" style={{ background: TIER_FILL[tier] ?? '#9CA3AF', height: size, minWidth: size, fontSize: size * 0.58, paddingInline: tier.length > 1 ? 4 : 0 }}>{tier}</span>;
}
export const compUrl = (c: CompCard) => (c.offbeat ? `${SITE}/bai-di` : `${SITE}/comps/${c.id}`);

export function Panel({ title, note, right, children, className }: { title?: string; note?: ReactNode; right?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cx('rounded-xl bg-panel p-4 sm:p-5', className)}>
      {title && (
        <header className="mb-4 flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
          <div className="min-w-0">
            <h2 className="text-[17px] leading-6 font-bold">{title}</h2>
            {note && <p className="mt-0.5 text-[13px] leading-5 text-dim">{note}</p>}
          </div>
          {right}
        </header>
      )}
      {children}
    </section>
  );
}

export function Delta({ change, goodWhenUp = true, className }: { change: Change | null; goodWhenUp?: boolean; className?: string }) {
  if (!change) return null;
  const good = change.dir === 'same' ? null : (change.dir === 'up') === goodWhenUp;
  const Icon = change.dir === 'up' ? AltArrowUpIcon : AltArrowDownIcon;
  return (
    <span className={cx('inline-flex items-center gap-1 text-[13px]', good === null ? 'text-dim' : good ? 'text-good' : 'text-bad', className)}>
      {change.dir !== 'same' && <Icon className="size-3.5 shrink-0" aria-hidden />}
      {change.text}
    </span>
  );
}

export function Figure({ label, value, unit, sub, spark, big }: { label: string; value: number | null; unit?: string; sub?: ReactNode; spark?: ReactNode; big?: boolean }) {
  return (
    <div className="min-w-0">
      <div className="text-[13px] leading-5 text-soft">{label}</div>
      <div className="mt-1 flex items-end justify-between gap-3">
        <div className={cx('leading-none font-extrabold tracking-tight', big ? 'text-[40px] sm:text-[52px]' : 'text-[30px] sm:text-[36px]')}>
          {value === null ? <span className="text-[20px] font-semibold text-dim">Chưa đọc được</span> : <><NumberFlow value={value} locales="vi-VN" format={{ maximumFractionDigits: 1 }} />{unit && <span className="ml-1 text-[0.45em] font-semibold text-soft">{unit}</span>}</>}
        </div>
        {spark}
      </div>
      {sub && <div className="mt-2 text-[13px] leading-5 text-dim">{sub}</div>}
    </div>
  );
}

export function Choices<T extends string>({ value, onChange, options, label, small }: { value: T; onChange: (v: T) => void; options: Array<[T, string]>; label: string; small?: boolean }) {
  const id = useId();
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-lg bg-panel p-1">
      {options.map(([v, text]) => (
        <button key={v} type="button" role="radio" aria-checked={v === value} onClick={() => onChange(v)} className={cx('relative rounded-md font-semibold whitespace-nowrap transition-colors duration-150', small ? 'h-8 px-2.5 text-[13px]' : 'h-9 px-3.5 text-[14px]', v === value ? 'text-ink' : 'text-dim hover:text-soft')}>
          {v === value && <motion.span layoutId={id} className="absolute inset-0 rounded-md bg-[#262b36]" transition={{ type: 'spring', bounce: 0.15, duration: 0.35 }} />}
          <span className="relative">{text}</span>
        </button>
      ))}
    </div>
  );
}

export interface Row {
  name: ReactNode;
  id: string;
  value: number;
  share?: number;
  extra?: ReactNode;
}
/** Named amounts, longest first. The bar sits under the words so long names keep their room on a phone. */
export function Bars({ rows, unit, limit = 8, color = 'var(--color-gold)' }: { rows: Row[]; unit: string; limit?: number; color?: string }) {
  const [all, setAll] = useState(false);
  const top = Math.max(1, ...rows.map((r) => r.value));
  const shown = all ? rows : rows.slice(0, limit);
  if (!rows.length) return <Empty>Chưa có số nào trong khoảng này.</Empty>;
  return (
    <div>
      <ul className="space-y-3">
        {shown.map((r, i) => (
          <li key={r.id}>
            <div className="flex items-baseline justify-between gap-3 text-[14px] leading-5">
              <span className="min-w-0 break-words">{r.name}</span>
              <span className="flex shrink-0 items-baseline gap-3">{r.extra}<span className="text-right"><b>{num(r.value)}</b><span className="text-dim"> {unit}{r.share !== undefined && ` · ${pct(r.share, r.share < 0.1 ? 1 : 0)}`}</span></span></span>
            </div>
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-raised">
              <motion.div className="h-full origin-left rounded-full" style={{ background: color, width: `${(r.value / top) * 100}%` }} initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ duration: 0.45, delay: Math.min(0.25, i * 0.03), ease: [0.2, 0.8, 0.2, 1] }} />
            </div>
          </li>
        ))}
      </ul>
      {rows.length > limit && <More open={all} onClick={() => setAll(!all)} n={rows.length - limit} />}
    </div>
  );
}
export function More({ open, onClick, n }: { open: boolean; onClick: () => void; n: number }) {
  return <button type="button" onClick={onClick} className="mt-4 h-10 w-full rounded-lg bg-raised text-[14px] font-semibold text-soft transition-colors hover:bg-[#20242d] hover:text-ink">{open ? 'Thu gọn' : `Xem thêm ${num(n)}`}</button>;
}

export const Empty = ({ children }: { children: ReactNode }) => <p className="py-6 text-center text-[14px] text-dim">{children}</p>;

/** Loading and failing look the same on every page; stale numbers stay on screen while new ones come */
export function Ready<T>({ query, children }: { query: UseQueryResult<T>; children: (data: T) => ReactNode }) {
  if (query.data) return <>{children(query.data)}</>;
  if (query.error)
    return (
      <Panel className="py-14 text-center">
        <p className="text-[17px] font-bold">Không mở được trang này</p>
        <p className="mt-1 text-[14px] text-dim">{query.error.message}</p>
        <button type="button" onClick={() => void query.refetch()} className="mt-5 h-10 rounded-lg bg-gold px-5 text-[14px] font-bold text-[#15171c]">Thử lại</button>
      </Panel>
    );
  return (
    <div aria-busy="true" aria-label="Đang mở" className="grid animate-pulse gap-4">
      <div className="h-32 rounded-xl bg-panel" />
      <div className="h-72 rounded-xl bg-panel" />
      <div className="h-72 rounded-xl bg-panel" />
    </div>
  );
}
