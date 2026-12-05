/**
 * Chat state for the assistant widget: sends the windowed history to /api/assistant/chat,
 * streams the plain-text reply into the last bubble, persists the thread in localStorage.
 *
 * Reply status drives the UI (components/chat.md):
 *  - 'streaming' : text still arriving (caret at the end, no action row)
 *  - 'done'      : finished (action row: copy / regenerate / report)
 *  - 'stopped'   : reader pressed stop — partial text kept, NOT an error, still regenerable
 *  - 'error'     : no answer — two-tier error with a retry button
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ASSISTANT_LIMITS,
  type AssistantChatMessage,
  type RateLimitReason,
} from '../../lib/assistant/assistant-shared-types';
import { tx } from '../../lib/i18n/tx';
import type { StatsRegion } from '../../types/tft';

export type ReplyStatus = 'streaming' | 'done' | 'stopped' | 'error';

export interface ChatBubble extends AssistantChatMessage {
  id: string;
  /** Assistant replies only. */
  status?: ReplyStatus;
  /** 'fallback' = answered from site data without the AI model. */
  source?: 'ai' | 'fallback';
  /** Human reason shown under "Couldn't answer" when status is 'error'. */
  errorReason?: string;
  /** Official Riot pages the answer drew on (server header X-Assistant-Sources). */
  sources?: Array<{ title: string; url: string }>;
  /** Tier + avg placement of comps exactly as the model saw them (header X-Assistant-Comps). */
  compStats?: Record<string, { tier: string; avgPlace: number }>;
}

function parseCompStats(raw: string | null): ChatBubble['compStats'] {
  if (!raw) return undefined;
  try {
    const rows = JSON.parse(decodeURIComponent(raw)) as unknown[];
    const out: NonNullable<ChatBubble['compStats']> = {};
    for (const r of rows) {
      if (Array.isArray(r) && typeof r[0] === 'string' && typeof r[1] === 'string' && typeof r[2] === 'number') {
        out[r[0]] = { tier: r[1], avgPlace: r[2] };
      }
    }
    return Object.keys(out).length ? out : undefined;
  } catch {
    return undefined;
  }
}

const RIOT_ORIGIN = 'https://teamfighttactics.leagueoflegends.com/';

/** Parses the sources header; only official Riot URLs survive, so nothing else becomes a link. */
function parseSources(raw: string | null): ChatBubble['sources'] {
  if (!raw) return undefined;
  try {
    const list = JSON.parse(decodeURIComponent(raw)) as Array<{ title?: unknown; url?: unknown }>;
    const ok = list
      .filter((x) => typeof x.title === 'string' && typeof x.url === 'string' && x.url.startsWith(RIOT_ORIGIN))
      .map((x) => ({ title: String(x.title).slice(0, 120), url: String(x.url) }))
      .slice(0, 3);
    return ok.length ? ok : undefined;
  } catch {
    return undefined;
  }
}

const STORAGE_KEY = 'metatft_assistant_v2';
const MAX_STORED = 30;

const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

function loadStored(): ChatBubble[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as ChatBubble[]) : [];
    if (!Array.isArray(parsed)) return [];
    // A reply that was mid-stream when the tab closed is treated as stopped, not stuck
    return parsed
      .filter((m) => m && typeof m.content === 'string')
      .map((m) => (m.status === 'streaming' ? { ...m, status: m.content ? 'stopped' : 'error' } : m));
  } catch {
    return [];
  }
}

function errorReason(status: number, retryAfter: string | null): string {
  if (status === 429) {
    return tx("You're asking a bit fast — try again in {s}s.", 'Bạn hỏi hơi nhanh, thử lại sau {s} giây nhé.', {
      s: retryAfter || '10',
    });
  }
  if (status === 413) return tx('That message is too long. Try a shorter one.', 'Câu hỏi dài quá, rút gọn lại giúp mình.');
  if (status === 0) return tx('Lost connection. Check your network.', 'Mất kết nối, kiểm tra mạng rồi thử lại.');
  return tx('Server hiccup. Try again in a moment.', 'Máy chủ đang trục trặc, thử lại sau ít giây.');
}

/** Active client-side cooldown after a 429 (server decides the length via Retry-After). */
export interface ChatCooldown {
  until: number;
  reason: RateLimitReason;
}

export type SendResult = 'sent' | 'limited' | 'ignored';

