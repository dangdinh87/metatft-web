/**
 * Set 19 unlock tracker: every champion that has to be unlocked in-game, its quest, and a personal
 * "đã mở" checklist (localStorage). Filters: search, cost, band/trait, done or not. The tiles are
 * the champions themselves (splash art + quest text), not cards around other content.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { getCostColor } from '../../data/gameData';
import { squareSrc } from '../../lib/set19/set19-art';
import { foldText, splitCondition, type UnlockableChamp } from '../../lib/set19/set19-data';
import { TacticalStateView } from '../primitives/TacticalStateView';
import { DelayedReveal, LoadingStatus, Skeleton } from '../primitives/loading-states';
import { TftSearchInput } from '../primitives/TftSearchInput';
import { TftSegmented } from '../primitives/TftSegmented';
import { TftSelect } from '../primitives/TftSelect';
import { TraitCrest, artFallback } from './set19-ui';
import { useUnlocked } from './use-unlocked';

type Status = 'all' | 'todo' | 'done';

function CheckGlyph({ on }: { on: boolean }) {
  return (
    <svg
      viewBox="0 0 12 12"
      aria-hidden="true"
      className={`size-3 transition-opacity duration-150 motion-reduce:transition-none ${on ? 'opacity-100' : 'opacity-30'}`}
    >
      <path d="M2.4 6.3 5 8.9l4.6-5.2" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function UnlockRow({ champ, done, onToggle, en }: { champ: UnlockableChamp; done: boolean; onToggle: () => void; en: boolean }) {
  const cost = getCostColor(champ.cost);
  const name = en ? champ.nameEn : champ.name;
  const cond = splitCondition(en ? champ.conditionEn : champ.condition);
  return (
    <li className="grid grid-cols-[40px_minmax(0,1fr)_auto] items-start gap-x-3 gap-y-1 px-3 py-3 sm:px-4 md:grid-cols-[40px_200px_minmax(0,1fr)_auto] md:items-center">
      <img
        src={squareSrc(champ.apiName)}
        alt=""
        width={40}
        height={40}
        loading="lazy"
        decoding="async"
        draggable={false}
        onError={artFallback(champ.squareIcon)}
        className={`size-10 rounded-[6px] border bg-[#1F222B] object-cover transition-opacity motion-reduce:transition-none ${done ? 'opacity-100' : 'opacity-80'}`}
        style={{ borderColor: cost.border }}
      />
      <div className="min-w-0">
        <p className="truncate text-[14px] font-semibold text-[#F3F4F6]">
          {name}
          <span className="font-mono-num ml-2 text-[12px] font-medium" style={{ color: cost.text }}>
            {champ.cost}
            {tx('g', 'v')}
          </span>
        </p>
        <p className="truncate text-[12px] text-[#848B98]">{champ.traits.map((t) => (en ? t.nameEn : t.name)).join(', ')}</p>
      </div>
      <p className="col-span-2 col-start-2 row-start-2 text-[13px] leading-snug text-[#C9CDD4] md:col-span-1 md:col-start-3 md:row-start-1">
        {cond.level !== null && (
          <span className="mr-1.5 text-[#F5A623]">{tx('Lv {n}', 'Cấp {n}', { n: cond.level })} ·</span>
        )}
        {cond.text}
      </p>
      <button
        type="button"
        role="checkbox"
        aria-checked={done}
        onClick={onToggle}
        aria-label={tx('Mark {name} as unlocked', 'Đánh dấu đã mở {name}', { name })}
        className={`touch-hit col-start-3 row-start-1 inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-[6px] border px-2 text-[12px] font-medium outline-none transition-colors focus-visible:border-white/55 motion-reduce:transition-none md:col-start-4 ${
          done
            ? 'border-[#F5A623]/40 bg-[#F5A623]/10 text-[#F5A623]'
            : 'border-white/[0.14] text-[#9CA3AF] hover:border-white/[0.22] hover:text-[#E4E7EC]'
        }`}
      >
        <CheckGlyph on={done} />
        {done ? tx('Unlocked', 'Đã mở') : tx('Not yet', 'Chưa mở')}
      </button>
    </li>
  );
}

/** "Đặt lại" with the app's inline confirm: Hủy after a click, then "Hoàn tác" for a few seconds. */
function ResetControl({ count, onReset, onUndo }: { count: number; onReset: () => void; onUndo: () => void }) {
  const [phase, setPhase] = useState<'idle' | 'confirm' | 'undo'>('idle');
  useEffect(() => {
    if (phase === 'idle') return;
    const t = window.setTimeout(() => setPhase('idle'), phase === 'confirm' ? 4000 : 7000);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setPhase('idle');
    window.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener('keydown', onKey);
    };
  }, [phase]);

  const btn = 'cursor-pointer rounded-[6px] px-2 py-1 text-[12px] outline-none transition-colors hover:text-white focus-visible:outline-1 focus-visible:outline-white/60';
  if (phase === 'confirm') {
    return (
      <span className="inline-flex items-center">
        <button type="button" className={`${btn} font-semibold text-[#FB7185]`} onClick={() => { onReset(); setPhase('undo'); }}>
          {tx('Reset?', 'Đặt lại?')}
        </button>
        <button type="button" className={`${btn} text-[#9CA3AF]`} onClick={() => setPhase('idle')}>
          {tx('Cancel', 'Hủy')}
        </button>
      </span>
    );
  }
  if (phase === 'undo') {
    return (
      <span className="inline-flex items-center text-[12px] text-[#9CA3AF]">
        {tx('Progress reset.', 'Đã đặt lại.')}
        <button type="button" className={`${btn} font-semibold text-[#F3F4F6]`} onClick={() => { onUndo(); setPhase('idle'); }}>
          {tx('Undo', 'Hoàn tác')}
        </button>
      </span>
    );
  }
  if (count === 0) return null;
  return (
    <button type="button" className={`${btn} text-[#9CA3AF]`} onClick={() => setPhase('confirm')}>
      {tx('Reset progress', 'Đặt lại tiến độ')}
    </button>
  );
}

