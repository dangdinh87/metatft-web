/**
 * Contract shared by the chat widget (browser) and the assistant API handlers (Worker + Vite dev).
 * Pure constants and types only — safe to import from both sides.
 */

import type { SiteLang } from '../seo/site-config';

export type AssistantRole = 'user' | 'assistant';

export interface AssistantChatMessage {
  role: AssistantRole;
  content: string;
}

export interface AssistantChatRequest {
  messages: AssistantChatMessage[];
  /** Current pathname of the reader, e.g. "/champions/ahri" or "/en/stats". */
  path?: string;
  /** Content language (entity names) */
  lang?: 'vi' | 'en';
  /** The page's language; Choncc answers in it when the question's own language is unclear (P2-32) */
  locale?: SiteLang;
  /** First question of the conversation and how many there have been: `messages` holds the last ones only (chat log) */
  opening?: string;
  turn?: number;
}

/** Limits enforced on the server and mirrored in the UI so users see the cap before sending. */
export const ASSISTANT_LIMITS = {
  /** Max characters in one user message. */
  maxPromptChars: 600,
  minPromptChars: 2,
  /** Only the latest N turns are sent to the model. */
  historyWindow: 8,
  /** Hard cap on messages a client may send in one request. */
  maxMessages: 40,
  /** Assistant replies kept in history are trimmed to this many characters. */
  maxHistoryReplyChars: 1500,
} as const;

/** "Report to Telegram" — whole-site report from the floating flag button. */
export const SITE_REPORT_REASONS = ['bug', 'data', 'ui', 'idea', 'other'] as const;
/** Report on a single assistant answer (flag under the bubble). */
export const ANSWER_REPORT_REASONS = ['wrong', 'incomplete', 'bad_link', 'off_topic', 'other'] as const;

export type SiteReportReason = (typeof SITE_REPORT_REASONS)[number];
export type AnswerReportReason = (typeof ANSWER_REPORT_REASONS)[number];
export type ReportKind = 'site' | 'answer';

export interface AssistantReportRequest {
  kind: ReportKind;
  reasons: string[];
  note?: string;
  /** Page the reader was on (pathname + search). */
  page?: string;
  /** Optional way to reach the reporter (Discord, FB, email…). */
  contact?: string;
  /** Snapshot of the reported Q/A when kind === 'answer'. */
  question?: string;
  answer?: string;
}

export const REPORT_LIMITS = {
  maxNote: 1500,
  maxContact: 120,
  maxSnippet: 3000,
  maxPage: 300,
} as const;

/** `reason` on a 429 body: which limit tripped (drives the widget's countdown copy). */
export type RateLimitReason = 'rate' | 'daily' | 'duplicate' | 'busy';

export type AssistantErrorCode =
  | 'bad_request'
  | 'input_too_long'
  | 'too_many_requests'
  | 'forbidden'
  | 'upstream_failed'
  | 'empty_report'
  | 'report_unconfigured';
