/**
 * 404 view: shown when the server answered a URL with 404 (it marks the HTML with
 * <meta name="mt-status" content="404">). Owner-picked preview A (key-art poster, big 404,
 * dizzy Choncc) plus the four shortcut tiles from preview B. Flat: fills and space, no borders.
 */
import React from 'react';
import { Mascot } from './mascot';
import { tx } from '../../lib/i18n/tx';
import { MOD_KEY_LABEL } from '../../lib/ui/modifier-key-label';
import type { PageTab } from '../Navbar';

interface NotFoundPageProps {
  /** href for a tab, so tiles stay real links (middle-click, crawlers) */
  hrefFor: (tab: PageTab) => string;
  onNavigate: (tab: PageTab) => void;
  onSearch: () => void;
}

const TILES: { tab: PageTab; art: string; title: [string, string]; sub: [string, string] }[] = [
  { tab: 'comps', art: '/art/tft-set19-banner.jpg', title: ['Comps', 'Đội hình'], sub: ['Set 19 tier list', 'Tier list Mùa 19'] },
  { tab: 'explorer', art: '/art/tft-gold-coins.jpg', title: ['Stats', 'Thống kê'], sub: ['Units, items, traits', 'Tướng, đồ, tộc hệ'] },
  { tab: 'database', art: '/art/tft-portal-banner.jpg', title: ['Database', 'Dữ liệu'], sub: ['Augments, items', 'Lõi nâng cấp, trang bị'] },
  { tab: 'players', art: '/art/tft-arena-stage.jpg', title: ['Players', 'Kỳ thủ'], sub: ['Lookup, leaderboards', 'Tra cứu, bảng xếp hạng'] },
];

/** Plain left click → in-app navigation; modified clicks keep the browser's default. */
function linkClick(e: React.MouseEvent, go: () => void) {
  if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  go();
}

export function NotFoundPage({ hrefFor, onNavigate, onSearch }: NotFoundPageProps) {
  return (
    <div className="space-y-3">
      <section className="relative overflow-hidden rounded-[12px] bg-[#111318] min-h-[440px] sm:min-h-[520px] flex items-start sm:items-center">
        <img
          src="/art/set19-key-1280.webp"
          srcSet="/art/set19-key-768.webp 768w, /art/set19-key-1280.webp 1280w, /art/set19-key-1920.webp 1920w"
          sizes="(max-width: 1120px) 100vw, 1120px"
          alt=""
          aria-hidden="true"
          className="absolute inset-0 h-full w-full object-cover object-[center_30%] pointer-events-none select-none"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-[linear-gradient(0deg,#111318_0%,transparent_35%),linear-gradient(90deg,#111318_0%,rgba(17,19,24,0.92)_38%,rgba(17,19,24,0.35)_75%,rgba(17,19,24,0.6)_100%)] max-sm:bg-[linear-gradient(0deg,#111318_0%,rgba(17,19,24,0.7)_55%,rgba(17,19,24,0.9)_100%)]"
        />
        <div className="relative max-w-[520px] px-6 pt-10 pb-[210px] sm:px-14 sm:py-12">
          <p className="font-display-num font-bold leading-[0.9] text-[#E9C86F] text-[96px] sm:text-[132px]" aria-hidden="true">
            404
          </p>
          <h1 className="mt-3 font-tft-display font-semibold uppercase leading-[1.1] text-white text-[30px] sm:text-[40px]">
            {tx('Lost off the board', 'Lạc khỏi bàn cờ rồi')}
          </h1>
          <p className="mt-2.5 text-[15px] leading-[1.55] text-[#C9CDD5]">
            {tx(
              "This page doesn't exist or has moved. Choncc rolled and rolled and found nothing, so let's head back to the tier list.",
              'Trang này không tồn tại hoặc đã bị đổi chỗ. Choncc roll mãi không ra, mình quay về tier list nhé.'
            )}
          </p>
          <div className="mt-6 flex flex-wrap gap-2.5">
            <a
              href={hrefFor('comps')}
              onClick={(e) => linkClick(e, () => onNavigate('comps'))}
              className="btn-primary h-10 px-[18px] text-[14px]"
            >
              {tx('Back to the comp tier list', 'Về tier list đội hình')}
            </a>
            <button
              type="button"
              onClick={onSearch}
              className="h-10 px-3.5 rounded-[8px] bg-white/[0.05] hover:bg-white/[0.09] inline-flex items-center gap-2 text-[14px] font-medium text-[#E5E7EB] cursor-pointer transition-colors"
            >
              {tx('Search', 'Tìm kiếm')}
              <kbd className="max-sm:hidden rounded-[4px] bg-[#1F222B] px-1.5 py-px text-[12px] font-semibold text-[#9CA3AF]">{MOD_KEY_LABEL} K</kbd>
            </button>
          </div>
        </div>
        <div className="absolute bottom-2 left-1/2 -translate-x-1/2 max-sm:scale-[0.78] origin-bottom sm:left-auto sm:translate-x-0 sm:right-[8%] sm:bottom-12">
          <Mascot size={220} mood="dizzy" />
        </div>
      </section>

      <nav aria-label={tx('Shortcuts', 'Lối tắt')} className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        {TILES.map((t) => (
          <a
            key={t.tab}
            href={hrefFor(t.tab)}
            onClick={(e) => linkClick(e, () => onNavigate(t.tab))}
            className="relative h-[120px] overflow-hidden rounded-[10px] bg-[#181B22] flex items-end px-3.5 py-3 focus-ring-brand"
          >
            <img
              src={t.art}
              alt=""
              aria-hidden="true"
              loading="lazy"
              className="absolute inset-0 h-full w-full object-cover pointer-events-none select-none"
            />
            <span
              aria-hidden="true"
              className="absolute inset-0 bg-[linear-gradient(0deg,rgba(11,12,16,0.95)_0%,rgba(11,12,16,0.35)_70%)]"
            />
            <span className="relative">
              <span className="block font-tft-display font-semibold uppercase text-[18px] text-white">
                {tx(t.title[0], t.title[1])}
              </span>
              <span className="block text-[12px] text-[#9CA3AF]">{tx(t.sub[0], t.sub[1])}</span>
            </span>
          </a>
        ))}
      </nav>
    </div>
  );
}
