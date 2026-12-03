import { ChevronIcon } from '../common/ui-icons';
import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ButtonSpinner } from './loading-states';

/**
 * Flat custom dropdown — replaces every native <select> in the app.
 *
 * Trigger: 32–36px borderless fill (#181B22, hover #1F222B, open #262A34) with optional leading
 * icon, muted prefix ("Sắp xếp theo:"), bold current label and a chevron that turns while open.
 * Menu: portal-rendered (escapes overflow:hidden ancestors), opens downward, flat #1A1D24 with
 * no border and no shadow (separated from the page by its fill alone). Rows run edge to edge (no inner padding, no per-row rounding). The selected row is tinted with the option's `accent` and marked
 * by a soft accent tint and a check mark.
 * Keyboard: ArrowUp/Down to move, Enter/Space to pick, Escape/Tab to close.
 */

export interface TftSelectOption<T extends string = string> {
  value: T;
  label: React.ReactNode;
  /** Plain-text label used for typeahead + aria. Falls back to `label` when it is a string. */
  textLabel?: string;
  /** Richer label shown only inside the open menu (trigger keeps the compact `label`). */
  menuLabel?: React.ReactNode;
  icon?: React.ReactNode;
  /** Muted second line inside the open menu explaining the option (row grows to two lines). */
  description?: React.ReactNode;
  /** Colour of the selected-row tint and check mark (e.g. a rank's tier colour). Default brass. */
  accent?: string;
  disabled?: boolean;
}

const DEFAULT_ACCENT = '#D4A853';

/** Check mark on the selected row (the row also carries aria-selected). */
const SelectedCheck: React.FC<{ color: string }> = ({ color }) => (
  <svg viewBox="0 0 16 16" aria-hidden="true" className="w-3.5 h-3.5 shrink-0" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="m3.5 8.5 3 3 6-7" />
  </svg>
);

export interface TftSelectProps<T extends string = string> {
  value: T;
  options: ReadonlyArray<TftSelectOption<T>>;
  onChange: (value: T) => void;
  /** Muted inline prefix rendered before the current label, e.g. "Sắp xếp theo:". */
  prefix?: React.ReactNode;
  leadingIcon?: React.ReactNode;
  /** Work started by the last pick is still running: a spinner takes the chevron's place. */
  busy?: boolean;
  size?: 'sm' | 'md';
  className?: string;
  menuMinWidth?: number;
  align?: 'start' | 'end';
  ariaLabel?: string;
  disabled?: boolean;
}

// Same Solar chevron as the rest of the site; turns smoothly while open
const ChevronGlyph: React.FC<{ open: boolean }> = ({ open }) => (
  <ChevronIcon
    className={`w-3.5 h-3.5 shrink-0 text-[#9CA3AF] transition-transform duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] ${open ? 'rotate-180' : ''}`}
  />
);

interface MenuPosition {
  top: number;
  left: number;
  minWidth: number;
  placement: 'below' | 'above';
}

const MENU_GAP = 6;
const MENU_MAX_HEIGHT = 320;

