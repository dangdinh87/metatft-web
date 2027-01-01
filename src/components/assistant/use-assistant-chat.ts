/**
 * Chat state for the assistant widget: sends the windowed history to /api/assistant/chat (strict
 * question/answer turns, replies trimmed like the server does, the page locale so Choncc answers in it),
 * streams the plain-text reply into the last bubble, persists the thread in localStorage.
 * A repeated question the server refuses (429 'duplicate') blocks only that question, never the composer.
 *
 * Reply status drives the UI (components/chat.md):
 *  - 'streaming' : text still arriving (caret at the end, no action row)
 *  - 'done'      : finished (action row: copy / regenerate / report)
 *  - 'stopped'   : reader pressed stop — partial text kept, NOT an error, still regenerable
 *  - 'error'     : no answer — two-tier error with a retry button
 */
import { useShopAccVisible } from '../support/shop-acc-banner';
import { isShopAccQuestion, SHOP_ACC_ANSWER } from '../../lib/assistant/shop-acc-intent';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ASSISTANT_LIMITS,
  type AssistantChatMessage,
  type RateLimitReason,
} from '../../lib/assistant/assistant-shared-types';
import { tx } from '../../lib/i18n/tx';
import type { SiteLang } from '../../lib/seo/site-config';
import type { StatsRegion } from '../../types/tft';
import { track } from '../../lib/track';

export type ReplyStatus = 'streaming' | 'done' | 'stopped' | 'error';

