/**
 * Riot's TFT server status (tft-status-v1) reduced to what the site banner shows: active
 * maintenances and incidents, in the page language when Riot has it (else English).
 */
import type { RiotPlatformStatusDto, RiotStatusDto } from './client';

export interface ServerStatusNotice {
  id: number;
  kind: 'maintenance' | 'incident';
  /** maintenance: scheduled | in_progress; incident: info | warning | critical */
  level: string;
  title: string;
  /** Latest update text from Riot, if any */
  body?: string;
  updatedAt?: string;
}

/** Site language → Riot status locale */
const RIOT_LOCALE: Record<string, string> = {
  vi: 'vi_VN',
  en: 'en_US',
  ko: 'ko_KR',
  ja: 'ja_JP',
  'zh-tw': 'zh_TW',
  th: 'th_TH',
  id: 'id_ID',
  'pt-br': 'pt_BR',
  es: 'es_ES',
};

function pick(texts: Array<{ locale: string; content: string }> | undefined, locale: string): string {
  if (!texts?.length) return '';
  const hit = texts.find((t) => t.locale === locale) ?? texts.find((t) => t.locale === 'en_US') ?? texts[0];
  return (hit?.content ?? '').trim();
}

function toNotice(s: RiotStatusDto, kind: ServerStatusNotice['kind'], locale: string): ServerStatusNotice | null {
  const title = pick(s.titles, locale);
  if (!title) return null;
  const latest = [...(s.updates ?? [])].sort((a, b) =>
    (b.updated_at ?? b.created_at ?? '').localeCompare(a.updated_at ?? a.created_at ?? '')
  )[0];
  const body = pick(latest?.translations, locale);
  return {
    id: s.id,
    kind,
    level: (kind === 'maintenance' ? s.maintenance_status : s.incident_severity) ?? 'info',
    title,
    ...(body && body !== title ? { body } : {}),
    ...(latest?.updated_at || s.updated_at ? { updatedAt: latest?.updated_at ?? s.updated_at ?? undefined } : {}),
  };
}

/** Notices still relevant at `now`: maintenances not complete, incidents not archived. Maintenances first. */
export function toServerStatusNotices(data: RiotPlatformStatusDto, lang: string, now = Date.now()): ServerStatusNotice[] {
  const locale = RIOT_LOCALE[lang] ?? 'en_US';
  const live = (s: RiotStatusDto) => !s.archive_at || Date.parse(s.archive_at) > now;
  const maintenances = (data.maintenances ?? [])
    .filter((m) => m.maintenance_status !== 'complete' && live(m))
    .map((m) => toNotice(m, 'maintenance', locale));
  const incidents = (data.incidents ?? []).filter(live).map((i) => toNotice(i, 'incident', locale));
  return [...maintenances, ...incidents].filter((n): n is ServerStatusNotice => n !== null);
}
