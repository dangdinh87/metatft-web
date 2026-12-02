import React from 'react';
import { champById, itemById } from '../../../data/gameData';
import { useLanguage } from '../../../lib/i18n/LanguageContext';
import { tx } from '../../../lib/i18n/tx';
import { ChampPortrait } from '../../common/ChampPortrait';
import { EntityLink } from '../../common/EntityLink';
import { TraitBadge } from '../../common/TraitBadge';
import { ItemTooltipTrigger, TraitTooltipTrigger } from '../../common/TftTooltip';
import type { ProfileFacts } from './profile-stats';
import { top4Streak } from './profile-stats';
import { PLACE_BG, PlaceChip } from './place-chip';

export interface ProfileLeak {
  title: string;
  evidence: string;
  fix: string;
}

interface Props {
  recent: number[];
  facts: ProfileFacts;
  /** Server analysis items that point at a real weakness (the "good" ones are left out) */
  leaks: ProfileLeak[];
  /** Localized comp name for a raw match comp name */
  compLabel: (raw: string) => string;
  /** 'form' = placements panel only, 'rest' = everything after it (phones put the match list between) */
  part?: 'all' | 'form' | 'rest';
}

const panel = 'anim-rise rounded-[12px] bg-[#181B22] p-4';
const title = 'text-[15px] font-bold text-[#F3F4F6]';
const avgCls = (v: number) => (v <= 3.5 ? 'text-[#D4A853]' : 'text-[#F3F4F6]');
const stagger = (i: number) => ({ ['--i' as string]: i }) as React.CSSProperties;

