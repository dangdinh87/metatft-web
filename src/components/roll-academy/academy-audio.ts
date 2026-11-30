import type { AcademyAction, Session } from '../../lib/roll-academy/types';
import type { AcademySettings } from './academy-storage';

const tones = {
  refresh: [190, 370], buy: [440, 660], sell: [520, 260],
  lift: [280], drop: [210, 175], star2: [392, 523, 659],
  star3: [440, 554, 659, 880], level: [330, 440, 660],
  lock: [260, 310], gold: [138, 110], bench: [120, 145],
  warning: [700], end: [660, 440, 330],
} as const;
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

export function createAcademyAudio() {
  let context: AudioContext | undefined;
  let output: GainNode | undefined;
  let settings: Pick<AcademySettings, 'sound' | 'masterVolume' | 'sfxVolume'> | undefined;
  const voices = new Set<OscillatorNode>();
  return {
    configure(next: AcademySettings) {
      settings = next;
      if (context && output) output.gain.setTargetAtTime(next.sound ? next.masterVolume * next.sfxVolume : 0, context.currentTime, 0.012);
    },
    unlock() {
      if (!settings?.sound || typeof AudioContext === 'undefined') return;
      try {
        if (!context) {
          context = new AudioContext();
          output = context.createGain();
          output.gain.value = settings.masterVolume * settings.sfxVolume;
          output.connect(context.destination);
        }
        if (context.state === 'suspended') void context.resume().catch(() => undefined);
      } catch { /* optional browser audio */ }
    },
    play(cue: AcademyCue) {
      const ctx = context;
      const destination = output;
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
        envelope.gain.linearRampToValueAtTime(0.1, start + 0.009);
        envelope.gain.exponentialRampToValueAtTime(0.001, start + 0.09);
        voice.connect(envelope).connect(destination);
        voices.add(voice);
        voice.onended = () => { voices.delete(voice); voice.disconnect(); envelope.disconnect(); };
        voice.start(start);
        voice.stop(start + 0.096);
      });
    },
    close() {
      if (context && context.state !== 'closed') void context.close().catch(() => undefined);
      voices.clear();
      context = undefined;
      output = undefined;
    },
  };
}
