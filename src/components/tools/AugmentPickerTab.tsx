import React, { useMemo, useState } from 'react';
import { augmentById, champById, tftData } from '../../data/gameData';
import { META_COMPS } from '../../data/metaComps';
import type { Augment } from '../../types/tft';
import { useLanguage, type Language } from '../../lib/i18n/LanguageContext';
import { AugmentTooltipTrigger } from '../common/TftTooltip';
import { TftSelect } from '../primitives/TftSelect';
import { TftSearchInput } from '../primitives/TftSearchInput';
import { TftSegmented } from '../primitives/TftSegmented';
import { tx } from '../../lib/i18n/tx';
import { UNIQUE_AUGMENTS } from '../database/unique-entities';
import { parseSearchTerms, matchesAllTerms, buildSearchHaystack } from '../comps/comp-search';
import { compPlan, pickBestSlot, scoreAugment, type AugStage, type CompTrait, type TieBreakReason } from './augment-pick-rank';

type AugRarity = 1 | 2 | 3;

// Riot's match API has no augment data, so a pick is judged only by the target comp, the stage and the
// augment's category: no win rate, tier or average place feeds the score (see augment-pick-rank.ts).
const DEFAULT_STAGE: AugStage = '2-1';

function localizeAugCategory(aug: Augment, lang: Language): string {
  if (lang === 'en') {
    if (aug.categoryEn) return aug.categoryEn;
    if (aug.category === 'Kinh tế') return 'Economy';
    if (aug.category === 'Trang bị') return 'Items';
    if (aug.category === 'Tộc/Hệ') return 'Traits';
    return 'Combat';
  }
  return aug.category || 'Giao tranh';
}

