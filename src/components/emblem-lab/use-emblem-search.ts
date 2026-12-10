import { useCallback, useEffect, useRef, useState } from 'react';
import { isChunkLoadError, reloadOnceForChunkError } from '../../lib/chunk-reload';
import { EMBLEM_ALGORITHM_VERSION, type EmblemProgress, type EmblemRequest, type EmblemResponse, type EmblemRules } from '../../lib/emblem-lab/types';
import type { EmblemSearchMessage, EmblemWorkerMessage } from '../../lib/emblem-lab/worker';
import workerUrl from '../../lib/emblem-lab/worker?worker&url';

type SearchState =
  | { phase: 'idle' | 'cancelled' | 'timed-out' | 'algorithm-error' | 'worker-unavailable' }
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
    sort(request.unlockedUnitIds), sort(request.ownedUnitIds), request.preferredCarryId, Boolean(request.includeProgression),
  ]);
}

export function useEmblemSearch() {
  const [state, setState] = useState<SearchState>({ phase: 'idle' });
  const active = useRef<{ worker: Worker; timeout: ReturnType<typeof setTimeout> } | null>(null);
  const stop = useCallback(() => {
    const job = active.current;
    if (!job) return;
    active.current = null;
    clearTimeout(job.timeout);
    job.worker.terminate();
  }, []);
  useEffect(() => stop, [stop]);
  const reset = useCallback(() => { stop(); setState({ phase: 'idle' }); }, [stop]);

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
      const worker = new Worker(workerUrl, { type: 'module' });
      let booted = false;
      const timeout = setTimeout(() => {
        if (worker !== active.current?.worker) return;
        stop();
        setState({ phase: booted ? 'timed-out' : 'worker-unavailable' });
      }, 9000);
      active.current = { worker, timeout };
      setState({ phase: 'running' });
      worker.onmessage = ({ data }: MessageEvent<EmblemWorkerMessage>) => {
        if (worker !== active.current?.worker) return;
        if (data.kind === 'ready') {
          booted = true;
          return;
        }
        if (data.kind === 'progress') {
          setState({ phase: 'running', progress: data.progress });
          return;
        }
        stop();
        if (data.kind === 'error') {
          setState({ phase: 'algorithm-error' });
          return;
        }
        if (!data.result.budget.timedOut && !data.result.budget.cancelled
          && !data.result.progressionBudget?.timedOut && !data.result.progressionBudget?.cancelled) {
          cache.set(key, data.result);
          if (cache.size > CACHE_LIMIT) cache.delete(cache.keys().next().value!);
        }
        setState({ phase: 'ready', result: data.result });
      };
      worker.onerror = async (event) => {
        if (worker !== active.current?.worker) return;
        event.preventDefault();
        let gone = isChunkLoadError(event.message);
        if (!booted && !gone) {
          // Browsers often omit the status and message for a failed module Worker fetch.
          // Probe only after a startup failure to distinguish a missing asset from runtime code.
          try {
            const response = await fetch(workerUrl, { cache: 'no-store', signal: AbortSignal.timeout(2500) });
            gone = response.status === 404 || response.status === 410
              || (response.ok && /text\/html/i.test(response.headers.get('content-type') ?? ''));
          } catch {
            // Unavailable network. Offer a manual reload when the connection recovers.
          }
        }
        if (worker !== active.current?.worker) return;
        stop();
        if (gone && reloadOnceForChunkError()) return;
        setState({ phase: booted && !gone ? 'algorithm-error' : 'worker-unavailable' });
      };
      worker.postMessage({ rules, request } satisfies EmblemSearchMessage);
    } catch {
      stop();
      setState({ phase: 'worker-unavailable' });
    }
  }

  return {
    state, search,
    cancel: () => { stop(); setState({ phase: 'cancelled' }); },
    reset,
  };
}
