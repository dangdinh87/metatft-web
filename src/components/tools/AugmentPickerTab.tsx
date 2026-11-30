import React, { useMemo, useState } from 'react';
import { augmentById } from '../../data/gameData';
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

type AugRarity = 1 | 2 | 3;

// Riot's match API has no augment data, so a pick is judged only by the target comp, the stage and the
// augment's category: no win rate, tier or average place feeds the score.
const BASE_SCORE = 56;

type AugStage = '2-1' | '3-2' | '4-2';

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

  const [stage, setStage] = useState<AugStage>('2-1');
  const [targetCompId, setTargetCompId] = useState<string>(META_COMPS[0].id);
  // Start from the first meta comp's own best augments so the verdicts mean something right away
  const [selectedIds, setSelectedIds] = useState<(string | null)[]>(() => {
    const picks = META_COMPS[0].bestAugments.filter((id) => augmentById.has(id)).slice(0, 3);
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

  const evaluatedSlots = useMemo(() => {
    const compTitle = locName(targetComp);
    return selectedIds.map((aid, idx) => {
      const aug: Augment | undefined = aid ? augmentById.get(aid) : undefined;
      if (!aug) {
        return { idx, aug: null, score: 0, shouldReroll: true, reasons: [] as string[] };
      }
      let score = BASE_SCORE;
      const reasons: string[] = [];

      if (targetComp.bestAugments.includes(aug.apiName)) {
        score += 18;
        reasons.push(
          tx('Core augment for {compTitle}', 'Lõi cốt lõi của đội hình {compTitle}', { compTitle })
        );
      }
      if (aug.stages?.includes(stage)) {
        score += 8;
        reasons.push(tx('Fits Stage {stage}', 'Hợp nhịp vòng {stage}', { stage }));
      } else if (stage === '4-2' && aug.category === 'Kinh tế') {
        score -= 14;
        reasons.push(
          tx('Economy augments lose value by Stage 4-2', 'Lõi kinh tế kém giá trị từ vòng 4-2')
        );
      }
      if (aug.category === 'Giao tranh' && stage === '4-2') {
        score += 7;
        reasons.push(
          tx('Adds combat power right away', 'Tăng sức mạnh giao tranh ngay lập tức')
        );
      }

      const finalScore = Math.max(20, score);
      return {
        idx,
        aug,
        score: finalScore,
        // Reroll only when something counts against it (below the neutral base score); at 65 every
        // non-core augment said 'reroll', even the slot crowned best
        shouldReroll: finalScore < BASE_SCORE,
        reasons,
      };
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps -- tx() reads the active language at call time, so `lang` must re-run this memo
  }, [selectedIds, stage, targetComp, lang, locName]);

  /** A slot is 'best' only when it strictly beats the others and isn't a reroll (a tie crowns nobody). */
  const bestSlotIdx = useMemo(() => {
    const ranked = evaluatedSlots.filter((s) => s.aug && !s.shouldReroll).sort((a, b) => b.score - a.score);
    if (ranked.length === 0) return -1;
    if (ranked.length > 1 && ranked[1].score === ranked[0].score) return -1;
    return ranked[0].idx;
  }, [evaluatedSlots]);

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
      <div className="bg-[#181B22] border border-white/[0.08] rounded-[10px] overflow-hidden grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-white/[0.06]">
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
      <div className="bg-[#181B22] border border-white/[0.08] rounded-[10px] p-4 space-y-3">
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
