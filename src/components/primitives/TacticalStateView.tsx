import React from 'react';
import { tx } from '../../lib/i18n/tx';
import { Mascot, type MascotMood } from '../common/mascot';

/**
 * Empty / error state: Choncc (the site mascot) with a face for the case, one line of text,
 * an optional hint and an optional reset action. No card, no badge. It sits where the list
 * would have been.
 */
export interface TacticalStateViewProps {
  /**
   * 'unavailable': the data exists but did not load (server error, rate limit, offline, timeout).
   * Neutral text, not the red of 'error': nothing is wrong with what the visitor asked for.
   */
  variant: 'empty-search' | 'empty-cache' | 'error' | 'unavailable';
  title: string;
  subtitle?: string;
  actionLabel?: string;
  onAction?: () => void;
  /** Between the text and the button: where else to go */
  children?: React.ReactNode;
  className?: string;
}

/** Nothing matched -> surprised; nothing stored yet -> asleep; something broke / did not load -> dizzy. */
const MOOD: Record<TacticalStateViewProps['variant'], MascotMood> = {
  'empty-search': 'surprised',
  'empty-cache': 'sleepy',
  error: 'dizzy',
  unavailable: 'dizzy',
};

export const TacticalStateView: React.FC<TacticalStateViewProps> = ({
  variant,
  title,
  subtitle,
  actionLabel,
  onAction,
  children,
  className = '',
}) => (
  <div
    role={variant === 'error' ? 'alert' : 'status'}
    className={`px-4 py-10 flex flex-col items-center text-center ${className}`}
  >
    <Mascot size={64} mood={MOOD[variant]} className="mb-3" />
    <p className={`text-[14px] font-medium ${variant === 'error' ? 'text-[#FB7185]' : 'text-[#E5E7EB]'}`}>
      {title}
    </p>
    {subtitle && <p className="mt-1 text-[12px] text-[#8B919C] max-w-md">{subtitle}</p>}
    {children}
    {actionLabel && onAction && (
      <button
        type="button"
        onClick={onAction}
        className="mt-3 h-8 px-3 rounded-[8px] bg-white/[0.06] hover:bg-white/[0.1] text-[12px] font-medium text-[#E5E7EB] cursor-pointer transition-colors"
      >
        {actionLabel}
      </button>
    )}
  </div>
);

/**
 * A live request failed and nothing else can stand in for its data. Says only that it did not load,
 * never "not found" / "not enough games": a crawler or a visitor on a bad connection would take that
 * as the page's content.
 */
export const LoadFailedState: React.FC<{ onRetry: () => void; subtitle?: string; className?: string }> = ({
  onRetry,
  subtitle,
  className,
}) => {
  // The reader's own connection is down: say that, the server is not to blame
  const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
  return (
    <TacticalStateView
      variant="unavailable"
      title={offline ? tx('You are offline', 'Bạn đang mất mạng') : tx('Could not load the data yet', 'Chưa tải được số liệu')}
      subtitle={
        offline
          ? tx('Check your connection, then try again.', 'Kiểm tra kết nối rồi bấm Thử lại.')
          : (subtitle ?? tx('The server did not answer. Try again in a moment.', 'Máy chủ chưa phản hồi. Thử lại sau giây lát.'))
      }
      actionLabel={tx('Retry', 'Thử lại')}
      onAction={onRetry}
      className={className}
    />
  );
};

/** One line above content that is still shown (bundled guide, last numbers) when its live numbers failed. */
export const LoadFailedNotice: React.FC<{ text: string; onRetry: () => void; className?: string }> = ({
  text,
  onRetry,
  className = '',
}) => (
  <p role="status" className={`text-[12.5px] text-[#9CA3AF] ${className}`}>
    {text}{' '}
    <button type="button" onClick={onRetry} className="font-semibold text-[#F5D388] hover:underline cursor-pointer">
      {tx('Retry', 'Thử lại')}
    </button>
  </p>
);

export default TacticalStateView;