export function useAssistantChat(lang: 'vi' | 'en', region: StatsRegion) {
  // Read at send time: the reader may switch server while the panel stays open
  const regionRef = useRef(region);
  regionRef.current = region;
  const [messages, setMessages] = useState<ChatBubble[]>(() => loadStored());
  const [streaming, setStreaming] = useState(false);
  const [cooldown, setCooldown] = useState<ChatCooldown | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const cooldownRef = useRef(cooldown);
  cooldownRef.current = cooldown;

  // Tick once a second while a cooldown runs, then clear it
  useEffect(() => {
    if (!cooldown) return;
    const id = window.setInterval(() => {
      const t = Date.now();
      setNow(t);
      if (t >= cooldown.until) setCooldown(null);
    }, 1000);
    return () => window.clearInterval(id);
  }, [cooldown]);

  const cooldownLeft = cooldown ? Math.max(0, Math.ceil((cooldown.until - now) / 1000)) : 0;
  const abortRef = useRef<AbortController | null>(null);
  const messagesRef = useRef(messages);
  messagesRef.current = messages;

  useEffect(() => {
    if (streaming) return; // write once per finished turn, not per token
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(messages.slice(-MAX_STORED)));
    } catch {
      // Storage full / private mode — chat still works for this session
    }
  }, [messages, streaming]);

  useEffect(() => () => abortRef.current?.abort(), []);

  const patchLast = (patch: (m: ChatBubble) => ChatBubble) =>
    setMessages((prev) => (prev.length ? [...prev.slice(0, -1), patch(prev[prev.length - 1])] : prev));

  /** Streams an answer for `history` (which must end with the user turn) into a new bubble. */
  const run = useCallback(
    async (history: ChatBubble[]): Promise<SendResult> => {
      setMessages((prev) => [...prev, { id: newId(), role: 'assistant', content: '', status: 'streaming' }]);
      setStreaming(true);
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      let acc = '';
      try {
        const res = await fetch('/api/assistant/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: ctrl.signal,
          body: JSON.stringify({
            messages: history
              .filter((m) => m.role === 'user' || m.status === 'done' || m.status === 'stopped')
              .slice(-ASSISTANT_LIMITS.historyWindow)
              .map(({ role, content }) => ({ role, content })),
            path: window.location.pathname,
            lang,
            region: regionRef.current,
          }),
        });
        if (res.status === 429) {
          // Rate limited: drop the pending bubble; the caller puts the question back in the composer
          const body = (await res.json().catch(() => null)) as { reason?: RateLimitReason; retryAfter?: number } | null;
          const secs = Number(res.headers.get('Retry-After')) || body?.retryAfter || 10;
          setMessages((prev) => prev.slice(0, -1));
          setNow(Date.now());
          setCooldown({ until: Date.now() + secs * 1000, reason: body?.reason ?? 'rate' });
          return 'limited';
        }
        if (!res.ok || !res.body) {
          const reason = errorReason(res.status, res.headers.get('Retry-After'));
          patchLast((m) => ({ ...m, status: 'error', errorReason: reason }));
          return 'sent';
        }
        const source = res.headers.get('X-Assistant-Source') === 'fallback' ? 'fallback' : 'ai';
        const sources = parseSources(res.headers.get('X-Assistant-Sources'));
        const compStats = parseCompStats(res.headers.get('X-Assistant-Comps'));
        if (sources || compStats) patchLast((m) => ({ ...m, sources, compStats }));
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          acc += decoder.decode(value, { stream: true });
          const snapshot = acc;
          patchLast((m) => ({ ...m, content: snapshot, source }));
        }
        acc += decoder.decode();
        const final = acc.trim();
        patchLast((m) =>
          final
            ? { ...m, content: final, source, status: 'done' }
            : { ...m, status: 'error', errorReason: tx('Got an empty answer.', 'Không nhận được câu trả lời.') }
        );
        return 'sent';
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') {
          // Reader pressed stop: keep what streamed (may be empty). Not an error — nothing broke.
          patchLast((m) => ({ ...m, content: acc.trim(), status: 'stopped' }));
        } else {
          patchLast((m) => ({ ...m, status: 'error', errorReason: errorReason(0, null) }));
        }
        return 'sent';
      } finally {
        abortRef.current = null;
        setStreaming(false);
      }
    },
    [lang]
  );

  const send = useCallback(
    async (raw: string): Promise<SendResult> => {
      const text = raw.trim().slice(0, ASSISTANT_LIMITS.maxPromptChars);
      if (text.length < ASSISTANT_LIMITS.minPromptChars || abortRef.current) return 'ignored';
      if (cooldownRef.current && Date.now() < cooldownRef.current.until) return 'limited';
      const user: ChatBubble = { id: newId(), role: 'user', content: text };
      setMessages((prev) => [...prev, user]);
      const result = await run([...messagesRef.current, user]);
      // Limited before any answer: take the question back out of the thread too
      if (result === 'limited') setMessages((prev) => prev.filter((m) => m.id !== user.id));
      return result;
    },
    [run]
  );

  /** Drops the last reply and asks the same question again (used by "Regenerate" and "Retry"). */
  const regenerate = useCallback(() => {
    if (abortRef.current || (cooldownRef.current && Date.now() < cooldownRef.current.until)) return;
    const list = messagesRef.current;
    const last = list[list.length - 1];
    if (!last || last.role !== 'assistant') return;
    const history = list.slice(0, -1);
    setMessages(history);
    void run(history).then((result) => {
      // Limited: put the previous answer back instead of leaving the question unanswered
      if (result === 'limited') setMessages((prev) => [...prev, last]);
    });
  }, [run]);

  const stop = useCallback(() => abortRef.current?.abort(), []);

  const reset = useCallback(() => {
    abortRef.current?.abort();
    setMessages([]);
  }, []);

  return { messages, streaming, send, stop, reset, regenerate, cooldown, cooldownLeft };
}
