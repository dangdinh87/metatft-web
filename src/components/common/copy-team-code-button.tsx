/**
 * "Chép mã game": the one button behind every Team Planner copy on the site (tier list row, comp page, level boards,
 * full-screen view, Choncc's cards, builder, spot analyzer, Emblem Lab). It is the action players use most, so it is
 * the one place the site spends motion on (owner 27/12/2026: "cần animation thật xịn … tính năng user dùng nhiều
 * nhất"):
 *   1. press: the button gives (scale 0.96) at once;
 *   2. the code is really on the clipboard (never before): the amber of a pinned pin wipes across, the tick draws
 *      itself and the label turns to "Đã chép mã" (green with a dark tick looked foreign here, owner 27/12); the comp's portraits are pulled into the button (lib/ui/fly-faces.ts) and it
 *      swells a little as they land;
 *   3. after COPIED_MS the button is itself again.
 * At rest it looks like the button that was there before: a bare icon in a row, a quiet label elsewhere. The motion is
 * the whole of the change (owner 27/12/2026: "phải như cũ, thêm animation thôi"), so no notice, no bigger button.
 * An open comp is the exception: there it is the page's one gold button (`primary`, owner 29/12/2026) and the builder is
 * a quiet one beside it.
 * Clicking again restarts all of it: no stacked timers, the button is never disabled. A blocked clipboard opens the
 * manual-copy sheet and nothing says "copied". Reduced motion: fades only, no flight.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { tx } from '../../lib/i18n/tx';
import { rememberComp } from '../../lib/comps/recent-comps';
import { track } from '../../lib/track';
import { announce, prepareAnnouncer } from '../../lib/ui/announce';
import { COPIED_MS, copyText } from '../../lib/ui/copy-text';
import { flyFacesInto, prefersReducedMotion } from '../../lib/ui/fly-faces';
import type { BoardUnit } from '../../types/tft';
import { encodeRiotTeamCode } from '../../utils/boardCodec';
import { CopyIcon } from './ui-icons';

export interface CopyTeamCodeButtonProps {
  units: readonly BoardUnit[];
  /** Where the button is: counted as `comp_copy_code` */
  place: string;
  /** The comp behind the board: counted with the event */
  compId?: string;
  /** `label`: icon + "Chép mã game"; `icon`: a square button */
  variant?: 'label' | 'icon';
  /** false: the label alone at rest (the tick still shows after a copy) */
  showIcon?: boolean;
  /** The gold button of an open comp (at most one on screen per comp); size it with `className` */
  primary?: boolean;
  disabled?: boolean;
  /** Runs after a real copy, in place of the default counting (the builder has its own event) */
  onCopied?: () => void;
  /** Size, radius and resting colours */
  className?: string;
  /** Icon size, and its resting colour when it differs from the label's */
  iconClassName?: string;
}

const LABEL_LOOK = 'h-8 rounded-[8px] bg-[#1F222B] px-3 text-[12px] font-semibold text-[#E5E7EB] hover:bg-[#262A34]';
const ICON_LOOK = 'touch-hit h-8 w-8 rounded-[8px] text-[#8B919C] hover:bg-white/[0.06] hover:text-white';

const Tick: React.FC<{ className?: string; pathRef: React.Ref<SVGPathElement> }> = ({ className, pathRef }) => (
  <svg viewBox="0 0 24 24" className={className} style={{ color: '#F5A623' }} fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path ref={pathRef} d="M5 12.7l4.6 4.6L19 7.8" pathLength={1} strokeDasharray={1} />
  </svg>
);

export const CopyTeamCodeButton = React.forwardRef<HTMLButtonElement, CopyTeamCodeButtonProps & Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'onClick'>>(
  ({ units, place, compId, variant = 'label', showIcon = true, primary = false, disabled, onCopied, className, iconClassName, ...rest }, ref) => {
    const own = useRef<HTMLButtonElement | null>(null);
    const tick = useRef<SVGPathElement | null>(null);
    const timer = useRef(0);
    const [copied, setCopied] = useState(false);
    useEffect(() => () => window.clearTimeout(timer.current), []);

    const copy = useCallback(async () => {
      prepareAnnouncer();
      if (!(await copyText(encodeRiotTeamCode([...units])))) return;
      if (onCopied) onCopied();
      else track('comp_copy_code', { place, ...(compId ? { item: compId } : {}) });
      rememberComp(compId);
      setCopied(true);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setCopied(false), COPIED_MS);
      announce(tx('Code copied', 'Đã chép mã'));

      const el = own.current;
      if (!el || prefersReducedMotion() || typeof el.animate !== 'function') return;
      tick.current?.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], {
        duration: 260,
        delay: 90,
        easing: 'cubic-bezier(0.23, 1, 0.32, 1)',
        fill: 'backwards',
      });
      const { firstLanding, lastLanding } = flyFacesInto(el);
      // Swells while the portraits land; with none in view, one small pop on its own
      el.animate([{ transform: 'scale(1)' }, { transform: `scale(${variant === 'icon' ? 1.16 : 1.05})`, offset: 0.45 }, { transform: 'scale(1)' }], {
        duration: Math.max(260, lastLanding - firstLanding + 200),
        delay: Math.max(0, firstLanding - 40),
        easing: 'cubic-bezier(0.23, 1, 0.32, 1)',
      });
      if (window.matchMedia?.('(pointer: coarse)').matches) navigator.vibrate?.(12);
    }, [units, place, compId, onCopied, variant]);

    const icon = iconClassName ?? 'h-4 w-4';
    return (
      <button
        ref={(node) => {
          own.current = node;
          if (typeof ref === 'function') ref(node);
          else if (ref) ref.current = node;
        }}
        type="button"
        disabled={disabled}
        data-copied={copied}
        aria-label={variant === 'icon' ? tx('Copy Team Planner code', 'Chép mã đội hình để dán vào game') : undefined}
        {...rest}
        onClick={(e) => {
          e.stopPropagation();
          void copy();
        }}
        className={`copy-code ${primary ? 'btn-primary' : ''} ${variant === 'icon' ? 'copy-code--icon' : ''} relative inline-flex shrink-0 cursor-pointer select-none items-center justify-center whitespace-nowrap outline-none focus-visible:shadow-[inset_0_0_0_1px_rgba(255,255,255,0.55)] disabled:cursor-default disabled:opacity-40 ${
          className ?? (variant === 'icon' ? ICON_LOOK : LABEL_LOOK)
        }`}
      >
        <span className="copy-code__rest inline-flex items-center justify-center gap-2">
          {showIcon && <CopyIcon className={`${icon} shrink-0`} />}
          {/* Both labels share one cell, so the button is as wide as the longer one and never jumps */}
          {variant === 'label' && (
            <span className="grid">
              <span className="col-start-1 row-start-1">{tx('Copy game code', 'Chép mã game')}</span>
              <span aria-hidden="true" className="invisible col-start-1 row-start-1">{tx('Code copied', 'Đã chép mã')}</span>
            </span>
          )}
        </span>
        <span aria-hidden="true" className={`copy-code__done absolute inset-0 inline-flex rounded-[inherit] items-center justify-center gap-2 text-[#F5A623] ${primary ? 'bg-[#2A2314]' : 'bg-[#F5A623]/[0.14]'}`}>
          <Tick pathRef={tick} className={`${icon} shrink-0`} />
          {variant === 'label' && <span className="font-bold">{tx('Code copied', 'Đã chép mã')}</span>}
        </span>
      </button>
    );
  }
);
CopyTeamCodeButton.displayName = 'CopyTeamCodeButton';
