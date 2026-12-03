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
import React from 'react';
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

const FooterColumn: React.FC<{ title: string; links: FooterLink[] }> = ({ title, links }) => (
  <div className="min-w-0">
    <h2 className="font-tft-display text-[15px] leading-tight tracking-[0.2px] text-[#F3F4F6]">{title}</h2>
    <ul className="mt-3 space-y-2">
      {links.map((l) => (
        <li key={l.href} className="min-w-0">
          {l.action ? (
            <button
              type="button"
              onClick={l.action}
              className="block max-w-full truncate text-left text-[13px] text-[#9CA3AF] hover:text-[#F3F4F6] transition-colors cursor-pointer"
            >
              {l.label}
            </button>
          ) : (
            <a
              href={l.href}
              onClick={l.external ? undefined : (e) => followFooterLink(e, l.href)}
              {...(l.href.startsWith('http') ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
              className="block truncate text-[13px] text-[#9CA3AF] hover:text-[#F3F4F6] transition-colors"
            >
              {l.label}
            </a>
          )}
        </li>
      ))}
    </ul>
  </div>
);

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
const FooterLobby: React.FC = () => (
  <section
    aria-labelledby="footer-lobby-title"
    className="relative flex flex-col gap-4 sm:h-[220px] sm:flex-row sm:items-center sm:justify-center sm:overflow-hidden"
  >
    <div
      aria-hidden="true"
      className="flex h-[104px] gap-2 overflow-x-auto scroll-row px-3 sm:absolute sm:inset-0 sm:h-full sm:justify-center sm:overflow-hidden sm:px-0"
    >
      {/* Mask only from 640px (display: contents on phones renders no box, so no fade there) */}
      <div className="contents sm:flex sm:h-full sm:gap-2" style={LOBBY_FADE}>
        {LOBBY_LEGENDS.map((id) => (
          <img
            key={id}
            src={`/art/little-legends/${id}.webp`}
            alt=""
            width={512}
            height={344}
            loading="lazy"
            decoding="async"
            className="h-full w-auto shrink-0 aspect-[512/344] rounded-[12px] object-cover select-none"
          />
        ))}
      </div>
    </div>
    <div className="relative z-10 flex items-center gap-4 px-4 sm:gap-5 sm:rounded-[16px] sm:bg-[#0E0F14]/92 sm:px-7 sm:py-5 sm:backdrop-blur-md">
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
    { href: '#report', label: tx('Report a problem', 'Báo lỗi / góp ý'), action: openSiteReport },
    { href: CONTACT_TELEGRAM_URL, label: 'Telegram', external: true },
    { href: `mailto:${LEGAL_CONTACT_EMAIL}`, label: 'Email', external: true },
  ];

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
      <div className="max-w-[1120px] mx-auto px-3 sm:px-5 pt-12 pb-8 flex flex-col gap-10 lg:flex-row lg:justify-between">
        {/* Brand: the navbar's own horizontal logo */}
        <div className="min-w-0 lg:max-w-[320px]">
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
                className="h-9 w-auto select-none"
              />
            </picture>
          </a>
          <p className="mt-3 text-[13px] leading-relaxed text-[#9CA3AF]">
            {/* No data-source claim here: the footer can't tell ranked numbers from the PBE preview */}
            {tx(
              'TFT stats: meta comps, items and augments for the current patch.',
              'Thống kê ĐTCL: đội hình Meta, trang bị và Lõi Công Nghệ của phiên bản hiện tại.'
            )}
          </p>
          {/* Language picker lives here: the bottom-right corner belongs to the floating assistant */}
          <div className="mt-4">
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
        </div>

        {/* Link columns grouped on the right at a fixed width, not spread across the row */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-10 gap-y-8 lg:w-max lg:grid-cols-[repeat(4,minmax(140px,auto))]">
          <FooterColumn title={tx('Meta comps', 'Đội hình Meta')} links={metaLinks} />
          <FooterColumn title={tx('Database', 'Dữ liệu')} links={dataLinks} />
          <FooterColumn title={tx('Tools', 'Công cụ')} links={toolLinks} />
          <FooterColumn title={tx('Info', 'Thông tin')} links={infoLinks} />
        </div>
      </div>

      {/* Support strip */}
      <div className="max-w-[1120px] mx-auto px-3 sm:px-5">
        <div className="py-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <h2 className="text-[13px] font-semibold text-[#F3F4F6]">{tx('Support MetaTFT.cc', 'Ủng hộ MetaTFT.cc')}</h2>
            <p className="mt-1 text-[12px] leading-relaxed text-[#9CA3AF]">
              {tx(
                'Free and ad-free. Support helps cover servers and match data.',
                'Miễn phí, không quảng cáo. Sự ủng hộ giúp duy trì máy chủ và dữ liệu trận đấu.'
              )}
            </p>
          </div>
          <SupportActions />
        </div>
      </div>

      {/* Legal row */}
      <div className="max-w-[1120px] mx-auto px-3 sm:px-5">
        {/* Extra bottom space on small screens: the floating assistant buttons sit over the page end */}
        <div className="pt-5 pb-28 sm:pb-8 grid gap-2 text-[11px] leading-relaxed text-[#848B98] max-w-[860px] sm:max-w-none">
          <p>© {new Date().getFullYear()} MetaTFT.cc</p>
          <p className="max-w-[860px]">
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
