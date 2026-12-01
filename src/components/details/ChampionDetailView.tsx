import { ChampionImage } from '../common/ChampionImage';
import React, { useEffect, useMemo, useState } from 'react';
import {
  champById,
  getCostColor,
  itemById,
  playableChampions,
  resolveCanonicalItemId,
  traitByName,
} from '../../data/gameData';
import { META_COMPS } from '../../data/metaComps';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { fetchUnitItems, fetchUnitPatchTrend } from '../../lib/stats/insights-client';
import type { UnitItemInsight, UnitPatchTrend } from '../../lib/stats/insights-types';
import type { Champion, MetaComp, Trait } from '../../types/tft';
import { ItemIcon } from '../common/ItemIcon';
import { TftGoldStackIcon, TftStatIcon, type TftStatKey } from '../common/TftIcons';
import { ChampionTooltipTrigger, highlightStarValues, ItemTooltipTrigger, TraitHexBadge, TraitTooltipTrigger } from '../common/TftTooltip';
import { PlaystyleBadge } from '../comps/comp-badges';
import { getUnitGoldValue } from '../../utils/tftGold';
import { MetallicTierBadge } from '../primitives/MetallicTierBadge';
import { placeColor } from './detail-ui';
import { type DetailPageCommonProps } from './detailTypes';
import { useTrackLiveLoad } from './detail-live-loading';
import { UnitLiveItems, UnitPatchTrendBlock } from './UnitLiveStats';
import { EntityLink } from '../common/EntityLink';
import { hasObservedSample } from '../../lib/observed-stats';
import { TraitTierChip } from '../primitives/TraitTierChip';

/**
 * Champion detail, info-first (layout after DataTFT's unit page):
 * left column = splash card, ability, stats by star, recommended items;
 * right column = live item and patch numbers when ranked games back them, one section per trait
 * (breakpoints + every champion with it), then comps using the unit.
 * No modeled statistics here: everything shown comes from the game data, the comp list or sampled
 * ranked games (items and patch trend appear only once the sample is solid, else the static
 * recommendation stays).
 */

/** Stat placeholders left in CDragon text after its numbers were stripped, mapped to Riot's stat glyphs. */
const STAT_WORD = 'SMPT|AP|SMCK|AD|Máu|HP|Giáp|Armor|KP|MR|TĐĐ|AS';
/** "(SMPT)" or combos like "(SMCK / SMPT)"; the capture group holds the inner text. */
const STAT_TOKEN_RE = new RegExp(`\\(((?:${STAT_WORD})(?:\\s*\\/\\s*(?:${STAT_WORD}))*)\\)`, 'g');
const STAT_TOKEN_KEY: Record<string, TftStatKey> = {
  SMPT: 'ap',
  AP: 'ap',
  SMCK: 'ad',
  AD: 'ad',
  Máu: 'hp',
  HP: 'hp',
  Giáp: 'armor',
  Armor: 'armor',
  KP: 'mr',
  MR: 'mr',
  TĐĐ: 'as',
  AS: 'as',
};

function cleanTemplateText(text: string): string {
  return text
    .replace(/(^|\s)%(?=\s|$|[,.])/g, '$1')
    .replace(/\s+([,.])/g, '$1')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

/** Renders ability text with stat glyphs in place of "(SMPT)", "(AD)", … */
const AbilityText: React.FC<{ text: string; star: number }> = ({ text, star }) => {
  const parts = cleanTemplateText(text).split(STAT_TOKEN_RE);
  return (
    <>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <span key={i} className="inline-flex items-center gap-0.5 mx-0.5 align-[-2px]">
            {part.split(/\s*\/\s*/).map((w, j) => (
              <TftStatIcon key={j} stat={STAT_TOKEN_KEY[w] ?? 'ap'} className="w-3.5 h-3.5" />
            ))}
          </span>
        ) : (
          // "25/38/124": the selected star's number in gold, the others dimmed
          <React.Fragment key={i}>{highlightStarValues(part, star)}</React.Fragment>
        )
      )}
    </>
  );
};

/** Value at a star level: health ×1.8 per star, attack damage ×1.5 per star (Riot's scaling). */
function atStar(base: number, mult: number, star: number): string {
  // 0 means the source has no value for this unit (e.g. provisional Set 19 data): show a dash, not "0"
  if (!(base > 0)) return '—';
  return String(Math.round(base * mult ** (star - 1)));
}

