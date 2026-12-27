/**
 * The reader's pinned comps on the tier list: which rows they are today (a comp whose id left the list is found again
 * by its lineup) and one line per row about what moved since the last visit. Rules: lib/comps/pinned-comps.ts.
 * Kept in this browser only.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { META_COMPS } from '../../data/metaComps';
import { pinChange, resolvePins, seePin, type PinRecord, type PinRecords } from '../../lib/comps/pinned-comps';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { formatMonthDay } from '../../lib/articles/midpatch-addendum-merge';
import { tx } from '../../lib/i18n/tx';
import { track } from '../../lib/track';
import type { MetaComp } from '../../types/tft';

const PINS_KEY = 'metatft:pinned-comps';
const RECORDS_KEY = 'metatft:pinned-seen';

function read<T>(key: string, fallback: T, valid: (x: unknown) => boolean): T {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(key) ?? 'null');
    return valid(parsed) ? (parsed as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage unavailable (private mode): pins last for this visit only
  }
}

const isRecord = (r: unknown): r is PinRecord => {
  const x = r as Partial<PinRecord> | null;
  return Boolean(x && Array.isArray(x.units) && typeof x.scope === 'string' && typeof x.last?.at === 'number' && typeof x.last.avg === 'number');
};

const bundledUnits = (id: string) => META_COMPS.find((c) => c.id === id)?.units.map((u) => u.champId);

export interface PinnedComps {
  isPinned: (id: string) => boolean;
  togglePin: (id: string) => void;
  /** The line under a pinned row's badges; undefined when there is nothing to say */
  noteOf: (id: string) => string | undefined;
}

/** `scope`: the server and rank the listed numbers are of; null while the list is the bundled guides */
export function usePinnedComps(comps: readonly MetaComp[], scope: string | null): PinnedComps {
  const { locName, locale } = useLanguage();
  const [pins, setPins] = useState<string[]>(() =>
    typeof window === 'undefined' ? [] : read<unknown[]>(PINS_KEY, [], Array.isArray).filter((x): x is string => typeof x === 'string')
  );
  const [records, setRecords] = useState<PinRecords>(() => {
    if (typeof window === 'undefined') return {};
    const stored = read<Record<string, unknown>>(RECORDS_KEY, {}, (x) => Boolean(x) && typeof x === 'object' && !Array.isArray(x));
    return Object.fromEntries(Object.entries(stored).filter((e): e is [string, PinRecord] => isRecord(e[1])));
  });

  const shown = useMemo(() => resolvePins(pins, records, comps, bundledUnits), [pins, records, comps]);
  // Shown comp id → the pins it stands for
  const byComp = useMemo(() => {
    const out = new Map<string, string[]>();
    for (const [pin, comp] of shown) out.set(comp.id, [...(out.get(comp.id) ?? []), pin]);
    return out;
  }, [shown]);

  useEffect(() => {
    if (scope === null || shown.size === 0) return;
    const now = Date.now();
    let changed = false;
    const next: PinRecords = { ...records };
    for (const [pin, comp] of shown) {
      // A stand-in's numbers are its own: the pin keeps the lineup it was made on
      if (comp.id !== pin && !comp.mergedIds?.includes(pin)) continue;
      // Bundled guides among the live comps, and comps on too few games: their average is no reading
      if (!comp.gamesSampled || comp.lowSample) continue;
      const seen = seePin(records[pin], comp, scope, now);
      if (seen === records[pin]) continue;
      next[pin] = seen;
      changed = true;
    }
    if (!changed) return;
    setRecords(next);
    write(RECORDS_KEY, next);
  }, [shown, records, scope]);

  // The rows are memoized: the handler they get must not change with every pin
  const latest = useRef({ byComp, pins, records });
  latest.current = { byComp, pins, records };
  const togglePin = useCallback((id: string) => {
    const now = latest.current;
    const standsFor = now.byComp.get(id);
    track('comp_pin', { action: standsFor ? 'unpin' : 'pin', item: id });
    const next = standsFor ? now.pins.filter((p) => !standsFor.includes(p)) : [id, ...now.pins];
    setPins(next);
    write(PINS_KEY, next);
    if (!standsFor) return;
    const kept = Object.fromEntries(Object.entries(now.records).filter(([pin]) => next.includes(pin)));
    setRecords(kept);
    write(RECORDS_KEY, kept);
  }, []);

  const notes = useMemo(() => {
    const out = new Map<string, string>();
    if (scope === null) return out;
    for (const [pin, comp] of shown) {
      const record = records[pin];
      if (comp.id !== pin && !comp.mergedIds?.includes(pin)) {
        const gone = record ?? META_COMPS.find((c) => c.id === pin);
        if (gone) out.set(comp.id, tx('In place of {name}, which you pinned', 'Thay cho {name} bạn đã ghim', { name: locName({ name: gone.name, nameEn: gone.nameEn }) }));
        continue;
      }
      const change = comp.gamesSampled && !comp.lowSample ? pinChange(record, comp, scope) : null;
      if (!change) continue;
      const day = new Date(change.since);
      const parts = [
        change.tier && `${change.tier.from} → ${change.tier.to}`,
        change.avg && tx('avg {a} → {b}', 'TB {a} → {b}', { a: change.avg.from.toFixed(2), b: change.avg.to.toFixed(2) }),
      ].filter(Boolean);
      out.set(comp.id, tx('Since {day}: {what}', 'Từ {day}: {what}', { day: formatMonthDay({ month: day.getMonth() + 1, day: day.getDate() }, locale), what: parts.join(', ') }));
    }
    return out;
  }, [shown, records, scope, locName, locale]);

  const isPinned = useCallback((id: string) => byComp.has(id), [byComp]);
  const noteOf = useCallback((id: string) => notes.get(id), [notes]);
  return useMemo(() => ({ isPinned, togglePin, noteOf }), [isPinned, togglePin, noteOf]);
}
