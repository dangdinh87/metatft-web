import React from 'react';
import { tx } from '../../../lib/i18n/tx';
import type { MatchPick } from './match-filter';
import { PLACE_BG, PlaceChip } from './place-chip';
import { formatDuration, top4Streak, type ProfileFacts } from './profile-stats';
import { ProfileUsage } from './ProfileUsage';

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
  pick: MatchPick | null;
  onPick: (pick: MatchPick | null) => void;
  /** Rank history: a small panel here, the numbers come first */
  chart: React.ReactNode;
}

const panel = 'anim-rise rounded-[12px] bg-[#181B22] p-4';
const title = 'text-[15px] font-bold text-[#F3F4F6]';
const stagger = (i: number) => ({ ['--i' as string]: i }) as React.CSSProperties;

export const ProfileSidebar: React.FC<Props> = ({ recent, facts, leaks, compLabel, pick, onPick, chart }) => {
  const counts = Array<number>(8).fill(0);
  for (const p of recent) if (p >= 1 && p <= 8) counts[p - 1] += 1;
  const max = Math.max(1, ...counts);
  const streak = top4Streak(recent);

  const habits: Array<{ label: string; value: string }> = [];
  if (facts.avgLevel !== null) habits.push({ label: tx('Average final level', 'Cấp trung bình cuối trận'), value: facts.avgLevel.toFixed(1) });
  if (facts.level9Pct !== null) habits.push({ label: tx('Reached level 9+', 'Lên cấp 9 trở lên'), value: `${facts.level9Pct}%` });
  if (facts.avgGoldLeft !== null)
    habits.push({ label: tx('Average gold left', 'Vàng dư trung bình'), value: tx('{n} gold', '{n} vàng', { n: Math.round(facts.avgGoldLeft) }) });
  if (facts.avgDurationSec !== null) habits.push({ label: tx('Average game length', 'Thời lượng trung bình'), value: formatDuration(facts.avgDurationSec) });
  if (facts.games > 0)
    habits.push({
      label: tx('Different comps', 'Số đội hình khác nhau'),
      value: tx('{n}/{games} games', '{n}/{games} trận', { n: facts.distinctComps, games: facts.games }),
    });

  const hasInsights = facts.best || facts.worst || leaks.length > 0;

  return (
    <>
      <section className={panel} style={stagger(1)}>
        <div className="flex items-baseline justify-between gap-2">
          <h2 className={title}>{tx('Last {n} games', 'Phong độ {n} trận gần nhất', { n: recent.length })}</h2>
          <span className="text-[12px] text-[#848B98]">{tx('newest → oldest', 'mới → cũ')}</span>
        </div>
        <div className="mt-3 flex flex-wrap gap-1">
          {recent.map((p, i) => (
            <PlaceChip key={i} place={p} title={tx('Game {game}: place {place}', 'Trận {game}: hạng {place}', { game: i + 1, place: p })} />
          ))}
        </div>
        {/* How often each place: the count on its bar, the place under it */}
        <ol className="mt-4 grid grid-cols-8 gap-1.5 text-center font-mono-num text-[12px]">
          {counts.map((c, i) => (
            <li key={i} className="flex h-[98px] flex-col justify-end" title={tx('Place {rank}: {n} games', 'Hạng {rank}: {n} trận', { rank: i + 1, n: c })}>
              <span className={c ? 'font-semibold text-[#D1D5DB]' : 'text-[#5B6270]'}>{c}</span>
              <span
                className="anim-grow-y mt-1 block min-h-[3px] rounded-t-[4px]"
                style={{ ...stagger(i + 1), height: `${(c / max) * 56}px`, background: i < 4 ? PLACE_BG[i + 1] : '#3A404D' }}
              />
              <span className="mt-1 text-[#848B98]">{i + 1}</span>
            </li>
          ))}
        </ol>
        {(streak.current >= 3 || streak.previous >= 3) && (
          <p className="mt-3 text-[13px] text-[#D1D5DB]">
            {streak.current >= 3 ? tx('On a ', 'Đang có ') : tx('Before the latest game: ', 'Trước trận gần nhất: ')}
            <b className="font-semibold text-[#D4A853]">
              {tx('{n} top-4 games in a row', '{n} trận liền top 4', { n: streak.current || streak.previous })}
            </b>
            .
          </p>
        )}
      </section>

      {facts.games > 0 && <ProfileUsage facts={facts} pick={pick} onPick={onPick} />}

      {chart}

      {hasInsights && (
        <section className={panel} style={stagger(3)}>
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

      {habits.length > 0 && (
        <section className={panel} style={stagger(4)}>
          <h2 className={title}>{tx('Play style', 'Phong cách chơi')}</h2>
          <dl className="mt-2.5 space-y-2 text-[13px]">
            {habits.map((h) => (
              <div key={h.label} className="flex items-baseline justify-between gap-3">
                <dt className="text-[#9CA3AF]">{h.label}</dt>
                <dd className="m-0 shrink-0 font-mono-num font-semibold text-[#F3F4F6]">{h.value}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
    </>
  );
};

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