function TrackerSkeleton() {
  return (
    <div aria-busy="true">
      <DelayedReveal>
        <div className="space-y-2">
          {Array.from({ length: 8 }, (_, i) => (
            <Skeleton key={i} className="h-14 rounded-[8px]" />
          ))}
        </div>
      </DelayedReveal>
      <LoadingStatus label={tx('Loading champions', 'Đang tải danh sách tướng')} />
    </div>
  );
}

export function UnlockTracker({
  items,
  error,
  onRetry,
}: {
  /** null while the Set 19 dataset chunk is loading */
  items: UnlockableChamp[] | null;
  error?: boolean;
  onRetry?: () => void;
}) {
  const { locale } = useLanguage();
  const en = locale !== 'vi';
  const { unlocked, toggle, replaceAll } = useUnlocked();
  const [query, setQuery] = useState('');
  const [cost, setCost] = useState<string>('ALL');
  const [trait, setTrait] = useState<string>('ALL');
  const [status, setStatus] = useState<Status>('all');
  const undoRef = useRef<string[]>([]);

  const total = items?.length ?? 0;
  const done = items ? items.filter((c) => unlocked.has(c.apiName)).length : 0;

  const costs = useMemo(() => [...new Set((items ?? []).map((c) => c.cost))].sort((a, b) => a - b), [items]);
  const traitOptions = useMemo(() => {
    const seen = new Map<string, { name: string; nameEn: string; icon: string | null }>();
    for (const c of items ?? []) for (const t of c.traits) if (!seen.has(t.name)) seen.set(t.name, t);
    return [...seen.values()]
      .sort((a, b) => (en ? a.nameEn.localeCompare(b.nameEn, 'en') : a.name.localeCompare(b.name, 'vi')))
      .map((t) => ({
        value: t.name,
        label: en ? t.nameEn : t.name,
        icon: <TraitCrest icon={t.icon} size={20} />,
      }));
  }, [items, en]);

  const visible = useMemo(() => {
    const q = foldText(query.trim());
    return (items ?? []).filter((c) => {
      if (cost !== 'ALL' && String(c.cost) !== cost) return false;
      if (trait !== 'ALL' && !c.traits.some((t) => t.name === trait)) return false;
      const has = unlocked.has(c.apiName);
      if (status === 'done' && !has) return false;
      if (status === 'todo' && has) return false;
      if (!q) return true;
      const hay = foldText(
        [c.name, c.nameEn, c.condition, c.conditionEn, ...c.traits.flatMap((t) => [t.name, t.nameEn])].join(' ')
      );
      return hay.includes(q);
    });
  }, [items, query, cost, trait, status, unlocked]);

  const filtered = query !== '' || cost !== 'ALL' || trait !== 'ALL' || status !== 'all';
  const clearFilters = () => {
    setQuery('');
    setCost('ALL');
    setTrait('ALL');
    setStatus('all');
  };

  return (
    <section id="mo-khoa" className="mt-10 scroll-mt-28" aria-labelledby="s19-unlock-title">
      <div className="max-w-[720px]">
        <h2 id="s19-unlock-title" className="font-tft-display text-[20px] leading-tight text-[#F3F4F6]">
          {tx('Set 19 champion unlocks', 'Mở khóa tướng Mùa 19')}
        </h2>
        <p className="mt-2 text-[13px] leading-relaxed text-[#B6BBC6]">
          {items
            ? tx(
                '{n} champions only join your shop after you finish their quest in a game. Tick the ones you have already unlocked and your list stays in this browser.',
                '{n} tướng chỉ vào cửa hàng sau khi bạn hoàn thành nhiệm vụ trong trận. Đánh dấu những tướng đã mở, danh sách được lưu ngay trên trình duyệt này.',
                { n: total }
              )
            : tx(
                'Some champions only join your shop after you finish their quest in a game. Tick the ones you have already unlocked and your list stays in this browser.',
                'Một số tướng chỉ vào cửa hàng sau khi bạn hoàn thành nhiệm vụ trong trận. Đánh dấu những tướng đã mở, danh sách được lưu ngay trên trình duyệt này.'
              )}{' '}
          <span className="text-[#848B98]">{tx('Data may change with game updates.', 'Dữ liệu có thể thay đổi theo các bản cập nhật.')}</span>
        </p>
      </div>

      {error && !items ? (
        <TacticalStateView
          variant="error"
          title={tx('Could not load the Set 19 data', 'Không tải được dữ liệu Mùa 19')}
          subtitle={tx('Check your connection and try again.', 'Kiểm tra kết nối rồi thử lại.')}
          actionLabel={tx('Try again', 'Thử lại')}
          onAction={onRetry}
        />
      ) : !items ? (
        <div className="mt-6">
          <TrackerSkeleton />
        </div>
      ) : (
        <>
          <div className="mt-6">
            <div className="flex items-end justify-between gap-3">
              <p className="flex items-baseline gap-2">
                <span className="font-mono-num text-[22px] font-bold leading-none text-[#F3F4F6]">{done}</span>
                <span className="font-mono-num text-[14px] font-semibold leading-none text-[#848B98]">/{total}</span>
                <span className="text-[13px] text-[#A9AEBB]">{tx('unlocked', 'đã mở')}</span>
              </p>
              <ResetControl
                count={done}
                onReset={() => {
                  undoRef.current = [...unlocked];
                  replaceAll([]);
                }}
                onUndo={() => replaceAll(undoRef.current)}
              />
            </div>
            <div
              className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/[0.08]"
              role="progressbar"
              aria-label={tx('Unlock progress', 'Tiến độ mở khóa')}
              aria-valuemin={0}
              aria-valuemax={total}
              aria-valuenow={done}
            >
              <div
                className="h-full rounded-full bg-[#F5A623] transition-[width] duration-300 motion-reduce:transition-none"
                style={{ width: `${total ? (done / total) * 100 : 0}%` }}
              />
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-2">
            <TftSearchInput
              value={query}
              onChange={setQuery}
              placeholder={tx('Search champion, trait or quest', 'Tìm tướng, tộc/hệ hoặc nhiệm vụ')}
              aria-label={tx('Search unlockable champions', 'Tìm tướng cần mở khóa')}
              wrapperClassName="w-full sm:w-[280px]"
            />
            <TftSegmented
              size="md"
              ariaLabel={tx('Filter by cost', 'Lọc theo giá')}
              value={cost}
              onChange={setCost}
              options={[
                { value: 'ALL', label: tx('All', 'Tất cả') },
                ...costs.map((c) => ({
                  value: String(c),
                  label: (
                    <span className="font-mono-num" style={{ color: getCostColor(c).text }}>
                      {c}
                    </span>
                  ),
                })),
              ]}
            />
            <TftSelect
              value={trait}
              onChange={setTrait}
              ariaLabel={tx('Filter by trait', 'Lọc theo tộc/hệ')}
              className="w-full sm:w-[200px]"
              options={[{ value: 'ALL', label: tx('All traits', 'Mọi tộc/hệ') }, ...traitOptions]}
            />
            <TftSegmented
              size="md"
              ariaLabel={tx('Filter by progress', 'Lọc theo tiến độ')}
              value={status}
              onChange={setStatus}
              options={[
                { value: 'all', label: tx('All', 'Tất cả') },
                { value: 'todo', label: tx('To unlock', 'Chưa mở') },
                { value: 'done', label: tx('Unlocked', 'Đã mở') },
              ]}
            />
            <p className="ml-auto text-[12px] text-[#8E94A3]" role="status">
              {tx('{n} of {total} shown', 'Hiển thị {n}/{total}', { n: visible.length, total })}
            </p>
          </div>

          {visible.length > 0 ? (
            <ul className="mt-4 divide-y divide-white/[0.06] rounded-[10px] border border-white/[0.08] bg-[#181B22]">
              {visible.map((c) => (
                <UnlockRow key={c.apiName} champ={c} done={unlocked.has(c.apiName)} onToggle={() => toggle(c.apiName)} en={en} />
              ))}
            </ul>
          ) : (
            <TacticalStateView
              variant="empty-search"
              title={tx('No champion matches', 'Không có tướng nào khớp')}
              subtitle={tx('Try another word or clear the filters.', 'Thử từ khóa khác hoặc xóa bộ lọc.')}
              actionLabel={filtered ? tx('Clear filters', 'Xóa bộ lọc') : undefined}
              onAction={filtered ? clearFilters : undefined}
            />
          )}
        </>
      )}
    </section>
  );
}
