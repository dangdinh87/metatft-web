/**
 * /tools → "Mùa 19": three small tools over the provisional PBE dataset (K/DA songs, Cổ Phong
 * scaling, unlock chains). Every number is read from the dataset's own description text
 * (lib/set19/set19-tools.ts), so nothing here goes stale when Riot retunes a breakpoint.
 * Lazy chunk: the Set 19 dataset is fetched when this sub-tab opens, not with the tools page.
 */
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { getCostColor } from '../../data/gameData';
import { loadSetBundle, loadedSetBundle } from '../../data/set-datasets';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { buildSitePath } from '../../lib/seo/site-routes';
import { squareSrc } from '../../lib/set19/set19-art';
import {
  buildGuFeng,
  buildKda,
  buildUnlockChains,
  formatAmount,
  guFengTerms,
  kdaResult,
  type ChainChamp,
  type ChainTrait,
  type GuFengData,
  type KdaData,
  type UnlockChains,
  type UnlockGroup,
  type UnlockStep,
} from '../../lib/set19/set19-tools';
import type { TftSetDataset } from '../../types/tft';
import { TftStatIcon } from '../common/TftIcons';
import { TftSegmented } from '../primitives/TftSegmented';
import { TftSlider } from '../primitives/TftSlider';
import { TacticalStateView } from '../primitives/TacticalStateView';
import { DelayedReveal, LoadingStatus, Skeleton, SkeletonLine } from '../primitives/loading-states';
import { TraitCrest, artFallback, followSet19Link } from '../set19/set19-ui';

const SET19 = 19;

function useSet19Dataset() {
  const [dataset, setDataset] = useState<TftSetDataset | undefined>(() => loadedSetBundle(SET19)?.data);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (dataset) return;
    let alive = true;
    loadSetBundle(SET19)
      .then((bundle) => {
        if (!alive) return;
        if (bundle) setDataset(bundle.data);
        else setFailed(true);
      })
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [dataset, attempt]);

  const retry = useCallback(() => {
    setFailed(false);
    setAttempt((n) => n + 1);
  }, []);
  return { dataset, failed, retry };
}

const Num = ({ children, className = '' }: { children: ReactNode; className?: string }) => (
  <span className={`font-mono-num ${className}`}>{children}</span>
);

/** Self-hosted square portrait with the cost color as a 1px ring (same as the band lists on /set-19). */
function Portrait({ champ, en, size }: { champ: ChainChamp; en: boolean; size: number }) {
  const name = en ? champ.nameEn : champ.name;
  return (
    <img
      src={squareSrc(champ.apiName)}
      alt={name}
      title={name}
      width={size}
      height={size}
      loading="lazy"
      decoding="async"
      draggable={false}
      onError={artFallback(champ.squareIcon)}
      className="shrink-0 rounded-[6px] bg-[#1F222B] object-cover"
      style={{ width: size, height: size, boxShadow: `0 0 0 1px ${getCostColor(champ.cost).border}` }}
    />
  );
}

function ToolSection({ id, title, sub, children }: { id: string; title: string; sub: string; children: ReactNode }) {
  return (
    <section className="border-t border-white/[0.06] pt-6 first-of-type:border-t-0 first-of-type:pt-0" aria-labelledby={id}>
      <h2 id={id} className="text-[15px] font-semibold text-[#F3F4F6]">
        {title}
      </h2>
      <p className="mt-1 max-w-[720px] text-[12.5px] leading-snug text-[#9CA3AF]">{sub}</p>
      <div className="mt-4">{children}</div>
    </section>
  );
}

/* ==================== K/DA song calculator ==================== */

const STAR_OPTIONS = [
  { value: '0', label: <Num>—</Num> },
  { value: '1', label: <Num>1★</Num> },
  { value: '2', label: <Num>2★</Num> },
  { value: '3', label: <Num>3★</Num> },
];

