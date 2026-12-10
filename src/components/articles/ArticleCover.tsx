/**
 * 16:9 article cover: the art with a dark band and the caps label across the middle (the patch-note
 * look players know from the official site). The label scales with the card width (container units)
 * so the same component works in a 4-column grid and as a full-width hero.
 */
import { useState } from 'react';
import { CoverCollage } from './CoverCollage';

export function ArticleCover({
  src,
  label,
  art,
  eager = false,
  className = '',
}: {
  src: string;
  label: string;
  /** Panels instead of `src` (mid-patch articles: champions the update changed) */
  art?: string[];
  /** Above-the-fold hero: load right away. */
  eager?: boolean;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  return (
    <div
      className={`relative aspect-video overflow-hidden rounded-[10px] bg-[#181B22] [container-type:inline-size] ${className}`}
    >
      {art ? (
        <CoverCollage images={art} eager={eager} />
      ) : !failed && (
        <img
          src={src}
          alt=""
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          onError={() => setFailed(true)}
          className="absolute inset-0 h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03] motion-reduce:transition-none"
        />
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-black/10" aria-hidden />
      <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 bg-black/60 py-[3.2cqw]">
        <p
          aria-hidden
          className="px-[4cqw] text-center font-extrabold uppercase leading-none tracking-[0.01em] text-white [font-size:clamp(13px,7.2cqw,44px)] [text-shadow:0_1px_2px_rgba(0,0,0,0.5)]"
        >
          {label}
        </p>
      </div>
    </div>
  );
}
