/**
 * What the "Đã chép mã" notice shows, and the screen-reader line that goes with it. One notice for the whole page
 * (components/common/copied-team-toast.tsx draws it), written by CopyTeamCodeButton. Kept free of React like
 * hint-tooltip-store.ts.
 */
export interface CopiedTeam {
  /** Goes up on every copy, also of the same comp: restarts the timer */
  seq: number;
  name?: string;
  units: readonly string[];
}

let current: CopiedTeam | null = null;
let seq = 0;
const listeners = new Set<() => void>();
let mount: (() => void) | null = null;
let live: HTMLElement | null = null;

const emit = () => listeners.forEach((fn) => fn());

export const copiedTeamStore = {
  get: () => current,
  subscribe(fn: () => void) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
  /** Mounts the notice and its live region. Called on press, before the copy resolves, so the region is on the page
   *  by the time its text changes (a region added together with its text is not read out). */
  prepare() {
    mount?.();
    mount = null;
    if (live?.isConnected || typeof document === 'undefined') return;
    live = document.createElement('div');
    live.setAttribute('role', 'status');
    live.style.cssText = 'position:fixed;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap';
    document.body.appendChild(live);
  },
  show(team: Omit<CopiedTeam, 'seq'>, spoken: string) {
    current = { ...team, seq: ++seq };
    // The same sentence twice is not read again: a trailing space makes it a change
    if (live) live.textContent = live.textContent === spoken ? `${spoken}\u00A0` : spoken;
    emit();
  },
  hide(ofSeq?: number) {
    if (!current || (ofSeq !== undefined && current.seq !== ofSeq)) return;
    current = null;
    emit();
  },
};

export function registerCopiedTeamMount(fn: () => void) {
  mount = fn;
}
