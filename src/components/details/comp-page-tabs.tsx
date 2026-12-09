/**
 * Tabs for the lower half of the comp page (09/12/2026, Định: "trang hướng dẫn chi tiết khá dài và khó theo
 * dõi": ten sections stacked to ~3,900px). One tab bar, one panel visible at a time.
 *
 * Every panel stays in the DOM (inactive ones carry `hidden`) so crawlers and in-page search still see the
 * whole guide; the bar only chooses what is on screen.
 */
import React, { useId, useState } from 'react';

export interface CompPageTab {
  id: string;
  label: string;
  content: React.ReactNode;
}

export const CompPageTabs: React.FC<{ tabs: CompPageTab[]; ariaLabel: string }> = ({ tabs, ariaLabel }) => {
  const uid = useId();
  const [active, setActive] = useState(tabs[0]?.id ?? '');
  const current = tabs.some((t) => t.id === active) ? active : tabs[0]?.id;
  if (tabs.length === 0) return null;

  return (
    <section className="rounded-[10px] bg-[#181B22]">
      <div
        role="tablist"
        aria-label={ariaLabel}
        className="scroll-row flex items-end gap-1 border-b border-white/[0.08] px-2"
        // Arrow keys move between tabs (roving tabindex)
        onKeyDown={(e) => {
          if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft' && e.key !== 'Home' && e.key !== 'End') return;
          const els = [...e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
          const i = els.findIndex((el) => el === document.activeElement);
          if (i < 0) return;
          e.preventDefault();
          const next =
            e.key === 'Home' ? 0 : e.key === 'End' ? els.length - 1 : (i + (e.key === 'ArrowRight' ? 1 : -1) + els.length) % els.length;
          els[next].focus();
          els[next].click();
        }}
      >
        {tabs.map((t) => {
          const on = t.id === current;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              id={`${uid}-tab-${t.id}`}
              aria-selected={on}
              aria-controls={`${uid}-panel-${t.id}`}
              tabIndex={on ? 0 : -1}
              onClick={() => setActive(t.id)}
              className={`relative h-11 shrink-0 cursor-pointer whitespace-nowrap px-3 text-[13px] font-semibold transition-colors ${
                on ? 'text-[#F3F4F6]' : 'text-[#8B919C] hover:text-[#E5E7EB]'
              }`}
            >
              {t.label}
              {on && <span aria-hidden="true" className="absolute inset-x-3 -bottom-px h-0.5 rounded-full bg-[#D4A853]" />}
            </button>
          );
        })}
      </div>
      {tabs.map((t) => (
        <div
          key={t.id}
          role="tabpanel"
          id={`${uid}-panel-${t.id}`}
          aria-labelledby={`${uid}-tab-${t.id}`}
          hidden={t.id !== current}
          className="p-3 sm:p-4"
        >
          {t.content}
        </div>
      ))}
    </section>
  );
};
