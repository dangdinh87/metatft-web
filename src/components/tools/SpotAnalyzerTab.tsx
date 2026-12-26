import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ButtonSpinner } from '../primitives/loading-states';
import {
  baseComponents,
  champById,
  itemById,
  playableChampions,
  tftData,
} from '../../data/gameData';
import { META_COMPS } from '../../data/metaComps';
import type {
  BoardUnit,
  Champion,
  SpotAnalysisRequest,
  SpotAnalysisResult,
} from '../../types/tft';
import { useLanguage, type Language } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { requestSpotAnalysis } from '../../utils/apiClient';
import { encodeRiotTeamCode } from '../../utils/boardCodec';
import { MetallicTierBadge } from '../primitives/MetallicTierBadge';
import { ItemIcon } from '../common/ItemIcon';
import { CheckIcon, CloseIcon } from '../common/ui-icons';
import { TftSelect } from '../primitives/TftSelect';
import { TftSearchInput } from '../primitives/TftSearchInput';
import { CostSegmented } from '../primitives/CostSegmented';
import { ChampPortrait } from '../common/ChampPortrait';
import { bundledStatsObserved, hasObservedSample } from '../../lib/observed-stats';
import { track } from '../../lib/track';
import { rememberPlayingComp } from '../../lib/playing-comp';

interface SpotAnalyzerTabProps {
  onOpenInBuilder: (units: BoardUnit[], title?: string) => void;
}

const STAGES = ['2-1', '3-2', '4-1', '4-2', '5-1'] as const;

/**
 * Only the dev server sends the screenshot to a vision model; the production Worker runs the heuristic
 * on the typed spot and ignores the image. So production neither shows the upload nor sends the bytes.
 */
const READS_SCREENSHOTS = import.meta.env.DEV;

const requestSpotWithLang = requestSpotAnalysis as (
  payload: SpotAnalysisRequest & { lang?: Language },
  lang?: Language
) => ReturnType<typeof requestSpotAnalysis>;

function formatTempoActionLabel(action: 'ROLL' | 'LEVEL' | 'ECON'): string {
  if (action === 'ROLL') return tx('Roll down', 'Nên roll');
  if (action === 'LEVEL') return tx('Level up', 'Nên lên cấp');
  return tx('Save gold', 'Nên giữ vàng');
}

