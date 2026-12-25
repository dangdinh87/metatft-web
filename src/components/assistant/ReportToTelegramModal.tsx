/**
 * Report modal → POST /api/assistant/report → Telegram (cv-app pattern).
 * kind 'site'   : footer link / chat header flag — any problem on the current page.
 * kind 'answer' : flag under an assistant reply; sends a Q/A snapshot so the report stays
 *                 readable even after the reader clears the chat.
 *
 * Kept deliberately plain: a short title, reason chips without a question label, one note box
 * with a concrete example, and a single grey line saying what is attached. No raw URLs or
 * markdown on screen, no glowing focus, neutral buttons.
 */
import { motion, useReducedMotion } from 'framer-motion';
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import {
  ANSWER_REPORT_REASONS,
  REPORT_LIMITS,
  SITE_REPORT_REASONS,
  type ReportKind,
} from '../../lib/assistant/assistant-shared-types';
import { tx } from '../../lib/i18n/tx';
import { CheckIcon, CloseIcon } from '../common/ui-icons';
import { useInertBackground } from '../../lib/ui/use-inert-background';

export interface ReportTarget {
  kind: ReportKind;
  question?: string;
  answer?: string;
}

function reasonLabel(key: string): string {
  switch (key) {
    case 'bug': return tx('Something broke', 'Lỗi chức năng');
    case 'data': return tx('Wrong numbers', 'Sai số liệu');
    case 'ui': return tx('Looks off', 'Lỗi hiển thị');
    case 'idea': return tx('Suggestion', 'Góp ý');
    case 'wrong': return tx('Wrong info', 'Sai thông tin');
    case 'incomplete': return tx('Missing something', 'Thiếu ý');
    case 'bad_link': return tx('Broken link', 'Link hỏng');
    case 'off_topic': return tx('Off topic', 'Không liên quan');
    default: return tx('Other', 'Khác');
  }
}

type SendState = 'idle' | 'sending' | 'done' | 'error';

const fieldClass =
  'w-full rounded-[8px] bg-[#111318] focus:bg-[#0D0F13] outline-none px-3 py-2 text-sm text-[#F3F4F6] placeholder:text-[#5B6676] transition-colors';

