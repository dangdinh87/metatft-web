/**
 * /cheat-sheet: a table of contents and one topic at a time (owner 28/12/2026: "cần làm mục lục dễ xem chứ thấy tùm lum
 * z sao user hiểu"). The last entry, "all in one picture", puts the basics on one screen for a player mid-game.
 *
 * `[data-cheat-sheet]` in that entry is what scripts/build-cheat-sheet-images.mjs photographs for the downloadable
 * pictures: with `data-capture` on <html> it gets its brand line.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { getCostColor, itemById, tftData } from '../../data/gameData';
import {
  AUGMENT_ROUNDS, AUGMENT_TIERS, BASE_GOLD, CHEAT_SHEET_PATCH, CHEAT_SHEET_SET, ROUNDS, STAGE_DAMAGE, augmentTierChance,
  type RoundKind,
} from '../../lib/cheat-sheet/cheat-sheet-data';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { SET19_ECONOMY } from '../../lib/roll-academy/rules';
import { POOL_SIZE_BY_COST, SHOP_ODDS_BY_LEVEL, XP_TO_NEXT_LEVEL } from '../../lib/tft-shop';
import { scrollBehavior } from '../../lib/ui/scroll-behavior';
import { track } from '../../lib/track';
import type { TftItem } from '../../types/tft';
import { EntityLink } from '../common/EntityLink';
import { TftGoldCoinIcon } from '../common/TftIcons';
import { ItemTooltipTrigger } from '../common/TftTooltip';
import { DownloadIcon, GridIcon } from '../common/ui-icons';
import { AUGMENT_TIER_COLOR, augmentTierLabel } from './cheat-sheet-labels';
import { ContentIcon } from './collection-ui';
import { AugmentRuns, Carousels, Encounters, Orbs, Pve, TraitRewards } from './cheat-sheet-drops';

const PANEL = 'min-w-0 rounded-[10px] bg-[#181B22] px-3 py-3 sm:px-4';
const HEAD = 'text-[15px] font-semibold text-[#F3F4F6]';
const NOTE = 'mt-2 text-[12px] leading-snug text-[#9CA3AF]';
const COSTS = [1, 2, 3, 4, 5] as const;
const LEVELS = Object.keys(SHOP_ODDS_BY_LEVEL).map(Number);

const COMPONENT_ORDER = [
  'TFT_Item_BFSword', 'TFT_Item_RecurveBow', 'TFT_Item_NeedlesslyLargeRod', 'TFT_Item_TearOfTheGoddess', 'TFT_Item_ChainVest',
  'TFT_Item_NegatronCloak', 'TFT_Item_GiantsBelt', 'TFT_Item_SparringGloves', 'TFT_Item_Spatula', 'TFT_Item_FryingPan',
];

/** One row of short cells: what it is on top, the number under it. */
const Strip: React.FC<{ title: string; cells: ReadonlyArray<{ label: string; value: string }>; color?: string }> = ({ title, cells, color = '#F3F4F6' }) => (
  <div>
    <h3 className="text-[12px] text-[#9CA3AF]">{title}</h3>
    <dl className="mt-1 grid auto-cols-fr grid-flow-col divide-x divide-white/[0.08]">
      {cells.map((c) => (
        <div key={c.label} className="flex min-w-0 flex-col items-center px-0.5 py-0.5">
          <dt className="whitespace-nowrap text-[11px] leading-[1.4] text-[#9CA3AF]">{c.label}</dt>
          <dd className="font-mono-num text-[14px] font-semibold leading-[1.35]" style={{ color }}>{c.value}</dd>
        </div>
      ))}
    </dl>
  </div>
);

/* ---------------- SHOP ODDS + XP ---------------- */

