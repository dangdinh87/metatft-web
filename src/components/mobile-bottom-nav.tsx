/**
 * Phones (<768px): the site menu as an app-style tab bar pinned to the bottom edge (owner 22/12/2026: "nên triển khai
 * bottom menu trên phone"). It replaces the header's sideways-scrolling tab row there, which cut "Người Chơi" and
 * "Tin Tức" off the screen. Five slots: Đội Hình · Bài Dị · Thống Kê · Dữ Liệu (sheet) · Thêm (sheet: Công Cụ,
 * Người Chơi, Tin Tức). Same entries, links and active state as the header menu (Navbar builds them).
 *
 * Its height lives in `--bottom-nav-h` (index.css): the page pads its bottom by it and every floating control
 * (Choncc, scroll-to-top, toasts…) lifts by it, so nothing sits under the bar.
 */
import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { RankingIcon } from '@solar-icons/react/bold-duotone/ranking';
import { StarsMinimalisticIcon } from '@solar-icons/react/bold-duotone/stars-minimalistic';
import { ChartSquareIcon } from '@solar-icons/react/bold-duotone/chart-square';
import { Book2Icon } from '@solar-icons/react/bold-duotone/book-2';
import { WidgetIcon } from '@solar-icons/react/bold-duotone/widget';
import { MobileSheet, SheetStagger } from './common/mobile-sheet';
import { GuideIcon } from './common/ui-icons';
import { AddToHomeRow, AddToHomeSheet, AddToHomeStrip, useAddToHome } from './pwa/add-to-home-screen';
import { tx } from '../lib/i18n/tx';

export interface BottomNavLink {
  key: string;
  label: string;
  isNew?: boolean;
  newNote?: string;
  icon?: React.ReactNode;
  href: string;
  active: boolean;
  open: () => void;
  preload?: () => void;
}
export interface BottomNavGroup {
  key: string;
  label: string;
  links: BottomNavLink[];
}
export type BottomNavEntry = BottomNavLink | BottomNavGroup;

const isGroup = (e: BottomNavEntry | undefined): e is BottomNavGroup => Boolean(e && 'links' in e);
const isLink = (e: BottomNavEntry | undefined): e is BottomNavLink => Boolean(e && !('links' in e));
const plainClick = (e: React.MouseEvent) => !(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0);

type IconCmp = React.FC<{ className?: string }>;
/** Keys of the header entries that get their own slot; everything else goes in "Thêm". */
const SLOT_ICONS: Record<string, IconCmp> = {
  comps: RankingIcon,
  offbeat: StarsMinimalisticIcon,
  explorer: ChartSquareIcon,
  data: Book2Icon,
};

/** Rows with no icon of their own in the header (top-level links) get one here, so a sheet's rows line up */
const ROW_ICON_FALLBACK: Record<string, React.ReactNode> = { news: <GuideIcon className="size-5" /> };

const NewChip: React.FC<{ note?: string; className?: string }> = ({ note, className = '' }) => (
  <span
    className={`inline-flex items-center h-[15px] px-1 rounded-[4px] bg-[#E9C86F] text-[#191409] text-[9px] font-bold leading-none ${className}`}
  >
    {tx('New', 'Mới')}
    {note && <span className="sr-only">: {note}</span>}
  </span>
);

/** One row of a group sheet: same look as the header dropdown rows, taller for thumbs */
const SheetLink: React.FC<{ link: BottomNavLink; onDone: () => void }> = ({ link, onDone }) => (
  <a
    href={link.href}
    aria-current={link.active ? 'page' : undefined}
    onClick={(e) => {
      if (!plainClick(e)) return;
      e.preventDefault();
      onDone();
      link.open();
    }}
    onPointerEnter={link.preload}
    onFocus={link.preload}
    className={`flex items-center gap-3 h-12 px-3 -mx-1 rounded-[8px] font-tft-display text-[16px] font-medium transition-colors ${
      link.active ? 'bg-white/[0.05] text-[#F5D388]' : 'text-[#D1D5DB] active:bg-white/[0.06]'
    }`}
  >
    <span className="inline-flex size-5 opacity-80 [&>*]:!size-5">{link.icon ?? ROW_ICON_FALLBACK[link.key]}</span>
    <span className="flex-1 min-w-0 truncate">{link.label}</span>
    {link.isNew && <NewChip note={link.newNote} />}
  </a>
);