function KdaCalculator({ data, en }: { data: KdaData; en: boolean }) {
  const [levels, setLevels] = useState<Record<string, number>>({});
  const result = useMemo(
    () => kdaResult(data.songs, data.roster.map((c) => levels[c.apiName] ?? 0)),
    [data, levels]
  );
  const setStars = (apiName: string, value: string) => setLevels((prev) => ({ ...prev, [apiName]: Number(value) }));

  return (
    <div className="grid gap-x-12 gap-y-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <div className="min-w-0">
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="text-[13px] font-semibold text-[#F3F4F6]">{tx('Your K/DA team', 'Đội K/DA của bạn')}</h3>
          {result.champions > 0 && (
            <button
              type="button"
              onClick={() => setLevels({})}
              className="cursor-pointer text-[12px] text-[#9CA3AF] outline-none hover:text-[#F3F4F6] focus-visible:text-[#F3F4F6]"
            >
              {tx('Reset', 'Đặt lại')}
            </button>
          )}
        </div>
        <ul className="mt-2">
          {data.roster.map((c) => {
            const name = en ? c.nameEn || c.name : c.name;
            const condition = en ? c.unlockConditionEn || c.unlockCondition : c.unlockCondition;
            return (
              <li key={c.apiName} className="flex items-center gap-3 border-b border-white/[0.06] py-2">
                <Portrait
                  champ={{ apiName: c.apiName, name: c.name, nameEn: c.nameEn || c.name, cost: c.cost, squareIcon: c.squareIcon || c.tileIcon }}
                  en={en}
                  size={36}
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-semibold text-[#F3F4F6]">{name}</p>
                  <p className="truncate text-[11px] text-[#848B98]">
                    {tx('{n} gold', '{n} vàng', { n: c.cost })}
                    {condition && (
                      <>
                        {' · '}
                        <span
                          title={condition}
                          className="cursor-help underline decoration-dotted decoration-white/20 underline-offset-2"
                        >
                          {tx('Unlock quest', 'Cần mở khóa')}
                        </span>
                      </>
                    )}
                  </p>
                </div>
                <TftSegmented
                  size="xs"
                  ariaLabel={tx('{name} star level', 'Cấp sao {name}', { name })}
                  value={String(levels[c.apiName] ?? 0)}
                  onChange={(v) => setStars(c.apiName, v)}
                  options={STAR_OPTIONS}
                />
              </li>
            );
          })}
        </ul>
      </div>

      <div className="min-w-0">
        <div className="flex flex-wrap gap-x-8 gap-y-3">
          <div>
            <div className="text-[11px] text-[#9CA3AF]">{tx('Total star levels', 'Tổng cấp sao')}</div>
            <Num className="mt-0.5 block text-[16px] font-semibold text-[#F3F4F6]">{result.totalStars}</Num>
          </div>
          <div>
            <div className="text-[11px] text-[#9CA3AF]">{tx('K/DA champions', 'Tướng K/DA')}</div>
            <Num className="mt-0.5 block text-[16px] font-semibold text-[#F3F4F6]">{result.champions}</Num>
          </div>
          <div>
            <div className="text-[11px] text-[#9CA3AF]">{tx('Songs playing', 'Bài đang phát')}</div>
            <Num className="mt-0.5 block text-[16px] font-semibold text-[#F3F4F6]">
              {result.active.length}/{data.songs.length}
            </Num>
          </div>
        </div>

        <p className="mt-3 text-[12.5px] text-[#9CA3AF]" aria-live="polite">
          {result.next
            ? tx(
                'Next song: {name}, needs {n} stars ({m} more).',
                'Bài tiếp theo: {name}, cần {n} sao (thiếu {m}).',
                { name: result.next.name || result.next.effect, n: result.next.stars, m: result.starsToNext }
              )
            : tx('Every song is playing.', 'Tất cả các bài đều đang phát.')}
        </p>

        <ol className="mt-2">
          {data.songs.map((s) => {
            const on = s.stars <= result.totalStars;
            return (
              <li key={s.stars} className="flex gap-3 border-b border-white/[0.06] py-2.5">
                <Num className={`w-7 shrink-0 text-[13px] ${on ? 'text-[#F3F4F6]' : 'text-[#848B98]'}`}>{s.stars}</Num>
                <div className="min-w-0 flex-1">
                  <p className={`flex items-center gap-1.5 text-[13px] font-semibold ${on ? 'text-[#F3F4F6]' : 'text-[#848B98]'}`}>
                    {s.name || tx('Song', 'Bài hát')}
                    {on && (
                      <svg viewBox="0 0 16 16" width="12" height="12" fill="none" aria-label={tx('Playing', 'Đang phát')} role="img">
                        <path d="M3.5 8.5l3 3 6-7" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    )}
                  </p>
                  <p className={`mt-0.5 text-[12.5px] leading-snug ${on ? 'text-[#C9CDD4]' : 'text-[#848B98]'}`}>{s.effect}</p>
                </div>
              </li>
            );
          })}
        </ol>
        <p className="mt-3 text-[11px] text-[#848B98]">
          {tx(
            'Songs unlock by the team’s total star levels, not by champion count. Each champion counts once.',
            'Bài hát mở theo tổng cấp sao của cả đội, không theo số tướng. Mỗi tướng chỉ tính một lần.'
          )}
        </p>
      </div>
    </div>
  );
}

/* ==================== Cổ Phong scaling ==================== */

const MAX_LEVEL = 11;

function GuFengScaling({ data }: { data: GuFengData }) {
  const defaultTier = data.units[0] ?? 2;
  const [tier, setTier] = useState(String(defaultTier));
  const [level, setLevel] = useState(8);
  const tierNum = Number(tier);
  const terms = useMemo(() => guFengTerms(data, tierNum), [data, tierNum]);
  const tierLine = data.tiers.filter((t) => t.units <= tierNum && !t.terms.length).pop();
  const topTier = data.units[data.units.length - 1];
  const needsScroll = level === MAX_LEVEL && tierNum < topTier;

  return (
    <div className="grid gap-x-12 gap-y-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <div className="min-w-0 space-y-4">
        <div className="space-y-1">
          <div className="text-[11px] text-[#9CA3AF]">{tx('Active tier (Gu Feng champions)', 'Mốc đang bật (số tướng Cổ Phong)')}</div>
          <TftSegmented
            fullWidth
            size="sm"
            ariaLabel={tx('Active tier', 'Mốc đang bật')}
            value={tier}
            onChange={setTier}
            options={data.units.map((u) => ({ value: String(u), label: <Num>{u}</Num> }))}
          />
        </div>
        <div className="space-y-1">
          <div className="flex items-baseline justify-between gap-2 text-[11px]">
            <span className="text-[#9CA3AF]">{tx('Player level', 'Cấp người chơi')}</span>
            <Num className="text-[12px] text-[#F3F4F6]">{level}</Num>
          </div>
          <TftSlider
            min={1}
            max={MAX_LEVEL}
            value={level}
            ariaLabel={tx('Player level', 'Cấp người chơi')}
            valueText={tx('Level {n}', 'Cấp {n}', { n: level })}
            onChange={setLevel}
          />
          {/* Level numbers under each tick (the track is inset 7px, same as the slider) */}
          <div className="relative mx-[7px] h-3 font-mono-num text-[10px] text-[#848B98]" aria-hidden="true">
            {Array.from({ length: MAX_LEVEL }, (_, i) => (
              <span
                key={i}
                className={`absolute -translate-x-1/2 ${i + 1 === level ? 'text-[#F3F4F6]' : ''}`}
                style={{ left: `${(i / (MAX_LEVEL - 1)) * 100}%` }}
              >
                {i + 1}
              </span>
            ))}
          </div>
        </div>
        <p className={`text-[12px] leading-snug ${needsScroll ? 'text-[#D1D5DB]' : 'text-[#848B98]'}`}>
          {needsScroll
            ? tx(
                'Level 11 only exists on the Scroll path of tier {t}. Pick tier {t} to see what it means.',
                'Cấp 11 chỉ có ở con đường Cuộn Thư của mốc {t}. Chọn mốc {t} để xem ý nghĩa của nó.',
                { t: topTier }
              )
            : tx(
                'Level 11 is only reachable through the dangerous Scroll path at tier {t}.',
                'Cấp 11 chỉ đạt được qua con đường Cuộn Thư nguy hiểm ở mốc {t}.',
                { t: topTier }
              )}
        </p>
      </div>

      <div className="min-w-0">
        <ul>
          {terms.map((t) => (
            <li key={t.label} className="flex items-center gap-3 border-b border-white/[0.06] py-2.5">
              <span className="flex w-10 shrink-0 items-center gap-0.5">
                {t.icons.map((icon) => (
                  <TftStatIcon key={icon} stat={icon} className="h-4 w-4" />
                ))}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-semibold text-[#F3F4F6]">{t.label}</p>
                <p className="text-[11px] text-[#848B98]">
                  <Num>
                    {formatAmount(t.amount)}
                    {t.percent ? '%' : ''}
                  </Num>{' '}
                  × {tx('level', 'cấp')} <Num>{level}</Num>
                </p>
              </div>
              <Num className="text-[16px] font-semibold text-[#F3F4F6]">
                +{formatAmount(t.amount * level)}
                {t.percent ? '%' : ''}
              </Num>
            </li>
          ))}
        </ul>
        {tierLine && (
          <p className="mt-3 text-[12.5px] leading-snug text-[#B6BBC6]">
            <Num className="text-[#9CA3AF]">({tierLine.units})</Num> {tierLine.text}
          </p>
        )}
        <p className="mt-3 text-[11px] text-[#848B98]">
          {tx(
            'Each tier adds to the one below. Applies to every {trait} champion on your board.',
            'Mỗi mốc cộng dồn lên mốc dưới. Áp dụng cho mọi tướng {trait} trên bàn đấu.',
            { trait: data.traitName }
          )}
        </p>
      </div>
    </div>
  );
}

/* ==================== Unlock chains ==================== */

function ReqNode({ champ, trait, en }: { champ?: ChainChamp; trait?: ChainTrait; en: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-[12px] text-[#C9CDD4]">
      {champ ? <Portrait champ={champ} en={en} size={28} /> : <TraitCrest icon={trait?.icon ?? null} size={22} />}
      <span>{champ ? (en ? champ.nameEn : champ.name) : en ? trait?.nameEn : trait?.name}</span>
    </span>
  );
}

function StepRow({ step, en }: { step: UnlockStep; en: boolean }) {
  return (
    <li className={step.depth > 0 ? 'border-l border-white/[0.1] pl-3' : undefined}>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:gap-3">
        {!step.implicit && (
          <>
            <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1.5 sm:w-[150px]">
              {step.reqChamps.map((c) => (
                <ReqNode key={c.apiName} champ={c} en={en} />
              ))}
              {step.reqTraits.map((t) => (
                <ReqNode key={t.name} trait={t} en={en} />
              ))}
            </div>
            <span aria-hidden="true" className="text-[13px] leading-4 text-[#848B98] sm:leading-[28px]">
              <span className="sm:hidden">↓</span>
              <span className="hidden sm:inline">→</span>
            </span>
          </>
        )}
        <ul className="min-w-0 flex-1 space-y-2.5">
          {step.links.map((l) => (
            <li key={l.champ.apiName} className="flex gap-2.5">
              <Portrait champ={l.champ} en={en} size={36} />
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-semibold text-[#F3F4F6]">
                  {en ? l.champ.nameEn : l.champ.name}{' '}
                  <span className="font-normal text-[#848B98]">{tx('{n} gold', '{n} vàng', { n: l.champ.cost })}</span>
                </p>
                <p className="mt-0.5 text-[12.5px] leading-snug text-[#AEB3BF]">
                  {l.level !== null && (
                    <>
                      <Num className="text-[#9CA3AF]">
                        {tx('Lv', 'Cấp')} {l.level}
                      </Num>
                      {' · '}
                    </>
                  )}
                  {en ? l.textEn : l.text}
                </p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </li>
  );
}

function GroupBlock({ group, en }: { group: UnlockGroup; en: boolean }) {
  return (
    <section className="min-w-0 border-b border-white/[0.06] py-4" aria-label={en ? group.trait.nameEn : group.trait.name}>
      <div className="flex items-center gap-2">
        <TraitCrest icon={group.trait.icon} size={22} />
        <h3 className="text-[14px] font-semibold text-[#F3F4F6]">{en ? group.trait.nameEn : group.trait.name}</h3>
        <Num className="text-[12px] text-[#848B98]">{group.count}</Num>
      </div>
      <ul className="mt-3 space-y-4">
        {group.steps.map((step, i) => (
          <StepRow key={i} step={step} en={en} />
        ))}
      </ul>
    </section>
  );
}

function UnlockChainsList({ chains, en }: { chains: UnlockChains; en: boolean }) {
  const { locale } = useLanguage();
  const href = buildSitePath({ lang: locale, tab: 'comps', detail: null, set19: true }).pathname;
  return (
    <>
      <div className="grid gap-x-12 lg:grid-cols-2">
        {chains.groups.map((g) => (
          <GroupBlock key={g.trait.name} group={g} en={en} />
        ))}
      </div>
      {chains.standalone > 0 && (
        <p className="mt-4 text-[12px] text-[#848B98]">
          {tx(
            '{n} more champions have a quest that names no champion or trait.',
            '{n} tướng khác có nhiệm vụ không nhắc đến tướng hay tộc/hệ nào.',
            { n: chains.standalone }
          )}{' '}
          <a href={href} onClick={(e) => followSet19Link(e)} className="text-[#9CA3AF] underline decoration-white/20 underline-offset-2 hover:text-[#F3F4F6]">
            {tx('Full unlock list', 'Danh sách mở khóa đầy đủ')}
          </a>
        </p>
      )}
    </>
  );
}

/* ==================== Tab ==================== */

function ToolsSkeleton() {
  return (
    <DelayedReveal className="space-y-8">
      {[0, 1].map((i) => (
        <div key={i} className="space-y-3">
          <Skeleton className="h-4 w-48" />
          <SkeletonLine className="w-2/3" />
          <Skeleton className="h-[220px] w-full" />
        </div>
      ))}
    </DelayedReveal>
  );
}

export default function Set19ToolsTab() {
  const { locale } = useLanguage();
  const en = locale !== 'vi';
  const { dataset, failed, retry } = useSet19Dataset();
  const kda = useMemo(() => (dataset ? buildKda(dataset, en) : null), [dataset, en]);
  const guFeng = useMemo(() => (dataset ? buildGuFeng(dataset, en) : null), [dataset, en]);
  const chains = useMemo(() => (dataset ? buildUnlockChains(dataset) : null), [dataset]);

  return (
    <div className="space-y-6">
      <p className="text-[12px] text-[#848B98]">
        <span
          title={tx(
            'Numbers come from the Set 19 test server and can change before launch.',
            'Số liệu lấy từ máy chủ thử nghiệm Mùa 19, có thể đổi trước khi ra mắt.'
          )}
          className="cursor-help underline decoration-dotted decoration-white/20 underline-offset-2"
        >
          {tx('PBE data, provisional', 'Dữ liệu PBE, tạm tính')}
        </span>
        {' · '}
        {tx('Read from the in-game descriptions.', 'Đọc từ mô tả trong game.')}
      </p>

      {failed && !dataset ? (
        <TacticalStateView
          variant="error"
          title={tx('Could not load the Set 19 data', 'Không tải được dữ liệu Mùa 19')}
          subtitle={tx('Check your connection and try again.', 'Kiểm tra kết nối rồi thử lại.')}
          actionLabel={tx('Try again', 'Thử lại')}
          onAction={retry}
        />
      ) : !dataset ? (
        <>
          <ToolsSkeleton />
          <LoadingStatus label={tx('Loading Set 19 data', 'Đang tải dữ liệu Mùa 19')} />
        </>
      ) : (
        <>
          {kda && (
            <ToolSection
              id="s19-tool-kda"
              title={tx('K/DA song calculator', 'Tính bài hát K/DA')}
              sub={tx(
                'Pick the K/DA champions and their star level to see which songs play and how far the next one is.',
                'Chọn tướng K/DA và cấp sao để xem bài nào đang phát và còn thiếu bao nhiêu sao cho bài tiếp theo.'
              )}
            >
              <KdaCalculator data={kda} en={en} />
            </ToolSection>
          )}
          {guFeng && (
            <ToolSection
              id="s19-tool-gufeng"
              title={tx('Gu Feng scaling', 'Cổ Phong theo cấp')}
              sub={tx(
                'Stats every Gu Feng champion gains per player level, at each tier.',
                'Chỉ số mọi tướng Cổ Phong nhận được theo cấp người chơi, ở từng mốc.'
              )}
            >
              <GuFengScaling data={guFeng} />
            </ToolSection>
          )}
          {chains && chains.groups.length > 0 && (
            <ToolSection
              id="s19-tool-chains"
              title={tx('Unlock chains', 'Chuỗi mở khóa')}
              sub={tx(
                'Quests that name another champion or trait, grouped by trait. Left of the arrow is what the quest needs.',
                'Các nhiệm vụ nhắc đến tướng hoặc tộc/hệ khác, gom theo tộc/hệ. Bên trái mũi tên là thứ nhiệm vụ cần.'
              )}
            >
              <UnlockChainsList chains={chains} en={en} />
            </ToolSection>
          )}
        </>
      )}
    </div>
  );
}
