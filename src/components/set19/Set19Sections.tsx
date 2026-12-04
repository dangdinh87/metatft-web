/** Below the tracker on /set-19: what's new, the band traits, and where to go next. */
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { buildSitePath } from '../../lib/seo/site-routes';
import { BAND_MECHANICS, set19SeoCopy } from '../../lib/set19/set19-copy';
import {
  SET19_ARTICLE_COVER,
  SET19_ARTICLE_SLUG,
  SET19_STAGE_ART,
} from '../../lib/set19/set19-art';
import type { BandTrait, PrismaticTrait } from '../../lib/set19/set19-data';
import { ChampPortrait } from '../common/ChampPortrait';
import { TRAIT_HEX_RATIO, traitTierTexture } from '../primitives/game-textures';
import { ArticleCard, onInAppClick, useArticleHref } from '../articles/article-ui';
import { useAllArticles } from '../articles/use-all-articles';
import { getCostColor } from '../../data/gameData';
import { ChampionImage } from '../common/ChampionImage';
import { TraitHexCrest } from '../primitives/TraitHexCrest';
import { followSet19Link } from './set19-ui';

const SET19_TAG = 'Mùa 19';

export function WhatsNew() {
  const { locale } = useLanguage();
  const copy = set19SeoCopy(locale);
  return (
    <section className="mt-10" aria-labelledby="s19-new-title">
      <h2 id="s19-new-title" className="font-tft-display text-[18px] leading-tight text-[#F3F4F6]">
        {copy.newHeading}
      </h2>
      <div className="mt-3 grid gap-[3px] md:grid-cols-3">
        {copy.new.map((block) => (
          <div key={block.title} className="min-w-0 bg-[#181B22] px-4 py-3">
            <h3 className="text-[14px] font-semibold text-[#F5D388]">{block.title}</h3>
            <p className="mt-1 text-[13px] leading-snug text-[#C9CDD4]">{block.text}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

function BandRow({ band, locale }: { band: BandTrait; locale: string }) {
  const en = locale !== 'vi';
  // Our VI/EN one-liners are keyed by the English name; other locales show Riot's localized intro
  // (their nameEn is already the localized name, so the lookup misses on purpose)
  const mech = BAND_MECHANICS[band.nameEn];
  const blurb = locale === 'vi' ? mech?.vi : locale === 'en' ? mech?.en : band.intro || mech?.en;
  const name = en ? band.nameEn : band.name;
  return (
    <li className="flex gap-3 bg-[#181B22] px-3.5 py-3">
      <TraitHexCrest icon={band.icon} label={name} size={28} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <h3 className="text-[15px] font-semibold text-[#F3F4F6]">{name}</h3>
          <p className="font-mono-num text-[12px] text-[#8E94A3]" aria-label={tx('Tiers', 'Các mốc')}>
            {band.breakpoints.join(' / ')}
          </p>
        </div>
        {blurb && <p className="mt-0.5 text-[12.5px] leading-snug text-[#AEB3BF]">{blurb}</p>}
        <ul className="mt-2 flex flex-wrap gap-1" aria-label={tx('Champions', 'Tướng')}>
          {band.champions.map((c) => (
            <li key={c.apiName}>
              <ChampionImage
                championId={c.apiName}
                kind="square"
                setNumber={19}
                alt={en ? c.nameEn || c.name : c.name}
                title={en ? c.nameEn || c.name : c.name}
                width={28}
                height={28}
                loading="lazy"
                decoding="async"
                draggable={false}
                className="size-7 rounded-[6px] bg-[#1F222B] object-cover"
                style={{ boxShadow: `0 0 0 1px ${getCostColor(c.cost).border}` }}
              />
            </li>
          ))}
        </ul>
      </div>
    </li>
  );
}

export function BandTraits({ bands }: { bands: BandTrait[] | null }) {
  const { locale } = useLanguage();
  const copy = set19SeoCopy(locale);
  return (
    <section className="mt-10" aria-labelledby="s19-bands-title">
      <h2 id="s19-bands-title" className="font-tft-display text-[18px] leading-tight text-[#F3F4F6]">
        {copy.bandsHeading}
      </h2>
      {bands ? (
        <ul className="mt-3 grid gap-[3px] sm:grid-cols-2 lg:grid-cols-3">
          {bands.map((b) => (
            <BandRow key={b.apiName} band={b} locale={locale} />
          ))}
        </ul>
      ) : (
        <div className="mt-4 min-h-[480px]" aria-hidden="true" />
      )}
    </section>
  );
}

/** Game trait hex (Riot texture) with the trait glyph in black, as the client draws a reached tier. */
function TierHex({ style, icon, size }: { style: number; icon?: string | null; size: number }) {
  return (
    <span
      aria-hidden="true"
      className="relative inline-flex shrink-0 items-center justify-center bg-no-repeat"
      style={{ width: size, height: Math.round(size * TRAIT_HEX_RATIO), backgroundImage: `url(${traitTierTexture(style)})`, backgroundSize: '100% 100%' }}
    >
      {icon && <img src={icon} alt="" draggable={false} className="brightness-0 opacity-85" style={{ width: size * 0.5, height: size * 0.5 }} />}
    </span>
  );
}

function PrismaticCard({ t, locale }: { t: PrismaticTrait; locale: string }) {
  const en = locale !== 'vi';
  const tierText = (x: { text: string; textEn: string }) => (en ? x.textEn || x.text : x.text);
  return (
    <li className="flex flex-col gap-3 bg-[#181B22] px-4 py-4">
      <div className="flex items-center gap-3">
        <TierHex style={6} icon={t.icon} size={44} />
        <h3 className="font-tft-display text-[18px] leading-tight text-[#F3F4F6]">{en ? t.nameEn : t.name}</h3>
      </div>
      <div className="bg-[#14161C] px-3 py-2.5">
        <p className="flex items-center gap-1.5 text-[12px] font-semibold text-[#C9B8F5]">
          <TierHex style={6} size={14} />
          {tx('Prismatic Quest', 'Nhiệm vụ Kim Cương')}
        </p>
        <p className="mt-1 text-[13.5px] leading-snug text-[#E5E7EB]">{en ? t.questEn : t.quest}</p>
        {(en ? t.giftEn : t.gift) && (
          <p className="mt-1 text-[12px] leading-snug text-[#8E94A3]">
            {tx('Augment gives', 'Nâng cấp tặng')}: {en ? t.giftEn : t.gift}
          </p>
        )}
      </div>
      <dl className="grid gap-1.5 text-[12.5px] leading-snug">
        {t.top && (
          <div className="flex gap-2">
            <dt className="flex shrink-0 items-center gap-1.5 font-semibold text-[#E8B94E]">
              <TierHex style={5} size={14} />
              {t.top.count}
            </dt>
            <dd className="text-[#C9CED8]">{tierText(t.top)}</dd>
          </div>
        )}
        <div className="flex gap-2">
          <dt className="flex shrink-0 items-center gap-1.5 font-semibold text-[#C9B8F5]">
            <TierHex style={6} size={14} />
            {t.prismatic ? t.prismatic.count : tx('Prismatic', 'Kim Cương')}
          </dt>
          <dd className="text-[#C9CED8]">
            {t.prismatic ? tierText(t.prismatic) : tx('Not published by Riot yet.', 'Riot chưa công bố.')}
          </dd>
        </div>
      </dl>
      <ul className="flex flex-wrap gap-1" aria-label={tx('Champions', 'Tướng')}>
        {t.champions.map((c) => (
          <li key={c.apiName}>
            <ChampPortrait champId={c.apiName} size="sm" showName />
          </li>
        ))}
      </ul>
    </li>
  );
}

/** The five bands with a quest-only Prismatic tier (patch 19.1): Riot's quest text, top tiers, members. */
export function PrismaticTraits({ traits }: { traits: PrismaticTrait[] | null }) {
  const { locale } = useLanguage();
  if (traits && traits.length === 0) return null;
  return (
    <section className="mt-10" aria-labelledby="s19-prismatic-title">
      <h2 id="s19-prismatic-title" className="flex items-center gap-2 font-tft-display text-[18px] leading-tight text-[#F3F4F6]">
        <TierHex style={6} size={20} />
        {tx('Prismatic traits', 'Tộc Kim Cương')}
      </h2>
      <p className="mt-1 text-[13px] text-[#8E94A3]">
        {tx(
          'Five bands have a Prismatic tier that only its Prismatic Tour augment quest unlocks.',
          '5 tộc có mốc Kim Cương, chỉ mở được bằng nhiệm vụ của nâng cấp Nhạc Hội Muôn Màu.'
        )}
      </p>
      {traits ? (
        <ul className="mt-3 grid gap-[3px] sm:grid-cols-2 lg:grid-cols-3">
          {traits.map((t) => (
            <PrismaticCard key={t.apiName} t={t} locale={locale} />
          ))}
        </ul>
      ) : (
        <div className="mt-4 min-h-[480px]" aria-hidden="true" />
      )}
    </section>
  );
}

/** Articles tagged "Mùa 19" (hand-written + auto), newest first. Vietnamese only, like the home strip. */
export function Set19Articles() {
  const { locale } = useLanguage();
  const href = useArticleHref();
  const { articles } = useAllArticles();
  const list = articles.filter((a) => a.tags?.includes(SET19_TAG) && !a.unfeatured).slice(0, 6);
  if (locale !== 'vi' || list.length === 0) return null;
  return (
    <section className="mt-10" aria-labelledby="s19-articles-title">
      <div className="flex items-baseline justify-between gap-2">
        <h2 id="s19-articles-title" className="font-tft-display text-[18px] leading-tight text-[#F3F4F6]">
          Bài viết Mùa 19
        </h2>
        <a href={href(null)} onClick={onInAppClick} className="text-[12px] text-[#9CA3AF] hover:text-[#F3F4F6]">
          Xem tất cả →
        </a>
      </div>
      <div className="mt-5 grid gap-x-5 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
        {list.map((a) => (
          <ArticleCard key={a.slug} meta={a} />
        ))}
      </div>
    </section>
  );
}

export function NextSteps() {
  const { locale } = useLanguage();
  const copy = set19SeoCopy(locale);
  const compsHref = buildSitePath({ lang: locale, tab: 'comps', detail: null }).pathname;
  const articleHref = buildSitePath({ lang: locale, tab: 'comps', detail: null, news: { slug: SET19_ARTICLE_SLUG } }).pathname;
  return (
    <section className="mt-10" aria-labelledby="s19-more-title">
      <h2 id="s19-more-title" className="font-tft-display text-[18px] leading-tight text-[#F3F4F6]">
        {copy.moreHeading}
      </h2>
      <div className="mt-5 grid gap-4 md:grid-cols-2">
        <a
          href={compsHref}
          onClick={followSet19Link}
          className="group relative isolate flex min-h-[200px] flex-col justify-end overflow-hidden rounded-[10px] p-5 outline-none transition-colors focus-visible:outline-2 focus-visible:outline-white/60 motion-reduce:transition-none"
        >
          <picture className="absolute inset-0 -z-10">
            <source media="(min-width: 768px)" srcSet={SET19_STAGE_ART.wide} />
            <img
              src={SET19_STAGE_ART.narrow}
              alt=""
              width={640}
              height={360}
              loading="lazy"
              decoding="async"
              className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03] motion-reduce:transition-none"
            />
          </picture>
          <span aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-t from-[#111318] via-[#111318]/70 to-[#111318]/10" />
          <span className="text-[17px] font-semibold text-[#F3F4F6]">{copy.compsLink}</span>
          <span className="mt-1 max-w-[420px] text-[13px] leading-snug text-[#C8CBD6]">
            {tx(
              'Set 19 comps by tier, with their boards, items and augments.',
              'Đội hình Mùa 19 xếp theo hạng, kèm đội hình, trang bị và lõi.'
            )}
          </span>
        </a>
        <a
          href={articleHref}
          onClick={(e) => followSet19Link(e)}
          className="group flex flex-col gap-3 rounded-[10px] outline-none focus-visible:outline-2 focus-visible:outline-white/60 sm:flex-row sm:items-center"
        >
          <img
            src={SET19_ARTICLE_COVER}
            alt=""
            width={1280}
            height={720}
            loading="lazy"
            decoding="async"
            className="aspect-video w-full rounded-[10px] bg-[#181B22] object-cover sm:w-[46%]"
          />
          <span className="min-w-0">
            <span className="block text-[17px] font-semibold leading-snug text-[#E4E7EC] transition-colors group-hover:text-[#F5D388]">
              {copy.articleLink}
            </span>
            <span className="mt-1 block text-[13px] leading-snug text-[#9CA3AF]">
              {tx(
                'Official overview in our own words: unlock groups, Prismatic Quests, band and solo traits. Written in Vietnamese.',
                'Tổng quan chính thức viết lại bằng lời của MetaTFT: nhóm điều kiện mở khóa, Nhiệm Vụ Kim Cương, tộc/hệ ban nhạc và nghệ sĩ solo.'
              )}
            </span>
          </span>
        </a>
      </div>
    </section>
  );
}
