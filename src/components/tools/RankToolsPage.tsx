import { ChampionImage } from '../common/ChampionImage';
import React, { Suspense, lazy, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { playableChampions, traitByName } from '../../data/gameData';
import { POOL_SIZE_BY_COST, SHOP_ODDS_BY_LEVEL } from '../../lib/tft-shop';
import type { BoardUnit } from '../../types/tft';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { ChampPortrait } from '../common/ChampPortrait';
import { SpotAnalyzerTab } from './SpotAnalyzerTab';
import { AugmentPickerTab } from './AugmentPickerTab';
import { TftSelect } from '../primitives/TftSelect';
import { TftSegmented } from '../primitives/TftSegmented';
import { TftSlider } from '../primitives/TftSlider';
import { tx } from '../../lib/i18n/tx';

// Set 19 tools pull in the Set 19 dataset chunk, so they load only when their sub-tab opens
const Set19ToolsTab = lazy(() => import('./Set19ToolsTab'));

export interface RankToolsPageProps {
  onOpenInBuilder: (units: BoardUnit[], title?: string) => void;
}

type ToolSubTab = 'spot' | 'augmentPicker' | 'odds' | 'set19';

const Num: React.FC<{ children: React.ReactNode; className?: string }> = ({
  children,
  className = '',
}) => <span className={`font-mono-num ${className}`}>{children}</span>;

export const RankToolsPage: React.FC<RankToolsPageProps> = ({ onOpenInBuilder }) => {
  useLanguage();
  const [subTab, setSubTab] = useState<ToolSubTab>('odds');

  // Roll odds first: it is exact math and the tool players reach for most.
  const toolTabs: ReadonlyArray<{ value: ToolSubTab; label: string; hint: string }> = [
    {
      value: 'odds',
      label: tx('Roll odds', 'Xác suất roll'),
      hint: tx(
        'Chance to hit a champion for the gold you roll, from shop odds and the shared pool.',
        'Khả năng ra tướng với số vàng bạn roll, tính từ tỉ lệ cửa hàng và bể tướng chung.'
      ),
    },
    {
      value: 'augmentPicker',
      label: tx('Augment picker', 'Chọn lõi'),
      hint: tx(
        'Add the three augments you are offered to see which one fits your stage and comp.',
        'Thêm 3 lõi đang được đề xuất để xem lõi nào hợp vòng chơi và đội hình của bạn.'
      ),
    },
    {
      value: 'spot',
      label: tx('Spot check', 'Phân tích thế trận'),
      hint: tx(
        'Enter your stage, gold, HP and board to see whether to roll, level or save.',
        'Nhập vòng, vàng, máu và đội hình để xem nên roll, lên cấp hay giữ vàng.'
      ),
    },
    {
      value: 'set19',
      label: tx('Set 19', 'Mùa 19'),
      hint: tx(
        'K/DA songs, Gu Feng scaling and unlock chains for Set 19.',
        'Bài hát K/DA, Cổ Phong theo cấp và chuỗi mở khóa của Mùa 19.'
      ),
    },
  ];
  const activeHint = toolTabs.find((tab) => tab.value === subTab)?.hint;

  return (
    <div className="space-y-4">
      {/* Page header, same pattern as the comps page: title, one line on what the active tool does */}
      <header className="space-y-3">
        <div>
          <h1 className="font-tft-display text-[22px] leading-tight text-[#F3F4F6]">{tx('Tools', 'Công cụ')}</h1>
          <p className="mt-1 text-[13px] text-[#9CA3AF]">{activeHint}</p>
        </div>
        <TftSegmented<ToolSubTab>
          value={subTab}
          onChange={setSubTab}
          size="md"
          ariaLabel={tx('Tools', 'Công cụ')}
          options={toolTabs.map(({ value, label }) => ({ value, label }))}
        />
      </header>

      {subTab === 'spot' && <SpotAnalyzerTab onOpenInBuilder={onOpenInBuilder} />}
      {subTab === 'augmentPicker' && <AugmentPickerTab />}
      {subTab === 'odds' && <RolldownCalculator />}
      {subTab === 'set19' && (
        <Suspense fallback={<div className="min-h-[320px]" aria-hidden="true" />}>
          <Set19ToolsTab />
        </Suspense>
      )}
    </div>
  );
};

/* ==================== ROLL ODDS CALCULATOR ==================== */

/** Units the shop can roll: costs 1–5. Cost-7 headliners are unlock rewards, never in the shared pool. */
const SHOP_CHAMPIONS = playableChampions.filter((c) => c.cost >= 1 && c.cost <= 5);

/**
 * Probability of hitting copies of one unit while rolling `gold`. Exact per-slot DP: every copy found
 * makes the next one rarer (fewer copies of the unit left, a smaller same-cost pool), so 3★ is 0% when
 * fewer copies remain than are needed. Unlockable units are left out of the shared same-cost pool,
 * because they only enter the shop of the player who unlocked them.
 */
function computeRollSimulation(
  level: number,
  cost: number,
  owned: number,
  contested: number,
  gold: number,
  /** The target itself is an unlockable: once unlocked, its copies are in your shop pool too */
  targetUnlockable = false
) {
  const tierOdds = (SHOP_ODDS_BY_LEVEL[level]?.[cost - 1] ?? 0) / 100;
  const totalCopies = POOL_SIZE_BY_COST[cost] ?? 0;
  const remainingTarget = Math.max(0, totalCopies - owned - contested);
  const champsOfCost = SHOP_CHAMPIONS.filter((c) => c.cost === cost && !c.unlockCondition).length;
  const pool0 = Math.max(0, (champsOfCost + (targetUnlockable ? 1 : 0)) * totalCopies - owned - contested);

  const rolls = Math.floor(gold / 2);
  const maxTrack = Math.min(9, remainingTarget);
  /** Chance one shop slot shows the target after k copies were already bought this roll-down. */
  const slotProb = (k: number) => {
    const left = remainingTarget - k;
    const pool = pool0 - k;
    return tierOdds > 0 && left > 0 && pool > 0 ? (tierOdds * left) / pool : 0;
  };

  let dist = Array<number>(maxTrack + 1).fill(0);
  dist[0] = 1;

  const totalSlots = rolls * 5;
  const curve: { gold: number; p1: number; p2Star: number; p3Star: number }[] = [
    { gold: 0, p1: 0, p2Star: 0, p3Star: 0 },
  ];

  const needFor2Star = Math.max(0, 3 - owned);
  const needFor3Star = Math.max(0, 9 - owned);
  const sumAtLeast = (target: number) =>
    target <= 0 ? 1 : target > maxTrack ? 0 : dist.slice(target).reduce((a, b) => a + b, 0);

  for (let s = 1; s <= totalSlots; s++) {
    const next = Array<number>(maxTrack + 1).fill(0);
    for (let k = 0; k <= maxTrack; k++) {
      if (dist[k] === 0) continue;
      const pHit = k < maxTrack ? slotProb(k) : 0;
      next[k] += dist[k] * (1 - pHit);
      if (pHit > 0) next[k + 1] += dist[k] * pHit;
    }
    dist = next;

    if (s % 5 === 0) {
      curve.push({
        gold: (s / 5) * 2,
        p1: Number((sumAtLeast(1) * 100).toFixed(1)),
        p2Star: Number((sumAtLeast(needFor2Star) * 100).toFixed(1)),
        p3Star: Number((sumAtLeast(needFor3Star) * 100).toFixed(1)),
      });
    }
  }

  const final = curve[curve.length - 1] ?? { gold: 0, p1: 0, p2Star: 0, p3Star: 0 };
  const expectedCopies = dist.reduce((acc, p, k) => acc + p * k, 0);

  return {
    tierOddsPct: Number((tierOdds * 100).toFixed(1)),
    remainingTarget,
    totalCopies,
    rolls,
    expectedCopies: Number(expectedCopies.toFixed(2)),
    final,
    curve,
  };
}

const SERIES = {
  p1: { color: '#9CA3AF', width: 2 },
  p2Star: { color: '#2DD4BF', width: 2 },
  p3Star: { color: '#F5A623', width: 2 },
} as const;

const RolldownCalculator: React.FC = () => {
  const { locName } = useLanguage();
  const [level, setLevel] = useState(8);
  // Default to a 4-cost unit of the active set (the classic Lv 8 roll-down target)
  const [targetChampId, setTargetChampId] = useState(
    () => (SHOP_CHAMPIONS.find((c) => c.cost === 4) ?? SHOP_CHAMPIONS[0]).apiName
  );
  const [owned, setOwned] = useState(1);
  const [contested, setContested] = useState(2);
  const [gold, setGold] = useState(50);

  const targetChamp = useMemo(
    () => SHOP_CHAMPIONS.find((c) => c.apiName === targetChampId) ?? SHOP_CHAMPIONS[0],
    [targetChampId]
  );

  // 'Held by others' can't exceed what's left after your copies: switching to a smaller pool or raising
  // 'owned' used to leave it past the slider max and feed an impossible count into the math
  const contestedEff = Math.min(contested, Math.max(0, (POOL_SIZE_BY_COST[targetChamp.cost] ?? 0) - owned));

  const sim = useMemo(
    () => computeRollSimulation(level, targetChamp.cost, owned, contestedEff, gold, Boolean(targetChamp.unlockCondition)),
    [level, targetChamp.cost, owned, contestedEff, gold, targetChamp.unlockCondition]
  );

  const nextLevelSim = useMemo(
    () =>
      level < 10
        ? computeRollSimulation(
            level + 1,
            targetChamp.cost,
            owned,
            contestedEff,
            Math.max(0, gold - 24),
            Boolean(targetChamp.unlockCondition)
          )
        : null,
    [level, targetChamp.cost, owned, contestedEff, gold, targetChamp.unlockCondition]
  );

  const goldSuffix = tx('g', 'v');
  const levelWord = tx('Lv', 'Cấp');
  const svgW = 540;
  const svgH = 148;
  // The chart scales its viewBox to fit (about 0.6x on a phone), so axis labels are sized in
  // viewBox units that come out at 12px on screen whatever the chart's rendered size.
  const chartRef = useRef<SVGSVGElement>(null);
  const [chartScale, setChartScale] = useState(1);
  useLayoutEffect(() => {
    const el = chartRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const measure = () => {
      const { width, height } = el.getBoundingClientRect();
      if (width > 0 && height > 0) setChartScale(Math.min(width / svgW, height / svgH));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const labelSize = Math.round(12 / chartScale);
  const maxG = Math.max(gold, 2);
  const padTop = 10;
  const padBottom = Math.max(18, labelSize + 6);
  const plotH = svgH - padTop - padBottom;

  const toPath = (key: 'p1' | 'p2Star' | 'p3Star') =>
    sim.curve
      .map((pt, idx) => {
        const x = (pt.gold / maxG) * svgW;
        const y = svgH - padBottom - (pt[key] / 100) * plotH;
        return `${idx === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');

  const champOptions = useMemo(
    () =>
      SHOP_CHAMPIONS.map((c) => {
        const traits = c.traits.map((tn) => locName(traitByName.get(tn)) || tn).join(' / ');
        const text = `${c.cost}${goldSuffix} · ${locName(c)} · ${traits}`;
        return {
          value: c.apiName,
          label: text,
          textLabel: text,
          icon: (
            <ChampionImage
              championId={c.apiName}
              kind="square"
              alt=""
              loading="lazy"
              className="w-5 h-5 rounded-[4px] object-cover"
            />
          ),
        };
      }),
    [locName, goldSuffix]
  );

  const kpis: { key: string; label: string; value: string; color: string }[] = [
    {
      key: 'p1',
      label: tx('At least 1 copy', 'Ít nhất 1 bản'),
      value: `${sim.final.p1}%`,
      color: SERIES.p1.color,
    },
    {
      key: 'p2',
      label: tx('2★ (3 copies)', 'Lên 2★ (3 bản)'),
      value: `${sim.final.p2Star}%`,
      color: SERIES.p2Star.color,
    },
    {
      key: 'p3',
      label: tx('3★ (9 copies)', 'Lên 3★ (9 bản)'),
      value: `${sim.final.p3Star}%`,
      color: SERIES.p3Star.color,
    },
    {
      key: 'exp',
      label: tx('Expected copies', 'Số bản kỳ vọng'),
      value: String(sim.expectedCopies),
      color: 'transparent',
    },
  ];

  const rollBetter = nextLevelSim ? sim.final.p2Star >= nextLevelSim.final.p2Star : true;

  return (
    <div className="bg-[#181B22] rounded-[10px] grid grid-cols-1 xl:grid-cols-12 items-start">
      <div className="xl:col-span-5 p-4 space-y-4">
        <h2 className="text-[13px] font-semibold text-[#F3F4F6]">
          {tx('Roll settings', 'Thông số roll')}
        </h2>

        <div className="space-y-1">
          <label className="block text-[11px] text-[#9CA3AF]">
            {tx('Target champion', 'Tướng mục tiêu')}
          </label>
          <TftSelect
            value={targetChampId}
            onChange={setTargetChampId}
            ariaLabel={tx('Target champion', 'Tướng mục tiêu')}
            size="sm"
            className="w-full justify-between"
            options={champOptions}
          />
        </div>

        <div className="space-y-1">
          <div className="text-[11px] text-[#9CA3AF]">{tx('Level', 'Cấp độ')}</div>
          <TftSegmented
            fullWidth
            size="sm"
            ariaLabel={tx('Level', 'Cấp độ')}
            value={String(level)}
            onChange={(v) => setLevel(Number(v))}
            options={[3, 4, 5, 6, 7, 8, 9, 10].map((lv) => ({
              value: String(lv),
              label: <Num>{lv}</Num>,
            }))}
          />
        </div>

        <div className="space-y-1">
          <div className="flex items-baseline justify-between gap-2 text-[11px]">
            <span className="text-[#9CA3AF]">{tx('Gold to roll', 'Số vàng roll')}</span>
            <span className="text-[12px] text-[#F3F4F6]">
              <Num>
                {gold}
                {goldSuffix}
              </Num>{' '}
              <span className="text-[#9CA3AF]">
                (<Num>{sim.rolls}</Num> {tx('rolls', 'lượt')})
              </span>
            </span>
          </div>
          <TftSlider
            min={4}
            max={100}
            step={2}
            value={gold}
            ariaLabel={tx('Gold to roll', 'Số vàng roll')}
            onChange={setGold}
          />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1">
            <div className="flex items-baseline justify-between text-[11px]">
              <span className="text-[#9CA3AF]">{tx('Copies owned', 'Đã có')}</span>
              <Num className="text-[12px] text-[#F3F4F6]">{owned}</Num>
            </div>
            <TftSlider
              min={0}
              max={8}
              value={owned}
              ariaLabel={tx('Copies owned', 'Đã có')}
              onChange={setOwned}
            />
          </div>
          <div className="space-y-1">
            <div className="flex items-baseline justify-between text-[11px]">
              <span className="text-[#9CA3AF]">{tx('Held by others', 'Nhà khác giữ')}</span>
              <Num className="text-[12px] text-[#F3F4F6]">{contestedEff}</Num>
            </div>
            <TftSlider
              min={0}
              max={Math.max(0, sim.totalCopies - owned)}
              value={contestedEff}
              ariaLabel={tx('Held by others', 'Nhà khác giữ')}
              onChange={setContested}
            />
          </div>
        </div>

        <div className="pt-3 flex items-center gap-3">
          <ChampPortrait champId={targetChamp.apiName} size="xs" />
          <div className="text-[12px] space-y-0.5 min-w-0">
            <div className="font-semibold text-[#F3F4F6]">
              {locName(targetChamp)}: <Num>{sim.remainingTarget}</Num>/<Num>{sim.totalCopies}</Num>{' '}
              {tx('copies left in the pool', 'bản còn trong bể')}
            </div>
            <div className="text-[#9CA3AF]">
              {tx('Shop odds', 'Tỉ lệ cửa hàng')} (
              <Num>
                {targetChamp.cost}
                {goldSuffix}
              </Num>
              , {levelWord} <Num>{level}</Num>): <Num className="text-[#F3F4F6]">{sim.tierOddsPct}%</Num>
            </div>
          </div>
        </div>
      </div>

      <div className="xl:col-span-7 p-4 space-y-4">
        <h2 className="text-[13px] font-semibold text-[#F3F4F6]">
          {tx('Result', 'Kết quả')}
        </h2>

        <div className="flex flex-wrap gap-x-8 gap-y-3">
          {kpis.map((k) => (
            <div key={k.key}>
              <div className="flex items-center gap-1.5 text-[11px] text-[#9CA3AF]">
                {k.color !== 'transparent' && (
                  <span
                    aria-hidden="true"
                    className="w-3 h-[2px] rounded-[1px] shrink-0"
                    style={{ backgroundColor: k.color }}
                  />
                )}
                {k.label}
              </div>
              <div className="font-mono-num text-[16px] font-semibold text-[#F3F4F6] mt-0.5">
                {k.value}
              </div>
            </div>
          ))}
        </div>

        <div>
          <div className="text-[12px] text-[#D1D5DB] mb-1.5">
            {tx('Probability by gold spent (0 to {gold})', 'Xác suất theo số vàng đã roll (0 đến {gold})', {
              gold: `${gold}${tx('g', 'v')}`,
            })}
          </div>
          <svg
            ref={chartRef}
            viewBox={`0 0 ${svgW} ${svgH}`}
            className="w-full h-36 block"
            role="img"
            aria-label={tx('Probability curve', 'Đường xác suất')}
          >
            {[0, 25, 50, 75, 100].map((pct) => {
              const y = svgH - padBottom - (pct / 100) * plotH;
              return (
                <g key={pct}>
                  <line
                    x1={0}
                    y1={y}
                    x2={svgW}
                    y2={y}
                    stroke="#262A34"
                    strokeDasharray={pct === 0 ? undefined : '3 3'}
                  />
                  {pct > 0 && (
                    <text x={4} y={y - 3} fill="#848B98" fontSize={labelSize}>
                      {pct}%
                    </text>
                  )}
                </g>
              );
            })}
            {[0, Math.round(gold / 2), gold].map((gTick, idx) => {
              const x = idx === 0 ? 4 : idx === 2 ? svgW - 4 : (gTick / maxG) * svgW;
              const anchor = idx === 0 ? 'start' : idx === 2 ? 'end' : 'middle';
              return (
                <text
                  key={`${gTick}-${idx}`}
                  x={x}
                  y={svgH - 4}
                  textAnchor={anchor}
                  fill="#848B98"
                  fontSize={labelSize}
                 
                >
                  {gTick}
                  {goldSuffix}
                </text>
              );
            })}
            {(['p1', 'p2Star', 'p3Star'] as const).map((key) => (
              <path
                key={key}
                d={toPath(key)}
                fill="none"
                stroke={SERIES[key].color}
                strokeWidth={SERIES[key].width}
              />
            ))}
          </svg>
        </div>

        {nextLevelSim && (
          <div className="pt-3 flex flex-wrap items-center justify-between gap-3">
            <div className="text-[12px] space-y-0.5 min-w-0">
              <div className="font-semibold text-[#F3F4F6]">
                {tx(
                  'Roll at Lv {level} or level to {nextLevel} first',
                  'Roll ở cấp {level} hay lên cấp {nextLevel} rồi roll',
                  { level, nextLevel: level + 1 }
                )}
              </div>
              <div className="text-[#9CA3AF]">
                {levelWord} <Num>{level}</Num>:{' '}
                <Num className="text-[#F3F4F6]">{sim.final.p2Star}%</Num> {tx('for 2★', 'lên 2★')}
                {' · '}
                {levelWord} <Num>{level + 1}</Num>:{' '}
                <Num className="text-[#F3F4F6]">{nextLevelSim.final.p2Star}%</Num>{' '}
                {tx('for 2★', 'lên 2★')}
                {' · '}
                {tx('assumes 24g to level', 'giả định tốn 24v để lên cấp')}
              </div>
            </div>
            <span className="text-[13px] font-semibold shrink-0 text-[#F5A623]">
              {rollBetter
                ? tx('Roll at Lv {level}', 'Nên roll ở cấp {level}', { level })
                : tx('Level to {nextLevel}', 'Nên lên cấp {nextLevel}', { nextLevel: level + 1 })}
            </span>
          </div>
        )}

        <p className="text-[11px] text-[#848B98]">
          {tx(
            'Uses Riot shop odds and pool sizes. Copies other players buy during your roll are not counted.',
            'Dùng tỉ lệ cửa hàng và kích thước bể tướng của Riot. Không tính các bản người khác mua trong lúc bạn roll.'
          )}
        </p>
      </div>
    </div>
  );
};
