/**
 * Background music for the practice round: three original loops written as code, nothing sampled or licensed.
 * A player schedules one bar at a time on the AudioContext clock (never on timers), so a few oscillators plus
 * short filtered-noise hits are all the CPU it needs. No DOM access: the same bar renderer also runs offline.
 */
export const MUSIC_TRACK_IDS = ['chill', 'lofi', 'synth'] as const;
export type MusicTrackId = (typeof MUSIC_TRACK_IDS)[number];
export const isMusicTrackId = (value: unknown): value is MusicTrackId =>
  typeof value === 'string' && (MUSIC_TRACK_IDS as readonly string[]).includes(value);

const LOOKAHEAD_S = 1.6;
const TICK_MS = 250;
const FADE_IN_S = 1.4;
const FADE_OUT_S = 0.9;

type Ctx = BaseAudioContext;
const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
/** Cheap deterministic 0..1 noise so velocities vary without Math.random (the loop stays the same every time). */
const jitter = (n: number) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

interface Note { freq: number; at: number; dur: number; gain: number; type?: OscillatorType; attack?: number; release?: number; detune?: number }

function tone(ctx: Ctx, out: AudioNode, note: Note) {
  const { freq, at, dur, gain, type = 'sine', attack = 0.01, release = 0.2, detune = 0 } = note;
  const osc = ctx.createOscillator();
  const env = ctx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  osc.detune.value = detune;
  env.gain.setValueAtTime(0.0001, at);
  env.gain.linearRampToValueAtTime(gain, at + attack);
  env.gain.setValueAtTime(gain, Math.max(at + attack, at + dur));
  env.gain.exponentialRampToValueAtTime(0.0001, at + dur + release);
  osc.connect(env).connect(out);
  osc.onended = () => { osc.disconnect(); env.disconnect(); };
  osc.start(at);
  osc.stop(at + dur + release + 0.03);
}

function kick(ctx: Ctx, out: AudioNode, at: number, gain: number) {
  const osc = ctx.createOscillator();
  const env = ctx.createGain();
  osc.frequency.setValueAtTime(130, at);
  osc.frequency.exponentialRampToValueAtTime(46, at + 0.14);
  env.gain.setValueAtTime(gain, at);
  env.gain.exponentialRampToValueAtTime(0.0001, at + 0.26);
  osc.connect(env).connect(out);
  osc.onended = () => { osc.disconnect(); env.disconnect(); };
  osc.start(at);
  osc.stop(at + 0.3);
}

function hush(ctx: Ctx, out: AudioNode, noise: AudioBuffer, at: number, kind: 'highpass' | 'bandpass', freq: number, dur: number, gain: number, seed: number) {
  const src = ctx.createBufferSource();
  const filter = ctx.createBiquadFilter();
  const env = ctx.createGain();
  src.buffer = noise;
  filter.type = kind;
  filter.frequency.value = freq;
  filter.Q.value = kind === 'bandpass' ? 0.9 : 0.5;
  env.gain.setValueAtTime(gain, at);
  env.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  src.connect(filter).connect(env).connect(out);
  src.onended = () => { src.disconnect(); filter.disconnect(); env.disconnect(); };
  src.start(at, jitter(seed) * (noise.duration - dur - 0.05));
  src.stop(at + dur + 0.02);
}

function lowpass(ctx: Ctx, out: AudioNode, cutoff: number) {
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = cutoff;
  filter.connect(out);
  return filter;
}

interface Chord { root: number; notes: readonly number[] }
interface BarTools { ctx: Ctx; out: AudioNode; noise: AudioBuffer; at: number; bar: number; beat: number; step: number; chord: Chord }

// A minor family. Every chord shares notes with its neighbours so the loop never jars.
const CHILL: readonly Chord[] = [
  { root: 45, notes: [60, 64, 67, 71] }, // Am9
  { root: 41, notes: [60, 64, 65, 69] }, // Fmaj7
  { root: 48, notes: [59, 64, 67, 72] }, // Cmaj7
  { root: 43, notes: [59, 62, 64, 67] }, // Em7
];
const LOFI: readonly Chord[] = [
  { root: 50, notes: [53, 57, 60, 64] }, // Dm9
  { root: 43, notes: [53, 59, 62, 64] }, // G13
  { root: 48, notes: [55, 59, 62, 64] }, // Cmaj9
  { root: 45, notes: [55, 59, 60, 64] }, // Am9
];
const SYNTH: readonly Chord[] = [
  { root: 45, notes: [57, 60, 64] }, // Am
  { root: 41, notes: [57, 60, 65] }, // F
  { root: 48, notes: [55, 60, 64] }, // C
  { root: 43, notes: [55, 59, 62] }, // G
];
const PENTATONIC = [69, 72, 74, 76, 79, 81];

