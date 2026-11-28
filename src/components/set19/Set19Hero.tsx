/**
 * /set-19 hero: Riot's official Prismatic Tour key art with the headline over a dark scrim, two
 * actions and a plain countdown line. The art carries the page; no decorative motion beyond a
 * short fade-in (skipped under prefers-reduced-motion).
 */
import { motion, useReducedMotion } from 'framer-motion';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { buildSitePath } from '../../lib/seo/site-routes';
import { SET19_ARTICLE_COVER } from '../../lib/set19/set19-art';
import { SET19_LAUNCH_LABEL, countdownParts } from '../../lib/set19/set19-launch';
import { followSet19Link } from './set19-ui';
import { useNow } from './use-now';

const pad = (n: number) => String(n).padStart(2, '0');

/** "Ra mắt 2/12/2026 · còn 3 ngày 04:42:10" in one line; "Đã ra mắt" afterwards. */
function LaunchLine() {
  const { locale } = useLanguage();
  const now = useNow(1000);
  const c = countdownParts(now);
  const date = locale === 'vi' ? SET19_LAUNCH_LABEL.vi : SET19_LAUNCH_LABEL.en;

  if (c.launched) {
    return (
      <p className="text-[13px] text-[#C9CDD4]">
        <span className="font-semibold text-[#F5A623]">{tx('Live now', 'Đã ra mắt')}</span>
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

export function Set19Hero() {
  const { locale } = useLanguage();
  const reduced = useReducedMotion() ?? false;
  const pbeHref = buildSitePath({ lang: locale, tab: 'comps', detail: null, pbe: true }).pathname;
  const fade = reduced
    ? {}
    : { initial: { opacity: 0 }, animate: { opacity: 1 }, transition: { duration: 0.35, ease: 'easeOut' as const } };

  const goToTracker = (e: React.MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    document.getElementById('mo-khoa')?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
  };

  return (
    <section
      className="relative isolate overflow-hidden rounded-[10px] border border-white/[0.08] bg-[#181B22]"
      aria-labelledby="s19-title"
    >
      <img
        src={SET19_ARTICLE_COVER}
        alt=""
        width={1280}
        height={720}
        fetchPriority="high"
        decoding="async"
        className="absolute inset-0 -z-10 h-full w-full object-cover object-[70%_30%]"
      />
      {/* Scrim: solid behind the copy on the left, the art stays readable on the right */}
      <div
        aria-hidden="true"
        className="absolute inset-0 -z-10 bg-[linear-gradient(90deg,#111318_0%,rgba(17,19,24,0.92)_38%,rgba(17,19,24,0.35)_75%,rgba(17,19,24,0.15)_100%)] max-md:bg-[linear-gradient(0deg,#111318_0%,rgba(17,19,24,0.9)_55%,rgba(17,19,24,0.3)_100%)]"
      />

      <motion.div className="flex min-h-[340px] max-w-[560px] flex-col justify-end px-5 py-6 sm:px-8 sm:py-8 md:min-h-[380px] md:justify-center" {...fade}>
        <p className="text-[12px] font-semibold text-[#F5A623]">{tx('New set', 'Mùa mới')}</p>
        <h1 id="s19-title" className="mt-1.5 font-tft-display text-[30px] leading-[1.1] text-[#F3F4F6] sm:text-[38px]">
          {tx('TFT Set 19: Prismatic Tour', 'ĐTCL Mùa 19: Nhạc Hội Muôn Màu')}
        </h1>
        <p className="mt-3 text-[14px] leading-relaxed text-[#C9CDD4]">
          {tx(
            'K/DA, Pentakill, Heartsteel and True Damage become traits, and 32 champions only join your shop after you complete their quest in a game.',
            'K/DA, Pentakill, Heartsteel và True Damage trở thành tộc/hệ, và 32 tướng chỉ vào cửa hàng sau khi bạn hoàn thành nhiệm vụ trong trận.'
          )}
        </p>
        <div className="mt-4">
          <LaunchLine />
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-2">
          <a
            href="#mo-khoa"
            onClick={goToTracker}
            className="inline-flex h-9 items-center rounded-[8px] bg-[#F3F4F6] px-4 text-[13px] font-semibold text-[#14161C] outline-none transition-colors hover:bg-white focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-white/55"
          >
            {tx('Unlock conditions', 'Điều kiện mở khóa')}
          </a>
          <a
            href={pbeHref}
            onClick={(e) => followSet19Link(e, true)}
            className="inline-flex h-9 items-center rounded-[8px] border border-white/[0.14] bg-[#181B22]/70 px-4 text-[13px] font-semibold text-[#E4E7EC] outline-none transition-colors hover:border-white/[0.22] focus-visible:border-white/55"
          >
            {tx('PBE tier list', 'Đội hình PBE')}
          </a>
        </div>
      </motion.div>
    </section>
  );
}
