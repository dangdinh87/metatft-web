/**
 * /set-19 hero: Riot's official Prismatic Tour key art shown whole, then a band with the headline,
 * a plain countdown line and two actions. The art carries the page; no decorative motion beyond a
 * short fade-in (skipped under prefers-reduced-motion).
 */
import { motion, useReducedMotion } from 'framer-motion';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { buildSitePath } from '../../lib/seo/site-routes';
import { SET19_KEY_ART } from '../../lib/set19/set19-art';
import { SET19_LAUNCH_LABEL, countdownParts, isSet19LaunchDay } from '../../lib/set19/set19-launch';
import { followSet19Link } from './set19-ui';
import { useNow } from './use-now';

const pad = (n: number) => String(n).padStart(2, '0');

/** "Ra mắt 02/12/2026 · còn 3 ngày 04:42:10" in one line; "Đã ra mắt" afterwards. */
function LaunchLine() {
  const { locale } = useLanguage();
  const now = useNow(1000);
  const c = countdownParts(now);
  const date = SET19_LAUNCH_LABEL[locale] ?? SET19_LAUNCH_LABEL.en;

  if (c.launched) {
    return (
      <p className="text-[13px] text-[#C9CDD4]">
        <span className="font-semibold text-[#F5A623]">
          {isSet19LaunchDay(now) ? tx('Launches today', 'Ra mắt hôm nay') : tx('Live now', 'Đã ra mắt')}
        </span>
        <span className="text-[#848B98]"> · {date}</span>
      </p>
    );
  }
  return (
    <p className="text-[13px] text-[#C9CDD4]" role="timer">
      {tx('Launches {date}', 'Ra mắt {date}', { date })}
      <span className="text-[#848B98]"> · </span>
      <span className="sr-only">
        {tx('{d} days {h} hours left', 'còn {d} ngày {h} giờ', { d: c.days, h: c.hours })}
      </span>
      <span aria-hidden="true">
        {tx('in', 'còn')}{' '}
        <span className="font-mono-num font-semibold text-[#F3F4F6]">
          {c.days > 0 ? `${c.days}${tx('d', ' ngày')} ` : ''}
          {pad(c.hours)}:{pad(c.minutes)}:{pad(c.seconds)}
        </span>
      </span>
    </p>
  );
}

export interface Set19Facts {
  units: number;
  locked: number;
  bands: number;
}

export function Set19Hero({ facts }: { facts?: Set19Facts | null }) {
  const { locale } = useLanguage();
  const reduced = useReducedMotion() ?? false;
  const compsHref = buildSitePath({ lang: locale, tab: 'comps', detail: null }).pathname;
  const fade = reduced
    ? {}
    : { initial: { opacity: 0 }, animate: { opacity: 1 }, transition: { duration: 0.35, ease: 'easeOut' as const } };

  const goToTracker = (e: React.MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    document.getElementById('mo-khoa')?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
  };

  return (
    <section className="overflow-hidden bg-[#181B22]" aria-labelledby="s19-title">
      {/* Riot's official key art, shown whole (it carries the TFT logo, so no copy is laid over it) */}
      <picture>
        <source media="(min-width: 800px)" srcSet={SET19_KEY_ART.wide} />
        <img
          src={SET19_KEY_ART.narrow}
          alt={tx('TFT Prismatic Tour key art', 'Key art ĐTCL Nhạc Hội Muôn Màu')}
          width={1592}
          height={886}
          fetchPriority="high"
          decoding="async"
          className="block h-[180px] sm:h-[260px] w-full object-cover object-[50%_35%]"
        />
      </picture>

      <motion.div
        className="grid gap-4 px-5 py-4 sm:px-6 md:grid-cols-[minmax(0,1fr)_auto] md:items-end md:gap-8"
        {...fade}
      >
        <div className="min-w-0">
          <p className="text-[12px] font-semibold text-[#F5A623]">{tx('New set', 'Mùa mới')}</p>
          <h1 id="s19-title" className="mt-1.5 font-tft-display text-[26px] leading-[1.15] text-[#F3F4F6] sm:text-[32px]">
            {tx('TFT Set 19: Prismatic Tour', 'ĐTCL Mùa 19 (TFT Set 19): Nhạc Hội Muôn Màu')}
          </h1>
          <p className="mt-1.5 text-[14px] text-[#C9CDD4]">
            {tx('Music festival set: bands become traits, some champions are unlocked in-game.', 'Mùa lễ hội âm nhạc: ban nhạc thành tộc/hệ, một số tướng mở khóa trong trận.')}
          </p>
          {/* Quick facts: one glance instead of a paragraph */}
          <div className="mt-3 flex flex-wrap gap-[3px]">
            <div className="bg-[#111318] px-3 py-1.5">
              <LaunchLine />
            </div>
            {facts &&
              [
                { k: tx('Units', 'Tướng'), v: facts.units },
                { k: tx('To unlock', 'Cần mở khóa'), v: facts.locked },
                { k: tx('Bands', 'Ban nhạc'), v: facts.bands },
              ].map((f) => (
                <div key={f.k} className="bg-[#111318] px-3 py-1.5 flex items-baseline gap-1.5">
                  <span className="font-mono-num text-[15px] font-bold text-[#F3F4F6]">{f.v}</span>
                  <span className="text-[12px] text-[#8B919C]">{f.k}</span>
                </div>
              ))}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a
            href="#mo-khoa"
            onClick={goToTracker}
            className="inline-flex h-9 items-center rounded-[8px] bg-[#F3F4F6] px-4 text-[13px] font-semibold text-[#14161C] outline-none transition-colors hover:bg-white focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-white/55"
          >
            {tx('Unlock conditions', 'Điều kiện mở khóa')}
          </a>
          <a
            href={compsHref}
            onClick={followSet19Link}
            className="inline-flex h-9 items-center bg-[#262A34] hover:bg-[#2E333F] px-4 text-[13px] font-semibold text-[#E4E7EC] outline-none transition-colors"
          >
            {tx('Tier list', 'Đội hình Mùa 19')}
          </a>
        </div>
      </motion.div>
    </section>
  );
}
