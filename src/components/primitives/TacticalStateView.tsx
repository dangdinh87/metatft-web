import React from 'react';

/**
 * Empty / error state: one line of text, an optional hint and an optional
 * reset action. No illustration, no card, no badge. It sits where the list would have been.
 */
export interface TacticalStateViewProps {
  variant: 'empty-search' | 'empty-cache' | 'error';
  title: string;
  subtitle?: string;
  actionLabel?: string;
  onAction?: () => void;
  className?: string;
}

export const TacticalStateView: React.FC<TacticalStateViewProps> = ({
  variant,
  title,
  subtitle,
  actionLabel,
  onAction,
  className = '',
}) => (
  <div
    role={variant === 'error' ? 'alert' : 'status'}
    className={`px-4 py-10 flex flex-col items-center text-center ${className}`}
  >
    <p className={`text-[14px] font-medium ${variant === 'error' ? 'text-[#FB7185]' : 'text-[#E5E7EB]'}`}>
      {title}
    </p>
    {subtitle && <p className="mt-1 text-[12px] text-[#8B919C] max-w-md">{subtitle}</p>}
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

export default TacticalStateView;
