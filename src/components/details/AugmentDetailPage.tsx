import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { DisabledAugmentNote } from '../common/disabled-augment-note';
import { regionName } from '../Navbar';
import { useTrackLiveLoad } from './detail-live-loading';
import {
  augmentById,
  calculateSynergies,
  champById,
  getCostColor,
  itemById,
  resolveCanonicalItemId,
  tftData,
  traitByName,
} from '../../data/gameData';
import { META_COMPS } from '../../data/metaComps';
import { useLanguage, type Language } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { playstyleLabel } from '../comps/comp-badges';
import type {
  Augment,
  Champion,
  EntityStatRow,
  MetaComp,
  MetaSyncStatus,
  Trait,
} from '../../types/tft';
import { fetchEntityStats, fetchMetaComps } from '../../utils/apiClient';
import { fetchAugmentStages } from '../../lib/stats/insights-client';
import { augmentOwner } from './comp-guide-sections';
import type { AugmentStageInsight, AugmentStageStat } from '../../lib/stats/insights-types';
import { ChampPortrait } from '../common/ChampPortrait';
import { EntityLink } from '../common/EntityLink';
import { ItemIcon } from '../common/ItemIcon';
import { ArrowLeftIcon } from '../common/ui-icons';
import { HexCrestLogo } from '../common/TftIcons';
import {
  AugmentTooltipTrigger,
  TraitTooltipTrigger,
  useResilientImg,
} from '../common/TftTooltip';
import { MetallicTierBadge } from '../primitives/MetallicTierBadge';
import { PlaceDelta } from '../primitives/PlaceDelta';
import type { DetailPageCommonProps } from './detailTypes';
import { SECTION, ROW_HOVER, placeColor, deltaColor, SectionHead, Stat, PlaceBars, cleanDescLines } from './detail-ui';
import { Mascot } from '../common/mascot';

/* ---------- Surfaces and small shared pieces (DESIGN.md) ---------- */

const GHOST_BTN =
  'inline-flex items-center justify-center gap-1.5 h-8 px-3 rounded-[8px] bg-white/[0.05] hover:bg-white/[0.09] text-[12px] font-semibold text-[#E5E7EB] cursor-pointer transition-colors whitespace-nowrap shrink-0';
const GHOST_BTN_SM =
  'inline-flex items-center justify-center gap-1.5 h-7 px-2.5 rounded-[8px] bg-white/[0.05] hover:bg-white/[0.09] text-[11px] font-semibold text-[#E5E7EB] cursor-pointer transition-colors whitespace-nowrap shrink-0';

/** Trait-style crest colors: silver, gold, prismatic. Used for the tier label only. */
function getTierLevelColor(tierLevel: 1 | 2 | 3): string {
  if (tierLevel === 3) return '#F5D0FE';
  if (tierLevel === 2) return '#F5D388';
  return '#CBD5E1';
}

const STAGE_LIST: readonly ('2-1' | '3-2' | '4-2')[] = ['2-1', '3-2', '4-2'];

type CanonicalAugCategory = 'economy' | 'items' | 'combat' | 'traits';

function resolveAugCategoryKey(aug: Augment): CanonicalAugCategory {
  const raw = (aug.categoryEn || aug.category || '').toLowerCase();
  if (raw.includes('econ') || raw.includes('kinh tế')) return 'economy';
  if (raw.includes('item') || raw.includes('trang bị')) return 'items';
  if (raw.includes('trait') || raw.includes('tộc')) return 'traits';
  return 'combat';
}

function localizeAugCategoryLabel(cat: CanonicalAugCategory, lang: Language): string {
  if (lang === 'en') {
    if (cat === 'economy') return 'Economy';
    if (cat === 'items') return 'Items';
    if (cat === 'traits') return 'Traits';
    return 'Combat';
  }
  if (cat === 'economy') return 'Kinh tế';
  if (cat === 'items') return 'Trang bị';
  if (cat === 'traits') return 'Tộc / Hệ';
  return 'Giao tranh';
}

/** Observed placement shares (%); null when no sampled histogram exists. */
function normalizeHist(hist: number[] | undefined): number[] | null {
  if (Array.isArray(hist) && hist.length === 8) {
    const clean = hist.map((x) => (Number.isFinite(x) && x >= 0 ? x : 0));
    const total = clean.reduce((a, b) => a + b, 0);
    if (total > 0) {
      return clean.map((v) =>
        total <= 1.05 ? Number((v * 100).toFixed(1)) : Number(((v / total) * 100).toFixed(1))
      );
    }
  }
  return null;
}

const ResilientAugIcon: React.FC<{ src?: string; alt: string; className?: string }> = ({
  src,
  alt,
  className = 'w-full h-full object-cover',
}) => {
  const { resolvedSrc, err, retrying, retryCount, handleError } = useResilientImg(src);
  if (!resolvedSrc || err || retrying) {
    return (
      <span className="w-full h-full inline-flex items-center justify-center bg-[#14161C]">
        <HexCrestLogo className="w-6 h-6" />
      </span>
    );
  }
  return (
    <img
      key={retryCount}
      src={resolvedSrc}
      alt={alt}
      decoding="async"
      onError={handleError}
      className={className}
    />
  );
};

