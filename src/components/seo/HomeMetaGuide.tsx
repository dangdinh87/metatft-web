import React, { useMemo } from 'react';
import { ACTIVE_SET } from '../../data/set-registry';
import { tftData } from '../../data/gameData';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { homeMetaGuide } from '../../lib/seo/home-meta-guide';
import type { TopComp } from '../../lib/seo/home-top-comps';
import { useBelowSm } from '../../lib/ui/use-below-sm';
import type { MetaComp } from '../../types/tft';
import { ChampPortrait } from '../common/ChampPortrait';
import { EntityLink } from '../common/EntityLink';
import { TraitBadge } from '../common/TraitBadge';
import { DifficultyBadge, ExodiaBadge, PlaystyleBadge } from '../comps/comp-badges';
import { TierStrip } from '../comps/comp-list-ui';
import { compCoreRoles } from '../comps/ItemBagOptimizer';
import { MetallicTierBadge } from '../primitives/MetallicTierBadge';
import { GuideDisclosure, GuideDisclosureList } from './guide-disclosures';

/**
 * Under the tier list, Vietnamese only: the same text the server renders (home-meta-guide.ts), over the comps on screen.
 *
 * Laid out like the big sites' foot-of-page guides (owner 23/12/2026: "gớm quá, rối, wording ko chuẩn" on the first
 * version, metatft.me as the reference): four stat tiles with the comp's carry, comps per play style as chips, the
 * column meanings as one table, the questions as an accordion (the answers stay in the page for crawlers).
 */
const H2 = 'font-tft-display text-[20px] leading-tight text-[#F3F4F6]';
const PANEL = 'rounded-[10px] border border-white/[0.06] bg-[#181B22]';

const carryOf = (comp: MetaComp) => compCoreRoles(comp).primaryCarry?.champId ?? comp.units[0]?.champId;

/** A comp as a chip: carry face, name, tier */
const CompChip: React.FC<{ comp: MetaComp }> = ({ comp }) => {
  const carry = carryOf(comp);
  return (
    <EntityLink
      kind="comp"
      id={comp.id}
      className="inline-flex h-9 max-w-full items-center gap-2 rounded-[8px] bg-[#1F222B] pr-2.5 pl-1 text-[13px] font-medium text-[#F5C451] transition-colors duration-150 hover:bg-[#262A34] hover:text-[#FBD38D] cursor-pointer"
    >
      {carry && <ChampPortrait champId={carry} size="xxs" shape="circle" link={false} />}
      <span className="min-w-0 truncate">{comp.name}</span>
      <MetallicTierBadge tier={comp.tier} size="sm" className="shrink-0" />
    </EntityLink>
  );
};

const NAME_LINK = 'cursor-pointer font-medium text-[#E5E7EB] hover:text-white';

/**
 * A top comp in words, closed until tapped: twelve open ones would be another page under the tier list. Built from the
 * pieces of a tier list row (strip, badges, crests, portraits): the first version had tiles and colours of its own and
 * read as another site's (owner 01/01/2027: "sao ko cùng style").
 */