export const MobileBottomNav: React.FC<{ entries: BottomNavEntry[] }> = ({ entries }) => {
  const [sheet, setSheet] = useState<string | null>(null);
  const reduce = useReducedMotion();
  const a2h = useAddToHome();
  // Turns on --bottom-nav-h (index.css) only while the bar exists, so pages without it get no bottom gap
  useEffect(() => {
    const root = document.documentElement;
    root.classList.add('has-bottom-nav');
    return () => root.classList.remove('has-bottom-nav');
  }, []);
  const byKey = new Map(entries.map((e) => [e.key, e]));
  const moreEntries = entries.filter((e) => !(e.key in SLOT_ICONS));
  const moreGroups = moreEntries.filter(isGroup);
  const moreLinks = moreEntries.filter(isLink);
  const moreActive = moreEntries.some((e) => (isGroup(e) ? e.links.some((l) => l.active) : e.active));
  const moreNew = moreEntries.some((e) => (isGroup(e) ? e.links.some((l) => l.isNew) : e.isNew));
  const close = () => setSheet(null);

  type Slot = { key: string; label: string; Icon: IconCmp; active: boolean; isNew?: boolean; link?: BottomNavLink };
  const slots: Slot[] = [];
  for (const [key, Icon] of Object.entries(SLOT_ICONS)) {
    const e = byKey.get(key);
    if (isLink(e)) slots.push({ key, label: e.label, Icon, active: e.active, isNew: e.isNew, link: e });
    else if (isGroup(e)) slots.push({ key, label: e.label, Icon, active: e.links.some((l) => l.active), isNew: e.links.some((l) => l.isNew) });
  }
  if (moreEntries.length) slots.push({ key: 'more', label: tx('More', 'Thêm'), Icon: WidgetIcon, active: moreActive, isNew: moreNew });

  const slotBody = (s: Slot) => (
    <>
      {(s.active || sheet === s.key) && (
        <motion.span
          layoutId="bottom-nav-indicator"
          transition={{ type: 'spring', stiffness: 480, damping: 36 }}
          className="absolute top-0 inset-x-4 h-[2px] rounded-b-full bg-[#D4A853]"
        />
      )}
      {/* The current tab's icon turns brass and lifts a hair (spring); any press sinks the icon (CSS, instant) */}
      <motion.span
        className="relative inline-flex"
        initial={false}
        animate={reduce ? undefined : { y: s.active ? -1.5 : 0, scale: s.active ? 1.06 : 1 }}
        transition={{ type: 'spring', stiffness: 520, damping: 30 }}
      >
        <span className="inline-flex transition-transform duration-150 ease-out group-active:scale-[0.86]">
          <s.Icon className={`size-[22px] transition-colors duration-200 ${s.active ? 'text-[#D4A853]' : ''}`} />
        </span>
        {s.isNew && <NewChip className="absolute -top-1.5 left-[15px]" />}
      </motion.span>
      {/* Its own line height: truncate clips, and at leading-none it cut the dot of "Dị" and the tail of "g" */}
      <span className="max-w-full truncate leading-[1.45]">{s.label}</span>
    </>
  );
  const slotClass = (s: Slot) =>
    `group relative flex-1 min-w-0 h-14 flex flex-col items-center justify-center gap-0.5 px-0.5 font-tft-display text-[12px] font-medium leading-none cursor-pointer transition-colors ${
      s.active || sheet === s.key ? 'text-[#F8FAFC]' : 'text-[#94A3B8] active:text-[#E4E7EC]'
    }`;

  const dataGroup = byKey.get('data');
  if (typeof document === 'undefined') return null;
  return createPortal(
    <>
      <nav
        aria-label={tx('Main', 'Điều hướng chính')}
        className="md:hidden fixed inset-x-0 bottom-0 z-40 bg-[#0B0C10] border-t border-white/[0.08] pb-[var(--bottom-nav-inset)]"
      >
        <div className="flex items-stretch max-w-[560px] mx-auto">
          {slots.map((s) =>
            s.link ? (
              <a
                key={s.key}
                href={s.link.href}
                aria-current={s.active ? 'page' : undefined}
                onClick={(e) => {
                  if (!plainClick(e)) return;
                  e.preventDefault();
                  close();
                  s.link!.open();
                }}
                onPointerDown={s.link.preload}
                className={slotClass(s)}
                title={s.isNew ? s.link.newNote : undefined}
              >
                {slotBody(s)}
              </a>
            ) : (
              <button
                key={s.key}
                type="button"
                aria-haspopup="dialog"
                aria-expanded={sheet === s.key}
                aria-current={s.active ? 'page' : undefined}
                onClick={() => setSheet((cur) => (cur === s.key ? null : s.key))}
                className={slotClass(s)}
              >
                {slotBody(s)}
              </button>
            )
          )}
        </div>
      </nav>

      <MobileSheet open={sheet === 'data' && isGroup(dataGroup)} onClose={close} title={dataGroup?.label}>
        {isGroup(dataGroup) && (
          <SheetStagger className="flex flex-col">
            {dataGroup.links.map((l) => (
              <SheetLink key={l.key} link={l} onDone={close} />
            ))}
          </SheetStagger>
        )}
      </MobileSheet>

      <MobileSheet open={sheet === 'more'} onClose={close} title={tx('More', 'Thêm')}>
        <SheetStagger className="flex flex-col gap-3">
          {moreGroups.map((g) => (
            <section key={g.key}>
              <h3 className="pt-1 pb-1 text-[12px] text-[#848B98]">{g.label}</h3>
              <div className="flex flex-col">
                {g.links.map((l) => (
                  <SheetLink key={l.key} link={l} onDone={close} />
                ))}
              </div>
            </section>
          ))}
          {moreLinks.length > 0 && (
            <div className="flex flex-col border-t border-white/[0.06] pt-2">
              {moreLinks.map((l) => (
                <SheetLink key={l.key} link={l} onDone={close} />
              ))}
            </div>
          )}
          {a2h.guide && (
            <div className="border-t border-white/[0.06] pt-2">
              <AddToHomeRow
                onClick={() => {
                  close();
                  a2h.start('menu');
                }}
              />
            </div>
          )}
        </SheetStagger>
      </MobileSheet>

      <AddToHomeSheet a2h={a2h} />
      <AddToHomeStrip a2h={a2h} enabled={Boolean(slots.find((s) => s.key === 'comps')?.active) && sheet === null && !a2h.sheetOpen} />
    </>,
    document.body
  );
};