const OddsPanel: React.FC<{ bare?: boolean }> = ({ bare }) => (
  <section className={PANEL}>
    {!bare && <h2 className={HEAD}>{tx('Shop odds and XP', 'Tỉ lệ ra tướng và XP')}</h2>}
    <table className="mt-2 w-full table-fixed border-collapse text-center">
      <thead>
        <tr className="text-[12px] text-[#9CA3AF]">
          <th scope="col" className="w-[15%] pb-1.5 text-left font-normal">{tx('Level', 'Cấp')}</th>
          {COSTS.map((cost) => (
            <th key={cost} scope="col" className="pb-1.5 font-normal" aria-label={tx('{n} gold', '{n} vàng', { n: cost })}>
              <span className="inline-flex items-center gap-0.5 font-mono-num font-semibold" style={{ color: getCostColor(cost).text }}>
                {cost}
                <TftGoldCoinIcon className="h-3 w-3" />
              </span>
            </th>
          ))}
          <th scope="col" className="w-[22%] pb-1.5 text-right font-normal">{tx('XP to level up', 'XP lên cấp')}</th>
        </tr>
      </thead>
      <tbody>
        {LEVELS.map((level) => {
          const odds = SHOP_ODDS_BY_LEVEL[level];
          const top = Math.max(...odds);
          return (
            <tr key={level} className="border-t border-white/[0.06]">
              <th scope="row" className="h-[31px] text-left font-mono-num text-[14px] font-semibold text-[#F3F4F6]">{level}</th>
              {odds.map((pct, i) => (
                <td key={i} className="p-0.5">
                  <span
                    className={`block rounded-[5px] font-mono-num text-[13px] leading-[25px] ${pct === top ? 'font-semibold' : ''}`}
                    style={pct === top ? { color: getCostColor(i + 1).text, background: getCostColor(i + 1).bg } : { color: pct ? '#D1D5DB' : '#848B98' }}
                  >
                    {pct ? `${pct}%` : '–'}
                  </span>
                </td>
              ))}
              <td className="text-right font-mono-num text-[13px] text-[#D1D5DB]">{XP_TO_NEXT_LEVEL[level] ?? '–'}</td>
            </tr>
          );
        })}
        <tr className="border-t border-white/[0.14]">
          <th scope="row" className="h-[33px] text-left text-[12px] font-normal leading-tight text-[#9CA3AF]">{tx('Pool', 'Số bản')}</th>
          {COSTS.map((cost) => (
            <td key={cost} className="font-mono-num text-[13px] font-semibold text-[#F3F4F6]">{POOL_SIZE_BY_COST[cost]}</td>
          ))}
          <td />
        </tr>
      </tbody>
    </table>
    <p className={NOTE}>
      {tx(
        'Pool: copies of each champion shared by the lobby. 7-gold champions roll in the 5-gold slot. 4 gold buys 4 XP, and every round gives 2 XP.',
        'Số bản: mỗi tướng có bấy nhiêu bản cho cả phòng. Tướng 7 vàng ra ở ô 5 vàng. 4 vàng mua 4 XP, mỗi vòng tự được 2 XP.'
      )}
    </p>
  </section>
);

/* ---------------- GOLD + HEALTH ---------------- */

const MoneyPanel: React.FC = () => {
  const { interestStepGold, interestMax, streak } = SET19_ECONOMY;
  return (
    <section className={`${PANEL} space-y-2.5`}>
      <h2 className={HEAD}>{tx('Gold', 'Vàng')}</h2>
      <Strip
        title={tx('Every round (beat a player: 1 more)', 'Mỗi vòng (thắng người chơi khác: thêm 1)')}
        color="#F5C451"
        cells={BASE_GOLD.map((b) => ({ label: b.round, value: `${b.gold}` }))}
      />
      <Strip
        title={tx('Interest by gold saved', 'Lợi tức theo vàng đang giữ')}
        color="#F5C451"
        cells={Array.from({ length: interestMax }, (_, i) => ({
          label: `${(i + 1) * interestStepGold}${i + 1 === interestMax ? '+' : ''}`,
          value: `+${i + 1}`,
        }))}
      />
      <Strip
        title={tx('Win or loss streak', 'Chuỗi thắng hoặc chuỗi thua')}
        color="#F5C451"
        cells={streak.map((s, i) => {
          const next = streak[i + 1]?.minStreak;
          const label = next === undefined ? `${s.minStreak}+` : next - 1 > s.minStreak ? `${s.minStreak}–${next - 1}` : `${s.minStreak}`;
          return { label, value: `+${s.gold}` };
        })}
      />
    </section>
  );
};

