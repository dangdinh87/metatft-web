/** Assistant dock spinner. Action icons (close, copy, send...) come from common/ui-icons. */
export const SpinnerGlyph = ({ className }: { className?: string }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.8}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden
    className={`animate-spin motion-reduce:animate-none ${className ?? ''}`}
  >
    <path d="M21 12a9 9 0 1 1-6.2-8.6" />
  </svg>
);
