import { recommendEmblemTeams } from './engine';
import type { EmblemProgress, EmblemRequest, EmblemResponse, EmblemRules } from './types';

export interface EmblemSearchMessage {
  rules: EmblemRules;
  request: EmblemRequest;
}

export type EmblemWorkerMessage =
  | { kind: 'ready' }
  | { kind: 'progress'; progress: EmblemProgress }
  | { kind: 'result'; result: EmblemResponse }
  | { kind: 'error' };

const channel = self as unknown as {
  onmessage: ((event: MessageEvent<EmblemSearchMessage>) => void) | null;
  postMessage: (message: EmblemWorkerMessage) => void;
};

channel.postMessage({ kind: 'ready' });

channel.onmessage = ({ data: { rules, request } }) => {
  try {
    const result = recommendEmblemTeams(rules, request, {
      now: () => performance.now(),
      deadlineMs: performance.now() + (request.mode === 'v1' ? 480 : 2750),
      onProgress: (progress) => channel.postMessage({ kind: 'progress', progress }),
    });
    channel.postMessage({ kind: 'result', result });
  } catch {
    channel.postMessage({ kind: 'error' });
  }
};
