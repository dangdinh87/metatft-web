import { CalendarIcon } from '@solar-icons/react/bold-duotone/calendar';
import { ChatRoundDotsIcon } from '@solar-icons/react/bold-duotone/chat-round-dots';
import { CursorSquareIcon } from '@solar-icons/react/bold-duotone/cursor-square';
import { GlobalIcon } from '@solar-icons/react/bold-duotone/global';
import { Home2Icon } from '@solar-icons/react/bold-duotone/home-2';
import { MagnifierIcon } from '@solar-icons/react/bold-duotone/magnifier';
import { MenuDotsCircleIcon } from '@solar-icons/react/bold-duotone/menu-dots-circle';
import { RankingIcon } from '@solar-icons/react/bold-duotone/ranking';
import { ServerSquareIcon } from '@solar-icons/react/bold-duotone/server-square';
import { UsersGroupRoundedIcon } from '@solar-icons/react/bold-duotone/users-group-rounded';
import { VideocameraRecordIcon } from '@solar-icons/react/bold-duotone/videocamera-record';
import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useState, type ComponentType, type MouseEvent, type ReactNode } from 'react';
import { useView, warm } from '../lib/api';
import { go, useLocation } from '../lib/router';
import type { Views } from '../lib/types';
import { cx } from './parts';

type IconType = ComponentType<{ className?: string }>;
export interface PageInfo {
  path: string;
  name: string;
  view: keyof Views;
  icon: IconType;
}
export const MENU: Array<{ name: string; pages: PageInfo[] }> = [
  { name: 'Theo dõi', pages: [
    { path: '/', name: 'Hôm nay', view: 'today', icon: Home2Icon },
    { path: '/nguoi-xem', name: 'Người xem', view: 'visitors', icon: UsersGroupRoundedIcon },
    { path: '/hanh-dong', name: 'Hành động', view: 'actions', icon: CursorSquareIcon },
    { path: '/tinh-trang', name: 'Tình trạng', view: 'status', icon: ServerSquareIcon },
  ] },
  { name: 'Nội dung', pages: [
    { path: '/doi-hinh', name: 'Đội hình', view: 'comps', icon: RankingIcon },
    { path: '/ban-cap-nhat', name: 'Bản cập nhật', view: 'patch', icon: CalendarIcon },
    { path: '/web-khac', name: 'Web khác', view: 'rivals', icon: GlobalIcon },
  ] },
  { name: 'Kênh kéo người vào', pages: [
    { path: '/video', name: 'Video', view: 'videos', icon: VideocameraRecordIcon },
    { path: '/google', name: 'Google', view: 'google', icon: MagnifierIcon },
    { path: '/choncc', name: 'Choncc', view: 'chats', icon: ChatRoundDotsIcon },
  ] },
];
export const PAGES = MENU.flatMap((g) => g.pages);

export function Link({ to, className, children, onClick, ...rest }: { to: string; className?: string; children: ReactNode; onClick?: () => void } & Record<`aria-${string}`, string | undefined>) {
  return (
    <a href={to} className={className} {...rest} onClick={(e: MouseEvent) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
      e.preventDefault();
      onClick?.();
      go(to);
    }}>{children}</a>
  );
}

/** Red dot on "Tình trạng" when something is broken, amber when it needs a look */
function useAlert() {
  const counts = useView('today').data?.status.counts;
  return counts?.error ? 'bg-bad' : counts?.warn ? 'bg-gold' : null;
}

