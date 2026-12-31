/**
 * Site footer. Opens with the "lobby": official Little Legend art (Riot ddragon tooltips, see
 * public/art/little-legends) behind Choncc, who opens the assistant. Then brand + community channels,
 * four navigation columns (Meta, Database, Tools, Info; Info links the /lien-he contact page, which
 * holds contact details, problem reports and support), the language picker and the Riot Games
 * "Legal Jibber Jabber" notice. Navigation only — no comp listings.
 *
 * The background fades in from transparent instead of starting as a hard dark slab, so the
 * season art above blends into it on short pages.
 *
 * Same-locale links navigate in-app (pushState + popstate → App re-reads the URL).
 */
import React, { useEffect, useRef, useState } from 'react';
import { PBE_SET } from '../../data/set-registry';
import { ChevronRightIcon } from '../primitives/smooth-icons';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { LOCALES, SITE_LANGS, type SiteLang } from '../../lib/seo/site-config';
import { buildSitePath, type SiteRoute } from '../../lib/seo/site-routes';
import { LangFlag } from '../Navbar';
import { TftSelect } from '../primitives/TftSelect';
import { SocialMark } from '../support/community-links';
import { socialChannelsFor } from '../../lib/social-channels';
import { openAssistant, preloadAssistantPanel } from '../assistant/assistant-events';
import { ShopAccFooterCard } from '../support/shop-acc-banner';
import { SUPPORT_ENABLED } from '../../lib/legal-content';
import { SupportDialog } from '../support/SupportActions';
import { followSiteLink } from '../../lib/ui/follow-site-link';
import { supportsEmblemLab } from '../../data/set19-verified-rules';
import { EMBLEM_LAB_NAV_LABEL } from '../../lib/seo/emblem-lab-link';
import { useActiveSetNumber } from '../../lib/sets/use-active-set';
import { track } from '../../lib/track';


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

/**
 * Game-client look (Định 11/12/2026: "footer cần làm kiểu gaming hơn"), within DESIGN.md: no brass
 * (logo + primary button only), no glow, no gradient text. The game feel comes from shape and type:
 * chamfered tiles, uppercase display headings that run into a hairline like the TFT client's panel
 * headers, a selection caret on hover, and and the season banner above the links.
 */
/** Bottom bar under the arc: one step below the footer surface (--bg-chrome #0B0C10). */
const FOOTER_BAR = '#08090C';

const footerLinkClass =
  'group inline-flex max-w-full items-center text-left text-[13px] leading-5 text-[#9CA3AF] hover:text-[#F3F4F6] focus-visible:text-[#F3F4F6] transition-colors duration-200 cursor-pointer';

/** Cut-corner (chamfer) shape of game-client buttons; `c` = corner size in px. */
const chamfer = (c: number): React.CSSProperties => ({
  clipPath: `polygon(${c}px 0, 100% 0, 100% calc(100% - ${c}px), calc(100% - ${c}px) 100%, 0 100%, 0 ${c}px)`,
});

/** Link text with a soft chevron that slides in on hover / keyboard focus. */
const LinkLabel: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <>
    <span
      aria-hidden="true"
      className="inline-flex w-0 shrink-0 overflow-hidden opacity-0 transition-[width,opacity,margin] duration-300 ease-out group-hover:mr-1 group-hover:w-3 group-hover:opacity-100 group-focus-visible:mr-1 group-focus-visible:w-3 group-focus-visible:opacity-100 motion-reduce:transition-none"
    >
      <ChevronRightIcon className="h-3 w-3" />
    </span>
    <span className="min-w-0 py-1 leading-5">{children}</span>
  </>
);

/** Panel header as in the TFT client: uppercase display title, then a hairline to the column edge. */
const FooterHeading: React.FC<{ children: React.ReactNode; className?: string }> = ({ children, className = '' }) => (
  <div className={`flex items-center gap-3 ${className}`}>
    <h2 className="shrink-0 font-tft-display text-[13px] uppercase leading-tight tracking-[0.12em] text-[#F3F4F6]">{children}</h2>
    <span aria-hidden="true" className="h-px flex-1 bg-gradient-to-r from-white/[0.2] to-white/0" />
  </div>
);

