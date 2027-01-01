/**
 * Floating chat panel (bottom-right popover on desktop, near-full-screen sheet on mobile).
 * Follows the chat pattern (evon ui-ux `components/chat.md`) on DESIGN.md tokens:
 *  - no per-message avatars: the user side is a filled bubble, answers are plain text on the panel;
 *    the mascot sits in the header and its face carries the state (looks up while answering, dizzy on
 *    an error, asleep while rate-limited)
 *  - new chat = the mascot (boop-able) in the empty space + suggestions right above the composer
 *  - streaming caret, stop keeps partial text, two-tier error with Retry
 *  - action row (copy / regenerate / report) under each finished answer
 *  - follow the stream only while the reader is at the bottom; otherwise offer a ↓ button
 *  - controls are 40px targets; secondary text uses the DESIGN.md faint grey (≥ 4.5:1 on the panel)
 * Loaded lazily the first time the reader opens the assistant.
 */
import { motion, useReducedMotion } from 'framer-motion';
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { ASSISTANT_LIMITS, type RateLimitReason } from '../../lib/assistant/assistant-shared-types';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { CHAT_LOG_RETENTION_DAYS } from '../../lib/legal-content';
import { buildSitePath } from '../../lib/seo/site-routes';
import type { StatsRegion } from '../../types/tft';
import { answerPlainText, repairAnswerLinks } from '../../lib/assistant/answer-links';
import { AssistantAnswer } from './AssistantAnswer';
import { useAssistantComps } from './AssistantCompCard';
import { useChatScrollAnchor } from './use-chat-scroll-anchor';
import { ArrowDownIcon, ArrowUpIcon, CloseIcon, FlagIcon, NewChatIcon, StopIcon } from '../common/ui-icons';
import { useAssistantChat, type ChatBubble, type DuplicateNotice } from './use-assistant-chat';
import { navigateInApp } from './assistant-navigate';
import { useShopAccVisible } from '../support/shop-acc-banner';
import { Mascot, type MascotMood } from '../common/mascot';
import type { ReportTarget } from './ReportToTelegramModal';

const COMPOSER_MAX_HEIGHT = 160;

/** 40px icon buttons in the header (audit P3-20: they were 32px) */
const headerBtn =
  'grid size-10 shrink-0 place-items-center rounded-[8px] text-[#8B98A9] hover:text-[#F3F4F6] hover:bg-[#263040]/60 disabled:opacity-30 disabled:pointer-events-none cursor-pointer transition-colors';


/** The shop chip: the only highlighted one (owner 17/12/2026: "tầm 4 câu thôi, highlight đẹp hơn"). */
const SHOP_CHIP = 'Có acc ĐTCL nào rẻ rẻ không shop?';

/**
 * Four starter chips (owner 17/12/2026: "cải thiện bộ câu hỏi khác", "tầm 4 câu thôi", "thoải mái, vui vẻ hơn"), picked from what readers
 * really ask Choncc (assistant_chats 11–17/12): the easy-climb chip is the most tapped and stays; Exodia and emblems
 * are typed most. Visitors who may see the shop (useShopAccVisible) get the shop chip last, with the fixed answer and the
 * admin's Zalo (shop-acc-intent.ts, no model call); everyone else gets Smeech's 9 traits there instead.
 */
function starterChips(shop: boolean): string[] {
  return [
    tx('Easiest comp to climb with this patch?', 'Leo rank bản này đánh đội nào cho dễ thở?'),
    tx('Which Exodia comp is strong right now?', 'Muốn chơi Exodia thì đội nào đang ngon?'),
    tx('I have a Classical Emblem. What do I play?', 'Lỡ cầm Ấn Cổ Điển rồi, chơi gì giờ?'),
    shop ? SHOP_CHIP : tx('How do I hit 9 traits to unlock Smeech?', 'Kích 9 tộc/hệ mở Smeech kiểu gì đây?'),
  ];
}

/** One plain line per limit type; the countdown itself sits on the send button. */
function cooldownCopy(reason: RateLimitReason, secs: number): string {
  const mins = Math.ceil(secs / 60);
  switch (reason) {
    case 'daily':
      // The daily window can be hours long: "1380 phút" reads as broken, say hours instead
      return mins > 90
        ? tx("That's today's question limit. Back in about {h} h.", 'Hôm nay bạn đã hỏi đủ lượt. Quay lại sau khoảng {h} giờ.', { h: Math.ceil(mins / 60) })
        : tx("That's today's question limit. Back in {m} min.", 'Hôm nay bạn đã hỏi đủ lượt. Quay lại sau {m} phút.', { m: mins });
    case 'duplicate':
      // Not a cooldown any more (the widget blocks only the repeated question): kept for old servers
      return tx(
        'You asked that several times in a row. Ask it another way, or wait {m} min.',
        'Câu này bạn đã hỏi nhiều lần liền. Hỏi theo cách khác, hoặc đợi {m} phút.',
        { m: mins }
      );
    case 'busy':
      return tx('Busy right now. Try again in {s}s.', 'Đang đông người hỏi. Thử lại sau {s} giây.', { s: secs });
    default:
      return tx('Slow down a little. Send again in {s}s.', 'Gửi nhanh quá. Đợi {s} giây rồi gửi tiếp.', { s: secs });
  }
}