export default function ReportToTelegramModal({ target, onClose }: { target: ReportTarget; onClose: () => void }) {
  const [reasons, setReasons] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const [contact, setContact] = useState('');
  const [state, setState] = useState<SendState>('idle');
  const [errorMsg, setErrorMsg] = useState('');
  const noteRef = useRef<HTMLTextAreaElement>(null);
  const titleId = useId();
  const reduceMotion = useReducedMotion();

  const isAnswer = target.kind === 'answer';
  const keys: readonly string[] = isAnswer ? ANSWER_REPORT_REASONS : SITE_REPORT_REASONS;
  const canSubmit = (reasons.length > 0 || note.trim().length > 0) && state !== 'sending';

  // Portaled to <body> with the app behind it inert: Tab stays in the form, and focus returns to the
  // button that opened it (audit 10/12/2026 P2-24). Before the effect below, so it sees that button.
  useInertBackground(true);

  useEffect(() => {
    noteRef.current?.focus({ preventScroll: true });
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  useEffect(() => {
    if (state !== 'done') return;
    const t = window.setTimeout(onClose, 1500);
    return () => window.clearTimeout(t);
  }, [state, onClose]);

  const toggle = (k: string) => setReasons((rs) => (rs.includes(k) ? rs.filter((r) => r !== k) : [...rs, k]));

  async function submit() {
    if (!canSubmit) return;
    setState('sending');
    try {
      const res = await fetch('/api/assistant/report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind: target.kind,
          reasons,
          note,
          contact,
          page: `${window.location.pathname}${window.location.search}`,
          question: target.question,
          answer: target.answer,
        }),
      });
      if (res.ok) {
        setState('done');
        return;
      }
      setErrorMsg(
        res.status === 429
          ? tx('Too many reports. Try again in a few minutes.', 'Bạn gửi nhiều quá. Thử lại sau vài phút.')
          : res.status === 503
            ? tx('Reporting is not set up yet.', 'Chưa bật kênh nhận báo lỗi.')
            : tx("Couldn't send. Try again.", 'Chưa gửi được. Thử lại nhé.')
      );
      setState('error');
    } catch {
      setErrorMsg(tx('No connection. Try again.', 'Mất kết nối. Thử lại nhé.'));
      setState('error');
    }
  }

  // Ctrl/⌘ + Enter sends from any field
  const onFormKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      void submit();
    }
  };

  const title = isAnswer ? tx('Report this answer', 'Báo câu trả lời sai') : tx('Report a problem', 'Báo lỗi');

  return createPortal(
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1, transition: { duration: 0.15, ease: 'easeOut' } }}
      exit={{ opacity: 0, transition: { duration: 0.1, ease: 'easeIn' } }}
      className="fixed inset-0 z-[60] bg-black/60 flex items-end sm:items-center justify-center p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))]"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <motion.div
        initial={reduceMotion ? false : { scale: 0.97 }}
        animate={{ scale: 1, transition: { duration: 0.15, ease: 'easeOut' } }}
        exit={reduceMotion ? undefined : { scale: 0.97, transition: { duration: 0.1, ease: 'easeIn' } }}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onKeyDown={onFormKeyDown}
        className="w-full max-w-[400px] max-h-[calc(100dvh-24px)] flex flex-col bg-[#181B22] rounded-[10px] overflow-hidden"
      >
        <div className="flex items-center justify-between gap-3 pl-4 pr-2 h-12 shrink-0">
          <h2 id={titleId} className="text-sm font-semibold text-[#F3F4F6]">{title}</h2>
          <button type="button" onClick={onClose} aria-label={tx('Close', 'Đóng')} className="grid size-8 place-items-center rounded-[8px] text-[#8B98A9] hover:text-[#F3F4F6] hover:bg-white/[0.05] cursor-pointer transition-colors">
            <CloseIcon className="size-4" />
          </button>
        </div>

        {state === 'done' ? (
          <p className="flex items-center gap-2 px-4 pb-6 pt-2 text-sm text-[#D1D5DB]" role="status">
            <CheckIcon className="size-4 text-[#10B981]" />
            {tx('Sent. Thanks for letting us know.', 'Đã gửi. Cảm ơn bạn đã báo.')}
          </p>
        ) : (
          <>
            <div className="px-4 pb-4 flex flex-col gap-3 overflow-y-auto">
              <div className="flex flex-wrap gap-1.5" role="group" aria-label={tx('Reason', 'Lý do')}>
                {keys.map((k) => {
                  const on = reasons.includes(k);
                  return (
                    <button
                      key={k}
                      type="button"
                      aria-pressed={on}
                      onClick={() => toggle(k)}
                      className={`inline-flex h-7 items-center gap-1 rounded-[6px] px-2.5 text-[13px] cursor-pointer transition-colors ${
                        on
                          ? 'bg-[#2E3340] text-[#F3F4F6]'
                          : 'bg-[#1F222B] text-[#B4BDC9] hover:text-[#F3F4F6] hover:bg-[#262A34]'
                      }`}
                    >
                      {on && <CheckIcon className="size-3" />}
                      {reasonLabel(k)}
                    </button>
                  );
                })}
              </div>

              <textarea
                ref={noteRef}
                rows={3}
                value={note}
                maxLength={REPORT_LIMITS.maxNote}
                onChange={(e) => setNote(e.target.value)}
                aria-label={tx('Details', 'Mô tả')}
                placeholder={
                  isAnswer
                    ? tx('What was wrong? e.g. Kobuko is a 1-cost, not 4-cost', 'Sai ở đâu? VD: Kobuko là tướng 1 vàng, không phải 4 vàng')
                    : tx('What happened? e.g. the Team Builder button does nothing', 'Bị gì vậy? VD: bấm Xếp bài không phản hồi')
                }
                className={`${fieldClass} resize-none leading-6`}
              />

              {!isAnswer && (
                <input
                  value={contact}
                  maxLength={REPORT_LIMITS.maxContact}
                  onChange={(e) => setContact(e.target.value)}
                  aria-label={tx('Contact', 'Liên hệ')}
                  placeholder={tx('Discord / Facebook / email, if you want a reply', 'Discord / Facebook / email, nếu muốn được trả lời')}
                  className={fieldClass}
                />
              )}

              <p className="text-xs text-[#6B7685]">
                {isAnswer
                  ? tx('Your question and the answer are attached.', 'Câu hỏi và câu trả lời sẽ được gửi kèm.')
                  : tx('A link to this page is attached.', 'Link trang này sẽ được gửi kèm.')}
              </p>

              {state === 'error' && (
                <p className="text-xs text-[#F43F5E]" role="alert">
                  {errorMsg}
                </p>
              )}
            </div>

            <div className="shrink-0 px-4 py-3 bg-[#14161C] flex justify-end gap-2">
              <button type="button" onClick={onClose} className="h-8 px-3 rounded-[8px] text-[13px] text-[#B4BDC9] hover:text-[#F3F4F6] hover:bg-white/[0.05] cursor-pointer transition-colors">
                {tx('Cancel', 'Huỷ')}
              </button>
              <button
                type="button"
                onClick={() => void submit()}
                disabled={!canSubmit}
                className="h-8 px-3.5 rounded-[8px] text-[13px] font-semibold bg-[#F3F4F6] text-[#0D1117] hover:bg-white disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-colors"
              >
                {state === 'sending' ? tx('Sending…', 'Đang gửi…') : tx('Send', 'Gửi')}
              </button>
            </div>
          </>
        )}
      </motion.div>
    </motion.div>,
    document.body
  );
}