function detectLinkedTrait(aug: Augment): Trait | undefined {
  const textVi = `${aug.name} ${aug.desc}`.toLowerCase();
  const textEn = `${aug.nameEn || ''} ${aug.descEn || ''}`.toLowerCase();
  // Sort longer names first to avoid substring collisions (e.g. Thuật Sư vs Thuật Sĩ)
  const sortedTraits = [...tftData.traits].sort(
    (a, b) => b.name.length - a.name.length
  );
  for (const tr of sortedTraits) {
    const vnHit = tr.name.length >= 4 && textVi.includes(tr.name.toLowerCase());
    const enHit =
      Boolean(tr.nameEn) &&
      (tr.nameEn as string).length >= 4 &&
      textEn.includes((tr.nameEn as string).toLowerCase());
    if (vnHit || enHit) {
      return tr;
    }
  }
  return undefined;
}

const OFFERED_COLS: Record<number, string> = { 1: 'md:grid-cols-1', 2: 'md:grid-cols-2', 3: 'md:grid-cols-3' };

interface StageEvaluation {
  stage: '2-1' | '3-2' | '4-2';
  offered: boolean;
  /** Sampled placement when this augment was taken at this stage (absent = heuristic fit only) */
  live?: AugmentStageStat;
  verdictLabel: string;
  verdictTone: 'good' | 'ok' | 'bad' | 'muted';
  note: string;
}