/** 1★ / 2★ / 3★ switch, like the star row on the in-game unit panel. */
const StarSwitch: React.FC<{ value: number; onChange: (n: 1 | 2 | 3) => void }> = ({ value, onChange }) => (
  <div role="radiogroup" aria-label={tx('Star level', 'Số sao')} className="inline-flex bg-[#111318] p-0.5 rounded-[2px]">
    {([1, 2, 3] as const).map((n) => (
      <button
        key={n}
        type="button"
        role="radio"
        aria-checked={value === n}
        onClick={() => onChange(n)}
        className={`h-7 px-2.5 text-[12px] font-semibold cursor-pointer transition-colors ${
          value === n ? 'bg-[#262A34] text-[#F5C451]' : 'text-[#8B919C] hover:text-[#E5E7EB]'
        }`}
      >
        {'★'.repeat(n)}
      </button>
    ))}
  </div>
);

const StatCell: React.FC<{ stat: TftStatKey; label: string; value: string; scaled?: boolean }> = ({ stat, label, value, scaled }) => (
  <div className="min-w-0 bg-[#15181F] px-2.5 py-2">
    <div className="flex items-center gap-1.5 text-[11px] text-[#8B919C]">
      <TftStatIcon stat={stat} className="w-3.5 h-3.5" />
      {label}
    </div>
    <div className={`mt-1 font-mono-num text-[16px] font-semibold ${scaled ? 'text-[#F5C451]' : 'text-[#F3F4F6]'}`}>{value}</div>
  </div>
);

const SectionTitle: React.FC<{ children: React.ReactNode; right?: React.ReactNode }> = ({ children, right }) => (
  <div className="flex items-center justify-between gap-2 mb-2.5">
    <h2 className="text-[13px] font-semibold text-[#F3F4F6]">{children}</h2>
    {right}
  </div>
);

const ChampTile: React.FC<{ champ: Champion; current: boolean }> = ({ champ, current }) => {
  const { locName } = useLanguage();
  const tileClass = `relative isolate block w-10 h-10 rounded-[6px] overflow-hidden bg-[#111318] outline-none focus-visible:outline focus-visible:outline-1 focus-visible:outline-white/60 focus-visible:outline-offset-2 ${
    current ? 'cursor-default' : 'cursor-pointer hover:brightness-110'
  }`;
  // Cost shown as a wash from the bottom of the art (no frame: the user rejects borders)
  const tileStyle = { backgroundImage: `linear-gradient(0deg, ${getCostColor(champ.cost).border}B3 0%, ${getCostColor(champ.cost).border}00 45%)` };
  const tileImg = (
    <ChampionImage
      championId={champ.apiName}
      kind="square"
      alt=""
      loading="lazy"
      className="relative -z-10 w-full h-full object-cover rounded-[6px]"
    />
  );
  return (
    <ChampionTooltipTrigger champId={champ.apiName}>
      {current ? (
        // The unit this page is about: not a link, with a short bar under the tile like the active nav tab
        <button type="button" aria-label={locName(champ)} aria-current className={tileClass} style={tileStyle}>
          {tileImg}
          <span aria-hidden="true" className="absolute left-1/2 -bottom-[6px] h-[2px] w-4 -translate-x-1/2 rounded-full bg-[#F3F4F6]" />
        </button>
      ) : (
        <EntityLink kind="unit" id={champ.apiName} aria-label={locName(champ)} className={tileClass} style={tileStyle}>
          {tileImg}
        </EntityLink>
      )}
    </ChampionTooltipTrigger>
  );
};

