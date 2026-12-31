import { useEffect, useState } from 'react';

const hashOf = (): string => (typeof window === 'undefined' ? '' : window.location.hash.slice(1));

/**
 * A filter kept after the "#" of the address, so a link or a search result opens the list already filtered
 * ("/tuong#cost-3", "/loi#prismatic") and Back returns to the choice made. `toHash` gives '' for "all".
 */
export function useHashFilter<T>(fromHash: (hash: string) => T, toHash: (value: T) => string): [T, (next: T) => void] {
  const [value, setValue] = useState<T>(() => fromHash(hashOf()));
  useEffect(() => {
    const sync = () => setValue(fromHash(hashOf()));
    window.addEventListener('popstate', sync);
    window.addEventListener('hashchange', sync);
    return () => {
      window.removeEventListener('popstate', sync);
      window.removeEventListener('hashchange', sync);
    };
  }, [fromHash]);
  const change = (next: T) => {
    setValue(next);
    const { pathname, search } = window.location;
    const hash = toHash(next);
    window.history.replaceState(window.history.state, '', `${pathname}${search}${hash && `#${hash}`}`);
  };
  return [value, change];
}
