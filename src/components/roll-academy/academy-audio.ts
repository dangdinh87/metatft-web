import type { AcademyAction, Session } from '../../lib/roll-academy/types';
import { createMusicPlayer } from './academy-music';
import type { AcademySettings } from './academy-storage';

const tones = {
  refresh: [190, 370], buy: [440, 660], sell: [520, 260],
  lift: [280], drop: [210, 175], star2: [392, 523, 659],
  star3: [440, 554, 659, 880], level: [330, 440, 660],
  lock: [260, 310], gold: [138, 110], bench: [120, 145],
  warning: [700], end: [660, 440, 330],
  loot: [440, 587, 784], craft: [392, 587, 659], reforge: [250, 460, 720],
  // Challenge tiles on the setup screen: a barely-there tick on hover, a short low thock on press
  tick: [1480], thock: [168, 126],
} as const;
/** Cues quieter / shorter than the 0.1 peak and 90ms of the rest (seconds). */
const SOFT: Partial<Record<AcademyCue, { peak: number; length: number }>> = { tick: { peak: 0.022, length: 0.045 }, thock: { peak: 0.085, length: 0.075 } };
export type AcademyCue = keyof typeof tones;

export function academyFeedback(before: Session, after: Session, action: AcademyAction): AcademyCue | undefined {
  if (before.status === 'active' && after.status === 'finished') return 'end';
  if (action.type === 'advance') {
    const limit = after.scenario.durationMs;
    if (limit !== null && limit - before.elapsedMs > 5000 && limit - after.elapsedMs <= 5000) return 'warning';
    return before.player.shopVersion !== after.player.shopVersion ? 'refresh' : undefined;
  }
  if (!after.lastResult.ok) return after.lastResult.reason === 'gold' || after.lastResult.reason === 'bench' ? after.lastResult.reason : undefined;
  switch (action.type) {
    case 'collectLoot': return 'loot';
    case 'openArmory': return 'loot';
    case 'chooseArmoryItem': return 'loot';
    case 'combineItems': return 'craft';
    case 'equipItem': return (after.items?.metrics.itemsCombined ?? 0) > (before.items?.metrics.itemsCombined ?? 0) ? 'craft' : 'drop';
    case 'useItem': return (after.items?.metrics.reforges ?? 0) > (before.items?.metrics.reforges ?? 0) ? 'reforge' : 'drop';
    case 'refresh': return 'refresh';
    case 'sell': return 'sell';
    case 'toggleLock': return 'lock';
    case 'move': return 'drop';
    case 'buyXp': return after.player.level > before.player.level ? 'level' : 'buy';
    case 'buy': {
      const id = before.player.shop[action.slot]?.championId;
      const count = (session: Session, stars: number) => [...session.player.board, ...session.player.bench]
        .filter(unit => unit?.championId === id && unit?.stars === stars).length;
      if (count(after, 3) > count(before, 3)) return 'star3';
      if (count(after, 2) > count(before, 2)) return 'star2';
      return 'buy';
    }
  }
}

/** What the page wants from the music right now; the engine combines it with the saved settings. */
export interface MusicRequest { playing: boolean; ducked: boolean }

/**
 * The loops are written quiet (about -28 dBFS RMS, peaks under 0.4) so layers never clip; this lifts them to a
 * background level that still sits under the effects at the default slider position.
 */
const MUSIC_MIX = 2;
const DUCK_LEVEL = 0.5;

/** The part of the saved settings the engine reads (the team builder has only these). */
export type AudioSettings = Pick<AcademySettings, 'sound' | 'masterVolume' | 'sfxVolume' | 'musicVolume' | 'music' | 'musicTrack'>;

export function createAcademyAudio() {
  let context: AudioContext | undefined;
  let sfx: GainNode | undefined;
  let master: GainNode | undefined;
  let musicBus: GainNode | undefined;
  let duck: GainNode | undefined;
  let player: ReturnType<typeof createMusicPlayer> | undefined;
  let settings: AudioSettings | undefined;
  let request: MusicRequest = { playing: false, ducked: false };
  const voices = new Set<OscillatorNode>();

  function levels() {
    if (!context || !settings || !master || !sfx || !musicBus || !duck) return;
    const now = context.currentTime;
    master.gain.setTargetAtTime(settings.sound ? settings.masterVolume : 0, now, 0.012);
    sfx.gain.setTargetAtTime(settings.sfxVolume, now, 0.012);
    musicBus.gain.setTargetAtTime(settings.musicVolume * MUSIC_MIX, now, 0.05);
    duck.gain.setTargetAtTime(request.ducked ? DUCK_LEVEL : 1, now, 0.35);
  }

  /** Starts, switches or stops the loop so it matches settings + request. Idempotent, cheap to call often. */
  function syncMusic() {
    if (!context || !player || !settings) return;
    const audible = settings.sound && settings.music && settings.musicVolume > 0 && request.playing && context.state === 'running';
    player.set(audible ? settings.musicTrack : null);
  }

  return {
    configure(next: AudioSettings) {
      settings = next;
      levels();
      syncMusic();
    },
    /** Must be called from a user gesture: browsers only let a context start (or resume) after one. */
    unlock() {
      if (!settings?.sound || typeof AudioContext === 'undefined') return;
      try {
        if (!context) {
          context = new AudioContext();
          master = context.createGain();
          sfx = context.createGain();
          musicBus = context.createGain();
          duck = context.createGain();
          sfx.connect(master);
          musicBus.connect(duck).connect(master);
          master.connect(context.destination);
          player = createMusicPlayer(context, musicBus);
          levels();
        }
        if (context.state === 'suspended') {
          void context.resume().then(() => { levels(); syncMusic(); }, () => undefined);
        } else syncMusic();
      } catch { /* optional browser audio */ }
    },
    music(next: MusicRequest) {
      request = next;
      levels();
      syncMusic();
    },
    play(cue: AcademyCue) {
      const ctx = context;
      const destination = sfx;
      if (!settings?.sound || !ctx || !destination || voices.size >= 24) return;
      // A suspended context (iOS/Safari interruption) would queue silent voices that never end
      if (ctx.state !== 'running') {
        if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
        return;
      }
      // Star-up chimes wait for the copies to converge (see academy-motion) so sound and pop land together
      const now = ctx.currentTime + (cue === 'star2' || cue === 'star3' ? 0.14 : 0);
      tones[cue].forEach((pitch, index) => {
        const start = now + index * 0.046;
        const voice = ctx.createOscillator();
        const envelope = ctx.createGain();
        voice.type = cue === 'gold' || cue === 'bench' ? 'triangle' : 'sine';
        voice.frequency.setValueAtTime(pitch, start);
        envelope.gain.setValueAtTime(0.001, start);
        const { peak, length } = SOFT[cue] ?? { peak: 0.1, length: 0.09 };
        envelope.gain.linearRampToValueAtTime(peak, start + 0.009);
        envelope.gain.exponentialRampToValueAtTime(0.001, start + length);
        voice.connect(envelope).connect(destination);
        voices.add(voice);
        voice.onended = () => { voices.delete(voice); voice.disconnect(); envelope.disconnect(); };
        voice.start(start);
        voice.stop(start + length + 0.006);
      });
    },
    close() {
      player?.dispose();
      if (context && context.state !== 'closed') void context.close().catch(() => undefined);
      voices.clear();
      context = undefined;
      sfx = master = musicBus = duck = undefined;
      player = undefined;
    },
  };
}
