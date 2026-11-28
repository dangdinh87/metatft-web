/** Below the tracker on /set-19: what's new, the band traits, and where to go next. */
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { buildSitePath } from '../../lib/seo/site-routes';
import { BAND_MECHANICS, set19SeoCopy } from '../../lib/set19/set19-copy';
import {
  SET19_ARTICLE_COVER,
  SET19_ARTICLE_SLUG,
  SET19_STAGE_ART,
  squareSrc,
} from '../../lib/set19/set19-art';
import type { BandTrait } from '../../lib/set19/set19-data';
import { getCostColor } from '../../data/gameData';
import { ArticleCard, onInAppClick, useArticleHref } from '../articles/article-ui';
import { useAllArticles } from '../articles/use-all-articles';
import { TraitCrest, artFallback, followSet19Link } from './set19-ui';

const SET19_TAG = 'Mùa 19';

export function WhatsNew() {
  const { locale } = useLanguage();
  const copy = set19SeoCopy(locale);
  return (
    <section className="mt-14 border-t border-white/[0.06] pt-8" aria-labelledby="s19-new-title">
      <h2 id="s19-new-title" className="font-tft-display text-[20px] leading-tight text-[#F3F4F6]">
        {copy.newHeading}
      </h2>
      <div className="mt-5 grid gap-x-10 gap-y-6 md:grid-cols-3">
        {copy.new.map((block) => (
          <div key={block.title} className="min-w-0 md:border-l md:border-white/[0.08] md:pl-5 md:first:border-l-0 md:first:pl-0">
            <h3 className="text-[15px] font-semibold text-[#F3F4F6]">{block.title}</h3>
            <p className="mt-2 text-[13px] leading-[1.65] text-[#B6BBC6]">{block.text}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

function BandRow({ band, en }: { band: BandTrait; en: boolean }) {
  const mech = BAND_MECHANICS[band.nameEn];
  const name = en ? band.nameEn : band.name;
  return (
    <li className="flex gap-3 border-b border-white/[0.06] py-4">
      <TraitCrest icon={band.icon} size={28} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <h3 className="text-[15px] font-semibold text-[#F3F4F6]">{name}</h3>
          <p className="font-mono-num text-[12px] text-[#8E94A3]" aria-label={tx('Tiers', 'Các mốc')}>
            {band.breakpoints.join(' / ')}
          </p>
        </div>
        {mech && <p className="mt-1 text-[12.5px] leading-snug text-[#AEB3BF]">{en ? mech.en : mech.vi}</p>}
        <ul className="mt-2.5 flex flex-wrap gap-1" aria-label={tx('Champions', 'Tướng')}>
          {band.champions.map((c) => (
            <li key={c.apiName}>
              <img
                src={squareSrc(c.apiName)}
                alt={en ? c.nameEn || c.name : c.name}
                title={en ? c.nameEn || c.name : c.name}
                width={28}
                height={28}
                loading="lazy"
                decoding="async"
                draggable={false}
                onError={artFallback(c.squareIcon)}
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
  const en = locale !== 'vi';
  const copy = set19SeoCopy(locale);
  return (
    <section className="mt-14 border-t border-white/[0.06] pt-8" aria-labelledby="s19-bands-title">
      <div className="max-w-[720px]">
        <h2 id="s19-bands-title" className="font-tft-display text-[20px] leading-tight text-[#F3F4F6]">
          {copy.bandsHeading}
        </h2>
        <p className="mt-2 text-[13px] leading-relaxed text-[#B6BBC6]">
          {tx(
            'Music genres are the origin traits. Each one has several tiers, and a champion outlined in its cost color belongs to the band. Solo artists carry a single-champion trait of their own.',
            'Các thể loại nhạc là tộc/hệ gốc. Mỗi tộc/hệ có nhiều mốc, tướng viền theo màu giá thuộc ban nhạc đó. Nghệ sĩ solo mang một tộc/hệ riêng chỉ có một tướng.'
          )}
        </p>
      </div>
      {bands ? (
        <ul className="mt-2 grid gap-x-12 lg:grid-cols-2">
          {bands.map((b) => (
            <BandRow key={b.apiName} band={b} en={en} />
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
  const list = articles.filter((a) => a.tags?.includes(SET19_TAG)).slice(0, 6);
  if (locale !== 'vi' || list.length === 0) return null;
  return (
    <section className="mt-14 border-t border-white/[0.06] pt-8" aria-labelledby="s19-articles-title">
      <div className="flex items-baseline justify-between gap-2">
        <h2 id="s19-articles-title" className="font-tft-display text-[20px] leading-tight text-[#F3F4F6]">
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
  const pbeHref = buildSitePath({ lang: locale, tab: 'comps', detail: null, pbe: true }).pathname;
  const articleHref = buildSitePath({ lang: locale, tab: 'comps', detail: null, news: { slug: SET19_ARTICLE_SLUG } }).pathname;
  return (
    <section className="mt-14 border-t border-white/[0.06] pt-8" aria-labelledby="s19-more-title">
      <h2 id="s19-more-title" className="font-tft-display text-[20px] leading-tight text-[#F3F4F6]">
        {copy.moreHeading}
      </h2>
      <div className="mt-5 grid gap-4 md:grid-cols-2">
        <a
          href={pbeHref}
          onClick={(e) => followSet19Link(e, true)}
          className="group relative isolate flex min-h-[200px] flex-col justify-end overflow-hidden rounded-[10px] border border-white/[0.1] p-5 outline-none transition-colors hover:border-white/[0.28] focus-visible:outline-2 focus-visible:outline-white/60 motion-reduce:transition-none"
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
          <span className="text-[17px] font-semibold text-[#F3F4F6]">{copy.pbeLink}</span>
          <span className="mt-1 max-w-[420px] text-[13px] leading-snug text-[#C8CBD6]">
            {tx(
              'Early tier list from the test server. Provisional until ranked games on the live servers replace it.',
              'Xếp hạng sớm từ máy chủ thử nghiệm. Tạm tính cho đến khi dữ liệu xếp hạng thật thay thế.'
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
                'Official overview in our own words: unlock groups, Diamond Quests, band and solo traits. Written in Vietnamese.',
                'Tổng quan chính thức viết lại bằng lời của MetaTFT: nhóm điều kiện mở khóa, Nhiệm Vụ Kim Cương, tộc/hệ ban nhạc và nghệ sĩ solo.'
              )}
            </span>
          </span>
        </a>
      </div>
    </section>
  );
}
