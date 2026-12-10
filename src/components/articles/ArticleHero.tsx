/**
 * Article page header (owner pick A, 02/12): the cover art carries the title. Unlike the list cards
 * (ArticleCover, caps label on a dark band), the hero shows the art clean and puts the real title on
 * it, in Oswald caps. Titles written "Bản cập nhật ĐTCL 19.1: ra mắt Mùa 19, …" split at the first
 * colon: the head goes big, the rest becomes the line under it. Both halves stay inside the <h1>.
 * Rounded and inside the page column (site radii), not full-bleed. On phones the text sits under the art.
 */
import { useState, type ReactNode } from 'react';
import { CoverCollage } from './CoverCollage';
import '@fontsource/oswald/latin-700.css';
import '@fontsource/oswald/vietnamese-700.css';

function splitTitle(title: string): { head: string; rest: string; sep: string } {
  // ": " in most languages, a full-width "：" in Japanese and Chinese
  const m = title.match(/: |：/);
  const at = m?.index ?? -1;
  if (at < 4 || at > 48) return { head: title, rest: '', sep: '' };
  const rest = title.slice(at + m![0].length).trim();
  return { head: title.slice(0, at), rest: rest.charAt(0).toUpperCase() + rest.slice(1), sep: m![0] };
}

export function ArticleHero({ cover, art, title, top }: { cover: string; art?: string[]; title: string; top: ReactNode }) {
  const [failed, setFailed] = useState(false);
  const { head, rest, sep } = splitTitle(title);
  // Long one-piece titles can't take the poster size
  const big = head.length <= 34;
  return (
    <header className="relative">
      <div className="relative aspect-video overflow-hidden rounded-[10px] bg-[#181B22] sm:aspect-[21/9]">
        {art ? (
          <CoverCollage images={art} eager />
        ) : !failed && (
          <img
            src={cover}
            alt=""
            loading="eager"
            fetchPriority="high"
            decoding="async"
            onError={() => setFailed(true)}
            className="absolute inset-0 h-full w-full object-cover object-[center_30%]"
          />
        )}
        <div
          aria-hidden
          className="absolute inset-0 hidden bg-gradient-to-b from-transparent via-[#111318]/30 to-[#111318]/95 sm:block"
        />
      </div>
      <div className="mt-4 sm:absolute sm:inset-x-0 sm:bottom-0 sm:mt-0 sm:px-8 sm:pb-7">
        {top}
        <h1 className="mt-3 text-white">
          <span
            className={`block font-['Oswald','Be_Vietnam_Pro',sans-serif] font-bold uppercase leading-[1.02] tracking-[0.01em] ${
              big ? 'text-[34px] sm:text-[48px] lg:text-[60px]' : 'text-[26px] sm:text-[34px] lg:text-[40px]'
            }`}
          >
            {head}
          </span>
          {/* The separator stays in the heading's text (search, screen readers, copy): without it the two
              block halves read as one word, "…cập nhật 8/1211 thay đổi" (audit P3-30, 10/12/2026) */}
          {rest && <span className="sr-only">{sep}</span>}
          {rest && (
            <span className="mt-2 block max-w-[760px] text-[17px] font-medium leading-snug text-[#D5D9E0] sm:text-[20px]">
              {rest}
            </span>
          )}
        </h1>
      </div>
    </header>
  );
}