const TraitSection: React.FC<{ trait: Trait; currentId: string }> = ({ trait, currentId }) => {
  const { locName, locDesc } = useLanguage();
  const intro = cleanTemplateText((locDesc(trait) || '').split(/\n+/)[0] ?? '');
  const members = useMemo(
    () =>
      playableChampions
        .filter((c) => c.traits.includes(trait.name))
        .sort((a, b) => a.cost - b.cost || locName(a).localeCompare(locName(b))),
    [trait.name, locName]
  );
  return (
    <section className="py-4 first:pt-0">
      <div className="flex items-center gap-2">
        <TraitHexBadge icon={trait.icon} className="w-[26px] h-[26px]" />
        <TraitTooltipTrigger traitNameOrId={trait.apiName || trait.name}>
          <EntityLink
            kind="trait"
            id={trait.apiName}
            className="inline-block text-[15px] font-semibold text-[#F3F4F6] hover:text-white cursor-pointer"
          >
            {locName(trait)}
          </EntityLink>
        </TraitTooltipTrigger>
      </div>
      {intro && <p className="mt-1.5 text-[12px] leading-relaxed text-[#C9CDD4]">{intro}</p>}

      {trait.effects.length > 0 && (
        <div className="mt-2.5 flex flex-wrap items-center gap-1">
          {trait.effects.map((eff) => {
            const range =
              eff.maxUnits > 100 || eff.maxUnits === eff.minUnits
                ? `${eff.minUnits}${eff.maxUnits > 100 ? '+' : ''}`
                : `${eff.minUnits}–${eff.maxUnits}`;
            return (
              <TraitTierChip
                key={eff.minUnits}
                count={eff.minUnits}
                style={eff.style}
                title={tx('{n} units', '{n} tướng', { n: range })}
              />
            );
          })}
        </div>
      )}

      <div className="mt-3 pb-1.5 flex flex-wrap gap-1.5">
        {members.map((c) => (
          <ChampTile key={c.apiName} champ={c} current={c.apiName === currentId} />
        ))}
      </div>
    </section>
  );
};