/** A repeated question was refused: only that question waits, the composer stays open. */
function duplicateCopy(d: DuplicateNotice): string {
  if (d.inThread) return tx('You just asked that. The answer is above.', 'Câu này bạn vừa hỏi rồi, câu trả lời ở phía trên.');
  const mins = Math.max(1, Math.ceil((d.until - Date.now()) / 60_000));
  return tx(
    'You asked that several times in a row. Ask it another way, or wait {m} min.',
    'Câu này bạn đã hỏi nhiều lần liền. Hỏi theo cách khác, hoặc đợi {m} phút.',
    { m: mins }
  );
}

function questionBefore(messages: ChatBubble[], idx: number): string | undefined {
  for (let i = idx - 1; i >= 0; i--) if (messages[i].role === 'user') return messages[i].content;
  return undefined;
}

export default function AssistantChatPanel({
  onClose,
  onReport,
  initialDraft = '',
  region,
}: {
  onClose: () => void;
  onReport: (target: ReportTarget) => void;
  /** Stats server the reader is viewing; sent with each question */
  region: StatsRegion;
  /** Question carried over from the command palette; the reader sends it with Enter */
  initialDraft?: string;
}) {
  const { lang, locale } = useLanguage();
  const contentLang = lang === 'en' ? 'en' : 'vi';
  const shopVisible = useShopAccVisible();
  const { comps, live: compsLive } = useAssistantComps(contentLang, region);
  // The page locale goes with each question: Choncc answers /es readers in Spanish (audit P2-32)
  const { messages, streaming, send, stop, reset, regenerate, cooldown, cooldownLeft, duplicate, clearDuplicate } = useAssistantChat(
    contentLang,
    region,
    locale
  );
  const privacyHref = `${buildSitePath({ lang: locale, tab: 'comps', detail: null, legal: true }).pathname}#privacy`;
  const limited = cooldownLeft > 0;
  const [draft, setDraft] = useState(initialDraft);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLOListElement>(null);
  const spacerRef = useRef<HTMLDivElement>(null);
  const reduceMotion = useReducedMotion();
  const lastUserId = [...messages].reverse().find((m) => m.role === 'user')?.id ?? null;
  const { hasBelow, onScroll, jumpToLatest } = useChatScrollAnchor(scrollRef, listRef, spacerRef, lastUserId, messages.length);

  useEffect(() => {
    inputRef.current?.focus({ preventScroll: true });
  }, []);

  // Composer grows with its text up to ~6 lines, then scrolls inside
  useLayoutEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, COMPOSER_MAX_HEIGHT)}px`;
  }, [draft]);

  const submit = (text = draft) => {
    if (streaming || limited || text.trim().length < ASSISTANT_LIMITS.minPromptChars || text.length > ASSISTANT_LIMITS.maxPromptChars) return;
    setDraft('');
    inputRef.current?.focus({ preventScroll: true });
    void send(text).then((result) => {
      // Rate limited: give the question back so the reader can resend after the countdown (or reword
      // a repeated one)
      if (result === 'limited' || result === 'duplicate') setDraft((d) => d || text);
    });
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      submit();
    }
  };

  const copy = async (m: ChatBubble) => {
    try {
      await navigator.clipboard.writeText(answerPlainText(repairAnswerLinks(m.content, { comps, live: compsLive })));
      setCopiedId(m.id);
      window.setTimeout(() => setCopiedId((id) => (id === m.id ? null : id)), 1500);
    } catch {
      // Clipboard blocked (insecure context / permissions) — nothing useful to show
    }
  };

  const over = draft.length > ASSISTANT_LIMITS.maxPromptChars;
  const canSend = !over && !limited && draft.trim().length >= ASSISTANT_LIMITS.minPromptChars;
  const isEmpty = messages.length === 0;
  const lastIdx = messages.length - 1;
  const last = messages[lastIdx];
  const mascotMood: MascotMood | null = limited ? 'sleepy' : last?.role === 'assistant' && last.status === 'error' ? 'dizzy' : null;

  const motionProps = reduceMotion
    ? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 } }
    : {
        initial: { opacity: 0, scale: 0.96, y: 6 },
        animate: { opacity: 1, scale: 1, y: 0, transition: { duration: 0.15, ease: 'easeOut' as const } },
        exit: { opacity: 0, scale: 0.96, transition: { duration: 0.1, ease: 'easeIn' as const } },
      };

  return (
    <motion.section
      {...motionProps}
      style={{ transformOrigin: 'bottom right' }}
      aria-label={tx('TFT assistant', 'Trợ lý ĐTCL')}
      className="fixed z-[45] right-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom,0px))] sm:right-4 sm:bottom-4 w-[400px] max-w-[calc(100vw-1.5rem)] h-[600px] max-h-[calc(100dvh-1.5rem-env(safe-area-inset-bottom,0px))] flex flex-col bg-[#181B22] rounded-[14px] overflow-hidden"
    >
      <header className="flex items-center gap-1 pl-3 pr-2 h-12 shrink-0 bg-[#111318]">
        <Mascot size={40} interactive={false} mood={mascotMood} look={streaming && !mascotMood ? 'up' : undefined} className="-my-1.5" />
        <div className="ml-1.5 min-w-0 flex-1">
          <h2 className="text-sm font-bold tracking-wide leading-5 text-white">Choncc</h2>
          <p className="text-[11px] text-[#8B98A9] leading-4 truncate">{tx('Comps, items, patch notes', 'Đội hình, lên đồ, bản cập nhật')}</p>
        </div>
        <button type="button" onClick={reset} disabled={isEmpty} title={tx('New chat', 'Cuộc trò chuyện mới')} aria-label={tx('New chat', 'Cuộc trò chuyện mới')} className={headerBtn}>
          <NewChatIcon className="size-4" />
        </button>
        <button type="button" onClick={() => onReport({ kind: 'site' })} title={tx('Report a problem', 'Báo lỗi / góp ý')} aria-label={tx('Report a problem', 'Báo lỗi / góp ý')} className={headerBtn}>
          <FlagIcon className="size-4" />
        </button>
        <button type="button" onClick={onClose} title={tx('Close (Esc)', 'Đóng (Esc)')} aria-label={tx('Close', 'Đóng')} className={headerBtn}>
          <CloseIcon className="size-4" />
        </button>
      </header>

      <div className="relative flex-1 min-h-0">
        <div
          ref={scrollRef}
          onScroll={onScroll}
          className="relative h-full overflow-y-auto overscroll-contain px-4 py-4"
          aria-live="polite"
          aria-busy={streaming}
        >
          {isEmpty && (
            <div className="grid h-full place-items-center">
              <Mascot size={96} />
            </div>
          )}
          <ol ref={listRef} className="space-y-5">
            {messages.map((m, idx) =>
              m.role === 'user' ? (
                <li key={m.id} data-msg-id={m.id} className="flex justify-end">
                  <p className="w-fit max-w-[85%] rounded-[12px] bg-[#262A34] px-3 py-1.5 text-[13.5px] leading-[22px] text-[#F3F4F6] whitespace-pre-wrap [overflow-wrap:anywhere]">
                    {m.content}
                  </p>
                </li>
              ) : (
                <li key={m.id} data-msg-id={m.id} className="group text-[13.5px] leading-[22px] text-[#C9D1D9]">
                  <AssistantAnswer
                    m={m}
                    isLast={idx === lastIdx}
                    busy={streaming}
                    question={questionBefore(messages, idx)}
                    comps={comps}
                    compsLive={compsLive}
                    lang={contentLang}
                    copied={copiedId === m.id}
                    onCopy={() => void copy(m)}
                    onRegenerate={regenerate}
                    onReport={() => onReport({ kind: 'answer', question: questionBefore(messages, idx), answer: m.content })}
                    onNavigate={() => window.innerWidth < 640 && onClose()}
                  />
                </li>
              )
            )}
          </ol>
          {/* Room to pin the latest question at the top while its answer is short (see use-chat-scroll-anchor) */}
          <div ref={spacerRef} aria-hidden />
        </div>

        {hasBelow && !isEmpty && (
          // Fade the last visible lines into the panel so the jump button never sits on text
          <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-[#181B22] via-[#181B22]/80 to-transparent" />
        )}
        {hasBelow && !isEmpty && (
          <button
            type="button"
            onClick={() => jumpToLatest(!reduceMotion)}
            aria-label={tx('Jump to latest', 'Xuống tin mới nhất')}
            className="absolute bottom-2 left-1/2 -translate-x-1/2 grid size-10 place-items-center rounded-full bg-[#262A34] text-[#D1D5DB] hover:text-white hover:bg-[#2E3340] cursor-pointer transition-colors"
          >
            <ArrowDownIcon className="size-4" />
          </button>
        )}
      </div>

      <div className="shrink-0 px-3 pb-3 pt-2">
        {isEmpty && (
          <div className="mb-3">
            <p className="mb-2 px-0.5 text-xs text-[#8B98A9]">{tx('Suggestions', 'Gợi ý')}</p>
            <div className="flex flex-wrap gap-1.5">
              {starterChips(shopVisible).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => submit(s)}
                  disabled={limited}
                  className={`disabled:opacity-40 disabled:pointer-events-none rounded-full px-3 py-1.5 text-left text-[12.5px] leading-5 cursor-pointer transition-colors ${
                    s === SHOP_CHIP
                      ? 'bg-[#D4A853]/15 font-semibold text-[#F5D27A] ring-1 ring-inset ring-[#D4A853]/45 hover:bg-[#D4A853]/25 hover:text-[#FFE6A3]'
                      : 'bg-[#1F222B] text-[#D1D5DB] hover:bg-[#262A34] hover:text-white'
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        {limited && cooldown && (
          <p role="status" className="mb-2 px-0.5 text-xs text-[#8B98A9]">
            {cooldownCopy(cooldown.reason, cooldownLeft)}
          </p>
        )}
        {!limited && duplicate && (
          <p role="status" className="mb-2 px-0.5 text-xs text-[#8B98A9]">
            {duplicateCopy(duplicate)}
          </p>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
          className={`flex items-end gap-2 rounded-[14px] p-1.5 transition-colors ${
            over ? 'bg-[#2A1A20]' : 'bg-[#111318] focus-within:bg-[#0D0F13]'
          }`}
        >
          <textarea
            ref={inputRef}
            rows={1}
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value);
              if (duplicate) clearDuplicate();
            }}
            onKeyDown={onKeyDown}
            placeholder={tx('Ask about comps, items…', 'Hỏi về đội hình, lên đồ…')}
            aria-label={tx('Message', 'Tin nhắn')}
            className="min-h-10 flex-1 resize-none bg-transparent px-2 py-2 text-sm leading-6 text-[#F3F4F6] placeholder:text-[#848B98] outline-none"
          />
          {streaming ? (
            <button type="button" onClick={stop} title={tx('Stop answering', 'Dừng trả lời')} aria-label={tx('Stop answering', 'Dừng trả lời')} className="grid size-10 shrink-0 place-items-center rounded-[8px] bg-[#F3F4F6] text-[#0D1117] hover:bg-white cursor-pointer">
              <StopIcon className="size-3.5" />
            </button>
          ) : (
            <button type="submit" disabled={!canSend} title={limited ? undefined : tx('Send (Enter)', 'Gửi (Enter)')} aria-label={limited ? tx('Wait {s}s', 'Chờ {s} giây', { s: cooldownLeft }) : tx('Send', 'Gửi')} className="grid size-10 shrink-0 place-items-center rounded-[8px] bg-[#F3F4F6] text-[#0D1117] hover:bg-white disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer">
              {limited ? <span className="text-xs font-semibold font-mono-num">{cooldownLeft > 99 ? '…' : cooldownLeft}</span> : <ArrowUpIcon className="size-4" />}
            </button>
          )}
        </form>

        {isEmpty && (
          // What is kept, for how long, and where to read more (audit P0-2: this said "anonymously",
          // but questions and answers are stored for 90 days under a salted hash)
          <p className="mt-1.5 px-0.5 text-xs leading-5 text-[#848B98]">
            {tx(
              'Questions and answers are kept for {d} days to improve Choncc, without your IP or name.',
              'Câu hỏi và câu trả lời được lưu {d} ngày để Choncc trả lời tốt hơn, không kèm IP hay tên của bạn.',
              { d: CHAT_LOG_RETENTION_DAYS }
            )}{' '}
            <a
              href={privacyHref}
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                e.preventDefault();
                if (window.innerWidth < 640) onClose();
                navigateInApp(privacyHref);
              }}
              className="underline underline-offset-2 hover:text-[#D1D5DB]"
            >
              {tx('Privacy policy', 'Chính sách bảo mật')}
            </a>
          </p>
        )}

        {draft.length > ASSISTANT_LIMITS.maxPromptChars * 0.8 && (
          <p className={`mt-1 px-0.5 text-right text-[11px] font-mono-num ${over ? 'text-[#F43F5E]' : 'text-[#848B98]'}`}>
            {draft.length}/{ASSISTANT_LIMITS.maxPromptChars}
          </p>
        )}
      </div>
    </motion.section>
  );
}
