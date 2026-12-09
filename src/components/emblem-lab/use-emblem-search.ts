import { useEffect, useRef, useState } from 'react';
import { EMBLEM_ALGORITHM_VERSION, type EmblemProgress, type EmblemRequest, type EmblemResponse, type EmblemRules } from '../../lib/emblem-lab/types';
import type { EmblemSearchMessage, EmblemWorkerMessage } from '../../lib/emblem-lab/worker';

type SearchState =
  | { phase: 'idle' | 'cancelled' | 'error' }
  | { phase: 'running'; progress?: EmblemProgress }
  | { phase: 'ready'; result: EmblemResponse };

const cache = new Map<string, EmblemResponse>();
const CACHE_LIMIT = 18;

function searchKey(rules: EmblemRules, request: EmblemRequest) {
  const sort = (values = [] as readonly string[]) => [...values].sort();
  return JSON.stringify([
    EMBLEM_ALGORITHM_VERSION, rules.setNumber, rules.patch, rules.rulesVersion, rules.rankedScope,
    request.level, request.mode, request.budget,
    sort(request.emblemIds), sort(request.itemIds), sort(request.requiredUnitIds), sort(request.excludedUnitIds),
    sort(request.unlockedUnitIds), request.preferredCarryId, Boolean(request.includeProgression),
  ]);
}

export function useEmblemSearch() {
  const [state, setState] = useState<SearchState>({ phase: 'idle' });
  const active = useRef<{ worker: Worker; timeout: ReturnType<typeof setTimeout> } | null>(null);
  function stop() {
    const job = active.current;
    if (!job) return;
    active.current = null;
    clearTimeout(job.timeout);
    job.worker.terminate();
  }
  useEffect(() => stop, []);

  function search(rules: EmblemRules, request: EmblemRequest) {
    stop();
    const key = searchKey(rules, request);
    const cached = cache.get(key);
    if (cached) {
      cache.delete(key);
      cache.set(key, cached);
      setState({ phase: 'ready', result: cached });
      return;
    }
    try {
      const worker = new Worker(new URL('../../lib/emblem-lab/worker.ts', import.meta.url), { type: 'module' });
      const timeout = setTimeout(() => {
        if (worker !== active.current?.worker) return;
        stop();
        setState({ phase: 'error' });
      }, 9000);
      active.current = { worker, timeout };
      setState({ phase: 'running' });
      worker.onmessage = ({ data }: MessageEvent<EmblemWorkerMessage>) => {
        if (worker !== active.current?.worker) return;
        if (data.kind === 'progress') {
          setState({ phase: 'running', progress: data.progress });
          return;
        }
        stop();
        if (data.kind === 'error') {
          setState({ phase: 'error' });
          return;
        }
        if (!data.result.budget.timedOut && !data.result.budget.cancelled) {
          cache.set(key, data.result);
          if (cache.size > CACHE_LIMIT) cache.delete(cache.keys().next().value!);
        }
        setState({ phase: 'ready', result: data.result });
      };
      worker.onerror = () => {
        if (worker !== active.current?.worker) return;
        stop();
        setState({ phase: 'error' });
      };
      worker.postMessage({ rules, request } satisfies EmblemSearchMessage);
    } catch {
      stop();
      setState({ phase: 'error' });
    }
  }

  return {
    state, search,
    cancel: () => { stop(); setState({ phase: 'cancelled' }); },
    reset: () => { stop(); setState({ phase: 'idle' }); },
  };
}
