/**
 * Three pictures cut on a slant, the patch notes cover look (/art/news/ban-cap-nhat-dtcl-19-1.webp):
 * used for mid-patch articles, whose panels are champions the update changed (coverArtUrls). Each
 * panel's image is sized to its own slice so the champion stays centered in it. A picture that fails
 * to load leaves the dark fill, never a broken icon.
 */
import { useState } from 'react';

/** Slice borders in % of the width: x at the top, x at the bottom (the slant leans left). */
const BORDERS: Record<number, Array<[number, number]>> = {
  2: [[0, 0], [53, 47], [100, 100]],
  3: [[0, 0], [36, 32], [69, 65], [100, 100]],
};
const GAP = 0.45;

function Panel({ src, left, right, eager }: { src: string; left: [number, number]; right: [number, number]; eager: boolean }) {
  const [failed, setFailed] = useState(false);
  const l0 = left[0] === 0 ? 0 : left[0] + GAP;
  const l1 = left[1] === 0 ? 0 : left[1] + GAP;
  const boxLeft = Math.min(l0, l1);
  const boxWidth = Math.max(right[0], right[1]) - boxLeft;
  return (
    <div className="absolute inset-0" style={{ clipPath: `polygon(${l0}% 0, ${right[0]}% 0, ${right[1]}% 100%, ${l1}% 100%)` }}>
      {!failed && (
        <img
          src={src}
          alt=""
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          onError={() => setFailed(true)}
          className="absolute top-0 h-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03] motion-reduce:transition-none"
          style={{ left: `${boxLeft}%`, width: `${boxWidth}%` }}
        />
      )}
    </div>
  );
}

export function CoverCollage({ images, eager = false }: { images: string[]; eager?: boolean }) {
  const borders = BORDERS[Math.min(images.length, 3)];
  if (!borders) return null;
  return (
    <div className="absolute inset-0 bg-[#0B0C10]" aria-hidden>
      {images.slice(0, borders.length - 1).map((src, i) => (
        <Panel key={src} src={src} left={borders[i]} right={borders[i + 1]} eager={eager} />
      ))}
    </div>
  );
}