const HealthPanel: React.FC = () => (
  <section className={PANEL}>
    <h2 className={`${HEAD} mb-1.5`}>{tx('Health lost', 'Máu mất khi thua')}</h2>
    <Strip
      title={tx('By stage, plus 1 for each enemy left', 'Theo giai đoạn, cộng 1 cho mỗi tướng địch còn sống')}
      color="#FB7185"
      cells={STAGE_DAMAGE.map((s) => ({ label: tx('S{n}', 'GĐ{n}', { n: s.stage }), value: `${s.hp}` }))}
    />
  </section>
);

/* ---------------- ROUNDS + AUGMENTS ---------------- */

const ROUND_LOOK: Record<RoundKind, { label: () => string; cls: string }> = {
  encounter: { label: () => tx('Encounter', 'Kỳ ngộ'), cls: 'bg-[#34D399]/[0.14] text-[10px] tracking-tighter font-semibold text-[#6EE7B7]' },
  pvp: { label: () => tx('Fight', 'Đấu người chơi'), cls: 'text-[#848B98]' },
  augment: { label: () => tx('Augment', 'Lõi'), cls: 'bg-[#F5A623]/[0.16] font-semibold text-[#F5C451]' },
  carousel: { label: () => tx('Carousel', 'Đi chợ'), cls: 'bg-[#38BDF8]/[0.14] font-semibold text-[#7DD3FC]' },
  pve: { label: () => tx('PvE', 'Quái'), cls: 'bg-[#A855F7]/[0.18] font-semibold text-[#D8B4FE]' },
};

