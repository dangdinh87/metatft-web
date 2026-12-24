import { lazy, Suspense, type CSSProperties, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { getObservedLivePatch, onLivePatchChange } from '../../data/gameData';
import { getAcademyRoster } from '../../data/roll-academy';
import { isAfterSetPatch } from '../../data/set19-verified-rules';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { applyAction, createSession, getPoolSnapshot, getRemainingMs } from '../../lib/roll-academy/engine';
import { buildReport } from '../../lib/roll-academy/report';
import { SET19_ACADEMY_RULES, SET19_RULES_REVIEWED_PATCH } from '../../lib/roll-academy/rules';
import { preloadAcademyAssets } from '../../lib/roll-academy/academy-assets';
import { useActiveSetNumber } from '../../lib/sets/use-active-set';
import { ArrowLeftIcon, ExternalLinkIcon, FlagIcon, GuideIcon, RefreshIcon, SettingsIcon } from '../common/ui-icons';
import { TacticalStateView } from '../primitives/TacticalStateView';
import { AcademySettingsSheet, type SettingsTab } from './AcademySettingsSheet';
import { AcademyHistory, AcademyReport } from './AcademyReport';
import { ImmersiveRound } from './ImmersiveRound';
import { AcademySetup, type AcademyPreset } from './AcademySetup';
import { academyFeedback, createAcademyAudio, type AcademyCue } from './academy-audio';
import { useAcademyNames } from './academy-display';
import { academyGuideHref } from './academy-guide';
import { DisplayTabIcon, LegendTabIcon } from './academy-icons';
import {
  type AcademySettings, readAcademyBadges, readAcademyHistory, readAcademySettings, recordAcademyBadges, recordAcademySession, writeAcademySettings,
} from './academy-storage';
import { runFactsFor } from './badge-facts';
import type { BadgeId } from '../../lib/roll-academy/achievements';
import './roll-academy.css';
import { track } from '../../lib/track';

type Session = ReturnType<typeof createSession>;
type Action = Parameters<typeof applyAction>[1];
const URGENT_MS = 10_000;
const LootGallery = import.meta.env.DEV ? lazy(() => import('./AcademyLootGallery')) : null;

/** Chromium's Keyboard Lock: in full screen Esc reaches the page (menu / pause) instead of leaving full screen; holding Esc still leaves. */
type KeyboardLock = { lock?: (codes: string[]) => Promise<void>; unlock?: () => void };
const keyboardLock = (): KeyboardLock | undefined => (navigator as Navigator & { keyboard?: KeyboardLock }).keyboard;

export function RollAcademyPage({ preset }: { preset?: AcademyPreset }) {
  if (LootGallery && typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('loot-gallery') === '1') {
    return <Suspense><LootGallery /></Suspense>;
  }
  return <RollAcademySessionPage preset={preset} />;
}

function RollAcademySessionPage({ preset }: { preset?: AcademyPreset }) {
  const championName = useAcademyNames();
  const { locale } = useLanguage();
  const activeSet = useActiveSetNumber();
  // Re-read membership on a set change, before any scenario is constructed.
  const roster = useMemo(() => ({ set: activeSet, members: getAcademyRoster() }), [activeSet]);
  const rules = SET19_ACADEMY_RULES;
  const observedPatch = useSyncExternalStore(onLivePatchChange, getObservedLivePatch, () => null);
  const stale = roster.members.length > 0 && observedPatch && isAfterSetPatch(observedPatch, SET19_RULES_REVIEWED_PATCH);
  const [settings, setSettings] = useState(readAcademySettings);
  const [history, setHistory] = useState(readAcademyHistory);
  const [badges, setBadges] = useState(readAcademyBadges);
  const [unlocked, setUnlocked] = useState<BadgeId[]>([]);
  const [session, setSession] = useState<Session | null>(null);
  const [previous, setPrevious] = useState<Session['scenario'] | null>(null);
  const [highlight, setHighlight] = useState(false);
  const [menu, setMenu] = useState(false);
  const [directLoot, setDirectLoot] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [cue, setCue] = useState<{ name: AcademyCue; id: number } | null>(null);
  const [goldChange, setGoldChange] = useState<{ delta: number; id: number } | null>(null);
  const [preloading, setPreloading] = useState(false);
  const [fullscreenMessage, setFullscreenMessage] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<SettingsTab>('arena');
  const [hidden, setHidden] = useState(() => typeof document !== 'undefined' && document.hidden);
  const shell = useRef<HTMLDivElement>(null);
  const resumeButton = useRef<HTMLButtonElement>(null);
  const pausedAt = useRef<number | null>(null);
  const cueId = useRef(0);
  const latest = useRef<Session | null>(null);
  const startedAt = useRef(0);
  const runId = useRef('');
  const [audio] = useState(createAcademyAudio);
  const sessionActive = session?.status === 'active';
  // No clock, nothing to lose by stopping: an untimed round of any lobby pauses (bots only move on the clock)
  const pauseAllowed = session?.scenario.durationMs === null;
  const settingsOpenRef = useRef(false);
  settingsOpenRef.current = settingsOpen;
  const closeSettings = useCallback(() => setSettingsOpen(false), []);
  const remaining = session?.status === 'active' ? getRemainingMs(session) : null;
  const ducked = remaining !== null && remaining <= URGENT_MS;
  // Music plays during a round, and as a preview while the Sound tab is open; never in the background tab
  const musicPlaying = !hidden && (sessionActive || (settingsOpen && settingsTab === 'sound'));

  useEffect(() => () => audio.close(), [audio]);
  useEffect(() => audio.configure(settings), [audio, settings]);
  useEffect(() => audio.music({ playing: musicPlaying, ducked: sessionActive && ducked }), [audio, musicPlaying, ducked, sessionActive]);
  useEffect(() => {
    const sync = () => setHidden(document.hidden);
    document.addEventListener('visibilitychange', sync);
    return () => document.removeEventListener('visibilitychange', sync);
  }, []);
  // On the setup and report screens the sheet lives in the document, so the page behind it must not be reachable
  useEffect(() => {
    if (!settingsOpen || sessionActive) return;
    const app = document.getElementById('root');
    const wasInert = app?.inert ?? false;
    if (app) app.inert = true;
    return () => { if (app) app.inert = wasInert; };
  }, [settingsOpen, sessionActive]);
  useEffect(() => {
    if (!roster.members.length) return;
    let current = true;
    setPreloading(true);
    void preloadAcademyAssets(rules.setNumber, rules.patch, roster.members.map(({ id }) => id))
      .catch(() => undefined)
      .finally(() => { if (current) setPreloading(false); });
    return () => { current = false; };
  }, [roster, rules]);

  const leaveFullscreen = () => {
    if (document.fullscreenElement === shell.current) void document.exitFullscreen().catch(() => undefined);
  };

  const enterFullscreen = () => {
    const target = shell.current;
    if (!target?.requestFullscreen) { setFullscreenMessage(true); return; }
    void target.requestFullscreen().then(() => {
      setFullscreenMessage(false);
      void keyboardLock()?.lock?.(['Escape'])?.catch(() => undefined);
    }, () => setFullscreenMessage(true));
  };

  const toggleMenu = useCallback(() => {
    if (!latest.current || latest.current.status !== 'active') return;
    if (pauseAllowed) {
      if (pausedAt.current === null) pausedAt.current = performance.now();
      else {
        startedAt.current += performance.now() - pausedAt.current;
        pausedAt.current = null;
      }
    }
    setMenu(value => !value);
  }, [pauseAllowed]);

  useEffect(() => {
    if (!sessionActive) return;
    const app = document.getElementById('root');
    const wasInert = app?.inert ?? false;
    if (app) app.inert = true;
    shell.current?.focus();
    const syncFullscreen = () => {
      const active = Boolean(shell.current && document.fullscreenElement === shell.current);
      setFullscreen(active);
      if (!active) keyboardLock()?.unlock?.();
    };
    const esc = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.repeat || event.defaultPrevented || settingsOpenRef.current) return;
      event.stopPropagation();
      event.preventDefault();
      toggleMenu();
    };
    document.addEventListener('fullscreenchange', syncFullscreen);
    window.addEventListener('keydown', esc);
    return () => {
      if (app) app.inert = wasInert;
      keyboardLock()?.unlock?.();
      document.removeEventListener('fullscreenchange', syncFullscreen);
      window.removeEventListener('keydown', esc);
    };
  }, [sessionActive, toggleMenu]);

  useEffect(() => {
    if (menu) resumeButton.current?.focus();
    else if (sessionActive) shell.current?.focus();
  }, [menu, sessionActive]);

  const feedback = useCallback((name: AcademyCue) => {
    audio.play(name);
    setCue({ name, id: ++cueId.current });
  }, [audio]);

  function begin(scenario: Session['scenario'], showHighlight: boolean) {
    const initial = createSession(rules, roster.members, scenario);
    track('roll_start');
    audio.unlock();
    latest.current = initial;
    startedAt.current = performance.now();
    pausedAt.current = null;
    runId.current = `${Date.now()}-${globalThis.crypto.getRandomValues(new Uint32Array(1))[0].toString(36)}`;
    flushSync(() => {
      setMenu(false);
      setDirectLoot(false);
      setSettingsOpen(false);
      setCue(null);
      setGoldChange(null);
      setUnlocked([]);
      setFullscreenMessage(false);
      setHighlight(showHighlight);
      setSession(initial);
    });
    if (!document.fullscreenElement) enterFullscreen();
  }

  const apply = useCallback((current: Session, action: Action): Session => {
    const time = Math.floor((pausedAt.current ?? performance.now()) - startedAt.current);
    const next = applyAction(current, action, time);
    if (next === current) return current;
    latest.current = next;
    const sound = academyFeedback(current, next, action);
    if (sound) feedback(sound);
    if (next.player.gold !== current.player.gold) {
      setGoldChange({ delta: next.player.gold - current.player.gold, id: ++cueId.current });
    }
    if (next.status === 'finished' && current.status !== 'finished') {
      if (document.fullscreenElement === shell.current) void document.exitFullscreen().catch(() => undefined);
      setFullscreen(false);
      setMenu(false);
      setSettingsOpen(false);
      const report = buildReport(next);
      setHistory(recordAcademySession(runId.current, next, report));
      if (!next.items) {
        const earned = recordAcademyBadges(runFactsFor(next, report));
        setBadges(earned.progress);
        setUnlocked(earned.unlocked);
      }
    }
    // The simulation clock still advances at full cadence. An idle tick only updates the HUD on a new displayed second.
    const clockOnly = action.type === 'advance' && next.player === current.player && next.opponents === current.opponents
      && next.status === current.status;
    if (!clockOnly || Math.ceil((getRemainingMs(current) ?? 0) / 1000) !== Math.ceil((getRemainingMs(next) ?? 0) / 1000)) {
      setSession(next);
    }
    return next;
  }, [feedback]);

  useEffect(() => {
    if (!sessionActive) return;
    const timer = window.setInterval(() => {
      const current = latest.current;
      if (current?.status === 'active' && pausedAt.current === null) apply(current, { type: 'advance' });
    }, 80);
    return () => window.clearInterval(timer);
  }, [apply, sessionActive]);

  const interact = (action: Action): Session => {
    const current = latest.current;
    if (!current) throw new Error('Roll Academy action requires a session');
    return apply(current, action);
  };

  const changeSettings = (next: AcademySettings) => {
    setSettings(next);
    writeAcademySettings(next);
    audio.configure(next);
    audio.unlock();
  };

  const sheet = (
    <AcademySettingsSheet open={settingsOpen} tab={settingsTab} onTab={setSettingsTab} value={settings}
      onChange={changeSettings} onClose={closeSettings} onPreviewSfx={() => audio.play('buy')} />
  );

  const abandon = () => {
    leaveFullscreen();
    setFullscreen(false);
    setMenu(false);
    setSettingsOpen(false);
    setPrevious(latest.current?.scenario ?? null);
    latest.current = null;
    pausedAt.current = null;
    setSession(null);
  };

  if (session?.status === 'active') return createPortal(
    <div className="ra2-shell" ref={shell} tabIndex={-1} data-academy-shell data-fullscreen={fullscreen}>
      <ImmersiveRound key={runId.current} session={session} settings={settings} highlightTargets={highlight}
        onAction={interact} menuOpen={menu} fullscreen={fullscreen} onOpenMenu={toggleMenu}
        directLoot={directLoot} onToggleDirectLoot={() => setDirectLoot(active => !active)}
        onToggleFullscreen={fullscreen ? leaveFullscreen : enterFullscreen} cue={cue} goldChange={goldChange} onLift={() => feedback('lift')} />
      {menu && <div className="ra2-menu" inert={settingsOpen}>
        <section className="ra2-menu-panel" role="dialog" aria-modal="true" aria-labelledby="ra2-menu-title">
          <header className="ra2-menu-head">
            <h2 id="ra2-menu-title" className="font-tft-display">{pauseAllowed ? tx('Paused', 'Tạm dừng') : tx('Menu', 'Menu')}</h2>
            <p data-running={!pauseAllowed}>{pauseAllowed
              ? tx('No clock here, so the round is paused.', 'Không giới hạn giờ nên đã tạm dừng.')
              : tx('The clock keeps running.', 'Đồng hồ vẫn chạy.')}</p>
            {fullscreenMessage && <p role="status">{tx('Your browser blocked full screen. Practising in this tab.', 'Trình duyệt chặn toàn màn hình, đang luyện ngay trong tab.')}</p>}
          </header>
          <button ref={resumeButton} type="button" className="ra2-menu-resume btn-primary h-12 w-full text-[15px]" onClick={toggleMenu}>
            {tx('Resume', 'Tiếp tục')}<kbd aria-hidden="true">Esc</kbd>
          </button>
          <div className="ra2-menu-list">
            <button type="button" data-academy-layout-toggle aria-pressed={settings.layout === 'training'}
              onClick={() => changeSettings({ ...settings, layout: settings.layout === 'training' ? 'immersive' : 'training' })}>
              <DisplayTabIcon />{tx('Training view', 'Giao diện luyện tập')}
              <span className="ra6-menu-state" aria-hidden="true">{settings.layout === 'training' ? tx('On', 'Bật') : tx('Off', 'Tắt')}</span>
            </button>
            {session.items && <button type="button" data-direct-loot aria-pressed={directLoot} onClick={() => setDirectLoot(active => !active)}>
              <LegendTabIcon />{tx('Direct pickup', 'Nhặt trực tiếp')}
              <span className="ra6-menu-state" aria-hidden="true">{directLoot ? tx('On', 'Bật') : tx('Off', 'Tắt')}</span>
            </button>}
            <button type="button" style={{ '--i': 0 } as CSSProperties} onClick={() => begin(session.scenario, highlight)}>
              <RefreshIcon />{tx('Play again', 'Chơi lại')}
            </button>
            <button type="button" style={{ '--i': 1 } as CSSProperties} data-academy-settings-open onClick={() => setSettingsOpen(true)}>
              <SettingsIcon />{tx('Settings', 'Cài đặt')}
            </button>
            <a style={{ '--i': 2 } as CSSProperties} href={academyGuideHref(locale)} target="_blank" rel="noopener" data-academy-guide>
              <GuideIcon />{tx('Guide', 'Hướng dẫn')}<ExternalLinkIcon className="ra2-menu-ext" />
            </a>
          </div>
          {session.scenario.lobby === 'free' && session.scenario.mode !== 'daily' && <details className="ra2-learning-pool">
            <summary>{tx('Target copies left in the pool', 'Số bản mục tiêu còn trong bể')}</summary>
            <ul>{getPoolSnapshot(session).filter(entry => session.scenario.targetIds.includes(entry.championId)).map(entry => (
              <li key={entry.championId}>{championName(entry.championId)} <b>{entry.availableCopies}/{entry.totalCopies}</b></li>
            ))}</ul>
          </details>}
          <div className="ra2-menu-list ra2-menu-end">
            <button type="button" style={{ '--i': 3 } as CSSProperties} onClick={() => interact({ type: 'finish' })}>
              <FlagIcon />{tx('Finish and see results', 'Kết thúc, xem kết quả')}
            </button>
            <button type="button" style={{ '--i': 4 } as CSSProperties} data-tone="leave" onClick={abandon}>
              <ArrowLeftIcon />{tx('Leave', 'Thoát')}
            </button>
          </div>
        </section>
      </div>}
      {sheet}
    </div>, document.body
  );

  return (
    <div className="ra-page">
      <header className="ra-page-heading">
        <div>
          <h1 className="font-tft-display">{tx('Roll Academy', 'Luyện roll')}</h1>
          <p>{tx('Roll fast, buy the right units, hold your interest. Shared pool, like the real game.', 'Roll nhanh, bắt đúng tướng, giữ lãi. Bể tướng chung như trong game.')}</p>
        </div>
        {roster.members.length > 0 && (
          <div className="ra-heading-actions">
            <div className="ra-rules-state">
              <span>{tx('Set {set} · {patch}', 'Mùa {set} · {patch}', { set: rules.setNumber, patch: SET19_RULES_REVIEWED_PATCH })}</span>
            </div>
            <a className="ra-guide-link" href={academyGuideHref(locale)} data-academy-guide>{tx('Guide', 'Hướng dẫn')}</a>
            <button type="button" className="ra-button" data-academy-settings-open aria-haspopup="dialog" onClick={() => setSettingsOpen(true)}>
              <SettingsIcon className="size-4" />
              {tx('Settings', 'Cài đặt')}
            </button>
          </div>
        )}
      </header>
      {stale && (
        <p className="text-[12px] text-[#9CA3AF]" role="status" data-academy-stale-rules>
          {tx(
            'Practice uses the {verified} rules and item list. The live patch is {live}.',
            'Bài luyện dùng luật và trang bị bản {verified}, game đang ở bản {live}.',
            { verified: SET19_RULES_REVIEWED_PATCH, live: observedPatch },
          )}
        </p>
      )}
      {roster.members.length === 0 ? (
        <TacticalStateView
          variant="empty-cache"
          title={activeSet === rules.setNumber
            ? tx('Roll Academy did not open', 'Chưa mở được phòng luyện roll')
            : tx('No Roll Academy for Set {set} yet', 'Mùa {set} chưa có phòng luyện roll', { set: roster.set })}
          subtitle={activeSet === rules.setNumber
            // The roster is gated on the set only, so an empty one here means the champion data did not load
            ? tx(
              'The Set {set} champion list did not load. Reload the page.',
              'Chưa tải được danh sách tướng Mùa {set}. Tải lại trang.',
              { set: rules.setNumber },
            )
            : tx(
              'Choose Set 19 in the navigation to use the practice roster.',
              'Chuyển sang Mùa 19 ở thanh trên để luyện.',
            )}
        />
      ) : (
        <>
          {!session && <AcademySetup rules={rules} roster={roster.members} preset={preset} previous={previous}
            previousHighlight={highlight} preloading={preloading} history={history} badges={badges.earned} onStart={begin}
            onCue={cue => { if (cue === 'press') audio.unlock(); audio.play(cue === 'press' ? 'thock' : 'tick'); }} />}
          {session?.status === 'finished' && (
            <div className={settings.effects ? 'ra2-finished' : undefined}><AcademyReport
              session={session}
              report={buildReport(session)}
              unlockedBadges={unlocked}
              onReplay={() => begin(session.scenario, highlight)}
              onSetup={() => {
                latest.current = null;
                setPrevious(session.scenario);
                setSession(null);
              }}
            /></div>
          )}
          {!sessionActive && <AcademyHistory history={history} />}
          {createPortal(sheet, document.body)}
        </>
      )}
    </div>
  );
}