function chillBar({ ctx, out, noise, at, bar, beat, step, chord }: BarTools) {
  const length = beat * 4;
  const pad = lowpass(ctx, out, 1500);
  chord.notes.forEach((note, i) => tone(ctx, pad, { freq: hz(note), at, dur: length - 0.2, gain: 0.02, type: i % 2 ? 'triangle' : 'sine', attack: 0.9, release: 1.2 }));
  tone(ctx, out, { freq: hz(chord.root), at, dur: beat * 1.6, gain: 0.075, release: 0.5 });
  tone(ctx, out, { freq: hz(chord.root), at: at + beat * 2, dur: beat * 0.9, gain: 0.05, release: 0.4 });
  [0, 3, 6, 8, 11, 14].forEach((s, k) => {
    const note = chord.notes[(k + bar) % chord.notes.length] + 12;
    tone(ctx, out, { freq: hz(note), at: at + s * step, dur: 0.06, gain: 0.026 + jitter(bar * 9 + k) * 0.012, type: 'triangle', release: 0.7 });
  });
  [2, 6, 10, 14].forEach((s, k) => hush(ctx, out, noise, at + s * step, 'highpass', 6500, 0.05, 0.011, bar * 5 + k));
}

function lofiBar({ ctx, out, noise, at, bar, beat, step, chord }: BarTools) {
  const swing = beat * 0.12;
  const when = (s: number) => at + s * step + (s % 4 === 2 ? swing : 0);
  const keys = lowpass(ctx, out, 1500);
  [0, 10].forEach(s => chord.notes.forEach((note, i) => tone(ctx, keys, {
    freq: hz(note), at: when(s) + i * 0.014, dur: 0.12, gain: s === 0 ? 0.04 : 0.028, type: 'triangle', attack: 0.006, release: 1.0,
  })));
  tone(ctx, out, { freq: hz(chord.root), at, dur: beat * 1.1, gain: 0.08, release: 0.35 });
  tone(ctx, out, { freq: hz(chord.root), at: when(10), dur: beat * 0.5, gain: 0.055, release: 0.3 });
  [0, 7, 10].forEach(s => kick(ctx, out, when(s), s === 0 ? 0.16 : 0.11));
  [4, 12].forEach((s, k) => {
    hush(ctx, out, noise, when(s), 'bandpass', 1700, 0.15, 0.085, bar * 7 + k);
    tone(ctx, out, { freq: 190, at: when(s), dur: 0.02, gain: 0.05, release: 0.07 });
  });
  for (let s = 0; s < 16; s += 2) hush(ctx, out, noise, when(s), 'highpass', 7500, 0.035, (s % 4 ? 0.016 : 0.026) * (0.7 + jitter(bar * 16 + s) * 0.5), bar * 31 + s);
  [2, 6, 13].forEach((s, k) => {
    if (jitter(bar * 3 + k) < 0.45) return;
    const note = PENTATONIC[Math.floor(jitter(bar * 11 + k * 5) * PENTATONIC.length)];
    tone(ctx, out, { freq: hz(note), at: when(s), dur: 0.2, gain: 0.026, release: 0.6 });
  });
}