const ROUND_NUMBERS = [1, 2, 3, 4, 5, 6, 7];
const RoundsPanel: React.FC<{ bare?: boolean }> = ({ bare }) => (
  <section className={PANEL}>
    {!bare && <h2 className={HEAD}>{tx('Rounds', 'Lịch vòng đấu')}</h2>}
    {/* Auto columns: only named rounds need room, a plain fight is one dot (long names were cut in es and th) */}
    <table className="mt-2 w-full border-collapse text-center text-[10px] sm:text-[11px]">
      <thead>
        <tr className="text-[#9CA3AF]">
          <th scope="col" className="w-6 pb-1"><span className="sr-only">{tx('Stage', 'Giai đoạn')}</span></th>
          {ROUND_NUMBERS.map((n) => <th key={n} scope="col" className="pb-1 font-mono-num font-normal">-{n}</th>)}
        </tr>
      </thead>
      <tbody>
        {ROUNDS.map(({ stage, rounds }) => (
          <tr key={stage} className="border-t border-white/[0.06]">
            <th scope="row" className="h-[30px] text-left font-mono-num text-[14px] font-semibold text-[#F3F4F6]">{stage}</th>
            {ROUND_NUMBERS.map((n) => {
              const kind = rounds[n - 1];
              const look = kind && ROUND_LOOK[kind];
              // PvE rounds in a row (1-2 to 1-4) share one cell
              if (kind === 'pve' && rounds[n - 2] === 'pve') return null;
              const span = kind === 'pve' ? rounds.slice(n - 1).filter((k) => k === 'pve').length : 1;
              return (
                <td key={n} colSpan={span} className="p-px">
                  {look && (
                    <span className={`flex h-6 items-center justify-center whitespace-nowrap rounded-[5px] px-0.5 sm:px-1 ${look.cls}`}>
                      {kind === 'pvp' ? (
                        <span role="img" aria-label={look.label()} title={look.label()} className="size-1 rounded-full bg-[#5B6270]" />
                      ) : (
                        look.label()
                      )}
                    </span>
                  )}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
    <p className={NOTE}>{tx('A dot is a fight against another player.', 'Dấu chấm là vòng đấu người chơi khác.')}</p>
  </section>
);

const AugmentsPanel: React.FC<{ bare?: boolean }> = ({ bare }) => (
  <section className={PANEL}>
    {!bare && <h2 className={HEAD}>{tx('Augment tiers', 'Tỉ lệ bậc Lõi')}</h2>}
    <table className="mt-2 w-full table-fixed border-collapse text-right">
      <thead>
        <tr className="text-[12px] text-[#9CA3AF]">
          <th scope="col" className="pb-1 text-left font-normal">{tx('Round', 'Vòng')}</th>
          {AUGMENT_ROUNDS.map((r) => <th key={r} scope="col" className="pb-1 font-mono-num font-normal">{r}</th>)}
        </tr>
      </thead>
      <tbody>
        {AUGMENT_TIERS.map((tier) => (
          <tr key={tier} className="border-t border-white/[0.06]">
            <th scope="row" className="h-[30px] whitespace-nowrap text-left text-[13px] font-semibold" style={{ color: AUGMENT_TIER_COLOR[tier] }}>{augmentTierLabel(tier)}</th>
            {([0, 1, 2] as const).map((slot) => (
              <td key={slot} className="font-mono-num text-[13px] text-[#D1D5DB]">{Math.round(augmentTierChance(tier, slot))}%</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
    <p className={NOTE}>{tx('Counted by players, for games where the encounter leaves augment tiers alone.', 'Cộng đồng thống kê, tính cho ván mà Kỳ ngộ không đổi bậc Lõi.')}</p>
  </section>
);

/* ---------------- ITEM RECIPES ---------------- */

const RecipeIcon: React.FC<{ item: TftItem; component?: boolean }> = ({ item, component }) => {
  const { locName } = useLanguage();
  return (
    <ItemTooltipTrigger itemId={item.apiName} className="block">
      <EntityLink kind="item" id={item.apiName} aria-label={locName(item)} className="block">
        <img
          data-tooltip-hotspot
          src={item.icon}
          alt=""
          decoding="async"
          className={`mx-auto aspect-square w-full max-w-[44px] rounded-[5px] object-cover ${component ? 'ring-1 ring-white/25' : ''}`}
        />
      </EntityLink>
    </ItemTooltipTrigger>
  );
};

/** Phones: ten columns made each picture tiny, so pick a component and read what it builds */
const RecipePicker: React.FC<{ components: TftItem[]; recipe: (a: TftItem, b: TftItem) => TftItem | undefined }> = ({ components, recipe }) => {
  const { locName } = useLanguage();
  const [picked, setPicked] = useState(components[0]);
  return (
    <div className="md:hidden [[data-capture]_&]:hidden">
      <p className="mt-0.5 text-[12px] text-[#9CA3AF]">{tx('Tap a component to see what it builds.', 'Chạm vào mảnh bạn có để xem ghép được gì.')}</p>
      <div className="mt-2 grid grid-cols-5 gap-2">
        {components.map((c) => (
          <button key={c.apiName} type="button" aria-pressed={c === picked} aria-label={locName(c)} onClick={() => setPicked(c)} className="cursor-pointer">
            <img src={c.icon} alt="" className={`aspect-square w-full rounded-[8px] object-cover transition-opacity ${c === picked ? 'ring-2 ring-[#F5C451]' : 'opacity-60'}`} />
          </button>
        ))}
      </div>
      <h3 className="mt-3 text-[13px] font-semibold text-[#F3F4F6]">{locName(picked)}</h3>
      <ul>
        {components.map((other) => {
          const made = recipe(picked, other);
          return made ? (
            <li key={other.apiName}>
              <EntityLink kind="item" id={made.apiName} className="flex min-h-11 items-center gap-2.5 text-[13px] text-[#E5E7EB]">
                <span aria-hidden="true" className="text-[#848B98]">+</span>
                <img src={other.icon} alt={locName(other)} loading="lazy" className="h-7 w-7 rounded-[5px]" />
                <span aria-hidden="true" className="text-[#848B98]">=</span>
                <img src={made.icon} alt="" loading="lazy" className="h-9 w-9 rounded-[6px]" />
                <span className="min-w-0 flex-1 leading-snug">{locName(made)}</span>
              </EntityLink>
            </li>
          ) : null;
        })}
      </ul>
    </div>
  );
};

const RecipesPanel: React.FC<{ bare?: boolean }> = ({ bare }) => {
  const { components, recipe } = useMemo(() => {
    const map = new Map<string, TftItem>();
    for (const it of tftData.items) {
      if ((it.category === 'craftable' || it.category === 'emblem') && it.composition.length === 2) map.set([...it.composition].sort().join('+'), it);
    }
    return {
      components: COMPONENT_ORDER.map((id) => itemById.get(id)).filter((x): x is TftItem => !!x),
      recipe: (a: TftItem, b: TftItem) => map.get([a.apiName, b.apiName].sort().join('+')),
    };
  }, []);
  // The item under the pointer keeps its two components lit, so nobody traces a row and a column by eye
  const [at, setAt] = useState<readonly [row: number, col: number] | null>(null);
  const dim = (on: boolean) => `transition-opacity ${at && !on ? 'opacity-30' : ''}`;
  return (
    <section className={PANEL}>
      {!bare && <h2 className={HEAD}>{tx('Item recipes', 'Bảng ghép đồ')}</h2>}
      <RecipePicker components={components} recipe={recipe} />
      <table className="mt-2 hidden w-full table-fixed border-collapse md:table [[data-capture]_&]:table" onMouseLeave={() => setAt(null)}>
        <thead>
          <tr>
            <td />
            {components.map((c, col) => <th key={c.apiName} scope="col" className={`p-0.5 pb-2 ${dim(at?.[1] === col)}`}><RecipeIcon item={c} component /></th>)}
          </tr>
        </thead>
        <tbody>
          {components.map((row, r) => (
            <tr key={row.apiName}>
              <th scope="row" className={`p-0.5 pr-2 ${dim(at?.[0] === r)}`}><RecipeIcon item={row} component /></th>
              {components.map((other, col) => {
                const made = recipe(row, other);
                return <td key={other.apiName} className="p-0.5" onMouseEnter={() => setAt([r, col])}>{made && <RecipeIcon item={made} />}</td>;
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
};

/* ---------------- TAB ---------------- */

/** Pictures exist per patch, in Vietnamese and English (public/cheat-sheet, built by build-cheat-sheet-images.mjs). */
const pictureUrl = (locale: string, shape: 'wide' | 'tall') =>
  `/cheat-sheet/tft-set-${CHEAT_SHEET_SET}-patch-${CHEAT_SHEET_PATCH.replace('.', '-')}-${shape}-${locale === 'vi' ? 'vi' : 'en'}.jpg`;

const DownloadLink: React.FC<{ shape: 'wide' | 'tall'; label: string }> = ({ shape, label }) => {
  const { locale } = useLanguage();
  const href = pictureUrl(locale, shape);
  return (
    <a
      href={href}
      download={href.split('/').pop()}
      onClick={() => track('cheat_sheet_image', { shape })}
      className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-[8px] bg-[#1F222B] px-3 text-[12px] font-semibold text-[#E5E7EB] transition-colors hover:bg-[#262A34]"
    >
      <DownloadIcon className="h-3.5 w-3.5 shrink-0 text-[#9CA3AF]" />
      {label}
    </a>
  );
};

/** The basics on one screen, and as a picture to keep beside the game */
const OneSheet: React.FC = () => (
  <div className="space-y-2">
    <div className="flex flex-wrap gap-2 sm:justify-end">
      <DownloadLink shape="wide" label={tx('Wide image', 'Tải ảnh ngang')} />
      <DownloadLink shape="tall" label={tx('Phone image', 'Tải ảnh dọc')} />
    </div>
    <div data-cheat-sheet className="[[data-capture]_&]:bg-[#111318] [[data-capture]_&]:p-4">
      <div className="mb-3 hidden items-center justify-between gap-3 [[data-capture]_&]:flex">
        <span className="font-tft-display text-[20px] leading-tight text-[#F3F4F6]">
          {tx('TFT Set {set} cheat sheet', 'Cheat sheet ĐTCL Mùa {set}', { set: CHEAT_SHEET_SET })}
          <span className="ml-2 text-[13px] font-normal text-[#9CA3AF]">{tx('patch {patch}', 'bản {patch}', { patch: CHEAT_SHEET_PATCH })}</span>
        </span>
        <span className="inline-flex shrink-0 items-center gap-1.5 text-[15px] font-semibold text-[#F5C451]">
          <img src="/favicon.svg" alt="" className="h-6 w-6" />
          metatft.cc
        </span>
      </div>
      {/* Three columns from xl: the whole sheet fits one laptop screen */}
      <div className="grid items-start gap-2 md:grid-cols-2 xl:grid-cols-2 [[data-capture]_&]:min-[1200px]:grid-cols-[1fr_0.9fr_1.45fr]">
        <div className="grid min-w-0 gap-2">
          <OddsPanel />
          <RoundsPanel />
        </div>
        <div className="grid min-w-0 gap-2">
          <MoneyPanel />
          <HealthPanel />
          <AugmentsPanel />
        </div>
        <div className="min-w-0 md:col-span-2 [[data-capture]_&]:min-[1200px]:col-span-1"><RecipesPanel /></div>
      </div>
    </div>
  </div>
);

type Topic = 'odds' | 'gold' | 'rounds' | 'augments' | 'recipes' | 'encounters' | 'orbs' | 'pve' | 'carousels' | 'traits' | 'all';
interface TopicEntry {
  id: Topic;
  /** A picture from the game, or a glyph */
  icon: string | React.ReactNode;
  title: () => string;
  /** The question it answers, in one line */
  hint: () => string;
  /** Numbers players counted, not the game's own */
  counted?: boolean;
  body: (l: 'vi' | 'en') => React.ReactNode;
}
const pic = (name: string) => `/cheat-sheet/rewards/${name}.webp`;
/** Read while rendering: the set's data can arrive after this module */
const TraitIcon: React.FC = () => <img src={tftData.traits.find((t) => t.nameEn === 'Hyperpop')?.icon} alt="" className="size-5 object-contain" />;
const SwordIcon: React.FC = () => <img src={itemById.get('TFT_Item_BFSword')?.icon} alt="" className="size-6 rounded-[5px] object-cover" />;

const TOPICS: ReadonlyArray<{ group: () => string; entries: readonly TopicEntry[] }> = [
  {
    group: () => tx('The basics', 'Cơ bản'),
    entries: [
      { id: 'odds', icon: pic('champion-4'), title: () => tx('Shop odds and XP', 'Tỉ lệ ra tướng và XP'), hint: () => tx('Which level finds which champions, and the XP to get there.', 'Cấp nào dễ ra tướng mấy vàng, cần bao nhiêu XP để lên cấp.'), body: () => <div className="max-w-[640px]"><OddsPanel bare /></div> },
      { id: 'gold', icon: pic('gold'), title: () => tx('Gold and health', 'Vàng và máu'), hint: () => tx('The gold each round pays, and the health a loss costs.', 'Mỗi vòng nhận bao nhiêu vàng, thua mất bao nhiêu máu.'), body: () => <div className="grid max-w-[640px] gap-2"><MoneyPanel /><HealthPanel /></div> },
      { id: 'recipes', icon: <SwordIcon />, title: () => tx('Item recipes', 'Bảng ghép đồ'), hint: () => tx('Two components make which item.', 'Hai mảnh nào ghép ra món nào.'), body: () => <div className="max-w-[640px]"><RecipesPanel bare /></div> },
      { id: 'rounds', icon: <ContentIcon kind="builder" className="size-5" />, title: () => tx('Rounds', 'Lịch vòng đấu'), hint: () => tx('Which rounds bring augments, carousels and PvE.', 'Vòng nào chọn Lõi, đi chợ, đánh quái.'), body: () => <div className="max-w-[640px]"><RoundsPanel bare /></div> },
      { id: 'augments', icon: <ContentIcon kind="augment" className="size-5" />, title: () => tx('Augment tiers', 'Tỉ lệ bậc Lõi'), hint: () => tx('How likely silver, gold and prismatic are, each time.', 'Mỗi lần chọn Lõi dễ ra bậc nào.'), counted: true, body: () => <div className="space-y-4"><div className="max-w-[640px]"><AugmentsPanel bare /></div><AugmentRuns /></div> },
    ],
  },
  {
    group: () => tx('Encounters and loot', 'Kỳ ngộ và phần thưởng'),
    entries: [
      { id: 'encounters', icon: '/cheat-sheet/scuttle-crab.png', title: () => tx('Encounters', 'Kỳ ngộ'), hint: () => tx('What each encounter at the start of the game does, and its chance.', 'Kỳ ngộ đầu trận làm gì, tỉ lệ gặp bao nhiêu.'), counted: true, body: (l) => <Encounters l={l} /> },
      { id: 'orbs', icon: pic('orb-gold'), title: () => tx('Loot orbs', 'Quả cầu'), hint: () => tx('Pick an orb to see what can be inside.', 'Chọn một quả cầu để xem mở ra được gì.'), counted: true, body: (l) => <Orbs l={l} /> },
      { id: 'pve', icon: pic('component'), title: () => tx('PvE drops', 'Đánh quái'), hint: () => tx('How many components and orbs each PvE round drops.', 'Mỗi giai đoạn đánh quái rơi mấy mảnh, cầu gì.'), counted: true, body: () => <Pve /> },
      { id: 'carousels', icon: pic('emblem'), title: () => tx('Carousels', 'Đi chợ'), hint: () => tx('Which items each carousel can bring.', 'Mỗi vòng đi chợ có thể ra đồ gì.'), counted: true, body: (l) => <Carousels l={l} /> },
      { id: 'traits', icon: <TraitIcon />, title: () => tx('Trait rewards', 'Thưởng tộc/hệ'), hint: () => tx('What Hyperpop and 8-bit pay at each score.', 'Hyperpop và 8-Bit cho gì ở từng mốc điểm.'), counted: true, body: (l) => <TraitRewards l={l} /> },
    ],
  },
  {
    group: () => tx('To keep', 'Lưu về máy'),
    entries: [
      { id: 'all', icon: <GridIcon className="size-5" />, title: () => tx('All in one picture', 'Ảnh tổng hợp'), hint: () => tx('The basics on one screen, to download or keep beside the game.', 'Các bảng cơ bản trên một màn hình, tải về hoặc mở cạnh trận đấu.'), body: () => <OneSheet /> },
    ],
  },
];
const ENTRIES = TOPICS.flatMap((g) => g.entries);
const topicFromHash = (): Topic => ENTRIES.find((e) => `#${e.id}` === window.location.hash)?.id ?? 'odds';

const Contents: React.FC<{ topic: Topic; onPick: (t: Topic) => void }> = ({ topic, onPick }) => (
  <nav aria-label={tx('Contents', 'Mục lục')} className="space-y-3 rounded-[10px] bg-[#181B22] p-3 lg:sticky lg:top-20">
    <h2 className={`${HEAD} px-1`}>{tx('Contents', 'Mục lục')}</h2>
    {TOPICS.map((g, i) => (
      <div key={i}>
        <h3 className="px-1 text-[12px] font-semibold text-[#9CA3AF]">{g.group()}</h3>
        <ul className="mt-1 grid grid-cols-2 gap-1 sm:grid-cols-3 lg:grid-cols-1">
          {g.entries.map((e) => (
            <li key={e.id} className="min-w-0">
              {/* A link, so a topic can be opened in a new tab or sent to a friend */}
              <a
                href={`#${e.id}`}
                aria-current={e.id === topic ? 'true' : undefined}
                onClick={(ev) => {
                  if (ev.metaKey || ev.ctrlKey || ev.shiftKey) return;
                  ev.preventDefault();
                  onPick(e.id);
                }}
                className={`flex min-h-11 items-center gap-2.5 rounded-[8px] px-2 py-1 text-[13px] font-semibold leading-tight transition-colors lg:min-h-10 ${e.id === topic ? 'bg-[#2B303C] text-[#F3F4F6]' : 'text-[#B6BCC8] hover:bg-[#1F222B] hover:text-[#F3F4F6]'}`}
              >
                <span className="inline-flex size-6 shrink-0 items-center justify-center">
                  {typeof e.icon === 'string' ? <img src={e.icon} alt="" className="size-6 rounded-[5px] object-cover" /> : e.icon}
                </span>
                <span className="min-w-0">{e.title()}</span>
              </a>
            </li>
          ))}
        </ul>
      </div>
    ))}
  </nav>
);

export const CheatSheetTab: React.FC = () => {
  const { locale } = useLanguage();
  const [topic, setTopic] = useState<Topic>(topicFromHash);
  const contentRef = useRef<HTMLElement>(null);
  const topRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const sync = () => setTopic(topicFromHash());
    window.addEventListener('hashchange', sync);
    return () => window.removeEventListener('hashchange', sync);
  }, []);
  const pick = (next: Topic) => {
    setTopic(next);
    window.history.replaceState(window.history.state, '', `#${next}`);
    // Phones: the contents fill the screen, so bring the topic up; wide screens: back to its top if it was scrolled
    requestAnimationFrame(() => {
      const top = contentRef.current?.getBoundingClientRect().top ?? 0;
      if (top < 0 || window.innerWidth < 1024) contentRef.current?.scrollIntoView({ behavior: scrollBehavior(), block: 'start' });
    });
  };
  const entry = ENTRIES.find((e) => e.id === topic)!;
  return (
    <div ref={topRef} className="scroll-mt-20 gap-6 space-y-5 lg:grid lg:grid-cols-[220px_minmax(0,1fr)] lg:space-y-0">
      <div><Contents topic={topic} onPick={pick} /></div>
      <section ref={contentRef} aria-labelledby="cheat-sheet-topic" className="min-h-[60vh] min-w-0 scroll-mt-20">
        <h2 id="cheat-sheet-topic" className="text-[20px] font-semibold leading-tight text-[#F3F4F6]">{entry.title()}</h2>
        <p className="mb-3 mt-1 text-[13px] text-[#9CA3AF]">
          {entry.hint()}
          {entry.counted && <> {tx('Counted by the community, so small differences are normal.', 'Do cộng đồng thống kê, có thể lệch nhẹ so với trong game.')}</>}
        </p>
        {entry.body(locale === 'vi' ? 'vi' : 'en')}
        <button
          type="button"
          onClick={() => topRef.current?.scrollIntoView({ behavior: scrollBehavior(), block: 'start' })}
          className="mt-4 h-11 w-full cursor-pointer rounded-[8px] bg-[#1F222B] text-[13px] font-semibold text-[#E5E7EB] lg:hidden"
        >
          {tx('Back to contents', 'Về mục lục')}
        </button>
      </section>
    </div>
  );
};
