/**
 * Home teaser above the tier list: one row with a thumbnail of the official Set 19 key art, the
 * title and the days left. Links to /set-19. App renders it only on the live set (VI/EN) until
 * launch week is over (isSet19TeaserVisible); this component never decides that itself.
 */
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { buildSitePath } from '../../lib/seo/site-routes';
import { SET19_ARTICLE_COVER } from '../../lib/set19/set19-art';
import { countdownParts } from '../../lib/set19/set19-launch';
import { followSet19Link } from './set19-ui';
import { useNow } from './use-now';

export function Set19Teaser() {
  const { locale } = useLanguage();
  const now = useNow(60_000);
  const c = countdownParts(now);
  const href = buildSitePath({ lang: locale, tab: 'comps', detail: null, set19: true }).pathname;

  const status = c.launched
    ? tx('Live now', 'Đã ra mắt')
    : c.days >= 1
      ? tx('Launches in {d} days', 'Ra mắt sau {d} ngày', { d: c.days })
      : tx('Launches in {h} hours', 'Ra mắt sau {h} giờ', { h: Math.max(1, c.hours) });

  return (
    <a
      href={href}
      onClick={(e) => followSet19Link(e)}
      className="group mb-3 flex h-[60px] items-center gap-3 overflow-hidden rounded-[10px] border border-white/[0.08] bg-[#181B22] pr-4 outline-none transition-colors hover:border-white/[0.14] focus-visible:border-white/55"
    >
      <img
        src={SET19_ARTICLE_COVER}
        alt=""
        width={107}
        height={60}
        loading="lazy"
        decoding="async"
        className="h-full w-[107px] shrink-0 object-cover"
      />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[14px] font-semibold leading-tight text-[#F3F4F6]">
          {tx('TFT Set 19: Prismatic Tour', 'ĐTCL Mùa 19: Nhạc Hội Muôn Màu')}
        </p>
        <p className="mt-0.5 truncate text-[12px] leading-tight text-[#9CA3AF]">
          <span className="text-[#F5A623]">{status}</span>
          <span className="hidden sm:inline">{tx(' · 32 champions to unlock', ' · 32 tướng cần mở khóa')}</span>
        </p>
      </div>
      <span className="hidden shrink-0 text-[12px] font-semibold text-[#9CA3AF] transition-colors group-hover:text-[#F3F4F6] sm:inline">
        {tx('Unlock conditions →', 'Điều kiện mở khóa →')}
      </span>
    </a>
  );
}