export function TftSelect<T extends string = string>({
  value,
  options,
  onChange,
  prefix,
  leadingIcon,
  busy = false,
  size = 'md',
  className = '',
  menuMinWidth,
  align = 'start',
  ariaLabel,
  disabled = false,
}: TftSelectProps<T>) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [position, setPosition] = useState<MenuPosition | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const listboxId = useId();

  const selected = options.find((o) => o.value === value);
  // sm: compact filter-bar control (32px, tighter padding and gaps)
  const heightClass = size === 'sm' ? 'h-8 text-[12px] gap-1.5 pl-2.5 pr-2' : 'h-9 text-[13px] gap-2 pl-3 pr-2.5';

  const computePosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const placement: MenuPosition['placement'] =
      spaceBelow < Math.min(MENU_MAX_HEIGHT, options.length * 34 + 16) && rect.top > spaceBelow ? 'above' : 'below';
    const minWidth = Math.max(rect.width, menuMinWidth ?? 0);
    const left = align === 'end' ? rect.right - minWidth : rect.left;
    setPosition({
      top: placement === 'below' ? rect.bottom + MENU_GAP : rect.top - MENU_GAP,
      left: Math.max(8, Math.min(left, window.innerWidth - minWidth - 8)),
      minWidth,
      placement,
    });
  }, [align, menuMinWidth, options.length]);

  const openMenu = useCallback(() => {
    if (disabled) return;
    computePosition();
    setActiveIndex(Math.max(0, options.findIndex((o) => o.value === value)));
    setOpen(true);
  }, [computePosition, disabled, options, value]);

  const closeMenu = useCallback((refocus = true) => {
    setOpen(false);
    if (refocus) triggerRef.current?.focus();
  }, []);

  const commit = useCallback(
    (index: number) => {
      const opt = options[index];
      if (!opt || opt.disabled) return;
      onChange(opt.value);
      closeMenu();
    },
    [closeMenu, onChange, options]
  );

  // Keep the popover glued to its trigger while scrolling / resizing.
  useLayoutEffect(() => {
    if (!open) return;
    computePosition();
    const onMove = () => computePosition();
    window.addEventListener('resize', onMove);
    window.addEventListener('scroll', onMove, true);
    return () => {
      window.removeEventListener('resize', onMove);
      window.removeEventListener('scroll', onMove, true);
    };
  }, [open, computePosition]);

  // Outside click closes without stealing focus.
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      closeMenu(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open, closeMenu]);

  // Escape closes even when focus is not on the trigger: Safari does not focus a
  // clicked button, so the trigger's own onKeyDown never sees the key there.
  useEffect(() => {
    if (!open) return;
    const onDocKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      e.preventDefault();
      closeMenu();
    };
    document.addEventListener('keydown', onDocKey);
    return () => document.removeEventListener('keydown', onDocKey);
  }, [open, closeMenu]);

  // Scroll the active option into view when navigating with the keyboard.
  useEffect(() => {
    if (!open || activeIndex < 0) return;
    menuRef.current
      ?.querySelector<HTMLElement>(`[data-index="${activeIndex}"]`)
      ?.scrollIntoView({ block: 'nearest' });
  }, [open, activeIndex]);

  const moveActive = (delta: number) => {
    if (options.length === 0) return;
    let next = activeIndex;
    for (let step = 0; step < options.length; step++) {
      next = (next + delta + options.length) % options.length;
      if (!options[next].disabled) break;
    }
    setActiveIndex(next);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (disabled) return;
    if (!open) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) {
        e.preventDefault();
        openMenu();
      }
      return;
    }
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        moveActive(1);
        break;
      case 'ArrowUp':
        e.preventDefault();
        moveActive(-1);
        break;
      case 'Home':
        e.preventDefault();
        setActiveIndex(0);
        break;
      case 'End':
        e.preventDefault();
        setActiveIndex(options.length - 1);
        break;
      case 'Enter':
      case ' ':
        e.preventDefault();
        commit(activeIndex);
        break;
      case 'Escape':
        e.preventDefault();
        e.stopPropagation();
        closeMenu();
        break;
      case 'Tab':
        closeMenu(false);
        break;
      default:
        // Single-character typeahead on textLabel.
        if (e.key.length === 1) {
          const needle = e.key.toLowerCase();
          const idx = options.findIndex((o) => {
            const text = o.textLabel ?? (typeof o.label === 'string' ? o.label : '');
            return !o.disabled && text.toLowerCase().startsWith(needle);
          });
          if (idx >= 0) setActiveIndex(idx);
        }
    }
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        aria-label={ariaLabel}
        aria-busy={busy || undefined}
        aria-activedescendant={open && activeIndex >= 0 ? `${listboxId}-opt-${activeIndex}` : undefined}
        disabled={disabled}
        onClick={() => (open ? closeMenu() : openMenu())}
        onKeyDown={onKeyDown}
        className={`touch-hit group inline-flex items-center ${heightClass} rounded-[8px] border border-transparent whitespace-nowrap shrink-0 cursor-pointer select-none outline-none transition-colors duration-150 disabled:opacity-40 disabled:cursor-not-allowed focus-ring-brand ${
          open ? 'bg-[#262A34] text-white' : 'bg-[#181B22] text-[#E5E7EB] hover:bg-[#1F222B]'
        } ${className}`}
      >
        {leadingIcon && <span className="shrink-0 text-[#9CA3AF] flex items-center">{leadingIcon}</span>}
        {prefix && <span className="text-[#9CA3AF] font-normal">{prefix}</span>}
        <span className="font-semibold truncate flex items-center gap-1.5">
          {selected?.icon}
          {selected?.label ?? '—'}
        </span>
        {busy ? <ButtonSpinner className="w-3 h-3 text-[#D1D5DB]" /> : <ChevronGlyph open={open} />}
      </button>

      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {open && position && (
              <motion.div
                ref={menuRef}
                id={listboxId}
                role="listbox"
                aria-label={ariaLabel}
                // Blitz-like open: grows from the trigger edge with a strong ease-out; closes faster
                initial={{ opacity: 0, y: position.placement === 'below' ? -6 : 6, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1, transition: { duration: 0.18, ease: [0.23, 1, 0.32, 1] } }}
                exit={{ opacity: 0, y: position.placement === 'below' ? -4 : 4, scale: 0.97, transition: { duration: 0.11, ease: [0.4, 0, 1, 1] } }}
                style={{
                  position: 'fixed',
                  top: position.top,
                  left: position.left,
                  minWidth: position.minWidth,
                  maxHeight: MENU_MAX_HEIGHT,
                  transformOrigin: position.placement === 'below' ? 'top' : 'bottom',
                  translate: position.placement === 'above' ? '0 -100%' : undefined,
                }}
                className="z-[200] overflow-y-auto overflow-x-hidden rounded-[10px] bg-[#1A1D24] p-1.5 space-y-0.5"
              >
                {options.map((opt, index) => {
                  const isSelected = opt.value === value;
                  const isActive = index === activeIndex;
                  const accent = opt.accent ?? DEFAULT_ACCENT;
                  return (
                    <div
                      key={opt.value}
                      id={`${listboxId}-opt-${index}`}
                      data-index={index}
                      role="option"
                      aria-selected={isSelected}
                      aria-disabled={opt.disabled || undefined}
                      onPointerEnter={() => !opt.disabled && setActiveIndex(index)}
                      onClick={() => commit(index)}
                      // Inset rounded pills (Blitz): selected = solid soft pill + check, hover = lighter pill
                      className={`relative flex gap-2.5 px-2.5 rounded-[7px] text-[13px] cursor-pointer transition-colors duration-150 ${
                        opt.description ? 'items-start py-2' : 'items-center h-9 whitespace-nowrap'
                      } ${
                        opt.disabled
                          ? 'opacity-40 cursor-not-allowed'
                          : isSelected
                            ? 'bg-white/[0.08] text-white font-semibold'
                            : isActive
                              ? 'bg-white/[0.05] text-white'
                              : 'text-[#C9CDD4]'
                      }`}
                    >
                      {opt.icon && (
                        <span className={`shrink-0 flex items-center ${opt.description ? 'mt-px' : ''}`}>{opt.icon}</span>
                      )}
                      {opt.description ? (
                        <span className="flex-1 min-w-0">
                          <span className="block truncate">{opt.menuLabel ?? opt.label}</span>
                          <span className="mt-0.5 block text-[12px] font-normal leading-snug text-[#8B919C] whitespace-normal">
                            {opt.description}
                          </span>
                        </span>
                      ) : (
                        <span className="flex-1 truncate">{opt.menuLabel ?? opt.label}</span>
                      )}
                      {isSelected && !opt.disabled && <SelectedCheck color={accent} />}
                    </div>
                  );
                })}
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </>
  );
}

export default TftSelect;
