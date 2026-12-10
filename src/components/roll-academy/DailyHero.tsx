import { useEffect, useState } from 'react';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { dailyDate, dailyEndsAt } from '../../lib/roll-academy/scenarios';
import type { AcademyRules, TrainingScenario } from '../../lib/roll-academy/types';
import { AcademyArtwork } from './AcademyArtwork';
import { DailyPill } from './challenge-pills';
import { useAcademyNames } from './academy-display';

function clock(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  return [Math.floor(total / 3600), Math.floor(total / 60) % 60, total % 60].map((part) => String(part).padStart(2, '0')).join(':');
}

/** Ticks once a second on its own, so the rest of the hero never re-renders. */
function DailyCountdown({ day, onRollover }: { day: string; onRollover: () => void }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(Date.now());
      if (dailyDate() !== day) onRollover();
    }, 1000);
    return () => window.clearInterval(timer);
  }, [day, onRollover]);
  const next = dailyEndsAt(day);
  return (
    <span className="ra-hero-timer" role="timer">
      {tx('Next challenge in', 'Thử thách mới sau')} <b className="font-mono-num">{clock(next - now)}</b>
    </span>
  );
}

/** Today's challenge: the featured, one-click entry above the tiles. */
export function DailyHero({ day, scenario, rules, best, disabled, onPlay, onRollover }: {
  day: string;
  scenario: TrainingScenario;
  rules: AcademyRules;
  best: number | null;
  disabled: boolean;
  onPlay: () => void;
  onRollover: () => void;
}) {
  const name = useAcademyNames();
  // UI locale, not the content language: /ko shows English champion names but must join them in Korean
  const { locale } = useLanguage();
  const names = new Intl.ListFormat(locale, { style: 'long', type: 'conjunction' }).format(scenario.targetIds.map(name));
  const [, month, date] = day.split('-');
  return (
    <section className="ra-hero" aria-label={tx('Daily challenge', 'Thử thách ngày')}>
      <picture className="ra-hero-art" aria-hidden="true">
        <source media="(max-width: 760px)" srcSet="/art/ambient/set19-wide-1100.webp" />
        <img src="/art/ambient/set19-wide-1920.webp" alt="" width={1920} height={830} decoding="async" fetchPriority="high" draggable={false} />
      </picture>
      <DailyCountdown day={day} onRollover={onRollover} />
      <div className="ra-hero-body">
        <DailyPill>{`${tx('Daily challenge', 'Thử thách ngày')} · ${date}/${month}`}</DailyPill>
        <h2>{tx('Roll for {names} at {stars}★', 'Roll tìm {names} {stars}★', { names, stars: scenario.targetStars })}</h2>
        <p>
          {tx('Level {level} · {gold} gold · {seconds}s', 'Cấp {level} · {gold} vàng · {seconds} giây', {
            level: scenario.level, gold: scenario.gold, seconds: Math.round((scenario.durationMs ?? 0) / 1000),
          })}
          {best !== null && <> · {tx('Best today', 'Cao nhất hôm nay')} <b className="font-mono-num">{best}</b></>}
        </p>
        <div className="ra-hero-actions">
          <span className="ra-hero-targets">
            {scenario.targetIds.map((id) => <AcademyArtwork key={id} rules={rules} id={id} type="square" className="ra-hero-art-chip" />)}
          </span>
          <button type="button" className="ra-cta" disabled={disabled} onClick={onPlay}>
            {best === null ? tx('Play now', 'Chơi ngay') : tx('Play again', 'Chơi lại')}
          </button>
        </div>
      </div>
    </section>
  );
}