const TopCompCard: React.FC<{ top: TopComp }> = ({ top }) => {
  const { comp, units, crests, traits, holders, plan } = top;
  const isPhone = useBelowSm();
  const carry = carryOf(comp);
  const crestRow = crests.map((c) => <TraitBadge key={c.trait.apiName} activeTrait={c} crest className="shrink-0" />);
  const rows: Array<[string, React.ReactNode]> = [
    [
      'Tướng',
      units.map(({ unit, champ }, i) => (
        <React.Fragment key={champ.apiName}>
          {i > 0 && ', '}
          <EntityLink kind="unit" id={champ.apiName} className={NAME_LINK}>
            {champ.name}
          </EntityLink>
          {unit.stars >= 3 && ' 3\u00a0sao'}
        </React.Fragment>
      )),
    ],
    ['Tộc/Hệ', traits],
    [
      'Lên đồ',
      <ul key="items" className="space-y-1">
        {holders.map((h) => (
          <li key={h.champ.apiName}>
            <span className="font-medium text-[#E5E7EB]">{h.champ.name}</span> cầm{' '}
            {h.items.map((i) => `${i.count > 1 ? `${i.count} ` : ''}${i.item.name}`).join(', ')}
          </li>
        ))}
      </ul>,
    ],
    ['Cách chơi', plan],
  ];
  return (
    <GuideDisclosure
      title={comp.name}
      strip={<TierStrip tier={comp.tier} />}
      lead={carry && <ChampPortrait champId={carry} size="xs" shape="circle" link={false} />}
      under={
        <div className="mt-1 flex items-center gap-1.5">
          <PlaystyleBadge playstyle={comp.playstyle} levelBoards={comp.levelBoards} />
          <ExodiaBadge comp={comp} />
          <DifficultyBadge difficulty={comp.difficulty} />
        </div>
      }
      meta={!isPhone && <div className="flex shrink-0 items-center">{crestRow}</div>}
      pictures={
        <>
          {isPhone && <div className="mb-1 flex items-center">{crestRow}</div>}
          {/* The line-up as the row draws it: 30px portraits in equal columns on phones */}
          <div className={`mb-2.5 items-end ${isPhone ? 'grid grid-flow-col gap-[2px] [grid-auto-columns:minmax(0,1fr)]' : 'flex gap-1'}`}>
            {units.map(({ unit }) => (
              <ChampPortrait
                key={`${unit.champId}-${unit.row}-${unit.col}`}
                champId={unit.champId}
                stars={unit.stars}
                items={unit.items}
                luxElement={unit.luxElement}
                size={isPhone ? 'xxs' : 'sm'}
                shape="circle"
                starsFrom={3}
                className={isPhone ? 'min-w-0 justify-self-stretch' : 'shrink-0'}
              />
            ))}
          </div>
        </>
      }
    >
      <dl className="space-y-2 text-[13px] leading-relaxed text-[#9CA3AF]">
        {rows.map(([label, value]) => (
          <div key={label} className="grid grid-cols-[60px_minmax(0,1fr)] gap-2.5">
            <dt className="whitespace-nowrap text-[#8B919C]">{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-1 text-[13px]">
        <EntityLink kind="comp" id={comp.id} className="inline-flex min-h-9 cursor-pointer items-center font-medium text-[#F5C451] hover:underline">
          Xem đội hình {comp.name}
        </EntityLink>
      </p>
    </GuideDisclosure>
  );
};

const HomeMetaGuideComponent: React.FC<{ comps: MetaComp[]; patch: string | null }> = ({ comps, patch }) => {
  const { locale } = useLanguage();
  const guide = useMemo(
    () => (locale === 'vi' && ACTIVE_SET.status === 'live' && patch ? homeMetaGuide(comps, patch, tftData.setNumber) : null),
    [comps, locale, patch]
  );
  if (!guide) return null;
  return (
    <section className="mt-12 space-y-10" data-home-meta-guide>
      {/* Today in four numbers */}
      <div>
        <h2 className={H2}>{guide.summaryHeading}</h2>
        <p className="mt-1.5 max-w-[760px] text-[14px] leading-relaxed text-[#9CA3AF]">{guide.summary}</p>
        <ul className="mt-4 grid grid-cols-2 gap-2 sm:gap-2.5 lg:grid-cols-4">
          {guide.picks.map((p) => {
            const carry = carryOf(p.comp);
            return (
              <li key={p.label} className={`${PANEL} flex flex-col items-start gap-2 px-3 py-3 sm:flex-row sm:items-center sm:gap-3 sm:px-3.5`}>
                {carry && <ChampPortrait champId={carry} size="sm" shape="circle" />}
                <div className="min-w-0 w-full">
                  <p className="text-[12px] text-[#8B919C]">{p.label}</p>
                  <p className="mt-0.5 font-tft-display text-[22px] leading-none text-[#F3F4F6]">{p.value}</p>
                  {p.note && <p className="mt-1 text-[12px] text-[#8B919C]">{p.note}</p>}
                  <p className="mt-1 truncate text-[13px]">
                    <EntityLink kind="comp" id={p.comp.id} className="font-medium text-[#F5C451] hover:underline cursor-pointer">
                      {p.comp.name}
                    </EntityLink>
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      {/* The top comps in words: who is in them, who holds what, when to level */}
      {guide.tops.length > 0 && (
        <div data-home-top-comps>
          <h2 className={H2}>{guide.topHeading}</h2>
          <p className="mt-1.5 max-w-[760px] text-[14px] leading-relaxed text-[#9CA3AF]">{guide.topLead}</p>
          <GuideDisclosureList>
            {guide.tops.map((t) => (
              <TopCompCard key={t.comp.id} top={t} />
            ))}
          </GuideDisclosureList>
        </div>
      )}

      {/* Which comp for which play style: one row each, comps as chips */}
      <div>
        <h2 className={H2}>{guide.playHeading}</h2>
        <dl className={`${PANEL} mt-3 divide-y divide-white/[0.06]`}>
          {guide.plays.map((p) => (
            <div key={p.situation} className="flex flex-col gap-2 px-3.5 py-3 sm:flex-row sm:items-center sm:gap-4">
              <dt className="text-[13px] font-semibold text-[#D1D5DB] sm:w-[240px] sm:shrink-0">{p.situation}</dt>
              <dd className="flex min-w-0 flex-wrap gap-1.5">
                {p.comps.map((c) => (
                  <CompChip key={c.id} comp={c} />
                ))}
              </dd>
            </div>
          ))}
        </dl>
      </div>

      {/* What each column means: a table, as metatft.me does */}
      <div>
        <h2 className={H2}>{guide.readHeading}</h2>
        <table className={`${PANEL} mt-3 w-full overflow-hidden text-left text-[13.5px]`}>
          <tbody className="divide-y divide-white/[0.06]">
            {guide.read.map((r) => (
              <tr key={r.term}>
                <th scope="row" className="w-[96px] px-3.5 py-2.5 align-top font-semibold text-[#E4E7EC] sm:w-[120px]">
                  {r.term}
                </th>
                <td className="py-2.5 pr-3.5 leading-relaxed text-[#9CA3AF]">{r.meaning}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Questions as an accordion: the answers are in the DOM (crawlers read them), opened one by one */}
      <div>
        <h2 className={H2}>{guide.faqHeading}</h2>
        <GuideDisclosureList>
          {guide.faq.map((f) => (
            <GuideDisclosure key={f.question} title={f.question}>
              <p className="text-[14px] leading-relaxed text-[#9CA3AF]">{f.answer}</p>
            </GuideDisclosure>
          ))}
        </GuideDisclosureList>
      </div>
    </section>
  );
};

/** Memoized: it sits under the tier list, whose state changes on every tap */
export const HomeMetaGuide = React.memo(HomeMetaGuideComponent);