/** Server copy uses em dashes and a "#" prefix on avg place. Normalize both for display. */
function cleanCopy(text: string): string {
  return text.replace(/\.?\s[—–]\s/g, '. ').replace(/#(\d+\.\d+)/g, '$1');
}

/**
 * Ensures deterministic spot output is 100% localized in English when lang === 'en'
 * even if a cached/fallback Vietnamese response was returned.
 */
function ensureLocalizedSpotResult(
  raw: SpotAnalysisResult,
  spot: SpotAnalysisRequest['spot'],
  lang: Language
): SpotAnalysisResult {
  if (lang !== 'en') {
    // Also clean mixed "Stage X" -> "Vòng X" inside Vietnamese heuristic strings if present
    return {
      ...raw,
      boardDiagnosis: raw.boardDiagnosis.replace(/\bStage\s+(\d-\d)/g, 'Vòng $1'),
      tempoCall: {
        ...raw.tempoCall,
        reason: raw.tempoCall.reason.replace(/\bStage\s+(\d-\d)/g, 'Vòng $1'),
      },
    };
  }

  const looksVi = /Vòng\s+\d|Tích lợi tức|Xả vàng|Lên Cấp|Máu|mảnh đồ|tỉ lệ Top 4|Ghép ngay/i.test(
    `${raw.boardDiagnosis} ${raw.tempoCall.headline} ${raw.tempoCall.reason}`
  );
  if (!looksVi) return raw;

  const carryChamp = spot.currentChamps
    .map((cid) => champById.get(cid))
    .filter((c): c is Champion => Boolean(c))
    .sort((a, b) => b.cost - a.cost)[0];
  const carryNameEn = carryChamp
    ? carryChamp.nameEn || carryChamp.name
    : '2★ Item Holder';

  const pivotLines = raw.pivotLines.map((pv) => {
    const comp = META_COMPS.find((c) => c.id === pv.compId);
    const compNameEn = comp ? comp.nameEn || comp.name : pv.compName;
    const subEn = comp ? comp.subtitleEn || comp.subtitle : '';
    const matchedMatch = pv.reason.match(/(\d+)/);
    const matchedCount = matchedMatch ? matchedMatch[1] : '2';
    return {
      ...pv,
      compName: compNameEn,
      reason: comp
        ? `${matchedCount} BiS components matched (${comp.playstyle})${hasObservedSample(comp) ? `, ${comp.top4Rate}% Top 4` : ''}. ${subEn}`
        : pv.reason,
    };
  });

  const slamRecommendations = raw.slamRecommendations.map((sl) => {
    const it = itemById.get(sl.itemApiName);
    const itemNameEn = it ? it.nameEn || it.name : sl.itemName;
    const holderEn =
      it?.category === 'emblem' ? 'Synergy / frontline unit' : carryNameEn;
    return {
      ...sl,
      itemName: itemNameEn,
      holderSuggestion: holderEn,
      reason: `Good immediate slam${it && bundledStatsObserved() ? ` (${it.avgPlace.toFixed(2)} avg place)` : ''}, flexible into ${
        pivotLines[0]?.compName || `Set ${tftData.setNumber} meta lines`
      }.`,
    };
  });

  let headline = 'Hold 50g interest and preserve HP with your current board';
  let reason = `At Stage ${spot.stage} with ${spot.hp} HP and ${spot.gold}g (Lv ${spot.level}), your economy is healthy to push the next level spike.`;

  if (raw.tempoCall.action === 'ROLL') {
    if (spot.hp <= 38) {
      headline = `Roll down for 2★ upgrades at Lv ${spot.level}`;
      reason = `Low HP (${spot.hp}) on Stage ${spot.stage}. Do not die holding gold: upgrade your frontline and carry to 2★ now.`;
    } else {
      headline = `Roll down to about 20g at Lv ${spot.level}`;
      reason = `Lobby damage rises sharply at Stage ${spot.stage}. Get at least one 2★ carry and one 2★ tank to hold Top 4.`;
    }
  } else if (raw.tempoCall.action === 'LEVEL') {
    headline = `Push Lv ${spot.level + 1} on curve at Stage ${spot.stage}`;
    reason = `${spot.gold}g and ${spot.hp} HP are enough to level on curve and unlock ${
      spot.stage.startsWith('4') ? '4–5 cost' : '3–4 cost'
    } carry odds.`;
  }

  const boardDiagnosis = `Stage ${spot.stage} · Lv ${spot.level} · ${spot.hp} HP · ${spot.gold}g. Holding ${spot.components.length} item components and ${spot.currentChamps.length} core units. ${
    slamRecommendations.length > 0
      ? `Slam ${slamRecommendations[0].itemName} now to save HP.`
      : 'Fewer than 2 components. Take carry components on the next carousel.'
  }`;

  return {
    ...raw,
    boardDiagnosis,
    tempoCall: {
      action: raw.tempoCall.action,
      headline,
      reason,
    },
    slamRecommendations,
    pivotLines,
  };
}

export const SpotAnalyzerTab: React.FC<SpotAnalyzerTabProps> = ({ onOpenInBuilder }) => {
  const { lang, locName } = useLanguage();

  const [stage, setStage] = useState('3-2');
  const [level, setLevel] = useState(6);
  const [gold, setGold] = useState(42);
  const [hp, setHp] = useState(76);
  // Raw text while typing, so a field can be cleared and retyped; the clamped number drives the analysis
  const [goldDraft, setGoldDraft] = useState<string | null>(null);
  const [hpDraft, setHpDraft] = useState<string | null>(null);
  const [components, setComponents] = useState<string[]>([
    'TFT_Item_BFSword',
    'TFT_Item_RecurveBow',
    'TFT_Item_GiantsBelt',
    'TFT_Item_ChainVest',
  ]);
  const [currentChamps, setCurrentChamps] = useState<string[]>([
    'DA_Sett19',
    'DA_KSante19',
    'DA_Ezreal19',
    'DA_Yunara19',
  ]);
  const [notes, setNotes] = useState('');
  const [champSearch, setChampSearch] = useState('');
  const [champCostFilter, setChampCostFilter] = useState<number | 'ALL'>('ALL');
  const [imageDataUrl, setImageDataUrl] = useState<string>('');
  const [imageMime, setImageMime] = useState<string>('image/png');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [rawResult, setRawResult] = useState<SpotAnalysisResult | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const prevLangRef = useRef<Language>(lang);

  const runAnalysis = async (
    override?: {
      stage?: string;
      level?: number;
      gold?: number;
      hp?: number;
      components?: string[];
      currentChamps?: string[];
      img?: string;
    },
    targetLang: Language = lang
  ) => {
    setLoading(true);
    setError('');
    try {
      const payload: SpotAnalysisRequest & { lang?: Language } = {
        lang: targetLang,
        imageBase64: READS_SCREENSHOTS ? (override?.img ?? imageDataUrl) || undefined : undefined,
        mimeType: imageMime,
        spot: {
          stage: override?.stage ?? stage,
          level: override?.level ?? level,
          gold: override?.gold ?? gold,
          hp: override?.hp ?? hp,
          components: override?.components ?? components,
          currentChamps: override?.currentChamps ?? currentChamps,
          notes,
        },
      };
      const res = await requestSpotWithLang(payload, targetLang);
      setRawResult(res);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : targetLang === 'en'
            ? 'Unable to analyze spot right now.'
            : 'Lỗi phân tích thế trận.'
      );
    } finally {
      setLoading(false);
    }
  };

  // Run initial deterministic analysis on mount
  useEffect(() => {
    runAnalysis(undefined, lang);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- runs the analysis when its inputs change; runAnalysis is recreated each render
  }, []);

  // Re-run analysis automatically when VI / EN language toggles
  useEffect(() => {
    if (prevLangRef.current === lang) return;
    prevLangRef.current = lang;
    runAnalysis(undefined, lang);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- runs the analysis when its inputs change; runAnalysis is recreated each render
  }, [lang]);

  // Support Ctrl+V image paste anywhere inside this tab
  useEffect(() => {
    if (!READS_SCREENSHOTS) return;
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (!file) continue;
          const reader = new FileReader();
          reader.onload = () => {
            if (typeof reader.result === 'string') {
              setImageDataUrl(reader.result);
              setImageMime(file.type || 'image/png');
            }
          };
          reader.readAsDataURL(file);
          break;
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, []);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImageDataUrl(reader.result);
        setImageMime(file.type || 'image/png');
      }
    };
    reader.readAsDataURL(file);
  };

  const applyPreset = (preset: 'healthy32' | 'lowhp41') => {
    if (preset === 'healthy32') {
      const next = {
        stage: '3-2',
        level: 6,
        gold: 46,
        hp: 82,
        components: [
          'TFT_Item_BFSword',
          'TFT_Item_RecurveBow',
          'TFT_Item_GiantsBelt',
          'TFT_Item_ChainVest',
        ],
        currentChamps: ['DA_Sett19', 'DA_KSante19', 'DA_Ezreal19', 'DA_Yunara19'],
      };
      setStage(next.stage);
      setLevel(next.level);
      setGold(next.gold);
      setHp(next.hp);
      setComponents(next.components);
      setCurrentChamps(next.currentChamps);
      runAnalysis(next, lang);
    } else {
      const next = {
        stage: '4-1',
        level: 7,
        gold: 38,
        hp: 31,
        components: [
          'TFT_Item_NeedlesslyLargeRod',
          'TFT_Item_TearOfTheGoddess',
          'TFT_Item_SparringGloves',
          'TFT_Item_NegatronCloak',
        ],
        currentChamps: ['DA_Ahri19', 'DA_Lillia19', 'DA_Neeko19', 'DA_Gragas19'],
      };
      setStage(next.stage);
      setLevel(next.level);
      setGold(next.gold);
      setHp(next.hp);
      setComponents(next.components);
      setCurrentChamps(next.currentChamps);
      runAnalysis(next, lang);
    }
  };

  // Playable 1..5 cost pool with selected units ALWAYS included & highlighted
  const visibleChampPool = useMemo(() => {
    const q = champSearch.trim().toLowerCase();
    const matchesQuery = (c: Champion) => {
      if (champCostFilter !== 'ALL' && c.cost !== champCostFilter) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        Boolean(c.nameEn && c.nameEn.toLowerCase().includes(q)) ||
        c.traits.some((tr) => tr.toLowerCase().includes(q)) ||
        Boolean(c.traitsEn && c.traitsEn.some((tr) => tr.toLowerCase().includes(q)))
      );
    };

    const matchingAll = playableChampions.filter(matchesQuery);

    if (q || champCostFilter !== 'ALL') {
      return matchingAll;
    }

    // Default quick-pick view: ensure all currently selected units (e.g. Yunara, Shen) appear first/highlighted + balanced 1..5 cost staples
    const seen = new Set<string>();
    const list: Champion[] = [];
    for (const cid of currentChamps) {
      const ch = champById.get(cid);
      if (ch && !ch.isSummon && !seen.has(ch.apiName)) {
        seen.add(ch.apiName);
        list.push(ch);
      }
    }
    for (const ch of matchingAll) {
      if (list.length >= 20) break;
      if (!seen.has(ch.apiName)) {
        seen.add(ch.apiName);
        list.push(ch);
      }
    }
    return list;
  }, [champSearch, champCostFilter, currentChamps]);

  const result = useMemo(
    () =>
      rawResult
        ? ensureLocalizedSpotResult(
            rawResult,
            { stage, level, gold, hp, components, currentChamps, notes },
            lang
          )
        : null,
    [rawResult, stage, level, gold, hp, components, currentChamps, notes, lang]
  );

  const handleCopyComp = async (compId: string) => {
    const found = META_COMPS.find((c) => c.id === compId);
    if (!found) return;
    try {
      await navigator.clipboard.writeText(encodeRiotTeamCode(found.units));
      track('comp_copy_code', { place: 'spot_analyzer', item: compId });
      rememberPlayingComp(compId);
    } catch {
      // ignore
    }
    setCopiedId(compId);
    setTimeout(() => setCopiedId(null), 1800);
  };


  const isEn = lang === 'en';
  const fieldLabel = 'block text-[11px] text-[#9CA3AF] mb-1';
  const inputCls =
    'w-full h-8 rounded-[8px] bg-[#181B22] focus:border-white/55 outline-none text-[13px] px-2.5 font-mono-num text-[#F3F4F6] transition-colors duration-150';

  return (
    <div className="bg-[#181B22] rounded-[10px] grid grid-cols-1 xl:grid-cols-12">
      {/* Left: spot inputs */}
      <div className="xl:col-span-5 p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[13px] font-semibold text-[#F3F4F6]">
            {tx('Your spot', 'Tình huống của bạn')}
          </h2>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => applyPreset('healthy32')}
              className="h-7 px-2.5 rounded-[6px] hover:bg-white/[0.06] text-[11px] font-medium text-[#9CA3AF] hover:text-white whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              {tx('Sample 3-2', 'Mẫu 3-2')}
            </button>
            <button
              type="button"
              onClick={() => applyPreset('lowhp41')}
              className="h-7 px-2.5 rounded-[6px] hover:bg-white/[0.06] text-[11px] font-medium text-[#9CA3AF] hover:text-white whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              {tx('Sample 4-1, low HP', 'Mẫu 4-1, ít máu')}
            </button>
          </div>
        </div>

        {/* Screenshot paste / upload (dev only: production does not read screenshots) */}
        {READS_SCREENSHOTS && (
        <label className="block border-dashed focus-within:border-white/55 rounded-[8px] px-3 py-3 cursor-pointer transition-colors">
          <input type="file" accept="image/*" onChange={handleFileChange} className="sr-only" />
          {imageDataUrl ? (
            <div className="relative">
              <img
                src={imageDataUrl}
                alt={tx('TFT board screenshot', 'Ảnh bàn cờ ĐTCL')}
                className="w-full max-h-40 object-contain rounded-[6px] bg-black"
              />
              <button
                type="button"
                aria-label={tx('Remove screenshot', 'Bỏ ảnh')}
                title={tx('Remove screenshot', 'Bỏ ảnh')}
                onClick={(e) => {
                  e.preventDefault();
                  setImageDataUrl('');
                }}
                className="absolute top-1.5 right-1.5 w-6 h-6 inline-flex items-center justify-center rounded-[6px] bg-[#111318]/90 hover:bg-[#111318] text-[#9CA3AF] hover:text-[#F3F4F6] cursor-pointer"
              >
                <CloseIcon className="w-3 h-3" />
              </button>
            </div>
          ) : (
            <div className="text-center space-y-0.5">
              <div className="text-[12px] font-medium text-[#D1D5DB]">
                {tx('Paste a screenshot (', 'Dán ảnh màn hình ĐTCL (')}
                <kbd className="font-mono-num text-[11px] text-[#9CA3AF]">Ctrl+V</kbd>
                {tx(') or click to upload', ') hoặc nhấn để tải ảnh')}
              </div>
              <div className="text-[11px] text-[#9CA3AF]">
                {tx(
                  'Board and item bench, used to suggest roll, level or save',
                  'Ảnh bàn cờ và kho mảnh đồ, dùng để gợi ý nên roll, lên cấp hay giữ vàng'
                )}
              </div>
            </div>
          )}
        </label>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <div>
            <label className={fieldLabel}>{tx('Stage', 'Vòng')}</label>
            <TftSelect
              value={stage}
              onChange={setStage}
              ariaLabel={tx('Stage', 'Vòng')}
              size="sm"
              className="w-full justify-between"
              options={STAGES.map((s) => ({
                value: s,
                label: tx('Stage {stage}', 'Vòng {stage}', { stage: s }),
              }))}
            />
          </div>
          <div>
            <label className={fieldLabel}>{tx('Level', 'Cấp độ')}</label>
            <TftSelect
              value={String(level)}
              onChange={(v) => setLevel(Number(v))}
              ariaLabel={tx('Level', 'Cấp độ')}
              size="sm"
              className="w-full justify-between"
              options={[4, 5, 6, 7, 8, 9].map((lv) => ({
                value: String(lv),
                label: tx('Lv {level}', 'Cấp {level}', { level: lv }),
              }))}
            />
          </div>
          <div>
            <label htmlFor="spot-gold" className={fieldLabel}>{tx('Gold', 'Vàng')}</label>
            <input
              id="spot-gold"
              type="number"
              inputMode="numeric"
              min={0}
              max={150}
              value={goldDraft ?? gold}
              onChange={(e) => {
                setGoldDraft(e.target.value);
                if (e.target.value !== '') setGold(Math.max(0, Math.min(150, Math.round(Number(e.target.value) || 0))));
              }}
              onBlur={() => setGoldDraft(null)}
              className={inputCls}
            />
          </div>
          <div>
            <label htmlFor="spot-hp" className={fieldLabel}>{tx('HP', 'Máu')}</label>
            <input
              id="spot-hp"
              type="number"
              inputMode="numeric"
              min={1}
              max={100}
              value={hpDraft ?? hp}
              onChange={(e) => {
                setHpDraft(e.target.value);
                if (e.target.value !== '') setHp(Math.max(1, Math.min(100, Math.round(Number(e.target.value) || 1))));
              }}
              onBlur={() => setHpDraft(null)}
              className={inputCls}
            />
          </div>
        </div>

        {/* Item components */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-[12px]">
            <span className="font-medium text-[#D1D5DB]">
              {tx('Item components', 'Mảnh trang bị')}{' '}
              <span className="font-mono-num text-[#9CA3AF]">({components.length})</span>
            </span>
            <button
              type="button"
              onClick={() => setComponents([])}
              disabled={components.length === 0}
              className="text-[11px] text-[#9CA3AF] hover:text-[#F3F4F6] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              {tx('Clear all', 'Xóa hết')}
            </button>
          </div>
          <div className="flex flex-wrap gap-1">
            {baseComponents.map((c) => (
              <button
                key={c.apiName}
                type="button"
                onClick={() => components.length < 10 && setComponents((p) => [...p, c.apiName])}
                title={tx('Add {name}', 'Thêm {name}', { name: locName(c) })}
                aria-label={tx('Add {name}', 'Thêm {name}', { name: locName(c) })}
                className="p-1 rounded-[6px] hover:bg-white/[0.08] cursor-pointer transition-colors"
              >
                <ItemIcon itemId={c.apiName} size="xs" showTooltip={false} />
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-1.5 min-h-[40px] p-1.5 rounded-[8px] bg-[#111318]">
            {components.length === 0 ? (
              <span className="px-1 text-[11px] text-[#848B98]">
                {tx('Click components above to add them', 'Chọn mảnh trang bị phía trên')}
              </span>
            ) : (
              components.map((cid, idx) => (
                <button
                  key={`${cid}-${idx}`}
                  type="button"
                  onClick={() => setComponents((p) => p.filter((_, i) => i !== idx))}
                  className="cursor-pointer hover:opacity-70"
                  title={tx('Click to remove', 'Nhấn để bỏ')}
                  aria-label={tx('Remove component', 'Bỏ mảnh trang bị')}
                >
                  <ItemIcon itemId={cid} size="xs" showTooltip={false} />
                </button>
              ))
            )}
          </div>
        </div>

        {/* Board champions */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[12px] font-medium text-[#D1D5DB]">
              {tx('Champions on board', 'Tướng đang có')}{' '}
              <span className="font-mono-num text-[#9CA3AF]">({currentChamps.length})</span>
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              <CostSegmented value={champCostFilter} onChange={setChampCostFilter} />
              <TftSearchInput
                value={champSearch}
                onChange={setChampSearch}
                size="sm"
                wrapperClassName="w-32"
                placeholder={tx('Search', 'Tìm tướng')}
                aria-label={tx('Search champions', 'Tìm tướng')}
              />
            </div>
          </div>

          {currentChamps.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {currentChamps.map((cid) => {
                const ch = champById.get(cid);
                if (!ch) return null;
                return (
                  <button
                    key={cid}
                    type="button"
                    onClick={() => setCurrentChamps((p) => p.filter((x) => x !== cid))}
                    aria-label={tx('Remove {name}', 'Bỏ {name}', { name: locName(ch) })}
                    className="inline-flex items-center gap-1.5 h-6 px-2 rounded-[6px] bg-[#262A34] hover:bg-[#2B303C] text-[11px] text-[#F3F4F6] cursor-pointer transition-colors"
                  >
                    <span>{locName(ch)}</span>
                    <CloseIcon className="w-2.5 h-2.5 text-[#9CA3AF]" />
                  </button>
                );
              })}
            </div>
          )}

          {/* Champion pool as square portraits (cost-colored frame); picked ones stay lit, the rest dim */}
          <div className="flex flex-wrap gap-1 max-h-[164px] overflow-y-auto [scrollbar-gutter:stable] p-0.5">
            {visibleChampPool.map((c) => {
              const active = currentChamps.includes(c.apiName);
              return (
                <button
                  key={c.apiName}
                  type="button"
                  aria-pressed={active}
                  aria-label={locName(c)}
                  onClick={() =>
                    setCurrentChamps((p) =>
                      active ? p.filter((x) => x !== c.apiName) : [...p, c.apiName].slice(0, 9)
                    )
                  }
                  className={`rounded-[6px] cursor-pointer transition-opacity outline-none focus-visible:ring-1 focus-visible:ring-white/60 ${
                    currentChamps.length === 0 || active ? 'opacity-100' : 'opacity-55 hover:opacity-100'
                  } ${active ? 'ring-1 ring-white/70' : ''}`}
                >
                  {/* Plain tile (no link) inside the toggle button: the button is the only control */}
                  <ChampPortrait champId={c.apiName} size="xs" link={false} />
                </button>
              );
            })}
          </div>
        </div>

        <input
          type="text"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          aria-label={tx('Notes', 'Ghi chú')}
          placeholder={tx(
            'Notes, e.g. two players are contesting Hunter',
            'Ghi chú thêm, ví dụ: 2 nhà đang tranh Thợ Săn'
          )}
          className="w-full h-8 rounded-[8px] bg-[#181B22] focus:border-white/55 outline-none text-[13px] px-2.5 text-[#F3F4F6] placeholder:text-[#848B98] transition-colors duration-150"
        />

        <div className="space-y-2">
          <button
            type="button"
            disabled={loading}
            aria-busy={loading}
            onClick={() => runAnalysis(undefined, lang)}
            className="btn-primary w-full h-9 text-[13px] gap-2"
          >
            {loading && <ButtonSpinner />}
            {loading ? tx('Analyzing', 'Đang phân tích') : tx('Analyze spot', 'Phân tích thế trận')}
          </button>
          {error && <div className="text-[12px] text-[#FB7185]">{error}</div>}
        </div>
      </div>

      {/* Right: advice */}
      <div className="xl:col-span-7 p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <h2 className="text-[13px] font-semibold text-[#F3F4F6]">
            {tx('Advice for this spot', 'Gợi ý cho tình huống này')}
          </h2>
          <span className="text-[11px] text-[#9CA3AF]">
            {isEn ? tftData.patchLabelEn || tftData.patchLabel : tftData.patchLabel}
          </span>
        </div>

        {result ? (
          <div className="mt-3 [&>*]:py-4 [&>*:first-child]:pt-0 [&>*:last-child]:pb-0">
            <div className="space-y-2">
              {result.extractedFromImage?.summary && (
                <div className="text-[12px] text-[#9CA3AF]">
                  <span className="font-medium text-[#D1D5DB]">
                    {tx('From screenshot: ', 'Đọc từ ảnh: ')}
                  </span>
                  {result.extractedFromImage.summary}
                </div>
              )}
              <div className="text-[12px] text-[#D1D5DB] leading-relaxed">
                {cleanCopy(result.boardDiagnosis)}
              </div>
            </div>

            <div>
              {/* The call reads as a short amber line above the headline, not a tag */}
              <div className="space-y-1 min-w-0">
                <div className="text-[12px] font-semibold text-[#F5A623]">
                  {formatTempoActionLabel(result.tempoCall.action)}
                </div>
                <div className="text-[13px] font-semibold text-[#F3F4F6]">
                  {cleanCopy(result.tempoCall.headline)}
                </div>
                <div className="text-[12px] text-[#9CA3AF] leading-relaxed">
                  {cleanCopy(result.tempoCall.reason)}
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <h3 className="text-[13px] font-semibold text-[#F3F4F6]">
                {tx('Slam these items now', 'Ghép đồ ngay')}
              </h3>
              {result.slamRecommendations.length === 0 ? (
                <div className="text-[12px] text-[#9CA3AF]">
                  {tx(
                    'Add at least 2 item components to see slam options.',
                    'Chưa đủ 2 mảnh trang bị để ghép thành đồ hoàn chỉnh.'
                  )}
                </div>
              ) : (
                <div className="">
                  {result.slamRecommendations.map((sl) => {
                    const itemObj = itemById.get(sl.itemApiName);
                    return (
                      <div
                        key={sl.itemApiName}
                        className="py-2.5 first:pt-0 last:pb-0 flex items-start justify-between gap-3"
                      >
                        <div className="flex items-start gap-2.5 min-w-0">
                          <ItemIcon itemId={sl.itemApiName} size="md" />
                          <div className="min-w-0">
                            <div className="flex items-baseline gap-2 flex-wrap">
                              <span className="text-[12px] font-semibold text-[#F3F4F6]">
                                {locName(itemObj) || sl.itemName}
                              </span>
                              <span className="text-[11px] text-[#9CA3AF]">
                                {tx('Give to', 'Gắn cho')} {sl.holderSuggestion}
                              </span>
                            </div>
                            <div className="text-[11px] text-[#9CA3AF] mt-0.5">
                              {cleanCopy(sl.reason)}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <ItemIcon itemId={sl.componentsUsed[0]} size="xs" />
                          <span className="text-[11px] text-[#848B98]">+</span>
                          <ItemIcon itemId={sl.componentsUsed[1]} size="xs" />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-[13px] font-semibold text-[#F3F4F6]">
                    {tx('Three comps to pivot into', '3 hướng chuyển đội hình')}
                  </h3>
                  <p className="text-[11px] text-[#9CA3AF]">
                    {tx(
                      'Fit score comes from the components you hold.',
                      'Điểm khớp tính từ các mảnh đồ bạn đang có.'
                    )}
                  </p>
                </div>
                <EstimateTag />
              </div>
              <div className="">
                {result.pivotLines.map((pv) => {
                  const foundComp = META_COMPS.find((c) => c.id === pv.compId);
                  const displayCompTitle = foundComp ? locName(foundComp) : pv.compName;
                  const copied = copiedId === foundComp?.id;
                  return (
                    <div
                      key={pv.compId}
                      className="py-2.5 first:pt-0 last:pb-0 flex flex-wrap items-center justify-between gap-2.5"
                    >
                      <div className="flex items-start gap-2.5 min-w-[240px] flex-1">
                        <MetallicTierBadge tier={pv.tier} size="sm" />
                        <div className="min-w-0">
                          <div className="flex items-baseline gap-2 flex-wrap">
                            <span className="text-[12px] font-semibold text-[#F3F4F6]">
                              {displayCompTitle}
                            </span>
                            {/* min(share of your pieces this comp uses, share of the comp you already hold): spot-pivot-fit.ts */}
                            <span
                              className="text-[11px] text-[#9CA3AF]"
                              title={tx(
                                'How much of this comp you already hold (champions and item components), counting only pieces it uses',
                                'Bạn đã có bao nhiêu phần của đội này (tướng và mảnh đồ), chỉ tính những thứ đội này dùng'
                              )}
                            >
                              {tx('Fit', 'Khớp')}{' '}
                              <span className="font-mono-num text-[#F3F4F6]">{pv.matchScore}%</span>
                            </span>
                          </div>
                          <div className="text-[11px] text-[#9CA3AF] mt-0.5">
                            {cleanCopy(pv.reason)}
                          </div>
                        </div>
                      </div>

                      {foundComp && (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleCopyComp(foundComp.id)}
                            className="h-7 px-2.5 rounded-[8px] bg-[#1F222B] hover:bg-[#262A34] text-[11px] font-medium text-[#E5E7EB] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
                          >
                            {copied && <CheckIcon className="w-3 h-3 text-[#E5E7EB]" />}
                            <span>
                              {copied ? tx('Copied', 'Đã chép') : tx('Copy code', 'Chép mã')}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenInBuilder(foundComp.units, displayCompTitle)}
                            className="btn-primary h-7 px-2.5 text-[11px]"
                          >
                            {tx('Open builder', 'Mở Xếp bài')}
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        ) : (
          <div className="py-10 text-center text-[12px] text-[#9CA3AF]">
            {/* One indicator per action: the button already spins, so this hint just stays */}
            {tx(
              'Select "Analyze spot" to get slam and pivot suggestions.',
              'Chọn "Phân tích thế trận" để nhận gợi ý ghép đồ và chuyển đội hình.'
            )}
          </div>
        )}
      </div>
    </div>
  );
};

const EstimateTag: React.FC = () => (
  <span className="text-[11px] text-[#848B98] underline decoration-dotted decoration-white/20 underline-offset-2 shrink-0">
    {tx('Estimate', 'Ước tính')}
  </span>
);