export const AugmentDetailPage: React.FC<DetailPageCommonProps> = ({
  id,
  region,
  rankFilter,
  onNavigateDetail,
  onBack,
  onOpenInBuilder,
}) => {
  const { lang, t, locName, locDesc, locRole } = useLanguage();

  const aug = useMemo<Augment | undefined>(() => {
    return (
      augmentById.get(id) ??
      tftData.augments.find(
        (a) =>
          a.apiName.toLowerCase() === id.toLowerCase() ||
          a.name.toLowerCase() === id.toLowerCase() ||
          (a.nameEn && a.nameEn.toLowerCase() === id.toLowerCase())
      )
    );
  }, [id]);

  const [augRows, setAugRows] = useState<EntityStatRow[]>([]);
  const [comps, setComps] = useState<MetaComp[]>(META_COMPS);
  const [syncInfo, setSyncInfo] = useState<MetaSyncStatus | null>(null);

  // Live numbers replace the bundled baseline; the page's thin top bar runs until they land
  const trackLive = useTrackLiveLoad();
  useEffect(() => {
    let cancelled = false;
    trackLive(Promise.all([
      fetchEntityStats({ type: 'augments', region, tier: rankFilter, lang }),
      fetchMetaComps({ region, tier: rankFilter, lang }),
    ])).then(([augRes, compRes]) => {
      if (cancelled) return;
      setAugRows(augRes.rows);
      if (compRes.comps.length > 0) setComps(compRes.comps);
      setSyncInfo(augRes.sync);
    });
    return () => {
      cancelled = true;
    };
  }, [region, rankFilter, lang, trackLive]);

  // Real placement by pick stage, when ranked games report augments (null = keep the heuristic fit)
  const [stageStats, setStageStats] = useState<AugmentStageInsight | null>(null);
  const augApiName = aug?.apiName;
  useEffect(() => {
    let cancelled = false;
    setStageStats(null);
    if (!augApiName) return;
    trackLive(fetchAugmentStages(augApiName, region, rankFilter)).then((d) => !cancelled && setStageStats(d));
    return () => {
      cancelled = true;
    };
  }, [augApiName, region, rankFilter, trackLive]);

  const augStatsMap = useMemo(() => {
    const map = new Map<string, EntityStatRow>();
    for (const r of augRows) {
      map.set(r.id, r);
    }
    return map;
  }, [augRows]);

  const liveRow = useMemo(
    () => (aug ? augStatsMap.get(aug.apiName) : undefined),
    [aug, augStatsMap]
  );

  const catKey = useMemo(
    () => (aug ? resolveAugCategoryKey(aug) : 'combat'),
    [aug]
  );

  // Set 19 trait and hero augments name their owner in the id (DA_KDA19_…, DA_Elise19_…); older ids fall
  // back to finding a trait name in the text
  const owner = useMemo(() => (aug ? augmentOwner(aug.apiName) : null), [aug]);
  const linkedTrait = useMemo(() => {
    if (!aug) return undefined;
    if (owner?.kind === 'trait') return tftData.traits.find((tr) => tr.apiName === owner.id);
    return owner ? undefined : detectLinkedTrait(aug);
  }, [aug, owner]);
  const linkedUnit = owner?.kind === 'unit' ? champById.get(owner.id) : undefined;

  // Stages it is offered at ([] = every stage); advice that names another stage does not apply
  const offeredStages = useMemo(() => (aug?.stages?.length ? new Set<string>(aug.stages) : null), [aug]);
  const appliesToOffered = useCallback(
    (text: string) => !offeredStages || (text.match(/\b[2-6]-[1-7]\b/g) ?? []).every((st) => offeredStages.has(st)),
    [offeredStages]
  );

  // Observed stats only. Riot's match API does not report augments, so usually there are none and the
  // page shows the description without numbers. The bundled baseline values are never displayed.
  const kpi = useMemo(() => {
    if (!liveRow) return null;
    return {
      tier: liveRow.tier,
      avgPlace: liveRow.avgPlace,
      placeDelta: liveRow.placeDelta,
      top4Rate: liveRow.top4Rate,
      winRate: liveRow.winRate,
      pickRate: liveRow.pickRate,
      placeHist: normalizeHist(liveRow.placeHist),
    };
  }, [liveRow]);

  // Alternative Augments in Same Tier & Category
  const alternativeAugments = useMemo(() => {
    if (!aug) return [];
    // Variants of this same augment (Blind Box / Blind Box+ / ++) are not alternatives to it
    const baseName = (n: string | undefined) => (n || '').replace(/\+*$/, '').trim().toLowerCase();
    const selfBase = baseName(aug.nameEn || aug.name);
    const samePool = tftData.augments
      .filter(
        (cand) =>
          cand.apiName !== aug.apiName &&
          baseName(cand.nameEn || cand.name) !== selfBase &&
          cand.tierLevel === aug.tierLevel &&
          resolveAugCategoryKey(cand) === catKey
      )
      .map((cand) => ({ aug: cand, row: augStatsMap.get(cand.apiName) }))
      // Observed ones first, best average place on top; the rest keep the catalogue order
      .sort((a, b) => {
        const av = a.row?.avgPlace ?? Infinity;
        const bv = b.row?.avgPlace ?? Infinity;
        return av === bv ? 0 : av - bv;
      });

    return samePool.slice(0, 12);
  }, [aug, catKey, augStatsMap]);

  // Stage advice by augment category (editorial text, no numbers). A verdict is only given when sampled
  // stage placements exist.
  const stageEvaluations = useMemo<StageEvaluation[]>(() => {
    if (!aug) return [];
    const hasStageRestrictions = Boolean(aug.stages && aug.stages.length > 0);

    // [scoreShift, placeShift, note] per category and stage
    const table: Record<
      CanonicalAugCategory,
      Record<'2-1' | '3-2' | '4-2', [number, number, string]>
    > = {
      economy: {
        '2-1': [8, -0.16, tx('Best time for an economy augment: interest builds longer and you reach level 8 or 9 sooner.', 'Lấy sớm để lãi tích lũy lâu hơn, lên cấp 8 hoặc 9 nhanh hơn.')],
        '3-2': [-2, 0.04, tx('Take it only if your HP is above 70 or you need gold for a 4-2 spike.', 'Chỉ lấy khi máu trên 70 hoặc cần vàng để lên cấp ở 4-2.')],
        '4-2': [-16, 0.24, tx('Risky this late. Worth it only if the gold takes you straight to level 9.', 'Khá rủi ro vào lúc này. Chỉ đáng khi số vàng đưa bạn thẳng lên cấp 9.')],
      },
      traits: {
        '2-1': [7, -0.14, tx('Commits you to one trait early. Scout the lobby first.', 'Chốt hướng sớm. Xem các nhà khác có tranh bài không trước khi theo.')],
        '3-2': [6, -0.12, tx('Safest pick once your units and items already match the trait.', 'Điểm chốt an toàn khi tướng và trang bị đã khớp với tộc/hệ.')],
        '4-2': [4, -0.09, tx('Gets you to a high breakpoint (7 or 9+) without a Spatula.', 'Giúp chạm mốc cao (7 hoặc 9+) mà không cần Xẻng.')],
      },
      items: {
        '2-1': [6, -0.11, tx('Finished items early help you build a win streak in stage 2.', 'Có đồ hoàn chỉnh sớm giúp đánh chuỗi thắng ở vòng 2.')],
        '3-2': [7, -0.13, tx('Turns awkward components into finished items before stage 4.', 'Biến mảnh đồ lẻ thành đồ hoàn chỉnh trước vòng 4.')],
        '4-2': [4, -0.07, tx('Gives your second carry full items to break late frontlines.', 'Hoàn thiện đồ cho chủ lực phụ để phá tuyến đầu cuối trận.')],
      },
      combat: {
        '2-1': [2, -0.04, tx('Flexible opener that keeps your HP and your comp options open.', 'Lựa chọn linh hoạt, giữ máu và chưa phải chốt đội hình.')],
        '3-2': [6, -0.11, tx('Steadies your midgame board and punishes lobbies that are saving gold.', 'Giữ sức mạnh bàn cờ giữa trận, có lợi khi cả sảnh đang tích vàng.')],
        '4-2': [9, -0.17, tx('Pays off most when your whole 8 to 9 unit board benefits.', 'Hiệu quả nhất khi cả 8 đến 9 tướng đều được hưởng chỉ số.')],
      },
    };

    return STAGE_LIST.map((stage) => {
      const offered = !hasStageRestrictions || Boolean(aug.stages?.includes(stage));

      if (!offered) {
        return {
          stage,
          offered: false,
          verdictLabel: tx('Not offered', 'Không xuất hiện'),
          verdictTone: 'muted',
          note: tx(
            'Not offered at stage {stage}. It appears at {stages}.',
            'Không xuất hiện ở vòng {stage}. Chỉ ra ở {stages}.',
            { stage, stages: `${aug.stages?.join(' / ')}` }
          ),
        };
      }

      const note = table[catKey][stage][2];
      const live = stageStats?.stages.find((st) => st.stage === stage);

      let verdictLabel = '';
      let verdictTone: StageEvaluation['verdictTone'] = 'muted';
      if (live) {
        if (live.avgPlace <= 4.3) {
          verdictLabel = tx('Take it', 'Chọn ngay');
          verdictTone = 'good';
        } else if (live.avgPlace <= 4.7) {
          verdictLabel = tx('Viable', 'Dùng được');
          verdictTone = 'ok';
        } else {
          verdictLabel = tx('Consider reroll', 'Cân nhắc đổi');
          verdictTone = 'bad';
        }
      }

      return {
        stage,
        offered: true,
        live,
        verdictLabel,
        verdictTone,
        note,
      };
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps -- tx() reads the active language at call time, so `lang` must re-run this memo
  }, [aug, catKey, lang, stageStats]);

  // When to take it and when to reroll. Plain advice by augment category.
  const executionChecklist = useMemo(() => {
    const tr = linkedTrait ? locName(linkedTrait) : tx('the trait', 'tộc/hệ này');

    if (catKey === 'economy') {
      return {
        pickPoints: [
          tx('You play Fast 8 or Fast 9 and need 4 to 5 cost carries at 2 stars.', 'Bạn chơi Fast 8 hoặc Fast 9, cần chủ lực 4 đến 5 vàng 2 sao.'),
          tx('It shows on 2-1 and your board holds HP, or you plan to lose-streak for 50 gold.', 'Xuất hiện ở 2-1 khi bàn cờ đủ giữ máu, hoặc bạn chủ động thua chuỗi để tích 50 vàng.'),
          tx('You plan to take combat augments at 3-2 and 4-2.', 'Bạn định lấy lõi giao tranh ở 3-2 và 4-2.'),
        ],
        rerollPoints: [
          tx('You already have an economy augment. A second non-combat augment leaves you weak in stage 4.', 'Bạn đã có lõi kinh tế. Thêm một lõi không giao tranh sẽ yếu ở vòng 4.'),
          tx('Your HP is below 55 at 3-2 or 4-2 and you need board strength now.', 'Máu dưới 55 ở 3-2 hoặc 4-2, cần sức mạnh bàn cờ ngay.'),
        ],
      };
    }
    if (catKey === 'traits') {
      return {
        pickPoints: [
          tx('At most 1 other player is contesting {trait} after scouting.', 'Xem sảnh thấy tối đa 1 người tranh {trait}.', { trait: tr }),
          tx("Your early components fit the main carry's items for {trait}.", 'Mảnh đồ đầu trận khớp với đồ của chủ lực {trait}.', { trait: tr }),
          tx('It pushes you to a high breakpoint (7 or 9+) without extra bench slots.', 'Đẩy bạn chạm mốc cao (7 hoặc 9+) mà không tốn thêm ô ghế.'),
        ],
        rerollPoints: [
          tx('2 or more players already hold {trait} units or emblems.', 'Từ 2 người trở lên đã chốt {trait} hoặc cầm ấn.', { trait: tr }),
          tx('It shows at 3-2 or 4-2 and switching would waste over 30 gold of bench units.', 'Xuất hiện muộn ở 3-2 hoặc 4-2 khi đổi hướng sẽ bỏ phí hơn 30 vàng tướng ghế.'),
        ],
      };
    }
    if (catKey === 'items') {
      return {
        pickPoints: [
          tx('A low-item portal, or duplicate components you need to turn into finished items.', 'Sảnh ít đồ, hoặc kẹt nhiều mảnh trùng cần ghép thành đồ hoàn chỉnh.'),
          tx('You play a dual-carry comp (for example Ashe and Ahri) that scales with 6+ finished items.', 'Bạn chơi đội hình hai chủ lực (như Ashe và Ahri) cần từ 6 đồ hoàn chỉnh.'),
          tx('It lets you push a win streak in stages 2 to 3 and save 20+ HP.', 'Giúp đánh chuỗi thắng ở vòng 2 đến 3, tiết kiệm hơn 20 máu.'),
        ],
        rerollPoints: [
          tx('A loot-heavy portal where your carries already have full item slots.', 'Cổng cho quá nhiều đồ, các chủ lực đã đủ 3 ô.'),
          tx('A one-carry comp that needs combat stats more than extra items.', 'Đội hình một chủ lực cần lõi giao tranh hơn là thêm đồ.'),
        ],
      };
    }
    return {
      pickPoints: [
        tx('It shows at 3-2 or 4-2 with a healthy economy and you want late-game strength.', 'Xuất hiện ở 3-2 hoặc 4-2 khi kinh tế ổn, cần thêm sức mạnh cuối trận.'),
        tx('It pairs with an economy or items augment you took earlier.', 'Hợp khi bạn đã lấy lõi kinh tế hoặc trang bị trước đó.'),
        tx('It keeps 2-1 open so you can commit once your 4-cost units arrive.', 'Giữ 2-1 linh hoạt, chốt đội hình khi tướng 4 vàng ra.'),
      ],
      rerollPoints: [
        tx('At 2-1 with weak units and no interest, an economy augment pays off more.', 'Ở 2-1 với bàn yếu và chưa có lãi, lõi kinh tế có lợi hơn.'),
        tx('Its position or range requirement conflicts with your frontline and backline.', 'Điều kiện về ô đứng hoặc tầm đánh xung đột với đội hình của bạn.'),
      ],
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- tx() reads the active language at call time, so `lang` must re-run this memo
  }, [catKey, linkedTrait, locName, lang]);

  // Comps tied to this augment: the guide picks it, it belongs to one of the comp's active traits, or to
  // one of its units. No padding with unrelated top comps.
  const bestCompsForAugment = useMemo(() => {
    if (!aug) return [];
    const results: Array<{ comp: MetaComp; reason: 'pick' | 'trait' | 'unit' }> = [];
    const seen = new Set<string>();
    const byPlace = [...comps].sort((a, b) => a.avgPlace - b.avgPlace);
    const add = (mc: MetaComp, reason: 'pick' | 'trait' | 'unit') => {
      if (seen.has(mc.id)) return;
      seen.add(mc.id);
      results.push({ comp: mc, reason });
    };
    for (const mc of byPlace) if (mc.bestAugments.includes(aug.apiName)) add(mc, 'pick');
    if (linkedTrait) {
      for (const mc of byPlace) {
        // past the trait's first breakpoint: a bronze splash of the trait is not a comp that plays it
        if (calculateSynergies(mc.units).some((s) => s.trait.apiName === linkedTrait.apiName && s.style > 1)) add(mc, 'trait');
      }
    }
    if (linkedUnit) {
      for (const mc of byPlace) if (mc.units.some((u) => u.champId === linkedUnit.apiName)) add(mc, 'unit');
    }
    return results.slice(0, 6);
  }, [aug, comps, linkedTrait, linkedUnit]);

  const pickPoints = executionChecklist.pickPoints.filter(appliesToOffered);
  const rerollPoints = executionChecklist.rerollPoints.filter(appliesToOffered);

  // Best Synergy Champions for This Augment: sampled pairings, plus carries of comps that list
  // this augment as a guide pick (no numbers for those)
  const synergyChampions = useMemo(() => {
    if (!aug) return [];
    const map = new Map<
      string,
      {
        champ: Champion;
        games: number | null;
        avgPlace: number | null;
        delta: number | null;
        live: boolean;
      }
    >();

    if (liveRow?.topPairings) {
      for (const p of liveRow.topPairings) {
        const ch = champById.get(p.id);
        if (ch && !ch.isSummon) {
          map.set(ch.apiName, {
            champ: ch,
            games: p.games,
            avgPlace: p.avgPlace,
            delta: p.delta,
            live: true,
          });
        }
      }
    }

    for (const { comp, reason } of bestCompsForAugment) {
      if (reason !== 'pick') continue;
      const carries = [...comp.units].sort((a, b) => {
        const ca = champById.get(a.champId)?.cost ?? 1;
        const cb = champById.get(b.champId)?.cost ?? 1;
        return b.items.length * 3 + cb - (a.items.length * 3 + ca);
      });
      for (const u of carries.slice(0, 2)) {
        const ch = champById.get(u.champId);
        if (!ch || ch.isSummon || map.has(ch.apiName)) continue;
        map.set(ch.apiName, { champ: ch, games: null, avgPlace: null, delta: null, live: false });
      }
    }

    const num = (v: number | null) => (v === null ? Infinity : v);
    return Array.from(map.values())
      .sort((a, b) => num(a.delta) - num(b.delta) || num(a.avgPlace) - num(b.avgPlace))
      .slice(0, 8);
  }, [aug, liveRow, bestCompsForAugment]);

  const en = lang === 'en';

  if (!aug) {
    return (
      <div className="space-y-4">
        <button type="button" onClick={onBack} className={GHOST_BTN}>
          <ArrowLeftIcon className="w-3.5 h-3.5" />
          <span>{tx('Back', 'Quay lại')}</span>
        </button>
        <div className="py-6 text-center text-[13px] font-semibold text-[#F3F4F6]">
          <Mascot size={64} mood="surprised" className="mx-auto mb-3" />
          {tx('Augment not found in Set {set}', 'Không tìm thấy lõi công nghệ trong Mùa {set}', { set: tftData.setNumber })}
        </div>
      </div>
    );
  }

  const augName = locName(aug);
  const augDescLines = cleanDescLines(locDesc(aug));
  const tierLevelLabel = t(`aug.level.${aug.tierLevel}`);
  const catLabel = localizeAugCategoryLabel(catKey, lang);
  const syncLabel = syncInfo
    ? regionName(t(`region.${region}`))
    : '';
  const top4Share = kpi?.placeHist ? kpi.placeHist.slice(0, 4).reduce((a, b) => a + b, 0) : null;
  const hasLiveSynergy = synergyChampions.some((r) => r.live);
  const synergyEstimated = hasLiveSynergy && synergyChampions.some((r) => !r.live);

  const hasLiveStages = stageEvaluations.some((ev) => ev.live);
  // The header already lists the stages it is offered at: no card for the ones it never appears in
  const offeredEvaluations = stageEvaluations.filter((ev) => ev.offered);

  const toneColor: Record<StageEvaluation['verdictTone'], string> = {
    good: '#10B981',
    ok: '#D1D5DB',
    bad: '#F43F5E',
    muted: '#848B98',
  };

  return (
    <div className="space-y-6">
      {/* 1. Breadcrumb and sibling strip */}
      <div>
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <div className="flex items-center gap-2 min-w-0 text-[12px]">
            <button type="button" onClick={onBack} className={GHOST_BTN}>
              <ArrowLeftIcon className="w-3.5 h-3.5" />
              <span>{tx('Back', 'Quay lại')}</span>
            </button>
            <span className="text-[#848B98] select-none">/</span>
            <span className="text-[#9CA3AF] whitespace-nowrap shrink-0">
              {t('stats.entity.augments')}
            </span>
            <span className="text-[#848B98] select-none">/</span>
            <span className="font-semibold text-[#F3F4F6] truncate">{augName}</span>
          </div>

          <span className="text-[11px] text-[#8B919C] whitespace-nowrap shrink-0">
            {tierLevelLabel} · {catLabel}
          </span>
        </div>

        <div className="mt-3 flex items-center gap-1.5 scroll-row pr-8">
          {[aug, ...alternativeAugments.slice(0, 10).map((x) => x.aug)].map((sib) => {
            const isCurrent = sib.apiName === aug.apiName;
            const sibName = locName(sib);
            return (
              <AugmentTooltipTrigger key={sib.apiName} augmentId={sib.apiName}>
                <EntityLink
                  kind="augment"
                  id={sib.apiName}
                  className={`inline-flex items-center gap-1.5 h-8 pl-1.5 pr-2.5 rounded-[6px] text-[11px] font-medium cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                    isCurrent
                      ? 'bg-[#2B303C] text-white'
                      : 'text-[#9CA3AF] hover:bg-white/[0.06] hover:text-white'
                  }`}
                >
                  <span data-tooltip-hotspot className="w-5 h-5 rounded-[4px] overflow-hidden shrink-0">
                    <ResilientAugIcon src={sib.icon} alt={sibName} />
                  </span>
                  <span className="max-w-[136px] truncate">{sibName}</span>
                </EntityLink>
              </AugmentTooltipTrigger>
            );
          })}
        </div>
      </div>

      {/* 2. Hero: identity, description, stats and placement distribution */}
      <div className={SECTION}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0 flex-1">
            <div className="w-14 h-14 rounded-[10px] overflow-hidden bg-[#111318] shrink-0">
              <ResilientAugIcon src={aug.icon} alt={augName} />
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2.5">
                {kpi && <MetallicTierBadge tier={kpi.tier} size="lg" />}
                <h1 className="font-tft-display text-xl sm:text-2xl text-[#F3F4F6] leading-tight">
                  {augName}
                </h1>
              </div>
              <p className="mt-1 text-[11px] text-[#8B919C]">
                <span className="font-medium" style={{ color: getTierLevelColor(aug.tierLevel) }}>
                  {tierLevelLabel}
                </span>
                {` · ${catLabel}`}
                {syncLabel ? ` · ${syncLabel}` : ''}
              </p>

              <DisabledAugmentNote apiName={aug.apiName} withLink className="mt-2 max-w-[560px]" />

              {/* Offered stages as one plain line; stages it never appears in are simply left out */}
              <p className="mt-2 text-[12px] text-[#8B919C]">
                {t('tooltip.stages')}{' '}
                <span className="font-mono-num text-[#E5E7EB]">
                  {STAGE_LIST.filter(
                    (st) => !aug.stages || aug.stages.length === 0 || aug.stages.includes(st)
                  ).join(' · ')}
                </span>
              </p>
            </div>
          </div>

          {linkedTrait && (
            <TraitTooltipTrigger traitNameOrId={linkedTrait.apiName}>
              <EntityLink kind="trait" id={linkedTrait.apiName} className={GHOST_BTN}>
                {linkedTrait.icon && (
                  <img
                    data-tooltip-hotspot
                    src={linkedTrait.icon}
                    alt=""
                    className="w-4 h-4 object-contain brightness-125"
                  />
                )}
                <span>
                  {tx('{trait} trait', 'Tộc/hệ {trait}', { trait: locName(linkedTrait) })}
                </span>
              </EntityLink>
            </TraitTooltipTrigger>
          )}
        </div>

        {augDescLines.length > 0 && (
          <div className="mt-3 space-y-1.5 text-[13px] leading-relaxed text-[#D1D5DB]">
            {augDescLines.map((line, idx) => (
              <p key={idx}>{line}</p>
            ))}
          </div>
        )}

        {kpi && <div className="h-6" aria-hidden="true" />}

        {kpi ? (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-x-10 gap-y-5">
            <div>
              <SectionHead lang={lang} title={tx('Augment stats', 'Chỉ số lõi')} />
              <div className="mt-3 grid grid-cols-3 gap-x-4 gap-y-3.5">
                <Stat
                  label={t('comps.metric.avgPlace')}
                  value={kpi.avgPlace.toFixed(2)}
                  color={placeColor(kpi.avgPlace)}
                />
                <Stat
                  label={t('stats.col.placeDelta')}
                  value={<PlaceDelta delta={kpi.placeDelta} />}
                  color={deltaColor(kpi.placeDelta)}
                />
                <Stat label={t('comps.metric.top4')} value={`${kpi.top4Rate.toFixed(1)}%`} />
                <Stat label={t('comps.metric.win')} value={`${kpi.winRate.toFixed(1)}%`} />
                <Stat label={t('comps.metric.pick')} value={`${kpi.pickRate.toFixed(1)}%`} />
              </div>
            </div>

            {kpi.placeHist && (
              <div>
                <SectionHead
                  lang={lang}
                  title={tx('Placement distribution', 'Phân bố hạng')}
                  right={
                    top4Share !== null ? (
                      <span className="text-[11px] text-[#8B919C]">
                        Top 4 <span className="font-mono-num text-[#E5E7EB]">{top4Share.toFixed(1)}%</span>
                      </span>
                    ) : undefined
                  }
                />
                <div className="mt-3">
                  <PlaceBars hist={kpi.placeHist} />
                </div>
              </div>
            )}
          </div>
        ) : null}
      </div>

      {/* 3. Stage fit and when to pick or reroll */}
      <div className={SECTION}>
        <SectionHead
          lang={lang}
          title={tx('When to take it', 'Nên lấy ở vòng nào')}
          sub={
            hasLiveStages
              ? tx(
                  'Average place of ranked games that took it at each stage',
                  'Hạng trung bình của các ván xếp hạng khi chọn lõi này ở từng vòng'
                )
              : tx(
                  'Advice by stage, based on the augment category',
                  'Gợi ý theo từng vòng, dựa trên nhóm của lõi'
                )
          }
        />

        <div className={`mt-4 grid grid-cols-1 gap-y-4 md:gap-y-0 ${OFFERED_COLS[offeredEvaluations.length] ?? 'md:grid-cols-3'}`}>
          {offeredEvaluations.map((ev) => (
            <div
              key={ev.stage}
              className="md:px-5 md:first:pl-0 md:last:pr-0 max-w-[420px]"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12px] font-semibold text-[#F3F4F6]">
                  {tx('Stage', 'Vòng')} <span className="font-mono-num">{ev.stage}</span>
                </span>
                {ev.verdictLabel && (
                  <span
                    className="text-[11px] font-medium whitespace-nowrap"
                    style={{ color: toneColor[ev.verdictTone] }}
                  >
                    {ev.verdictLabel}
                  </span>
                )}
              </div>

              {ev.offered && ev.live && (
                <div className="mt-2.5 flex items-end gap-5">
                  <Stat label={t('comps.metric.avgPlace')} value={ev.live.avgPlace.toFixed(2)} color={placeColor(ev.live.avgPlace)} />
                  <Stat label="Top 4" value={ev.live.top4Rate.toFixed(0)} unit="%" />
                  <Stat label={tx('Pick', 'TL chọn')} value={ev.live.pickRate.toFixed(0)} unit="%" />
                </div>
              )}

              <p className="mt-2.5 text-[12px] leading-relaxed text-[#D1D5DB]">{ev.note}</p>
            </div>
          ))}
        </div>

        <div className="mt-5 pt-5 grid grid-cols-1 lg:grid-cols-2 gap-y-5 lg:gap-y-0">
          {(
            [
              [tx('Take it when', 'Nên chốt khi'), pickPoints],
              [tx('Reroll when', 'Nên đổi lõi khi'), rerollPoints],
            ] as const
          ).filter(([, points]) => points.length > 0).map(([title, points], col) => (
            <div key={title} className={col === 1 ? 'lg:pl-6' : 'lg:pr-6'}>
              <h3 className="text-[12px] font-semibold text-[#F3F4F6]">{title}</h3>
              <ul className="mt-2 space-y-1.5 text-[12px] leading-relaxed text-[#D1D5DB]">
                {points.map((pt, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="font-mono-num text-[#8B919C] shrink-0">{idx + 1}.</span>
                    <span>{pt}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>

      {/* 4. Comps tied to the augment (guide pick, trait, unit); a generic augment says so instead */}
      <div className={SECTION}>
        <SectionHead
          lang={lang}
          title={tx('Comps that use this augment', 'Đội hình hợp với lõi này')}
          sub={
            bestCompsForAugment.length > 0
              ? tx('Open the guide or load the board in the builder', 'Mở hướng dẫn hoặc đưa đội hình vào Xếp bài')
              : tx(
                  'A general augment: not tied to a trait or a unit, and no comp guide lists it.',
                  'Lõi dùng chung: không gắn với tộc/hệ hay tướng nào, chưa đội hình nào chọn theo hướng dẫn.'
                )
          }
        />

        <div className="mt-2 grid grid-cols-1 xl:grid-cols-2 gap-x-8">
          {bestCompsForAugment.map(({ comp, reason }) => {
            const compTitle = locName(comp);
            const compSub = en ? comp.subtitleEn || comp.subtitle : comp.subtitle;
            return (
              <div key={comp.id} className="py-3 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <EntityLink
                    kind="comp"
                    id={comp.id}
                    className="flex items-start gap-2 min-w-0 cursor-pointer group"
                  >
                    <MetallicTierBadge tier={comp.tier} size="sm" />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[12px] font-semibold text-[#F3F4F6] group-hover:underline">
                          {compTitle}
                        </span>
                        <span className="text-[11px] text-[#8B919C] whitespace-nowrap">
                          {reason === 'pick'
                            ? tx('Guide pick', 'Theo hướng dẫn')
                            : reason === 'trait' && linkedTrait
                              ? tx('Plays {name}', 'Có tộc {name}', { name: locName(linkedTrait) })
                              : linkedUnit
                                ? tx('Has {name}', 'Có {name}', { name: locName(linkedUnit) })
                                : ''}
                        </span>
                      </div>
                      <div className="text-[10px] text-[#8B919C] truncate">{compSub}</div>
                    </div>
                  </EntityLink>

                  {/* Seeded comps with no ranked boards behind them have no numbers to show */}
                  {(comp.gamesSampled ?? 0) > 0 && (
                    <div className="text-right shrink-0 leading-tight">
                      <div
                        className="font-mono-num text-[12px] font-semibold"
                        style={{ color: placeColor(comp.avgPlace) }}
                      >
                        {comp.avgPlace.toFixed(2)}
                      </div>
                      <div className="text-[10px] text-[#8B919C]">
                        <span className="font-mono-num">{comp.top4Rate.toFixed(1)}%</span> Top 4
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-1 overflow-x-auto no-scrollbar py-0.5">
                  {comp.units.map((u) => (
                    <div
                      key={`${comp.id}-${u.champId}-${u.row}-${u.col}`}
                      onClick={() => onNavigateDetail({ kind: 'unit', id: u.champId })}
                      className="cursor-pointer shrink-0"
                    >
                      <ChampPortrait
                        champId={u.champId}
                        stars={u.stars}
                        items={u.items}
                        size="xs"
                      />
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] text-[#8B919C]">
                    {playstyleLabel(comp.playstyle)}
                    {(comp.gamesSampled ?? 0) > 0 && (
                      <>
                        {' · '}
                        {tx('Win', 'Top 1')}: <span className="font-mono-num">{comp.winRate.toFixed(1)}%</span>
                      </>
                    )}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <EntityLink kind="comp" id={comp.id} className={GHOST_BTN_SM}>
                      {tx('Comp guide', 'Chi tiết bài')}
                    </EntityLink>
                    <button
                      type="button"
                      onClick={() => onOpenInBuilder(comp.units, compTitle)}
                      className={GHOST_BTN_SM}
                    >
                      {t('comps.action.openBuilder')}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 5. Synergy champions */}
      {synergyChampions.length > 0 && (
        <div className={SECTION}>
          <SectionHead
            lang={lang}
            title={tx('Champions that pair well', 'Tướng đi tốt với lõi này')}
            sub={
              hasLiveSynergy
                ? tx('Units that place higher when you take this augment', 'Các tướng có hạng tốt hơn khi bạn lấy lõi này')
                : tx('Carries of the comps that list this augment as a guide pick', 'Tướng chủ lực của các đội hình có đề xuất lõi này')
            }
            estimated={synergyEstimated}
          />

          <div className="mt-2 grid grid-cols-1 xl:grid-cols-2 gap-x-8">
            {synergyChampions.map(({ champ, avgPlace, delta }) => {
              const cc = getCostColor(champ.cost);
              const bis = champ.recommendedItems
                .map((rid) => resolveCanonicalItemId(rid))
                .filter((rid) => itemById.has(rid))
                .slice(0, 3);
              return (
                <div
                  key={champ.apiName}
                  onClick={() => onNavigateDetail({ kind: 'unit', id: champ.apiName })}
                  className={`py-2.5 flex items-center justify-between gap-2.5   ${ROW_HOVER}`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <ChampPortrait champId={champ.apiName} size="sm" showCost />
                    <div className="min-w-0">
                      <EntityLink
                        kind="unit"
                        id={champ.apiName}
                        className="block text-[12px] font-semibold text-[#F3F4F6] truncate"
                      >
                        {locName(champ)}
                      </EntityLink>
                      <div className="text-[10px] text-[#8B919C] truncate">
                        <span style={{ color: cc.text }}>
                          <span className="font-mono-num">{champ.cost}</span> {tx('cost', 'Vàng')}
                        </span>
                        {` · ${locRole(champ)}`}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2">
                        {champ.traits.map((trName) => {
                          const trObj = traitByName.get(trName);
                          return trObj ? (
                            <EntityLink
                              key={trName}
                              kind="trait"
                              id={trObj.apiName}
                              className="inline-block text-[11px] text-[#9CA3AF] hover:text-white hover:underline underline-offset-2 cursor-pointer whitespace-nowrap shrink-0"
                            >
                              {locName(trObj)}
                            </EntityLink>
                          ) : (
                            <span
                              key={trName}
                              className="inline-block text-[11px] text-[#9CA3AF] whitespace-nowrap shrink-0"
                            >
                              {trName}
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <div className="hidden sm:flex items-center gap-0.5">
                      {bis.map((iid) => (
                        <EntityLink key={iid} kind="item" id={iid} className="block">
                          <ItemIcon itemId={iid} size="xs" />
                        </EntityLink>
                      ))}
                    </div>
                    {avgPlace !== null && delta !== null ? (
                      <div className="text-right leading-tight">
                        <div
                          className="font-mono-num text-[12px] font-semibold"
                          style={{ color: placeColor(avgPlace) }}
                        >
                          {avgPlace.toFixed(2)}
                        </div>
                        <div className="text-[10px]" style={{ color: deltaColor(delta) }}>
                          <PlaceDelta delta={delta} />
                        </div>
                      </div>
                    ) : (
                      <div className="text-right text-[10px] text-[#848B98] max-w-[96px]">
                        {tx('Guide', 'Gợi ý')}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 6. Alternatives */}
      <div className={SECTION}>
        <SectionHead
          lang={lang}
          title={tx('Other {tier} {category} augments', 'Lõi {tier} cùng nhóm {category}', {
            tier: tierLevelLabel,
            category: catLabel,
          })}
          sub={tx(
            'Compare with options offered in the same tier slot',
            'So sánh với các lựa chọn cùng bậc khi cân nhắc đổi lõi'
          )}
        />

        <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-1">
          {alternativeAugments.slice(0, 8).map((alt) => (
            <AugmentTooltipTrigger key={alt.aug.apiName} augmentId={alt.aug.apiName}>
              <EntityLink
                kind="augment"
                id={alt.aug.apiName}
                className="w-[calc(100%+1rem)] -mx-2 px-2 py-3 rounded-[8px] hover:bg-white/[0.04] text-left cursor-pointer transition-colors flex flex-col justify-between gap-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span data-tooltip-hotspot className="w-9 h-9 rounded-[6px] overflow-hidden bg-[#111318] shrink-0">
                      <ResilientAugIcon src={alt.aug.icon} alt={locName(alt.aug)} />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-[12px] font-semibold text-[#F3F4F6] truncate">
                        {locName(alt.aug)}
                      </span>
                      <span className="block text-[10px] font-mono-num text-[#8B919C]">
                        {alt.aug.stages && alt.aug.stages.length > 0
                          ? alt.aug.stages.join(' / ')
                          : '2-1 / 3-2 / 4-2'}
                      </span>
                    </span>
                  </div>
                  {alt.row && <MetallicTierBadge tier={alt.row.tier} size="sm" />}
                </div>

                <p className="text-[11px] text-[#9CA3AF] line-clamp-2 leading-snug">
                  {cleanDescLines(locDesc(alt.aug)).join(' ')}
                </p>

                {alt.row && (
                  <div className="flex items-center justify-end text-[11px]">
                    <span className="flex items-center gap-1.5">
                      <span
                        className="font-mono-num font-semibold"
                        style={{ color: placeColor(alt.row.avgPlace) }}
                      >
                        {alt.row.avgPlace.toFixed(2)}
                      </span>
                      <span style={{ color: deltaColor(alt.row.placeDelta) }}>
                        <PlaceDelta delta={alt.row.placeDelta} />
                      </span>
                    </span>
                  </div>
                )}
              </EntityLink>
            </AugmentTooltipTrigger>
          ))}
        </div>
      </div>
    </div>
  );
};