export interface ChatBubble extends AssistantChatMessage {
  id: string;
  /** Assistant replies only. */
  status?: ReplyStatus;
  /** 'fallback' = answered from site data without the AI model; 'shop' = the fixed shop-acc answer (shop-acc-intent). */
  source?: 'ai' | 'fallback' | 'shop';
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

/** 'duplicate': the same question was refused as a repeat; only that question is blocked. */
export type SendResult = 'sent' | 'limited' | 'duplicate' | 'ignored';

/** A question refused as a repeat, until `until`; `inThread` = its answer is already on screen. */
export interface DuplicateNotice {
  until: number;
  inThread: boolean;
}

/** Same normalization as the server's duplicate guard (assistant-spam-guard fingerprint). */
export function questionKey(text: string): string {
  return text.toLowerCase().normalize('NFC').replace(/[\s\p{P}\p{S}]+/gu, ' ').trim();
}

/** How the conversation opened and how many questions it has: historyForRequest drops the early ones */
export function conversationSpan(history: ChatBubble[]): { opening: string; turn: number } {
  const asked = history.filter((m) => m.role === 'user');
  return { opening: asked[0]?.content.trim().slice(0, ASSISTANT_LIMITS.maxPromptChars) ?? '', turn: asked.length };
}

/**
 * The turns sent to the server: strictly question, answer, question… ending on the last question.
 * A failed answer is not sent, so its question would sit next to the following one: the later of two
 * questions in a row is kept (the server enforces the same). Replies are cut like the server cuts them,
 * which keeps the body far under its size cap.
 */
export function historyForRequest(history: ChatBubble[]): AssistantChatMessage[] {
  const turns: AssistantChatMessage[] = [];
  for (const m of history) {
    if (m.role === 'assistant' && m.status !== 'done' && m.status !== 'stopped') continue;
    const content = (m.role === 'assistant' ? m.content.slice(0, ASSISTANT_LIMITS.maxHistoryReplyChars) : m.content).trim();
    if (!content) continue;
    if (!turns.length && m.role !== 'user') continue;
    if (turns.length && turns[turns.length - 1].role === m.role) turns[turns.length - 1] = { role: m.role, content };
    else turns.push({ role: m.role, content });
  }
  let out = turns.slice(-ASSISTANT_LIMITS.historyWindow);
  if (out[0]?.role !== 'user') out = out.slice(1);
  return out;
}

/** `lang`: content language (entity names); `locale`: the page's language, so Choncc answers in it. */
export function useAssistantChat(lang: 'vi' | 'en', region: StatsRegion, locale: SiteLang = lang) {
  const shopVisible = useShopAccVisible();
  // Read at send time: the reader may switch server while the panel stays open
  const regionRef = useRef(region);
  regionRef.current = region;
  const [messages, setMessages] = useState<ChatBubble[]>(() => loadStored());
  const [streaming, setStreaming] = useState(false);
  const [cooldown, setCooldown] = useState<ChatCooldown | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const cooldownRef = useRef(cooldown);
  cooldownRef.current = cooldown;
  const [duplicate, setDuplicate] = useState<DuplicateNotice | null>(null);
  /** Questions refused as repeats → until when (only these are blocked) */
  const blockedRef = useRef(new Map<string, number>());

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
            messages: historyForRequest(history),
            ...conversationSpan(history),
            path: window.location.pathname,
            lang,
            locale,
            region: regionRef.current,
          }),
        });
        if (res.status === 429) {
          // Rate limited: drop the pending bubble; the caller puts the question back in the composer
          const body = (await res.json().catch(() => null)) as { reason?: RateLimitReason; retryAfter?: number } | null;
          const secs = Number(res.headers.get('Retry-After')) || body?.retryAfter || 10;
          setMessages((prev) => prev.slice(0, -1));
          setNow(Date.now());
          if (body?.reason === 'duplicate') {
            // Only this question is refused: block it alone, the composer stays open for others
            const asked = [...history].reverse().find((m) => m.role === 'user')?.content ?? '';
            const until = Date.now() + secs * 1000;
            blockedRef.current.set(questionKey(asked), until);
            const answered = history.some(
              (m, i) => m.role === 'user' && questionKey(m.content) === questionKey(asked) && history[i + 1]?.role === 'assistant' && history[i + 1].status === 'done'
            );
            setDuplicate({ until, inThread: answered });
            return 'duplicate';
          }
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
    [lang, locale]
  );

  const send = useCallback(
    async (raw: string): Promise<SendResult> => {
      const text = raw.trim().slice(0, ASSISTANT_LIMITS.maxPromptChars);
      if (text.length < ASSISTANT_LIMITS.minPromptChars || abortRef.current) return 'ignored';
      if (cooldownRef.current && Date.now() < cooldownRef.current.until) return 'limited';
      // A question the server just refused as a repeat stays refused here, without a request
      const blockedUntil = blockedRef.current.get(questionKey(text));
      if (blockedUntil && Date.now() < blockedUntil) {
        const answered = messagesRef.current.some((m) => m.role === 'user' && questionKey(m.content) === questionKey(text));
        setDuplicate({ until: blockedUntil, inThread: answered });
        return 'duplicate';
      }
      setDuplicate(null);
      track('choncc_ask'); // the question itself is never sent
      const user: ChatBubble = { id: newId(), role: 'user', content: text };
      // Buying an account (visitors who may see the shop): the shop's fixed answer with its buttons, no model call
      if (shopVisible && isShopAccQuestion(text)) {
        setMessages((prev) => [...prev, user, { id: newId(), role: 'assistant', content: SHOP_ACC_ANSWER, status: 'done', source: 'shop' }]);
        return 'sent';
      }
      setMessages((prev) => [...prev, user]);
      const result = await run([...messagesRef.current, user]);
      // Limited before any answer: take the question back out of the thread too
      if (result === 'limited' || result === 'duplicate') setMessages((prev) => prev.filter((m) => m.id !== user.id));
      return result;
    },
    [run, shopVisible]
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
      if (result === 'limited' || result === 'duplicate') setMessages((prev) => [...prev, last]);
    });
  }, [run]);

  const stop = useCallback(() => abortRef.current?.abort(), []);

  const reset = useCallback(() => {
    abortRef.current?.abort();
    setMessages([]);
    setDuplicate(null);
  }, []);

  const clearDuplicate = useCallback(() => setDuplicate(null), []);

  return { messages, streaming, send, stop, reset, regenerate, cooldown, cooldownLeft, duplicate, clearDuplicate };
}