/** Community channels as chamfered tiles (1px edge = a clipped layer behind the fill). */
const CommunityTiles: React.FC = () => {
  const { locale } = useLanguage();
  const channels = socialChannelsFor(locale);
  if (channels.length === 0) return null;
  return (
    <ul className="mt-3 grid grid-cols-2 gap-2 max-sm:max-w-[360px]">
      {channels.map((c) => (
        <li key={c.id}>
          <a
            href={c.url!}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => track(`community_${c.id}`, { place: 'footer' })}
            aria-label={c.name}
            title={c.name}
            style={chamfer(8)}
            className="group block w-full bg-white/[0.12] p-px transition-colors duration-200 hover:bg-white/[0.32] focus-visible:bg-white/55 focus-visible:outline-none"
          >
            <span
              style={chamfer(7.5)}
              className="flex h-10 items-center gap-2 bg-[#181B22] px-3 text-[13px] font-semibold text-[#D1D5DB] transition-colors duration-200 group-hover:bg-[#1F222B] group-hover:text-[#F3F4F6]"
            >
              <SocialMark id={c.id} size={18} />
              {c.name}
            </span>
          </a>
        </li>
      ))}
    </ul>
  );
};

const FooterColumn: React.FC<{ title: string; links: FooterLink[]; state: 'idle' | 'hidden' | 'in'; index: number }> = ({
  title,
  links,
  state,
  index,
}) => {
  const r = reveal(state, index);
  return (
    <div className={`min-w-0 ${r.className}`} style={r.style}>
      <FooterHeading>{title}</FooterHeading>
      <ul className="mt-2.5">
        {links.map((l) => (
          <li key={l.href} className="min-w-0">
            {l.action ? (
              <button type="button" onClick={l.action} className={footerLinkClass}>
                <LinkLabel>{l.label}</LinkLabel>
              </button>
            ) : (
              <a
                href={l.href}
                onClick={l.external ? undefined : (e) => followSiteLink(e, l.href)}
                {...(l.href.startsWith('http') ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                className={footerLinkClass}
              >
                <LinkLabel>{l.label}</LinkLabel>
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
  const shop = reveal(state, 3);
  const { locale } = useLanguage();
  const invites = socialChannelsFor(locale).filter((c) => c.invite);
  return (
  <section
    ref={ref}
    aria-labelledby="footer-lobby-title"
    // The art strip spans the screen (absolute, ignores padding); the cards keep to the page column: padding that leaves
    // 1200px in the middle (owner 23/12/2026: "background full nhưng content ở trong có max width")
    className="relative flex flex-col gap-4 sm:min-h-[220px] sm:items-center sm:justify-center sm:overflow-hidden sm:py-6 sm:px-[max(1.25rem,calc((100%-1200px)/2))] lg:flex-row"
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
      className={`relative z-10 flex items-center gap-4 px-4 sm:gap-5 sm:rounded-[16px] sm:bg-[#0E0F14]/92 sm:px-7 sm:py-5 sm:backdrop-blur-md sm:w-full sm:max-w-[720px] lg:w-auto lg:min-w-0 lg:max-w-none lg:flex-1 ${card.className}`}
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
        {/* Static scene: Choncc faces front, no cursor tracking. Its own picture, loaded when the footer nears: the
            sprite sheet (a CSS background, never lazy) cost every page 110 KB up front */}
        <img
          src="/mascots/choncc-front.webp"
          alt=""
          width={250}
          height={250}
          loading="lazy"
          decoding="async"
          draggable={false}
          className="block size-[96px] select-none max-sm:size-[76px]"
        />
      </button>
      <div className="min-w-0">
        <h2 id="footer-lobby-title" className="font-tft-display text-[22px] sm:text-[26px] leading-[1.1] text-[#F8FAFC]">
          {tx('Ask Choncc', 'Hỏi Choncc')}
        </h2>
        <p className="mt-1 text-[13px] leading-snug text-[#C9CDD4]">
          {tx(
            'Comps, items and augments for the current patch, or ask other players in the group.',
            'Đội hình, trang bị, Lõi Nâng Cấp cho bản hiện tại, hoặc vào nhóm hỏi anh em.'
          )}
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => openAssistant()}
          onPointerEnter={preloadAssistantPanel}
          onFocus={preloadAssistantPanel}
          className="btn-primary h-9 px-4 text-[13px]"
        >
          {tx('Ask now', 'Hỏi ngay')}
        </button>
        {/* Join the community (Định 09/12/2026): the chat groups from lib/social-channels.ts, Zalo first on the
            Vietnamese site; flat secondary buttons so "Hỏi ngay" stays the main action */}
        {invites.map((c) => (
          <a
            key={c.id}
            href={c.url!}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => track(`community_${c.id}`, { place: 'footer_choncc' })}
            className="inline-flex h-9 items-center gap-2 rounded-[8px] bg-white/[0.08] px-3.5 text-[13px] font-semibold text-[#E5E7EB] transition-colors hover:bg-white/[0.13] focus-ring-brand"
          >
            <SocialMark id={c.id} size={16} />
            {c.id === 'zalo' ? tx('Zalo group', 'Vào nhóm Zalo') : tx('Join Discord', 'Discord')}
          </a>
        ))}
        </div>
      </div>
    </div>
    {/* Owner's account shop beside Choncc (10/12/2026): Vietnamese site only, since it sells over Zalo */}
    {locale === 'vi' && <ShopAccFooterCard className={shop.className} style={shop.style} />}
  </section>
  );
};

export const SiteFooter: React.FC = () => {
  const { locale, setLocale, switchingLocale, t } = useLanguage();
  const emblemLabAvailable = supportsEmblemLab(useActiveSetNumber());
  const href = (route: Omit<SiteRoute, 'lang'>) => buildSitePath({ ...route, lang: locale }).pathname;

  const tierListHref = href({ tab: 'comps', detail: null });
  const pbeHref = PBE_SET ? href({ tab: 'comps', detail: null, pbe: true }) : null;
  const legalHref = href({ tab: 'comps', detail: null, legal: true });
  const contactHref = href({ tab: 'comps', detail: null, contact: true });

  const metaLinks: FooterLink[] = [
    { href: tierListHref, label: tx('Meta comps tier list', 'Meta TFT: tier list đội hình') },
    ...(pbeHref ? [{ href: pbeHref, label: tx('Set {n} PBE comps', 'Đội hình PBE Mùa {n}', { n: PBE_SET!.setNumber }) }] : []),
    { href: href({ tab: 'comps', detail: null, offbeat: true }), label: tx('Offbeat comps', 'Bài dị') },
    { href: href({ tab: 'explorer', detail: null }), label: tx('Stats', 'Thống kê') },
  ];
  const dataLinks: FooterLink[] = [
    { href: href({ tab: 'database', detail: null, hub: 'champions' }), label: tx('Champions', 'Tướng') },
    { href: href({ tab: 'database', detail: null, hub: 'items' }), label: tx('Item recipes', 'Bảng ghép đồ') },
    { href: href({ tab: 'database', detail: null, hub: 'traits' }), label: tx('Traits', 'Tộc/hệ') },
    { href: href({ tab: 'database', detail: null, hub: 'augments' }), label: tx('Augments', 'Lõi Nâng Cấp') },
    { href: href({ tab: 'database', detail: null, hub: 'artifacts' }), label: tx('Artifacts', 'Tạo tác') },
    { href: href({ tab: 'database', detail: null, hub: 'radiant-items' }), label: tx('Radiant items', 'Đồ Ánh Sáng') },
    { href: href({ tab: 'database', detail: null, hub: 'cheat-sheet' }), label: tx('Cheat sheet', 'Sổ tay') },
    { href: href({ tab: 'database', detail: null, hub: 'universe' }), label: tx('Universe', 'Vũ Trụ ĐTCL') },
  ];
  const toolLinks: FooterLink[] = [
    { href: href({ tab: 'builder', detail: null }), label: tx('Team builder', 'Xếp đội hình') },
    ...(emblemLabAvailable ? [{ href: href({ tab: 'emblemLab', detail: null }), label: EMBLEM_LAB_NAV_LABEL[locale] }] : []),
    { href: href({ tab: 'players', detail: null }), label: tx('Player lookup', 'Tra cứu kỳ thủ') },
    { href: href({ tab: 'players', detail: null, leaderboard: true }), label: tx('Challenger leaderboard', 'Bảng xếp hạng Thách Đấu') },
  ];
  const infoLinks: FooterLink[] = [
    {
      href: href({ tab: 'comps', detail: null, news: { slug: 'huong-dan-su-dung-metatft' } }),
      label: tx('How to use MetaTFT.cc', 'Hướng dẫn sử dụng'),
    },
    { href: href({ tab: 'comps', detail: null, faq: true }), label: tx('FAQ', 'Câu hỏi thường gặp') },
    // One legal link (Định 11/12/2026: the column was too long): /legal holds privacy, terms and sources
    { href: legalHref, label: tx('Terms & privacy', 'Điều khoản & bảo mật') },
    // Contact page also holds the problem-report form; the flag button in the corner opens it anywhere
    { href: contactHref, label: tx('Contact', 'Liên hệ') },
    // Reader support opens a popup (Buy Me a Coffee + MoMo QR) (Định 11/12/2026)
    ...(SUPPORT_ENABLED
      ? [{ href: '#support', label: tx('Support MetaTFT.cc', 'Ủng hộ MetaTFT.cc'), action: () => setSupportOpen(true) }]
      : []),
  ];
  const [supportOpen, setSupportOpen] = useState(false);
  const [mainRef, mainState] = useRevealOnce<HTMLDivElement>();
  const bottom = reveal(mainState, 5);

  return (
    <footer
      className="mt-6 sm:mt-16"
      // Transparent at the top edge, full chrome color ~200px down: no hard slab under the art
      style={{
        background:
          'linear-gradient(180deg, rgba(11,12,16,0) 0px, rgba(11,12,16,0.82) 110px, #0B0C10 220px)',
      }}
    >
      {/* Full width art, its two cards in the page column (FooterLobby) */}
      <div className="pt-8 sm:pt-14">
        <FooterLobby />
      </div>
      <div>
      {/* Compact main block: brand + community, four columns */}
      <div ref={mainRef} className="max-w-[1200px] mx-auto px-3 sm:px-5 pt-10 pb-12">
        <div className="grid gap-8 lg:grid-cols-[280px_1fr] lg:gap-12">
          <div className={`min-w-0 ${reveal(mainState, 0).className}`} style={reveal(mainState, 0).style}>
            <a href={tierListHref} onClick={(e) => followSiteLink(e, tierListHref)} className="inline-block">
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
            {/* Slogan (Định 11/12/2026: the old feature list was "đơn giản quá"): what the site is in four
                words, then everything it offers (bài dị and the tools included) and where the numbers come from */}
            <p className="mt-4 font-tft-display text-[22px] leading-[1.15] text-[#F3F4F6]">
              {tx('Your TFT climbing companion', 'Trợ thủ leo rank ĐTCL')}
            </p>
            <p className="mt-1.5 text-[13px] leading-relaxed text-[#9CA3AF]">
              {tx(
                'Comp tier list, offbeat comps, items, augments, a team builder and player lookup. Stats come from real ranked games and are updated every TFT patch.',
                'Tier list đội hình, bài dị, trang bị, Lõi Nâng Cấp, cùng công cụ xếp đội hình và tra cứu kỳ thủ. Số liệu lấy từ trận xếp hạng thật, cập nhật theo từng bản ĐTCL.'
              )}
            </p>
            {/* Community channels (not contact details: those live on /lien-he) */}
            <FooterHeading className="mt-6">{tx('Join the community', 'Tham gia cộng đồng')}</FooterHeading>
            <CommunityTiles />
          </div>
          <div className="grid grid-cols-2 gap-x-6 gap-y-6 sm:grid-cols-4 sm:gap-x-8">
            <FooterColumn title={tx('Meta comps', 'Đội hình Meta')} links={metaLinks} state={mainState} index={1} />
            <FooterColumn title={tx('Database', 'Dữ liệu')} links={dataLinks} state={mainState} index={2} />
            <FooterColumn title={tx('Tools', 'Công cụ')} links={toolLinks} state={mainState} index={3} />
            <FooterColumn title={tx('Info', 'Thông tin')} links={infoLinks} state={mainState} index={4} />
          </div>
        </div>

      </div>
      {/* Bottom bar, a shade darker under a shallow arc (like the reference skyline footer): language
          picker + legal. Language only: contact, problem reports and support live on /lien-he (owner,
          05/12). Bottom-left: the bottom-right corner belongs to the floating assistant */}
      <div className="relative" style={{ background: FOOTER_BAR }}>
        <svg aria-hidden="true" viewBox="0 0 100 10" preserveAspectRatio="none" className="absolute inset-x-0 -top-[22px] h-[23px] w-full">
          <path d="M0 10 C 30 0, 70 0, 100 10 Z" fill={FOOTER_BAR} />
        </svg>
      <div className="max-w-[1200px] mx-auto px-3 sm:px-5 pt-3">
        <div className={`flex flex-wrap items-center gap-x-4 gap-y-2 ${bottom.className}`} style={bottom.style}>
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
        </div>

        {/* Legal. Extra bottom space on small screens: the floating assistant sits over the page end */}
        <div className="pt-4 pb-28 sm:pb-6 text-[11px] leading-relaxed text-[#848B98]">
          <p className="max-w-[900px]">
            © {new Date().getFullYear()} MetaTFT.cc ·{' '}
            {/* Brand disambiguation (audit P2-27): readers looking for metatft.com land here */}
            {tx('An independent site, not affiliated with metatft.com.', 'Trang độc lập, không liên quan tới metatft.com.')}{' '}
            {tx(
              "MetaTFT.cc isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games, and all associated properties are trademarks or registered trademarks of Riot Games, Inc.",
              'MetaTFT.cc không được Riot Games bảo trợ và không phản ánh quan điểm hay ý kiến của Riot Games hoặc bất kỳ ai tham gia chính thức vào việc sản xuất hay quản lý các sản phẩm của Riot Games. Riot Games và mọi tài sản liên quan là nhãn hiệu hoặc nhãn hiệu đã đăng ký của Riot Games, Inc.'
            )}
          </p>
        </div>
      </div>
      </div>
      </div>
      {supportOpen && <SupportDialog onClose={() => setSupportOpen(false)} />}
    </footer>
  );
};