export const ProfileSidebar: React.FC<Props> = ({ recent, facts, leaks, compLabel, part = 'all' }) => {
  const { locName } = useLanguage();
  const counts = Array<number>(8).fill(0);
  for (const p of recent) if (p >= 1 && p <= 8) counts[p - 1] += 1;
  const max = Math.max(1, ...counts);
  const streak = top4Streak(recent);

  const styleRows: Array<{ label: string; value: string; pct: number }> = [];
  if (facts.level9Pct !== null)
    styleRows.push({ label: tx('Reached level 9+', 'Lên cấp 9 trở lên'), value: `${facts.level9Pct}%`, pct: facts.level9Pct });
  if (facts.avgLevel !== null)
    styleRows.push({
      label: tx('Average final level', 'Cấp trung bình cuối trận'),
      value: facts.avgLevel.toFixed(1),
      pct: ((facts.avgLevel - 6) / 4) * 100,
    });
  if (facts.avgGoldLeft !== null)
    styleRows.push({
      label: tx('Average gold left', 'Vàng dư trung bình'),
      value: tx('{n} gold', '{n} vàng', { n: Math.round(facts.avgGoldLeft) }),
      pct: (facts.avgGoldLeft / 30) * 100,
    });
  if (facts.games > 0)
    styleRows.push({
      label: tx('Different comps', 'Số đội hình khác nhau'),
      value: tx('{n}/{games} games', '{n}/{games} trận', { n: facts.distinctComps, games: facts.games }),
      pct: (facts.distinctComps / facts.games) * 100,
    });

  const hasInsights = facts.best || facts.worst || leaks.length > 0;

  return (
    <>
      {/* Form: recent placements + distribution */}
      {part !== 'rest' && (
      <section className={panel} style={stagger(1)}>
        <div className="flex items-baseline justify-between gap-2">
          <h2 className={title}>{tx('Last {n} games', 'Phong độ {n} trận gần nhất', { n: recent.length })}</h2>
          <span className="text-[12px] text-[#848B98]">{tx('newest → oldest', 'mới → cũ')}</span>
        </div>
        <div className="mt-3 flex flex-wrap gap-1">
          {recent.map((p, i) => (
            <PlaceChip
              key={i}
              place={p}
              title={tx('Game {game}: place {place}', 'Trận {game}: hạng {place}', { game: i + 1, place: p })}
            />
          ))}
        </div>
        <div className="mt-3.5 grid h-[72px] grid-cols-8 items-end gap-1.5" aria-hidden="true">
          {counts.map((c, i) => (
            <div
              key={i}
              className="anim-grow-y min-h-[3px] rounded-t-[4px]"
              style={{
                ...stagger(i + 1),
                height: `${Math.max(4, (c / max) * 100)}%`,
                background: i < 4 ? PLACE_BG[i + 1] : '#2B303B',
              }}
              title={tx('Place {rank}: {n} games', 'Hạng {rank}: {n} trận', { rank: i + 1, n: c })}
            />
          ))}
        </div>
        <div className="mt-1.5 grid grid-cols-8 gap-1.5 text-center text-[12px] text-[#848B98] font-mono-num">
          {counts.map((_, i) => (
            <span key={i}>{i + 1}</span>
          ))}
        </div>
        {(streak.current >= 3 || streak.previous >= 3) && (
          <p className="mt-3 text-[13px] text-[#D1D5DB]">
            {streak.current >= 3
              ? tx('On a ', 'Đang có ')
              : tx('Before the latest game: ', 'Trước trận gần nhất: ')}
            <b className="font-semibold text-[#D4A853]">
              {tx('{n} top-4 games in a row', '{n} trận liền top 4', { n: streak.current || streak.previous })}
            </b>
            .
          </p>
        )}
      </section>
      )}

      {part !== 'form' && (
      <>
      {hasInsights && (
        <section className={panel} style={stagger(2)}>
          <h2 className={`${title} mb-2.5`}>{tx('Takeaways', 'Nhận xét')}</h2>
          <div className="space-y-1.5">
            {facts.best && (
              <Insight tone="good">
                {tx('Strongest on ', 'Mạnh nhất với ')}
                <b className="font-semibold text-[#F3F4F6]">{compLabel(facts.best.name)}</b>
                {tx(': avg place {avg} over {n} games.', ': hạng TB {avg} sau {n} trận.', {
                  avg: facts.best.avgPlace.toFixed(2),
                  n: facts.best.games,
                })}
              </Insight>
            )}
            {facts.worst && (
              <Insight tone="bad">
                <b className="font-semibold text-[#F3F4F6]">{compLabel(facts.worst.name)}</b>
                {tx(' is the weakest: avg place {avg} over {n} games.', ' đang yếu nhất: hạng TB {avg} sau {n} trận.', {
                  avg: facts.worst.avgPlace.toFixed(2),
                  n: facts.worst.games,
                })}
              </Insight>
            )}
            {leaks.map((lk, i) => (
              <Insight key={i} tone="bad">
                <b className="font-semibold text-[#F3F4F6]">{lk.title}</b>. {lk.evidence}
                <span className="mt-1 block text-[#9CA3AF]">
                  <span className="text-[#E5E7EB]">{tx('Fix: ', 'Cách sửa: ')}</span>
                  {lk.fix}
                </span>
              </Insight>
            ))}
          </div>
        </section>
      )}

      {styleRows.length > 0 && (
        <section className={panel} style={stagger(3)}>
          <h2 className={title}>{tx('Play style', 'Phong cách chơi')}</h2>
          <div className="mt-3 space-y-3">
            {styleRows.map((r) => (
              <div key={r.label}>
                <div className="flex justify-between gap-2 text-[13px]">
                  <span className="text-[#D1D5DB]">{r.label}</span>
                  <span className="font-mono-num font-semibold text-[#F3F4F6]">{r.value}</span>
                </div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-[3px] bg-[#14161C]">
                  <div
                    className="anim-fill-x h-full rounded-[3px] bg-[#D4A853]"
                    style={{ width: `${Math.max(3, Math.min(100, r.pct))}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {facts.comps.length > 0 && (
        <section className={panel} style={stagger(4)}>
          <h2 className={title}>{tx('Most played comps', 'Đội hình hay chơi')}</h2>
          <ListHead left={tx('Comp', 'Đội hình')} right={tx('Avg place', 'Hạng TB')} />
          <div className="mt-1.5">
            {facts.comps.slice(0, 5).map((c) => (
              <div key={c.name} className="-mx-2 flex items-center gap-2.5 rounded-[8px] px-2 py-1.5 transition-colors hover:bg-[#1C1F27]">
                {c.carryId && <ChampPortrait champId={c.carryId} size="xs" />}
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[14px] font-semibold text-[#F3F4F6]">{compLabel(c.name)}</div>
                  <div className="text-[12px] text-[#9CA3AF]">
                    {tx('{n} games · {pct}% top 4', '{n} trận · {pct}% top 4', { n: c.games, pct: c.top4Pct })}
                  </div>
                </div>
                <span className={`font-display-num w-10 text-right text-[16px] ${avgCls(c.avgPlace)}`}>{c.avgPlace.toFixed(2)}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {facts.champs.length > 0 && (
        <section className={panel} style={stagger(5)}>
          <h2 className={title}>{tx('Most played units', 'Tướng hay dùng')}</h2>
          <ListHead left={tx('Unit · usual items', 'Tướng · đồ hay lên')} right={tx('Avg place', 'Hạng TB')} />
          <div className="mt-1.5">
            {facts.champs.slice(0, 6).map((c) => (
              <div key={c.champId} className="-mx-2 flex items-center gap-2.5 rounded-[8px] px-2 py-1.5 transition-colors hover:bg-[#1C1F27]">
                <ChampPortrait champId={c.champId} size="xs" />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[14px] font-semibold text-[#F3F4F6]">{locName(champById.get(c.champId)) || c.champId}</div>
                  <div className="text-[12px] text-[#9CA3AF]">{tx('{n} games', '{n} trận', { n: c.games })}</div>
                </div>
                <div className="flex gap-0.5">
                  {c.topItems.map((id) => {
                    const it = itemById.get(id);
                    if (!it) return null;
                    return (
                      <ItemTooltipTrigger key={id} itemId={id}>
                        <img src={it.icon} alt={locName(it)} className="h-5 w-5 rounded-[4px] bg-[#111318]" loading="lazy" />
                      </ItemTooltipTrigger>
                    );
                  })}
                </div>
                <span className={`font-display-num w-10 text-right text-[16px] ${avgCls(c.avgPlace)}`}>{c.avgPlace.toFixed(2)}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {facts.traits.length > 0 && (
        <section className={panel} style={stagger(6)}>
          <h2 className={title}>{tx('Most activated traits', 'Tộc/hệ hay kích hoạt')}</h2>
          <div className="mt-2.5 grid grid-cols-2 gap-1.5">
            {facts.traits.slice(0, 6).map((t) => (
              <TraitTooltipTrigger key={t.sample.trait.apiName} traitNameOrId={t.sample.trait.name}>
                <EntityLink
                  kind="trait"
                  id={t.sample.trait.apiName}
                  className="flex min-w-0 items-center gap-2 rounded-[8px] bg-[#1F222B] p-2 transition-colors hover:bg-[#262A34] cursor-pointer"
                >
                  <TraitBadge activeTrait={t.sample} mini />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] text-[#F3F4F6]">{locName(t.sample.trait)}</span>
                    <span className="block text-[12px] text-[#9CA3AF]">
                      {tx('{n} games · avg {avg}', '{n} trận · TB {avg}', { n: t.games, avg: t.avgPlace.toFixed(2) })}
                    </span>
                  </span>
                </EntityLink>
              </TraitTooltipTrigger>
            ))}
          </div>
        </section>
      )}
      </>
      )}
    </>
  );
};

const ListHead: React.FC<{ left: string; right: string }> = ({ left, right }) => (
  <div className="mt-3 flex justify-between text-[12px] text-[#848B98]">
    <span>{left}</span>
    <span>{right}</span>
  </div>
);

const Insight: React.FC<{ tone: 'good' | 'bad'; children: React.ReactNode }> = ({ tone, children }) => (
  <div className="flex gap-2.5 rounded-[10px] bg-[#1F222B] px-3 py-2.5 text-[13px] text-[#D1D5DB]">
    <span
      className={`grid h-[22px] w-[22px] shrink-0 place-items-center rounded-[6px] text-[13px] font-bold ${
        tone === 'good' ? 'bg-[#2DD4BF]/15 text-[#2DD4BF]' : 'bg-[#F43F5E]/15 text-[#F43F5E]'
      }`}
      aria-hidden="true"
    >
      {tone === 'good' ? '↑' : '↓'}
    </span>
    <div className="min-w-0">{children}</div>
  </div>
);
