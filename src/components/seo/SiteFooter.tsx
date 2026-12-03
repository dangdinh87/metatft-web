/**
 * Site footer. Opens with the "lobby": official Little Legend art (Riot ddragon tooltips, see
 * public/art/little-legends) behind Choncc, who opens the assistant. Then brand + language picker, four navigation columns (Meta, Database, Tools, Info),
 * a support strip (Buy Me a Coffee; MoMo for Vietnamese readers) and the Riot Games
 * "Legal Jibber Jabber" notice. Navigation only — no comp listings.
 *
 * The background fades in from transparent instead of starting as a hard dark slab, so the
 * season art above blends into it on short pages.
 *
 * Same-locale links navigate in-app (pushState + popstate → App re-reads the URL).
 */
import React, { useEffect, useRef, useState } from 'react';
import { PBE_SET, isPbeActive } from '../../data/set-registry';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { CONTACT_TELEGRAM_URL, LEGAL_CONTACT_EMAIL } from '../../lib/legal-content';
import { isModifiedClick } from '../../lib/seo/entity-link';
import { LOCALES, SITE_LANGS, type SiteLang } from '../../lib/seo/site-config';
import { buildSitePath, parseSitePath, type SiteRoute } from '../../lib/seo/site-routes';
import { LangFlag } from '../Navbar';
import { TftSelect } from '../primitives/TftSelect';
import { SupportActions } from '../support/SupportActions';
import { openAssistant, openSiteReport, preloadAssistantPanel } from '../assistant/assistant-events';
import { MascotAvatar } from '../common/mascot';
import { scrollBehavior } from '../../lib/ui/scroll-behavior';

/**
 * In-app navigation for same-document links. Opening /pbe switches the dataset in place (the
 * popstate below lets set-registry.ts pick the set from the URL). Links out of the PBE set do a
 * full navigation so the saved set choice decides, as on a fresh visit.
 */
