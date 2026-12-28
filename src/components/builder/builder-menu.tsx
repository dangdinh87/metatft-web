/**
 * "⋯" of the team builder: the actions used once per comp (saved list, import, mirror, sound, clear). In a row
 * they were seven same-looking icon buttons (owner 29/12/2026: "rối, nhiều nút"); here each one has its name.
 */
import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { tx } from '../../lib/i18n/tx';
import { dropIn } from './builder-motion';

export interface BuilderMenuItem {
  label: string;
  icon: React.ReactNode;
  onSelect: () => void;
  note?: string;
  danger?: boolean;
  disabled?: boolean;
}

export const BuilderMenu: React.FC<{ items: BuilderMenuItem[]; className: string }> = ({ items, className }) => {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      trigger.current?.focus();
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div
      ref={root}
      className="relative shrink-0"
      onBlur={(e) => {
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
    >
      <button
        ref={trigger}
        type="button"
        aria-expanded={open}
        aria-label={tx('More', 'Thêm')}
        onClick={() => setOpen((v) => !v)}
        className={`${className} ${open ? '!bg-white/[0.1] !text-white' : ''}`}
      >
        <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" className="h-[18px] w-[18px]">
          <circle cx="4" cy="10" r="1.7" />
          <circle cx="10" cy="10" r="1.7" />
          <circle cx="16" cy="10" r="1.7" />
        </svg>
      </button>
      <AnimatePresence>
        {open && (
          <motion.ul
            {...dropIn}
            className="absolute right-0 top-full z-40 mt-1.5 min-w-[208px] rounded-[10px] bg-[#262A34] p-1 shadow-[0_12px_32px_rgba(0,0,0,0.5)]"
          >
            {items.map((item) => (
              <li key={item.label}>
                <button
                  type="button"
                  disabled={item.disabled}
                  onClick={() => {
                    setOpen(false);
                    item.onSelect();
                  }}
                  className={`flex h-10 w-full cursor-pointer items-center gap-2.5 whitespace-nowrap rounded-[7px] px-2.5 text-left text-[13px] outline-none transition-colors hover:bg-white/[0.08] focus-visible:bg-white/[0.08] disabled:cursor-not-allowed disabled:opacity-40 ${
                    item.danger ? 'text-[#FB7185]' : 'text-[#E5E7EB]'
                  }`}
                >
                  <span className={item.danger ? '' : 'text-[#9CA3AF]'}>{item.icon}</span>
                  <span className="flex-1">{item.label}</span>
                  {item.note && <span className="font-mono-num text-[12px] text-[#9CA3AF]">{item.note}</span>}
                </button>
              </li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
};
