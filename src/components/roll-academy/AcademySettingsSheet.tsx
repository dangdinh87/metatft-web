import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { tx } from '../../lib/i18n/tx';
import { CloseIcon } from '../common/ui-icons';
import { ArenaTabIcon, DisplayTabIcon, KeysTabIcon, LegendTabIcon, SoundTabIcon } from './academy-icons';
import { SettingsArena } from './SettingsArena';
import { SettingsDisplay } from './SettingsDisplay';
import { SettingsKeys } from './SettingsKeys';
import { SettingsLegend } from './SettingsLegend';
import { SettingsSound } from './SettingsSound';
import type { AcademySettings } from './academy-storage';
import './academy-settings.css';

export type SettingsTab = 'arena' | 'legend' | 'sound' | 'keys' | 'display';
const TABS: readonly SettingsTab[] = ['arena', 'legend', 'sound', 'keys', 'display'];
const CLOSE_MS = 220;
const FOCUSABLE = 'button:not(:disabled), input:not(:disabled), [tabindex]:not([tabindex="-1"])';

const TAB_ICONS = { arena: ArenaTabIcon, legend: LegendTabIcon, sound: SoundTabIcon, keys: KeysTabIcon, display: DisplayTabIcon } as const;
const tabLabel = (tab: SettingsTab) => ({
  arena: tx('Arena', 'Sân đấu'),
  legend: tx('Little Legend', 'Linh thú'),
  sound: tx('Sound', 'Âm thanh'),
  keys: tx('Shortcuts', 'Phím tắt'),
  display: tx('Display', 'Hiển thị'),
}[tab]);

/** Keeps the sheet in the DOM while it animates out. `shown` flips a frame after mount so the entry transition runs. */
function usePresence(open: boolean) {
  const [mounted, setMounted] = useState(open);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (open) {
      setMounted(true);
      const frame = requestAnimationFrame(() => requestAnimationFrame(() => setShown(true)));
      return () => cancelAnimationFrame(frame);
    }
    setShown(false);
    const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const timer = window.setTimeout(() => setMounted(false), reduced ? 0 : CLOSE_MS);
    return () => window.clearTimeout(timer);
  }, [open]);
  return { mounted, shown };
}

/**
 * Settings sheet: a centred modal on desktop, a bottom sheet on phones. The parent mounts it where it must live
 * (inside the fullscreen shell during a round, in the document otherwise); it traps focus, closes on Esc or a click
 * on the scrim and hands focus back to whatever opened it.
 */
export function AcademySettingsSheet({ open, tab, onTab, value, onChange, onClose, onPreviewSfx }: {
  open: boolean;
  tab: SettingsTab;
  onTab: (tab: SettingsTab) => void;
  value: AcademySettings;
  onChange: (next: AcademySettings) => void;
  onClose: () => void;
  onPreviewSfx: () => void;
}) {
  const { mounted, shown } = usePresence(open);
  const panel = useRef<HTMLElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const tabButtons = useRef(new Map<SettingsTab, HTMLButtonElement>());

  // Remember what had focus before the sheet took over; hand it back once the sheet is gone (the page behind may
  // still be inert while it animates out, and an inert element cannot take focus)
  useLayoutEffect(() => {
    if (open && !opener.current) opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  }, [open]);
  useEffect(() => {
    if (mounted) return;
    const target = opener.current;
    opener.current = null;
    if (target?.isConnected) target.focus({ preventScroll: true });
  }, [mounted]);

  useEffect(() => {
    if (open && shown) tabButtons.current.get(tab)?.focus({ preventScroll: true });
    // Only when the sheet finishes opening: switching tabs keeps focus on the tab being used
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, shown]);

  // Esc closes the sheet, never the round menu underneath. Capture phase on the document so it wins even when
  // focus sits on plain text inside the sheet; a shortcut being rebound keeps Esc for cancelling the capture.
  useEffect(() => {
    if (!open) return;
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (event.target instanceof Element && event.target.closest('[data-capturing="true"]')) return;
      event.stopPropagation();
      event.preventDefault();
      onClose();
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [open, onClose]);

  const trap = useCallback((event: KeyboardEvent<HTMLElement>) => {
    if (event.key !== 'Tab') return;
    const items = [...(panel.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])];
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement;
    if (event.shiftKey && (active === first || !panel.current?.contains(active))) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && (active === last || !panel.current?.contains(active))) { event.preventDefault(); first.focus(); }
  }, []);

  const moveTab = (event: KeyboardEvent<HTMLButtonElement>) => {
    const index = TABS.indexOf(tab);
    const next = event.key === 'ArrowDown' || event.key === 'ArrowRight' ? TABS[(index + 1) % TABS.length]
      : event.key === 'ArrowUp' || event.key === 'ArrowLeft' ? TABS[(index + TABS.length - 1) % TABS.length]
        : event.key === 'Home' ? TABS[0] : event.key === 'End' ? TABS[TABS.length - 1] : null;
    if (!next) return;
    event.preventDefault();
    onTab(next);
    tabButtons.current.get(next)?.focus();
  };

  if (!mounted) return null;
  return (
    <div className="ras-root" data-open={shown} data-academy-settings-root onKeyDown={trap}>
      <div className="ras-scrim" onPointerDown={event => { if (event.target === event.currentTarget) onClose(); }} />
      <section ref={panel} className="ras-panel" role="dialog" aria-modal="true" aria-labelledby="ras-title" data-academy-settings>
        <div className="ras-side">
          <header className="ras-head"><h2 id="ras-title">{tx('Settings', 'Cài đặt')}</h2></header>
          <div className="ras-tabs" role="tablist" aria-label={tx('Settings sections', 'Mục cài đặt')}>
            {TABS.map(id => <button type="button" key={id} role="tab" id={`ras-tab-${id}`} className="ras-tab"
              aria-selected={tab === id} aria-controls={`ras-tabpanel-${id}`} tabIndex={tab === id ? 0 : -1} data-settings-tab={id}
              ref={node => { if (node) tabButtons.current.set(id, node); else tabButtons.current.delete(id); }}
              onClick={() => onTab(id)} onKeyDown={moveTab}>{(() => { const Icon = TAB_ICONS[id]; return <Icon />; })()}{tabLabel(id)}</button>)}
          </div>
        </div>
        <button type="button" className="ras-close" aria-label={tx('Close settings', 'Đóng cài đặt')} data-settings-close onClick={onClose}>
          <CloseIcon className="size-4" />
        </button>
        <div className="ras-body" role="tabpanel" id={`ras-tabpanel-${tab}`} aria-labelledby={`ras-tab-${tab}`} data-settings-panel={tab}>
          {tab === 'arena' && <SettingsArena value={value.arena} onChange={arena => onChange({ ...value, arena })} />}
          {tab === 'legend' && <SettingsLegend value={value.tacticianId} onChange={tacticianId => onChange({ ...value, tacticianId })} />}
          {tab === 'sound' && <SettingsSound value={value} onChange={onChange} onPreview={onPreviewSfx} />}
          {tab === 'keys' && <SettingsKeys value={value} onChange={onChange} />}
          {tab === 'display' && <SettingsDisplay value={value} onChange={onChange} />}
        </div>
      </section>
    </div>
  );
}