function followFooterLink(e: React.MouseEvent<HTMLAnchorElement>, href: string): void {
  if (isModifiedClick(e)) return;
  const target = parseSitePath(href.split(/[?#]/)[0]);
  if (!target || (isPbeActive() && !target.pbe)) return; // full navigation
  e.preventDefault();
  if (`${window.location.pathname}${window.location.search}${window.location.hash}` !== href) {
    window.history.pushState(null, '', href);
    window.dispatchEvent(new PopStateEvent('popstate'));
  }
  const hash = href.includes('#') ? href.slice(href.indexOf('#') + 1) : '';
  // Section links (/legal#terms) scroll after the page renders; others go to the top
  window.setTimeout(() => {
    const el = hash ? document.getElementById(hash) : null;
    if (el) el.scrollIntoView({ behavior: scrollBehavior(), block: 'start' });
    else window.scrollTo({ top: 0, behavior: scrollBehavior() });
  }, 60);
}

interface FooterLink {
  href: string;
  label: string;
  external?: boolean;
  /** Renders a button that runs this instead of a link (e.g. open the report modal). */
  action?: () => void;
}

/**
 * Entrance on first sight: the footer mounts with the page, long before anyone scrolls to it, so a
 * plain mount animation would be over. Content below the fold is hidden once on mount and rises in
 * (.anim-rise, staggered by --i) when it first enters the viewport. Above the fold, or without
 * IntersectionObserver, nothing is hidden. Reduced motion: .anim-rise is off, so it simply appears.
 */
function useRevealOnce<T extends HTMLElement>(): [React.RefObject<T | null>, 'idle' | 'hidden' | 'in'] {
  const ref = useRef<T>(null);
  const [state, setState] = useState<'idle' | 'hidden' | 'in'>('idle');
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    if (el.getBoundingClientRect().top < window.innerHeight) return;
    setState('hidden');
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        setState('in');
        io.disconnect();
      },
      { rootMargin: '0px 0px -8% 0px' }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return [ref, state];
}

/** Classes + stagger index for one revealed item. */
const reveal = (state: 'idle' | 'hidden' | 'in', i: number): { className: string; style?: React.CSSProperties } =>
  state === 'hidden'
    ? { className: 'opacity-0' }
    : state === 'in'
      ? { className: 'anim-rise', style: { ['--i' as string]: i } as React.CSSProperties }
      : { className: '' };

const footerLinkClass =
  'inline-block max-w-full truncate text-left text-[13px] leading-6 text-[#9CA3AF] hover:text-[#F3F4F6] hover:translate-x-0.5 transition-[color,transform] duration-200 cursor-pointer';

const FooterColumn: React.FC<{ title: string; links: FooterLink[]; state: 'idle' | 'hidden' | 'in'; index: number }> = ({
  title,
  links,
  state,
  index,
}) => {
  const r = reveal(state, index);
  return (
    <div className={`min-w-0 ${r.className}`} style={r.style}>
      <h2 className="font-tft-display text-[15px] leading-tight tracking-[0.2px] text-[#F3F4F6]">{title}</h2>
      <ul className="mt-2">
        {links.map((l) => (
          <li key={l.href} className="min-w-0">
            {l.action ? (
              <button type="button" onClick={l.action} className={footerLinkClass}>
                {l.label}
              </button>
            ) : (
              <a
                href={l.href}
                onClick={l.external ? undefined : (e) => followFooterLink(e, l.href)}
                {...(l.href.startsWith('http') ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                className={footerLinkClass}
              >
                {l.label}
              </a>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
};

/**
 * Set 19 Little Legends ("Band" line, the Prismatic Tour concert skins): official tooltip art from
 * the Riot client files via CommunityDragon, at the native 512×344, shown full frame (never cropped).
 * Six different legends, no repeats; the two in the middle sit under the centre card.
 */
const LOBBY_LEGENDS = ['25040', '27040', '26052', '27043', '25043', '26043'];

/** Fade the full-width row out on all four edges (mask, so it works on any background). */
const LOBBY_FADE: React.CSSProperties = {
  maskImage:
    'linear-gradient(90deg, transparent 0, #000 14%, #000 86%, transparent 100%), linear-gradient(180deg, transparent 0, #000 12%, #000 88%, transparent 100%)',
  maskComposite: 'intersect',
  WebkitMaskImage:
    'linear-gradient(90deg, transparent 0, #000 14%, #000 86%, transparent 100%), linear-gradient(180deg, transparent 0, #000 12%, #000 88%, transparent 100%)',
  WebkitMaskComposite: 'source-in',
};

/**
 * Lobby strip, full width: this season's Little Legends as separate tiles across the screen and a
 * dark card in the centre where Choncc (static, facing front) and one short line invite people to
 * ask it. Phones: a scrolling row of tiles with the ask block under it.
 */
const FooterLobby: React.FC = () => {
  const [ref, state] = useRevealOnce<HTMLElement>();
  const card = reveal(state, 2);
  return (
  <section
    ref={ref}
    aria-labelledby="footer-lobby-title"
    className="relative flex flex-col gap-4 sm:h-[220px] sm:flex-row sm:items-center sm:justify-center sm:overflow-hidden"
  >
    <div
      aria-hidden="true"
      className="flex h-[104px] gap-2 overflow-x-auto scroll-row px-3 sm:absolute sm:inset-0 sm:h-full sm:justify-center sm:overflow-hidden sm:px-0"
    >
      {/* Mask only from 640px (display: contents on phones renders no box, so no fade there) */}
      <div className="contents sm:flex sm:h-full sm:gap-2" style={LOBBY_FADE}>
        {LOBBY_LEGENDS.map((id, i) => (
          <img
            key={id}
            style={reveal(state, Math.abs(i - 2.5) * 2).style}
            src={`/art/little-legends/${id}.webp`}
            alt=""
            width={512}
            height={344}
            loading="lazy"
            decoding="async"
            className={`h-full w-auto shrink-0 aspect-[512/344] rounded-[12px] object-cover select-none ${reveal(state, 0).className}`}
          />
        ))}
      </div>
    </div>
    <div
      className={`relative z-10 flex items-center gap-4 px-4 sm:gap-5 sm:rounded-[16px] sm:bg-[#0E0F14]/92 sm:px-7 sm:py-5 sm:backdrop-blur-md ${card.className}`}
      style={card.style}
    >
      <button
        type="button"
        onClick={() => openAssistant()}
        onPointerEnter={preloadAssistantPanel}
        onFocus={preloadAssistantPanel}
        aria-label={tx('Ask Choncc', 'Hỏi Choncc')}
        className="shrink-0 cursor-pointer rounded-[12px] focus-ring-brand"
      >
        {/* Static scene: Choncc faces front, no cursor tracking */}
        <MascotAvatar size={96} className="!block max-sm:!size-[76px]" />
      </button>
      <div className="min-w-0">
        <h2 id="footer-lobby-title" className="font-tft-display text-[22px] sm:text-[26px] leading-[1.1] text-[#F8FAFC]">
          {tx('Ask Choncc', 'Hỏi Choncc')}
        </h2>
        <p className="mt-1 text-[13px] leading-snug text-[#C9CDD4]">
          {tx('Comps, items and augments for the current patch.', 'Đội hình, trang bị, Lõi Công Nghệ cho bản hiện tại.')}
        </p>
        <button
          type="button"
          onClick={() => openAssistant()}
          onPointerEnter={preloadAssistantPanel}
          onFocus={preloadAssistantPanel}
          className="btn-primary mt-3 h-9 px-4 text-[13px]"
        >
          {tx('Ask now', 'Hỏi ngay')}
        </button>
      </div>
    </div>
  </section>
  );
};

export const SiteFooter: React.FC = () => {
  const { locale, setLocale, switchingLocale, t } = useLanguage();
  const href = (route: Omit<SiteRoute, 'lang'>) => buildSitePath({ ...route, lang: locale }).pathname;

  const tierListHref = href({ tab: 'comps', detail: null });
  const pbeHref = PBE_SET ? href({ tab: 'comps', detail: null, pbe: true }) : null;
  const legalHref = href({ tab: 'comps', detail: null, legal: true });

  const metaLinks: FooterLink[] = [
    { href: tierListHref, label: tx('Meta comps tier list', 'Tier list đội hình Meta') },
    ...(pbeHref ? [{ href: pbeHref, label: tx('Set {n} PBE comps', 'Đội hình PBE Mùa {n}', { n: PBE_SET!.setNumber }) }] : []),
    { href: href({ tab: 'explorer', detail: null }), label: tx('Stats', 'Thống kê') },
  ];
  const dataLinks: FooterLink[] = [
    { href: href({ tab: 'database', detail: null, hub: 'champions' }), label: tx('Champions', 'Tướng') },
    { href: href({ tab: 'database', detail: null, hub: 'items' }), label: tx('Item recipes', 'Bảng ghép đồ') },
    { href: href({ tab: 'database', detail: null, hub: 'traits' }), label: tx('Traits', 'Tộc/hệ') },
    { href: href({ tab: 'database', detail: null, hub: 'augments' }), label: tx('Augments', 'Lõi Công Nghệ') },
  ];
  const toolLinks: FooterLink[] = [
    { href: href({ tab: 'builder', detail: null }), label: tx('Team builder', 'Xếp đội hình') },
    { href: href({ tab: 'players', detail: null }), label: tx('Player lookup', 'Tra cứu kỳ thủ') },
    { href: href({ tab: 'players', detail: null, leaderboard: true }), label: tx('Challenger leaderboard', 'Bảng xếp hạng Thách Đấu') },
    { href: href({ tab: 'tools', detail: null }), label: tx('Roll odds & augment tools', 'Xác suất roll & chọn lõi') },
  ];
  const infoLinks: FooterLink[] = [
    {
      href: href({ tab: 'comps', detail: null, news: { slug: 'huong-dan-su-dung-metatft' } }),
      label: tx('How to use MetaTFT', 'Hướng dẫn sử dụng'),
    },
    { href: href({ tab: 'comps', detail: null, faq: true }), label: tx('FAQ', 'Câu hỏi thường gặp') },
    { href: `${legalHref}#privacy`, label: tx('Privacy policy', 'Chính sách bảo mật') },
    { href: `${legalHref}#terms`, label: tx('Terms of use', 'Điều khoản sử dụng') },
    { href: `${legalHref}#sources`, label: tx('Data sources', 'Nguồn dữ liệu') },
  ];
  const [mainRef, mainState] = useRevealOnce<HTMLDivElement>();
  const bottom = reveal(mainState, 5);

  return (
    <footer
      className="mt-16"
      // Transparent at the top edge, full chrome color ~200px down: no hard slab under the art
      style={{
        background:
          'linear-gradient(180deg, rgba(11,12,16,0) 0px, rgba(11,12,16,0.82) 110px, #0B0C10 220px)',
      }}
    >
      {/* Full width, no page container */}
      <div className="pt-14">
        <FooterLobby />
      </div>
      {/* Compact main block: brand + four columns, then one bottom bar (contact, language, support) */}
      <div ref={mainRef} className="max-w-[1120px] mx-auto px-3 sm:px-5 pt-10">
        <div className="grid gap-8 lg:grid-cols-[240px_1fr] lg:gap-12">
          <div className={`min-w-0 ${reveal(mainState, 0).className}`} style={reveal(mainState, 0).style}>
            <a href={tierListHref} onClick={(e) => followFooterLink(e, tierListHref)} className="inline-block">
              <picture>
                <source srcSet="/brand/metatft-logo-horizontal.webp" type="image/webp" />
                <img
                  src="/brand/metatft-logo-horizontal.png"
                  alt="MetaTFT.cc"
                  width={264}
                  height={96}
                  loading="lazy"
                  decoding="async"
                  className="h-8 w-auto select-none"
                />
              </picture>
            </a>
            <p className="mt-2.5 text-[13px] leading-relaxed text-[#9CA3AF]">
              {tx('TFT stats for the current patch.', 'Thống kê ĐTCL cho bản hiện tại.')}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-x-6 gap-y-6 sm:grid-cols-4 sm:gap-x-8">
            <FooterColumn title={tx('Meta comps', 'Đội hình Meta')} links={metaLinks} state={mainState} index={1} />
            <FooterColumn title={tx('Database', 'Dữ liệu')} links={dataLinks} state={mainState} index={2} />
            <FooterColumn title={tx('Tools', 'Công cụ')} links={toolLinks} state={mainState} index={3} />
            <FooterColumn title={tx('Info', 'Thông tin')} links={infoLinks} state={mainState} index={4} />
          </div>
        </div>

        {/* Bottom bar. Language sits here: the bottom-right corner belongs to the floating assistant */}
        <div
          className={`mt-8 flex flex-col gap-3 rounded-[12px] bg-[#14161C] px-4 py-3 sm:flex-row sm:items-center sm:justify-between ${bottom.className}`}
          style={bottom.style}
        >
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <TftSelect<SiteLang>
              ariaLabel={t('nav.langSwitchTitle')}
              value={locale}
              onChange={setLocale}
              busy={switchingLocale}
              size="sm"
              align="start"
              menuMinWidth={200}
              options={SITE_LANGS.map((l) => ({
                value: l,
                label: LOCALES[l].nativeName,
                textLabel: LOCALES[l].nativeName,
                menuLabel: <span lang={LOCALES[l].htmlLang}>{LOCALES[l].nativeName}</span>,
                icon: <LangFlag lang={l} />,
              }))}
            />
            <button type="button" onClick={openSiteReport} className={footerLinkClass}>
              {tx('Report a problem', 'Báo lỗi / góp ý')}
            </button>
            <a href={CONTACT_TELEGRAM_URL} target="_blank" rel="noopener noreferrer" className={footerLinkClass}>
              Telegram
            </a>
            <a href={`mailto:${LEGAL_CONTACT_EMAIL}`} className={footerLinkClass}>
              Email
            </a>
          </div>
          <SupportActions />
        </div>

        {/* Legal. Extra bottom space on small screens: the floating assistant sits over the page end */}
        <div className="pt-4 pb-28 sm:pb-6 text-[11px] leading-relaxed text-[#848B98]">
          <p className="max-w-[900px]">
            © {new Date().getFullYear()} MetaTFT.cc ·{' '}
            {tx(
              "MetaTFT.cc isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games, and all associated properties are trademarks or registered trademarks of Riot Games, Inc.",
              'MetaTFT.cc không được Riot Games bảo trợ và không phản ánh quan điểm hay ý kiến của Riot Games hoặc bất kỳ ai tham gia chính thức vào việc sản xuất hay quản lý các sản phẩm của Riot Games. Riot Games và mọi tài sản liên quan là nhãn hiệu hoặc nhãn hiệu đã đăng ký của Riot Games, Inc.'
            )}
          </p>
        </div>
      </div>
    </footer>
  );
};