export const AugmentPickerTab: React.FC = () => {
  const { lang, t, locName, locDesc } = useLanguage();

  const [stage, setStage] = useState<AugStage>(DEFAULT_STAGE);
  const [targetCompId, setTargetCompId] = useState<string>(META_COMPS[0].id);
  // Start from the first meta comp's own best augments so the verdicts mean something right away. Only
  // ones the game can offer together: at the opening stage, in the first pick's rarity (an augment offered
  // at 3-2/4-2 only used to sit in a 2-1 offer).
  const [selectedIds, setSelectedIds] = useState<(string | null)[]>(() => {
    const offered = META_COMPS[0].bestAugments.map((id) => augmentById.get(id))
      .filter((a): a is Augment => Boolean(a) && (!a!.stages?.length || a!.stages!.includes(DEFAULT_STAGE)));
    const picks = offered.filter((a) => a.tierLevel === offered[0]?.tierLevel).slice(0, 3).map((a) => a.apiName);
    return [picks[0] ?? null, picks[1] ?? null, picks[2] ?? null];
  });
  // In game the three offers always share one rarity, so the picker filters by it
  const [rarity, setRarity] = useState<AugRarity>(() => {
    const first = selectedIds[0] ? augmentById.get(selectedIds[0]) : undefined;
    return ((first?.tierLevel as AugRarity | undefined) ?? 2);
  });
  const [activeSlot, setActiveSlot] = useState<0 | 1 | 2>(0);
  const [search, setSearch] = useState('');

  const targetComp = useMemo(
    () => META_COMPS.find((c) => c.id === targetCompId) ?? META_COMPS[0],
    [targetCompId]
  );

  // One row per augment (no duplicate ids), offered at this stage, in this rarity; accent-insensitive search
  const searchIndex = useMemo(
    () => new Map(UNIQUE_AUGMENTS.map((a) => [a.apiName, buildSearchHaystack([a.name, a.nameEn, a.desc, a.descEn])])),
    []
  );
  const searchResults = useMemo(() => {
    const terms = parseSearchTerms(search);
    return UNIQUE_AUGMENTS.filter((a) => {
      if (terms.length > 0) return matchesAllTerms(searchIndex.get(a.apiName) ?? '', terms);
      return a.tierLevel === rarity && (!a.stages || a.stages.length === 0 || a.stages.includes(stage));
    });
  }, [search, searchIndex, rarity, stage]);

  // Inputs of the tie-break: the target comp's traits and champions, every name in the set, and how many
  // meta comps list each augment
  const compTraits = useMemo<CompTrait[]>(() => {
    const seen = new Map<string, CompTrait>();
    for (const unit of targetComp.units) {
      const champ = champById.get(unit.champId);
      if (!champ) continue;
      seen.set(champ.name, { name: champ.name, nameEn: champ.nameEn });
      champ.traits.forEach((name, i) => {
        if (!seen.has(name)) seen.set(name, { name, nameEn: champ.traitsEn?.[i] });
      });
    }
    return [...seen.values()];
  }, [targetComp]);
  const setNames = useMemo<CompTrait[]>(() => [
    ...tftData.traits.map((t) => ({ name: t.name, nameEn: t.nameEn })),
    ...tftData.champions.map((c) => ({ name: c.name, nameEn: c.nameEn })),
  ], []);
  const bestAugmentCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const comp of META_COMPS) for (const id of new Set(comp.bestAugments)) counts.set(id, (counts.get(id) ?? 0) + 1);
    return counts;
  }, []);

  const best = useMemo(() => {
    const slots = selectedIds.map((aid, idx) => {
      const aug: Augment | null = (aid && augmentById.get(aid)) || null;
      return aug ? { idx, aug, ...scoreAugment(aug, stage, targetComp.bestAugments) } : { idx, aug, score: 0, shouldReroll: true };
    });
    const holderRoles = targetComp.units.filter((u) => u.items.length > 0).map((u) => champById.get(u.champId)?.role ?? '');
    const plan = compPlan(holderRoles, targetComp.playstyle);
    return pickBestSlot(slots, { stage, compTraits, setNames, bestAugmentCounts, plan });
  }, [selectedIds, stage, targetComp, compTraits, setNames, bestAugmentCounts]);
  const bestSlotIdx = best.idx;

  const evaluatedSlots = useMemo(() => {
    const compTitle = locName(targetComp);
    const categoryName = (aug: Augment) => localizeAugCategory(aug, lang).toLowerCase();
    const tieText = (reason: TieBreakReason, aug: Augment): string => {
      switch (reason.kind) {
        case 'trait':
          return tx('Tie broken: works with {trait} in this comp', 'Ngang điểm: hợp {trait} trong đội hình', { trait: lang === 'en' ? reason.trait.nameEn ?? reason.trait.name : reason.trait.name });
        case 'generic':
          return tx('Tie broken: the others are built for traits or champions this comp does not play', 'Ngang điểm: các lõi kia dành cho tộc hoặc tướng đội hình này không dùng');
        case 'plan':
          return tx('Tie broken: fits how this comp deals damage or levels', 'Ngang điểm: hợp kiểu sát thương hoặc nhịp lên cấp của đội hình');
        case 'popular':
          return tx('Tie broken: a best augment in {count} comps', 'Ngang điểm: lõi nên chọn của {count} đội hình', { count: reason.comps });
        case 'stageOnly':
          return tx('Tie broken: offered at Stage {stage} only', 'Ngang điểm: chỉ ra ở vòng {stage}', { stage });
        case 'category':
          return tx('Tie broken: {category} augments pay off most at Stage {stage}', 'Ngang điểm: lõi {category} có lợi nhất ở vòng {stage}', { category: categoryName(aug), stage });
      }
    };
    return selectedIds.map((aid, idx) => {
      const aug: Augment | undefined = aid ? augmentById.get(aid) : undefined;
      if (!aug) {
        return { idx, aug: null, score: 0, shouldReroll: true, reasons: [] as string[] };
      }
      const { score, shouldReroll, reasons: keys } = scoreAugment(aug, stage, targetComp.bestAugments);
      const reasons = keys.map((r) => {
        switch (r.kind) {
          case 'core': return tx('Core augment for {compTitle}', 'Lõi cốt lõi của đội hình {compTitle}', { compTitle });
          case 'stage': return tx('Fits Stage {stage}', 'Hợp nhịp vòng {stage}', { stage });
          case 'lateEconomy': return tx('Economy augments lose value by Stage 4-2', 'Lõi kinh tế kém giá trị từ vòng 4-2');
          case 'combatNow': return tx('Adds combat power right away', 'Tăng sức mạnh giao tranh ngay lập tức');
        }
      });
      if (idx === best.idx && best.decidedBy) reasons.push(tieText(best.decidedBy, aug));
      return { idx, aug, score, shouldReroll, reasons };
    });
  // `lang` also re-runs this memo for tx(), which reads the active language at call time
  }, [selectedIds, stage, targetComp, lang, locName, best]);

  const slotName = (n: number) => tx('Slot {n}', 'Ô lõi {n}', { n });
  const slotShort = (n: number) => tx('slot {n}', 'ô {n}', { n });

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <TftSegmented<AugStage>
            value={stage}
            onChange={setStage}
            size="md"
            ariaLabel={tx('Stage', 'Vòng')}
            options={(['2-1', '3-2', '4-2'] as const).map((st) => ({
              value: st,
              label: tx('Stage {st}', 'Vòng {st}', { st }),
            }))}
          />

          <TftSelect
            value={targetCompId}
            onChange={setTargetCompId}
            ariaLabel={tx('Target comp', 'Đội hình mục tiêu')}
            size="sm"
            prefix={tx('Target comp:', 'Đội hình mục tiêu:')}
            className="max-w-xs"
            options={META_COMPS.map((c) => {
              const text = locName(c);
              return { value: c.id, label: text, textLabel: text };
            })}
          />
        </div>

      </div>

      {/* Three offered augment slots */}
      <div className="bg-[#181B22] rounded-[10px] overflow-hidden grid grid-cols-1 md:grid-cols-3">
        {evaluatedSlots.map(({ idx, aug, shouldReroll, reasons }) => {
          const isBest = idx === bestSlotIdx && aug !== null;
          const isFocused = activeSlot === idx;
          const verdict = isBest
            ? { text: tx('Best pick', 'Nên chọn'), cls: 'text-[#10B981]' }
            : shouldReroll
              ? { text: tx('Reroll', 'Nên đổi'), cls: 'text-[#FB7185]' }
              : { text: tx('Viable', 'Tạm được'), cls: 'text-[#9CA3AF]' };
          return (
            <div
              key={idx}
              role="button"
              tabIndex={0}
              aria-pressed={isFocused}
              onClick={() => setActiveSlot(idx as 0 | 1 | 2)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setActiveSlot(idx as 0 | 1 | 2);
                }
              }}
              className={`p-4 space-y-3 cursor-pointer outline-none transition-colors focus-visible:bg-[#1D2028] ${
                isFocused ? 'bg-[#1D2028]' : 'hover:bg-[#1D2028]/60'
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="text-[#9CA3AF]">
                  {slotName(idx + 1)}
                  {isFocused && tx(', selected', ', đang chọn')}
                </span>
                {aug && <span className={`font-semibold ${verdict.cls}`}>{verdict.text}</span>}
              </div>

              {aug ? (
                <div className="space-y-2.5">
                  <div className="flex items-start gap-2.5">
                    <AugmentTooltipTrigger augmentId={aug.apiName}>
                      <img
                        src={aug.icon}
                        alt={locName(aug)}
                        className="w-10 h-10 rounded-[8px] bg-[#111318] object-cover shrink-0"
                      />
                    </AugmentTooltipTrigger>
                    <div className="min-w-0 flex-1">
                      <span className="block text-[13px] font-semibold text-[#F3F4F6] truncate">
                        {locName(aug)}
                      </span>
                      <div className="text-[11px] text-[#9CA3AF] mt-0.5">
                        {localizeAugCategory(aug, lang)} · {t(`aug.level.${aug.tierLevel}`)}
                      </div>
                    </div>
                  </div>

                  <p className="text-[12px] text-[#D1D5DB] leading-relaxed">{locDesc(aug)}</p>

                  {reasons.length > 0 && (
                    <ul className="space-y-0.5 text-[11px] text-[#9CA3AF]">
                      {reasons.map((r, i) => (
                        <li key={i}>{r}</li>
                      ))}
                    </ul>
                  )}

                  {shouldReroll && !isBest && (
                    <div className="text-[11px] font-medium text-[#FB7185]">
                      {tx('Consider rerolling {slot}', 'Nên đổi {slot}', {
                        slot: slotShort(idx + 1),
                      })}
                    </div>
                  )}
                </div>
              ) : (
                <div className="py-8 text-center text-[12px] text-[#9CA3AF]">
                  {tx('Select this slot, then pick an augment below', 'Chọn ô này rồi chọn lõi bên dưới')}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <p className="text-[11px] text-[#9CA3AF]">
        {tx(
          'Verdicts come from your target comp, the stage and the augment type. Riot does not publish augment win rates.',
          'Đánh giá dựa trên đội hình mục tiêu, vòng chơi và loại lõi. Riot không công bố tỉ lệ thắng của Lõi Nâng Cấp.'
        )}
      </p>

      {/* Picker for the active slot */}
      <div className="bg-[#181B22] rounded-[10px] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[13px] font-semibold text-[#F3F4F6]">
            {tx('Pick an augment for {slot}', 'Chọn lõi cho {slot}', {
              slot: slotShort(activeSlot + 1),
            })}
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <TftSegmented<string>
              size="sm"
              ariaLabel={tx('Rarity', 'Bậc lõi')}
              value={String(rarity)}
              onChange={(v) => setRarity(Number(v) as AugRarity)}
              options={([1, 2, 3] as const).map((lv) => ({ value: String(lv), label: t(`aug.level.${lv}`) }))}
            />
            <TftSearchInput
              value={search}
              onChange={setSearch}
              size="sm"
              wrapperClassName="w-full sm:w-64"
              placeholder={tx('Search any augment', 'Tìm mọi lõi theo tên hoặc hiệu ứng')}
              aria-label={tx('Search augments', 'Tìm lõi')}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-2 gap-y-1 max-h-80 overflow-y-auto [scrollbar-gutter:stable]">
          {searchResults.map((a) => (
            <button
              key={a.apiName}
              type="button"
              onClick={() => {
                setSelectedIds((prev) => prev.map((v, i) => (i === activeSlot ? a.apiName : v)));
                setActiveSlot((prev) => ((prev + 1) % 3) as 0 | 1 | 2);
              }}
              className="flex items-center gap-2.5 p-2 rounded-[8px] hover:bg-[#1F222B] text-left cursor-pointer transition-colors"
            >
              <img
                src={a.icon}
                alt=""
                loading="lazy"
                className="w-8 h-8 rounded-[6px] bg-[#111318] object-cover shrink-0"
              />
              <div className="min-w-0 flex-1">
                <div className="text-[12px] font-semibold text-[#F3F4F6] truncate">
                  {locName(a)}
                </div>
                <div className="text-[11px] text-[#9CA3AF] truncate">
                  {localizeAugCategory(a, lang)} · {t(`aug.level.${a.tierLevel}`)}
                </div>
              </div>
            </button>
          ))}
          {searchResults.length === 0 && (
            <p className="col-span-full py-6 text-center text-[12px] text-[#9CA3AF]">
              {tx('No augment matches. Try another rarity or search.', 'Không có lõi phù hợp. Thử bậc khác hoặc từ khóa khác.')}
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