function synthBar({ ctx, out, noise, at, bar, beat, step, chord }: BarTools) {
  const bass = lowpass(ctx, out, 520);
  for (let s = 0; s < 16; s += 2) {
    const note = chord.root + (s === 6 || s === 14 ? 12 : 0);
    tone(ctx, bass, { freq: hz(note), at: at + s * step, dur: step * 1.3, gain: 0.06, type: 'sawtooth', attack: 0.006, release: 0.08 });
  }
  const pad = lowpass(ctx, out, 1100);
  chord.notes.forEach((note, i) => tone(ctx, pad, {
    freq: hz(note), at, dur: beat * 4 - 0.1, gain: 0.014, type: 'sawtooth', attack: 0.25, release: 0.4, detune: i % 2 ? 7 : -7,
  }));
  const arp = lowpass(ctx, out, 2600);
  const ladder = [...chord.notes, ...chord.notes.map(n => n + 12)];
  for (let s = 0; s < 16; s++) {
    tone(ctx, arp, { freq: hz(ladder[s % ladder.length] + 12), at: at + s * step, dur: step * 0.5, gain: 0.011 + jitter(bar * 16 + s) * 0.004, type: 'square', attack: 0.004, release: 0.12 });
  }
  [0, 4, 8, 12].forEach(s => kick(ctx, out, at + s * step, 0.12));
  [4, 12].forEach((s, k) => hush(ctx, out, noise, at + s * step, 'bandpass', 1500, 0.17, 0.05, bar * 3 + k));
  [2, 6, 10, 14].forEach((s, k) => hush(ctx, out, noise, at + s * step, 'highpass', 8000, 0.05, 0.018, bar * 5 + k));
}

interface TrackDef { bpm: number; chords: readonly Chord[]; bar: (tools: BarTools) => void; cutoff: number }
const TRACKS: Record<MusicTrackId, TrackDef> = {
  chill: { bpm: 68, chords: CHILL, bar: chillBar, cutoff: 7000 },
  lofi: { bpm: 76, chords: LOFI, bar: lofiBar, cutoff: 5200 },
  synth: { bpm: 100, chords: SYNTH, bar: synthBar, cutoff: 9000 },
};

export function createNoise(ctx: Ctx): AudioBuffer {
  const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let seed = 1;
  for (let i = 0; i < data.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    data[i] = seed / 2147483648 - 1;
  }
  return buffer;
}

/** Schedules one bar of `track` starting at `at`; returns the bar's length in seconds. */
export function scheduleBar(track: MusicTrackId, ctx: Ctx, out: AudioNode, noise: AudioBuffer, at: number, bar: number): number {
  const def = TRACKS[track];
  const beat = 60 / def.bpm;
  def.bar({ ctx, out, noise, at, bar, beat, step: beat / 4, chord: def.chords[bar % def.chords.length] });
  return beat * 4;
}

interface Voice { id: MusicTrackId; out: GainNode; timer: number; next: number; bar: number }

/**
 * One track at a time, cross-faded. `set(null)` fades out and stops scheduling; scheduling only ever runs while a
 * track is audible. Everything is routed through a per-track gain so a fade never touches the shared mix.
 */
export function createMusicPlayer(ctx: AudioContext, destination: AudioNode) {
  const noise = createNoise(ctx);
  let voice: Voice | null = null;

  function retire(old: Voice) {
    window.clearInterval(old.timer);
    const now = ctx.currentTime;
    old.out.gain.cancelScheduledValues(now);
    old.out.gain.setValueAtTime(old.out.gain.value, now);
    old.out.gain.setTargetAtTime(0, now, FADE_OUT_S / 3);
    window.setTimeout(() => old.out.disconnect(), FADE_OUT_S * 1000 + 400);
  }

  function begin(id: MusicTrackId) {
    const out = ctx.createGain();
    out.gain.value = 0;
    out.connect(lowpass(ctx, destination, TRACKS[id].cutoff));
    const now = ctx.currentTime;
    out.gain.setTargetAtTime(1, now, FADE_IN_S / 3);
    const next: Voice = { id, out, timer: 0, next: now + 0.08, bar: 0 };
    const fill = () => {
      // A throttled timer can fall behind the audio clock; restart on the beat instead of stacking past bars
      if (next.next < ctx.currentTime) next.next = ctx.currentTime + 0.05;
      while (next.next < ctx.currentTime + LOOKAHEAD_S) next.next += scheduleBar(id, ctx, out, noise, next.next, next.bar++);
    };
    fill();
    next.timer = window.setInterval(fill, TICK_MS);
    return next;
  }

  return {
    get track(): MusicTrackId | null { return voice?.id ?? null; },
    set(id: MusicTrackId | null) {
      if (voice?.id === id) return;
      if (voice) retire(voice);
      voice = id ? begin(id) : null;
    },
    dispose() { if (voice) retire(voice); voice = null; },
  };
}