function Item({ page, on, alert, onClick }: { page: PageInfo; on: boolean; alert: string | null; onClick?: () => void }) {
  const Icon = page.icon;
  return (
    <div onPointerEnter={() => warm(page.view)}>
      <Link to={page.path} onClick={onClick} aria-current={on ? 'page' : undefined} className={cx('relative flex h-11 items-center gap-3 rounded-lg px-3 text-[15px] font-semibold transition-colors duration-150', on ? 'text-ink' : 'text-dim hover:bg-panel hover:text-soft')}>
        {on && <motion.span layoutId="menu-on" className="absolute inset-0 rounded-lg bg-raised" transition={{ type: 'spring', bounce: 0.12, duration: 0.35 }} />}
        <Icon className={cx('relative size-[22px]', on && 'text-gold')} />
        <span className="relative flex-1">{page.name}</span>
        {alert && page.view === 'status' && <span className={cx('relative size-2.5 rounded-full', alert)} />}
      </Link>
    </div>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const alert = useAlert();
  const [more, setMore] = useState(false);
  useEffect(() => {
    if (!more) return;
    const close = (e: KeyboardEvent) => e.key === 'Escape' && setMore(false);
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [more]);
  const main = MENU[0].pages;
  const inMore = !main.some((p) => p.path === pathname);
  return (
    <div className="lg:grid lg:grid-cols-[232px_minmax(0,1fr)]">
      <aside className="sticky top-0 z-20 hidden h-dvh flex-col gap-6 overflow-y-auto border-r border-[#171a21] bg-page px-3 py-5 lg:flex">
        <a href="https://metatft.cc" target="_blank" rel="noreferrer" className="px-3"><img src="https://metatft.cc/brand/metatft-logo-horizontal.webp" alt="metatft.cc" className="h-8 w-auto" /></a>
        <nav aria-label="Các trang" className="space-y-6">
          {MENU.map((g) => (
            <div key={g.name}>
              <div className="mb-1.5 px-3 text-[12px] font-medium text-dim">{g.name}</div>
              <div className="space-y-0.5">{g.pages.map((p) => <Item key={p.path} page={p} on={p.path === pathname} alert={alert} />)}</div>
            </div>
          ))}
        </nav>
      </aside>

      <main className="relative min-w-0 pb-24 lg:pb-12">{children}</main>

      <nav aria-label="Các trang chính" className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-line bg-[#0e1015] pb-[env(safe-area-inset-bottom)] lg:hidden">
        {main.map((p) => {
          const on = p.path === pathname;
          const Icon = p.icon;
          return (
            <Link key={p.path} to={p.path} aria-current={on ? 'page' : undefined} onClick={() => setMore(false)} className={cx('relative flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-semibold', on ? 'text-ink' : 'text-dim')}>
              <span className="relative"><Icon className={cx('size-6', on && 'text-gold')} />{alert && p.view === 'status' && <span className={cx('absolute -top-0.5 -right-1 size-2.5 rounded-full ring-2 ring-[#0e1015]', alert)} />}</span>
              {p.name}
            </Link>
          );
        })}
        <button type="button" aria-expanded={more} onClick={() => setMore(!more)} className={cx('flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-semibold', inMore || more ? 'text-ink' : 'text-dim')}>
          <MenuDotsCircleIcon className={cx('size-6', (inMore || more) && 'text-gold')} />Thêm
        </button>
      </nav>
      <AnimatePresence>
        {more && (
          <>
            <motion.button type="button" aria-label="Đóng" onClick={() => setMore(false)} className="fixed inset-0 z-20 bg-black/60 lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }} />
            <motion.div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-20 rounded-t-2xl bg-panel p-3 lg:hidden" initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={{ type: 'spring', bounce: 0, duration: 0.35 }}>
              {MENU.slice(1).map((g) => (
                <div key={g.name} className="py-2">
                  <div className="mb-1 px-3 text-[12px] font-medium text-dim">{g.name}</div>
                  <div className="grid grid-cols-2 gap-1">{g.pages.map((p) => <Item key={p.path} page={p} on={p.path === pathname} alert={null} onClick={() => setMore(false)} />)}</div>
                </div>
              ))}
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}

/** The top of every page: what it answers, in one sentence, over the set's art */
export function Head({ title, answer, right, art }: { title: string; answer: ReactNode; right?: ReactNode; art?: string }) {
  return (
    <header className="relative isolate overflow-hidden px-4 pt-6 pb-5 sm:px-8 sm:pt-9">
      {art && <img src={art} alt="" className="art-fade absolute inset-y-0 right-0 -z-10 h-full w-full object-cover object-[center_28%] opacity-45 md:w-3/4" />}
      <div className="mx-auto flex max-w-[1280px] flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div className="min-w-0 max-w-2xl">
          <h1 className="text-[28px] leading-9 font-extrabold tracking-tight sm:text-[34px] sm:leading-10">{title}</h1>
          <p className="mt-1.5 text-[15px] leading-6 text-soft">{answer}</p>
        </div>
        {right}
      </div>
    </header>
  );
}
export const Body = ({ children }: { children: ReactNode }) => <div className="mx-auto grid max-w-[1280px] grid-cols-[minmax(0,1fr)] gap-4 px-4 sm:px-8">{children}</div>;
