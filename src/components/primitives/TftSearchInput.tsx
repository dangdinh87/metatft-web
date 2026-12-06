import React, { forwardRef } from 'react';
import { MOD_KEY_LABEL } from '../../lib/ui/modifier-key-label';

/**
 * Blitz-style search field.
 * 36px charcoal fill, 1px alpha hairline (hover 0.22, focus a crisp 0.55 silver line — no glow ring),
 * leading magnifier, clear "×" when non-empty, optional ⌘K keycaps.
 */
export interface TftSearchInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'size' | 'value'> {
  value: string;
  onChange: (value: string) => void;
  onClear?: () => void;
  /** Render ⌘ K keycaps on the right while empty. */
  showShortcut?: boolean;
  size?: 'sm' | 'md';
  wrapperClassName?: string;
  hideIcon?: boolean;
}

const SearchGlyph: React.FC = () => (
  <svg viewBox="0 0 16 16" aria-hidden="true" className="w-3.5 h-3.5">
    <circle cx="7" cy="7" r="4.6" fill="none" stroke="currentColor" strokeWidth="1.5" />
    <path d="m10.6 10.6 3 3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
  </svg>
);

const ClearGlyph: React.FC = () => (
  <svg viewBox="0 0 12 12" aria-hidden="true" className="w-3 h-3">
    <path d="m3 3 6 6M9 3 3 9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
  </svg>
);

export const Keycap: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <kbd className="inline-flex items-center justify-center min-w-[20px] h-5 px-1 rounded-[4px] bg-[#262A34] text-[10px] font-semibold text-[#9CA3AF] font-sans">
    {children}
  </kbd>
);

export const TftSearchInput = forwardRef<HTMLInputElement, TftSearchInputProps>(
  (
    {
      value,
      onChange,
      onClear,
      showShortcut = false,
      size = 'md',
      wrapperClassName = '',
      className = '',
      hideIcon = false,
      type = 'text',
      ...rest
    },
    ref
  ) => {
    const heightClass = size === 'sm' ? 'h-8 text-[12px]' : 'h-9 text-[13px]';
    const hasValue = value.length > 0;

    return (
      <div className={`relative flex items-center ${wrapperClassName}`}>
        {!hideIcon && (
          <span className="absolute left-3 text-[#848B98] pointer-events-none flex items-center">
            <SearchGlyph />
          </span>
        )}
        <input
          ref={ref}
          type={type}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape' && hasValue) {
              e.stopPropagation();
              onChange('');
              onClear?.();
            }
            rest.onKeyDown?.(e);
          }}
          className={`w-full ${heightClass} ${hideIcon ? 'pl-3' : 'pl-9'} ${
            hasValue || showShortcut ? 'pr-16' : 'pr-3'
          } rounded-[8px] bg-[#181B22] border border-transparent hover:bg-[#1F222B] focus:border-white/55 text-[#F3F4F6] placeholder:text-[#848B98] outline-none transition-colors duration-150 [&::-webkit-search-cancel-button]:hidden ${className}`}
          {...rest}
        />
        <div className="absolute right-2 flex items-center gap-1">
          {hasValue ? (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => {
                onChange('');
                onClear?.();
              }}
              className="w-6 h-6 inline-flex items-center justify-center rounded-[6px] text-[#9CA3AF] hover:text-white hover:bg-white/[0.06] cursor-pointer"
            >
              <ClearGlyph />
            </button>
          ) : (
            showShortcut && (
              <>
                <Keycap>{MOD_KEY_LABEL}</Keycap>
                <Keycap>K</Keycap>
              </>
            )
          )}
        </div>
      </div>
    );
  }
);
TftSearchInput.displayName = 'TftSearchInput';

export default TftSearchInput;
