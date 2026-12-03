/**
 * Site footer, styled after the in-game shop bar: two square "game buttons" (back to top, roll odds)
 * and five shop cards with real champion art, each opening a main section, then one line of links,
 * language + support, and the Riot Games "Legal Jibber Jabber" notice. Navigation only.
 *
 * The background fades in from transparent instead of starting as a hard dark slab, so the
 * season art above blends into it on short pages.
 *
 * Same-locale links navigate in-app (pushState + popstate → App re-reads the URL).
 */
import React from 'react';
import { ACTIVE_SET, PBE_SET, isPbeActive } from '../../data/set-registry';
import { COST_HUES, getChampionArtRecord, playableChampions, tftData } from '../../data/gameData';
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
import { PenguMascot } from '../assistant/pengu-mascot';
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

const linkClass = 'text-[13px] text-[#9CA3AF] hover:text-[#F3F4F6] transition-colors cursor-pointer';

/** Every footer link in one wrapping line (no columns, no dividers). */
const FooterLinkLine: React.FC<{ links: FooterLink[] }> = ({ links }) => (
  <ul className="flex flex-wrap gap-x-5 gap-y-2.5">
    {links.map((l) => (
      <li key={l.href}>
        {l.action ? (
          <button type="button" onClick={l.action} className={linkClass}>
            {l.label}
          </button>
        ) : (
          <a
            href={l.href}
            onClick={l.external ? undefined : (e) => followFooterLink(e, l.href)}
            {...(l.href.startsWith('http') ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
            className={linkClass}
          >
            {l.label}
          </a>
        )}
      </li>
    ))}
  </ul>
);

/** Shop-card champion per cost (Set 19 picks); other sets take the first unit of that cost with art. */
const SHOP_PICKS: Record<number, string[]> = {
  19: ['DA_AkaliKDA19', 'DA_Ahri19', 'DA_Ekko19', 'DA_Jax19', 'DA_Kennen19'],
};

function shopChampion(cost: number): { apiName: string; cost: number; art: string } | null {
  const picks = SHOP_PICKS[ACTIVE_SET.setNumber] ?? [];
  const pool = [
    ...picks.map((id) => playableChampions.find((c) => c.apiName === id && c.cost === cost)),
    ...playableChampions.filter((c) => c.cost === cost),
  ];
  for (const c of pool) {
    const art = c && getChampionArtRecord(c.apiName, 'hero')?.url;
    if (c && art) return { apiName: c.apiName, cost: c.cost, art };
  }
  return null;
}

interface ShopCard {
  href: string;
  title: string;
  sub: string;
  cost: number;
}

/** One shop card: full-bleed art, a wash in the cost colour from the bottom, white title, solid cost pill. */
const ShopCardLink: React.FC<{ card: ShopCard }> = ({ card }) => {
  const champ = shopChampion(card.cost);
  const hue = COST_HUES[champ?.cost ?? card.cost] ?? COST_HUES[1];
  return (
    <a
      href={card.href}
      onClick={(e) => followFooterLink(e, card.href)}
      className="group relative isolate flex h-[132px] flex-col justify-end overflow-hidden rounded-[10px] bg-[#1F222B] px-2.5 pb-2.5 transition-transform duration-300 ease-[cubic-bezier(0.2,0.7,0.2,1)] hover:-translate-y-[3px] focus-ring-brand"
    >
      {champ && (
        <img
          src={champ.art}
          alt=""
          loading="lazy"
          decoding="async"
          className="absolute inset-0 -z-10 h-full w-full object-cover object-[50%_22%] select-none"
        />
      )}
      <span
        aria-hidden="true"
        className="absolute inset-0 -z-10"
        style={{
          background: `linear-gradient(180deg, rgba(0,0,0,0) 36%, rgba(${hue.rgb},0.42) 70%, rgba(14,15,20,0.95) 100%)`,
        }}
      />
      <span className="truncate text-[12px] text-[#D7DCE3]">{card.sub}</span>
      <span className="mt-0.5 flex items-center justify-between gap-1.5">
        <span className="truncate font-tft-display text-[17px] leading-[1.05] text-white">{card.title}</span>
        {champ && (
          <span
            className="inline-flex h-[22px] shrink-0 items-center gap-1 rounded-[5px] px-1.5 text-[12px] font-bold leading-none"
            style={{ backgroundColor: hue.border, color: hue.badgeText }}
            aria-hidden="true"
          >
            <img src="/ui/tft-gold-coin.svg" alt="" className="size-[13px]" />
            {champ.cost}
          </span>
        )}
      </span>
    </a>
  );
};

/** Square "game button" (in-game Level up / Reroll look): icon over a short label. */
const GameButtonLink: React.FC<{ href: string; icon: string; label: string; onClick?: (e: React.MouseEvent<HTMLAnchorElement>) => void }> = ({
  href,
  icon,
  label,
  onClick,
}) => (
  <a
    href={href}
    onClick={onClick}
    className="flex flex-col items-center justify-center gap-1 rounded-[10px] bg-[#181B22] p-1.5 text-center text-[12px] font-semibold leading-tight text-[#D1D5DB] transition-colors hover:bg-[#1F222B] max-sm:h-11 max-sm:flex-row max-sm:gap-2 focus-ring-brand"
  >
    <img src={icon} alt="" aria-hidden="true" className="size-[30px] object-contain max-sm:size-6" />
    {label}
  </a>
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

  const cards: ShopCard[] = [
    { href: tierListHref, title: tx('Meta comps', 'Đội Hình Meta'), sub: tx('Tier list', 'Tier list mới nhất'), cost: 5 },
    {
      href: href({ tab: 'database', detail: null, hub: 'champions' }),
      title: tx('Champions', 'Tướng'),
      sub: tx('{n} champions', '{n} tướng', { n: playableChampions.length }),
      cost: 4,
    },
    {
      href: href({ tab: 'database', detail: null, hub: 'traits' }),
      title: tx('Traits', 'Tộc/Hệ'),
      sub: tx('{n} traits', '{n} tộc hệ', { n: tftData.traits.length }),
      cost: 3,
    },
    { href: href({ tab: 'database', detail: null, hub: 'items' }), title: tx('Items', 'Trang Bị'), sub: tx('Item recipes', 'Bảng ghép đồ'), cost: 2 },
    { href: href({ tab: 'database', detail: null, hub: 'augments' }), title: tx('Augments', 'Nâng Cấp'), sub: tx('Augments by tier', 'Lõi Công Nghệ'), cost: 1 },
  ];
  const toolsHref = href({ tab: 'tools', detail: null });
  const backToTop = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (isModifiedClick(e)) return;
    e.preventDefault();
    window.scrollTo({ top: 0, behavior: scrollBehavior() });
  };

  return (
    <footer
      className="mt-16"
      // Transparent at the top edge, full chrome color ~200px down: no hard slab under the art
      style={{
        background:
          'linear-gradient(180deg, rgba(11,12,16,0) 0px, rgba(11,12,16,0.82) 110px, #0B0C10 220px)',
      }}
    >
      <div className="max-w-[1120px] mx-auto px-3 sm:px-5 pt-14">
        <h2 className="sr-only">{tx('Site navigation', 'Điều hướng trang')}</h2>
        {/* Shop bar: game buttons + five cards (two columns on phones, the fifth card full width) */}
        <div className="relative grid grid-cols-2 gap-2 sm:grid-cols-[96px_repeat(5,minmax(0,1fr))]">
          {/* Shopkeeper: the mascot perches on the last card and watches the cursor; a click opens MetaTFT AI */}
          <button
            type="button"
            onClick={() => openAssistant()}
            onPointerEnter={preloadAssistantPanel}
            onFocus={preloadAssistantPanel}
            aria-label={tx('Ask MetaTFT AI', 'Hỏi MetaTFT AI')}
            title={tx('Ask MetaTFT AI', 'Hỏi MetaTFT AI')}
            className="absolute right-3 -top-[62px] z-10 hidden sm:block cursor-pointer rounded-[10px] focus-ring-brand"
          >
            <PenguMascot size={72} interactive={false} className="block" />
          </button>
          <div className="col-span-2 grid grid-cols-2 gap-2 sm:col-span-1 sm:grid-cols-1">
            <GameButtonLink href="#top" icon="/art/roll-academy/ui/levelup.png" label={tx('Back to top', 'Lên đầu trang')} onClick={backToTop} />
            <GameButtonLink
              href={toolsHref}
              icon="/art/roll-academy/ui/reroll.png"
              label={tx('Roll odds', 'Tỉ lệ roll')}
              onClick={(e) => followFooterLink(e, toolsHref)}
            />
          </div>
          {cards.map((card, i) => (
            <div key={card.href} className={i === cards.length - 1 ? 'max-sm:col-span-2' : undefined}>
              <ShopCardLink card={card} />
            </div>
          ))}
        </div>

        <nav aria-label={tx('Footer', 'Chân trang')} className="mt-7">
          <FooterLinkLine links={[...metaLinks, ...dataLinks, ...toolLinks, ...infoLinks]} />
        </nav>

        {/* Language (the bottom-right corner belongs to the floating assistant) + support */}
        <div className="mt-7 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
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
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-[13px] text-[#9CA3AF]">
              {tx('Free and ad-free. Support MetaTFT.cc', 'Miễn phí, không quảng cáo. Ủng hộ MetaTFT.cc')}
            </span>
            <SupportActions />
          </div>
        </div>

        {/* Legal row. Extra bottom space on small screens: the floating assistant sits over the page end */}
        <div className="pt-6 pb-28 sm:pb-8 grid gap-2 text-[11px] leading-relaxed text-[#848B98]">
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
