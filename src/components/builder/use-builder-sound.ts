/**
 * Sounds of the team builder: the Roll Academy's own synthesised cues, off until the player turns them on. The audio
 * code is fetched only then (or on a later visit with sound on), so everyone else downloads nothing.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { AcademyCue, createAcademyAudio } from '../roll-academy/academy-audio';

const KEY = 'metatft:builder-sound';
type Engine = ReturnType<typeof createAcademyAudio>;

function saved(): boolean {
  try {
    return window.localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

async function loadEngine(): Promise<Engine> {
  const { createAcademyAudio: create } = await import('../roll-academy/academy-audio');
  const engine = create();
  engine.configure({ sound: true, masterVolume: 0.65, sfxVolume: 0.8, music: false, musicVolume: 0, musicTrack: 'chill' });
  return engine;
}

export function useBuilderSound() {
  const [on, setOn] = useState(saved);
  const engine = useRef<Engine | null>(null);

  useEffect(() => {
    if (!on) return;
    let live = true;
    // Browsers start audio only from a gesture: every press may be the first one after the engine arrives
    const unlock = () => engine.current?.unlock();
    void loadEngine().then(
      (e) => {
        if (!live) return e.close();
        engine.current = e;
        // The switch itself was the gesture: answer it with a sound
        if (navigator.userActivation?.isActive) {
          e.unlock();
          window.setTimeout(() => e.play('lift'), 60);
        }
      },
      () => undefined
    );
    window.addEventListener('pointerdown', unlock);
    return () => {
      live = false;
      window.removeEventListener('pointerdown', unlock);
      engine.current?.close();
      engine.current = null;
    };
  }, [on]);

  const toggle = useCallback(() => {
    setOn((was) => {
      try {
        window.localStorage.setItem(KEY, was ? '0' : '1');
      } catch {
        // private mode: the choice lasts until the page closes
      }
      return !was;
    });
  }, []);
  const play = useCallback((cue: AcademyCue) => engine.current?.play(cue), []);
  return { on, toggle, play };
}
