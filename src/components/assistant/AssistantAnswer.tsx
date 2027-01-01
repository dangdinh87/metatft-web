/**
 * One assistant reply in the chat list: smoothed streaming text, two-tier error with Retry,
 * "reading Riot's notes" status, official sources, comp cards and the action row.
 * Extras (cards, sources, actions) appear only once the smoothed text has caught up, so nothing
 * jumps in below the text while it is still typing out.
 */
import type { MetaComp } from '../../types/tft';
import { needsOfficialNews } from '../../lib/assistant/official-news-intent';
import { tx } from '../../lib/i18n/tx';
import { useMemo } from 'react';
import { repairAnswerLinks } from '../../lib/assistant/answer-links';
import { repairCompStats, type StatComp } from '../../lib/assistant/comp-stat-repair';
import { AssistantCompCard, compIdsInText, stripStandaloneCompLinks } from './AssistantCompCard';
import { ShopAccChatLinks } from '../support/shop-acc-banner';
import { AssistantMarkdown } from './AssistantMarkdown';
import { AssistantThinkingStatus } from './assistant-thinking-status';
import { CheckIcon, CopyIcon, FlagIcon, ResetIcon } from '../common/ui-icons';
import type { ChatBubble } from './use-assistant-chat';
import { useSmoothedText } from './use-smoothed-text';

/** Comps with the numbers the model was given (X-Assistant-Comps); none without that header. */
function modelSeenComps(comps: MetaComp[], stats: ChatBubble['compStats']): StatComp[] {
  if (!stats) return [];
  return comps.flatMap((c) => {
    const seen = stats[c.id];
    return seen ? [{ id: c.id, name: c.name, nameEn: c.nameEn, tier: seen.tier as StatComp['tier'], avgPlace: seen.avgPlace }] : [];
  });
}

export const iconBtn =
  'grid size-10 shrink-0 place-items-center rounded-[8px] text-[#8B98A9] hover:text-[#F3F4F6] hover:bg-[#263040]/60 disabled:opacity-30 disabled:pointer-events-none cursor-pointer transition-colors';

export function AssistantAnswer({
  m,
  isLast,
  busy,
  question,
  comps,
  compsLive,
  lang,
  copied,
  onCopy,
  onRegenerate,
  onReport,
  onNavigate,
}: {
  m: ChatBubble;
  isLast: boolean;
  /** Any reply is streaming (disables regenerate). */
  busy: boolean;
  /** The user message this reply answers. */
  question?: string;
  comps: MetaComp[];
  /** `comps` is the live list, not the bundled one */
  compsLive: boolean;
  lang: 'vi' | 'en';
  copied: boolean;
  onCopy: () => void;
  onRegenerate: () => void;
  onReport: () => void;
  onNavigate: () => void;
}) {
  const live = m.status === 'streaming';
  const smoothed = useSmoothedText(m.content, live);
  const settled = smoothed.settled;
  // Links go to a page that exists, the one their text names (the model copies a neighbour comp's path or makes one up),
  // and the tier / avg placement written for a named comp are the ones the model was given (it sometimes invents)
  const statComps = useMemo(() => modelSeenComps(comps, m.compStats), [comps, m.compStats]);
  const repair = (s: string) => repairCompStats(repairAnswerLinks(s, { comps, live: compsLive }), statComps);
  const text = repair(smoothed.text);
  const content = repair(m.content);
  const finished = (m.status === 'done' || m.status === 'stopped') && settled;

  const cards =
    m.status === 'done' && settled
      ? compIdsInText(content)
          .map((id) => comps.find((c) => c.id === id))
          .filter((c): c is MetaComp => Boolean(c))
          // Show the numbers the answer was written from, not a fresher/staler client copy
          .map((c) => (m.compStats?.[c.id] ? { ...c, ...(m.compStats[c.id] as Pick<MetaComp, 'tier' | 'avgPlace'>) } : c))
      : [];

  if (m.status === 'error') {
    return (
      <div className="space-y-1">
        <p className="text-[13px] font-medium text-[#F43F5E]">{tx("Couldn't answer", 'Chưa trả lời được')}</p>
        {m.errorReason && <p className="text-[13px] text-[#9CA3AF]">{m.errorReason}</p>}
        {isLast && (
          <button
            type="button"
            onClick={onRegenerate}
            disabled={busy}
            className="mt-1.5 inline-flex h-8 items-center gap-1.5 rounded-[8px] bg-[#1F222B] px-3 text-[13px] text-[#F3F4F6] hover:bg-[#262A34] disabled:opacity-40 cursor-pointer transition-colors"
          >
            <ResetIcon className="size-3.5" />
            {tx('Try again', 'Thử lại')}
          </button>
        )}
      </div>
    );
  }

  if (live && !text) {
    return <AssistantThinkingStatus readingRiot={question ? needsOfficialNews(question) : false} />;
  }

  return (
    <>
      {text && (
        <AssistantMarkdown
          text={cards.length ? stripStandaloneCompLinks(text, cards.map((c) => c.id)) : text}
          streaming={live || !settled}
          onNavigate={onNavigate}
        />
      )}

      {m.source === 'shop' && <ShopAccChatLinks />}

      {cards.map((c) => (
        <div key={c.id} className="mt-3">
          <AssistantCompCard comp={c} lang={lang} onNavigate={onNavigate} />
        </div>
      ))}

      {finished && m.sources?.length ? (
        <p className="mt-2.5 flex flex-wrap items-baseline gap-x-1.5 text-xs text-[#8B98A9]">
          <span>{tx('Source', 'Nguồn')}</span>
          {m.sources.map((s) => (
            <a
              key={s.url}
              href={s.url}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#D1D5DB] underline decoration-white/25 underline-offset-[3px] hover:decoration-white/70"
            >
              {s.title} ↗
            </a>
          ))}
        </p>
      ) : null}

      {finished && (
        // -ml-2 offsets the icon buttons' inner space so the first icon lines up with the text column
        <div
          className={`-ml-2 mt-1 flex items-center gap-0.5 transition-opacity ${
            isLast ? '' : 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 [@media(hover:none)]:opacity-100'
          }`}
        >
          {m.content && (
            <button type="button" onClick={onCopy} title={tx('Copy', 'Sao chép')} aria-label={tx('Copy', 'Sao chép')} className={iconBtn}>
              {copied ? <CheckIcon className="size-4 text-[#F3F4F6]" /> : <CopyIcon className="size-4" />}
            </button>
          )}
          {/* The fixed shop answer has nothing to regenerate (it would send the question to the model) */}
          {isLast && m.source !== 'shop' && (
            <button type="button" onClick={onRegenerate} disabled={busy} title={tx('Regenerate', 'Tạo lại')} aria-label={tx('Regenerate', 'Tạo lại')} className={iconBtn}>
              <ResetIcon className="size-4" />
            </button>
          )}
          {m.content && (
            <button type="button" onClick={onReport} title={tx('Report this answer', 'Báo câu trả lời sai')} aria-label={tx('Report this answer', 'Báo câu trả lời sai')} className={iconBtn}>
              <FlagIcon className="size-4" />
            </button>
          )}
          {m.status === 'stopped' && <span className="ml-1.5 text-xs text-[#9CA3AF]">{tx('Stopped', 'Đã dừng')}</span>}
          {m.status === 'done' && m.source === 'fallback' && (
            <span className="ml-1.5 text-xs text-[#848B98]">{tx('AI busy: results from site data', 'AI đang bận, đây là dữ liệu có sẵn trên site')}</span>
          )}
        </div>
      )}
    </>
  );
}