export const ChampionDetailView: React.FC<DetailPageCommonProps> = ({ id, region, rankFilter, onBack }) => {
  const { lang, locName, locDesc, locRole } = useLanguage();
  const champ = champById.get(id);
  // Star level drives the stat grid and the highlighted ability numbers (2★ is what most boards field)
  const [star, setStar] = useState<1 | 2 | 3>(2);

  // Live item stats and patch trend replace the static recommendation when they exist (null = keep static)
  const trackLive = useTrackLiveLoad();
  const [liveItems, setLiveItems] = useState<UnitItemInsight | null>(null);
  const [trend, setTrend] = useState<UnitPatchTrend | null>(null);
  useEffect(() => {
    let cancelled = false;
    setLiveItems(null);
    setTrend(null);
    trackLive(fetchUnitItems(id, region, rankFilter)).then((d) => !cancelled && setLiveItems(d));
    trackLive(fetchUnitPatchTrend(id, region, rankFilter)).then((d) => !cancelled && setTrend(d));
    return () => {
      cancelled = true;
    };
  }, [id, region, rankFilter, trackLive]);

  const comps = useMemo<MetaComp[]>(
    () =>
      META_COMPS.filter((c) => c.units.some((u) => u.champId === id))
        .sort((a, b) => a.avgPlace - b.avgPlace)
        .slice(0, 8),
    [id]
  );

  // Live best items first; without them, recommended items then the ones this unit carries most often in comps.
  const items = useMemo(() => {
    if (!champ) return [];
    const live = (liveItems?.items ?? []).map((i) => i.id).filter((iid) => itemById.has(iid));
    if (live.length > 0) return live.slice(0, 8);
    const counts = new Map<string, number>();
    for (const c of META_COMPS) {
      for (const u of c.units) {
        if (u.champId !== champ.apiName) continue;
        for (const raw of u.items) {
          const iid = resolveCanonicalItemId(raw);
          counts.set(iid, (counts.get(iid) ?? 0) + 1);
        }
      }
    }
    const fromComps = [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([iid]) => iid);
    const ordered = [...champ.recommendedItems.map(resolveCanonicalItemId), ...fromComps];
    return [...new Set(ordered)].filter((iid) => itemById.has(iid)).slice(0, 8);
  }, [champ, liveItems]);

  if (!champ) {
    return (
      <div className="py-16 text-center">
        <p className="text-[14px] text-[#E5E7EB]">{tx('Champion not found', 'Không tìm thấy tướng')}</p>
        <button
          type="button"
          onClick={onBack}
          className="mt-3 h-8 px-3 rounded-[8px] bg-[#1F222B] hover:bg-[#262A34] text-[12px] text-[#E5E7EB] cursor-pointer"
        >
          {tx('Back', 'Quay lại')}
        </button>
      </div>
    );
  }

  const cost = getCostColor(champ.cost);
  const traits = champ.traits.map((n) => traitByName.get(n)).filter((t): t is Trait => Boolean(t));
  const abilityName = lang === 'en' ? champ.ability.nameEn || champ.ability.name : champ.ability.name;
  const abilityDesc = locDesc(champ.ability) || champ.ability.desc;
  const s = champ.stats;

  return (
    <div className="space-y-3 pb-12">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1 text-[13px] text-[#9CA3AF] hover:text-white cursor-pointer"
      >
        <span aria-hidden="true">‹</span> {tx('Back', 'Quay lại')}
      </button>

      <div className="grid grid-cols-1 lg:grid-cols-[280px_minmax(0,1fr)] gap-4 items-start">
        {/* LEFT: identity, ability, stats, items */}
        <aside className="space-y-3 lg:sticky lg:top-[112px]">
          <div
            className="relative h-[200px] rounded-[12px] overflow-hidden bg-[#111318]"
          >
            <ChampionImage
              championId={champ.apiName}
              kind="splash"
              loading="eager"
              alt=""
              className="absolute inset-0 w-full h-full object-cover object-[50%_20%]"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0"
              style={{
                background:
                  'linear-gradient(90deg, rgba(11,12,16,0.8) 0%, rgba(11,12,16,0.3) 60%, rgba(11,12,16,0) 85%), linear-gradient(0deg, rgba(11,12,16,0.55) 0%, rgba(11,12,16,0) 45%)',
              }}
            />
            <div className="absolute left-3 top-2.5 right-12">
              <h1 className="text-[24px] font-bold leading-tight text-white [text-shadow:0_1px_3px_rgba(0,0,0,0.9)]">
                {locName(champ)}
              </h1>
              <div className="text-[12px] font-semibold text-[#5EEAD4] [text-shadow:0_1px_2px_rgba(0,0,0,0.9)]">{locRole(champ)}</div>
              <div className="mt-0.5 text-[11px] text-[#D1D5DB] font-mono-num [text-shadow:0_1px_2px_rgba(0,0,0,0.9)]">
                {tx('Value', 'Giá trị')}: 1★ {getUnitGoldValue(champ.cost, 1)} · 2★ {getUnitGoldValue(champ.cost, 2)} · 3★ {getUnitGoldValue(champ.cost, 3)} {tx('g', 'vàng')}
              </div>
            </div>
            <span
              className="absolute right-2.5 top-2.5 inline-flex items-center gap-1.5 h-6 pl-2 pr-2.5 rounded-full text-[13px] font-bold text-white"
              style={{ backgroundColor: cost.border }}
              title={tx('{n} gold', '{n} vàng', { n: champ.cost })}
            >
              <TftGoldStackIcon className="w-3.5 h-3.5" />
              {champ.cost}
            </span>
            <div className="absolute left-3 bottom-3 flex flex-col gap-1.5">
              {traits.map((t) => (
                <span key={t.apiName} className="inline-flex items-center gap-2 text-[13px] font-semibold text-white [text-shadow:0_1px_3px_rgba(0,0,0,0.9)]">
                  <TraitHexBadge icon={t.icon} />
                  {locName(t)}
                </span>
              ))}
            </div>
          </div>

          {champ.unlockCondition && (
            <section className="bg-[#1A1712] px-3 py-2.5">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-[#D9B66A]">{tx('How to unlock', 'Cách mở khóa')}</div>
              <p className="mt-1 text-[12.5px] leading-relaxed text-[#E5E7EB]">
                {lang === 'vi' ? champ.unlockCondition : champ.unlockConditionEn || champ.unlockCondition}
              </p>
            </section>
          )}

          <div className="flex items-center justify-between gap-2 pt-1">
            <span className="text-[12px] text-[#8B919C]">{tx('Show values at', 'Xem chỉ số ở mức')}</span>
            <StarSwitch value={star} onChange={setStar} />
          </div>

          <section className="pt-1">
            <div className="flex items-center gap-2">
              {champ.ability.icon ? (
                <img src={champ.ability.icon} alt="" className="w-8 h-8 rounded-[6px]" />
              ) : null}
              <span className="flex-1 min-w-0 truncate text-[13px] font-semibold text-[#F3F4F6]">{abilityName}</span>
              <span className="inline-flex items-center gap-1 text-[12px] text-[#9CA3AF]">
                <TftStatIcon stat="mana" className="w-3.5 h-3.5" />
                <span className="font-mono-num">
                  {s.initialMana}/{s.mana}
                </span>
              </span>
            </div>
            <p className="mt-2 text-[12px] leading-relaxed text-[#C9CDD4] whitespace-pre-line">
              <AbilityText text={abilityDesc} star={star} />
            </p>
            {champ.ability.valuesMissing && (
              <p className="mt-1.5 text-[11px] text-[#848B98]">
                {tx(
                  'Riot has not published the ability numbers for this set yet.',
                  'Riot chưa công bố chỉ số kỹ năng của mùa này.'
                )}
              </p>
            )}
          </section>

          <section className="pt-3 grid grid-cols-2 gap-[3px]">
            <StatCell stat="hp" label={tx('Health', 'Máu')} value={atStar(s.hp, 1.8, star)} scaled />
            <StatCell stat="ad" label={tx('Attack damage', 'Sát thương')} value={atStar(s.damage, 1.5, star)} scaled />
            <StatCell stat="mana" label={tx('Mana', 'Năng lượng')} value={`${s.initialMana}/${s.mana}`} />
            <StatCell stat="as" label={tx('Attack speed', 'Tốc độ đánh')} value={String(s.attackSpeed)} />
            <StatCell stat="armor" label={tx('Armor', 'Giáp')} value={String(s.armor)} />
            <StatCell stat="mr" label={tx('Magic resist', 'Kháng phép')} value={String(s.magicResist)} />
            <StatCell stat="range" label={tx('Range', 'Tầm đánh')} value={String(s.range)} />
            <StatCell stat="crit" label={tx('Crit chance', 'Chí mạng')} value={`${Math.round(s.critChance * 100)}%`} />
          </section>

          {items.length > 0 && (
            <section className="pt-3">
              <SectionTitle>{tx('Recommended items', 'Trang bị khuyên dùng')}</SectionTitle>
              <div className="grid grid-cols-1 gap-[3px]">
                {items.slice(0, 6).map((iid) => {
                  const it = itemById.get(iid);
                  return (
                    // Tooltip trigger outside the anchor so clicks in the portaled tooltip don't bubble into the link
                    <ItemTooltipTrigger key={iid} itemId={iid}>
                      <EntityLink kind="item" id={iid} className="flex items-center gap-2.5 bg-[#15181F] hover:bg-[#1B1F27] px-2 py-1.5 cursor-pointer">
                        <ItemIcon itemId={iid} size="md" showTooltip={false} />
                        <span className="text-[13px] font-medium text-[#E5E7EB] truncate">{it ? locName(it) : iid}</span>
                      </EntityLink>
                    </ItemTooltipTrigger>
                  );
                })}
              </div>
            </section>
          )}
        </aside>

        {/* RIGHT: traits, then comps that run this unit */}
        <div className="min-w-0">
          {liveItems && <UnitLiveItems data={liveItems} unitName={locName(champ)} />}
          {trend && <UnitPatchTrendBlock trend={trend} unitName={locName(champ)} />}
          {traits.map((t) => (
            <TraitSection key={t.apiName} trait={t} currentId={champ.apiName} />
          ))}

          {comps.length > 0 && (
            <section className="pt-4">
              <SectionTitle
                right={
                  <span className="text-[11px] text-[#8B919C]">
                    {tx('{n} comps', '{n} đội hình', { n: comps.length })}
                  </span>
                }
              >
                {tx('Comps with {name}', 'Đội hình có {name}', { name: locName(champ) })}
              </SectionTitle>
              <ul className="space-y-0.5">
                {comps.map((c) => (
                  <li key={c.id}>
                    <EntityLink
                      kind="comp"
                      id={c.id}
                      className="w-full h-11 flex items-center gap-3 text-left hover:bg-white/[0.03] rounded-[6px] px-1.5 cursor-pointer"
                    >
                      <MetallicTierBadge tier={c.tier} size="md" />
                      <span className="flex-1 min-w-0 truncate text-[13px] font-medium text-[#F3F4F6]">
                        {lang === 'en' ? c.nameEn || c.name : c.name}
                      </span>
                      <PlaystyleBadge playstyle={c.playstyle} />
                      {hasObservedSample(c) ? (
                        <span
                          className="w-12 text-right font-mono-num text-[13px] font-semibold"
                          style={{ color: placeColor(c.avgPlace) }}
                        >
                          {c.avgPlace.toFixed(2)}
                        </span>
                      ) : (
                        <span className="w-12 text-right font-mono-num text-[13px] text-[#848B98]">—</span>
                      )}
                    </EntityLink>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </div>
  );
};

export default ChampionDetailView;
