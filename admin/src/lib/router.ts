import { useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';

const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
if (typeof window !== 'undefined') window.addEventListener('popstate', emit);

export function go(to: string) {
  if (to === location.pathname + location.search) return;
  const move = () => {
    history.pushState(null, '', to);
    flushSync(emit);
    window.scrollTo(0, 0);
  };
  if (document.startViewTransition) document.startViewTransition(move);
  else move();
}
const subscribe = (l: () => void) => (listeners.add(l), () => void listeners.delete(l));
export const useLocation = () => new URL(useSyncExternalStore(subscribe, () => location.href));
export function useParam(name: string, fallback: string): [string, (v: string) => void] {
  const url = useLocation();
  return [url.searchParams.get(name) ?? fallback, (v) => {
    const next = new URL(location.href);
    if (v === fallback) next.searchParams.delete(name);
    else next.searchParams.set(name, v);
    history.replaceState(null, '', next);
    emit();
  }];
}
