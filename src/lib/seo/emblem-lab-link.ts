import { LIVE_SET_NUMBER } from '../../data/set-registry';
import { RANK_BRACKETS, type RankBracket } from '../rank-brackets';
import type { SiteLang } from './site-config';
import { buildSitePath } from './site-routes';

export const EMBLEM_LAB_LABEL: Record<SiteLang, string> = {
  vi: 'Xây đội hình theo ấn',
  en: 'Emblem Lab',
  ko: '상징 조합 설계',
  ja: '紋章チーム編成',
  'zh-tw': '紋章陣容規劃',
  th: 'จัดทีมตามตราสัญลักษณ์',
  id: 'Perencana tim emblem',
  'pt-br': 'Planejador de equipes com emblemas',
  es: 'Planificador de equipos con emblemas',
};

export function emblemLabHref(lang: SiteLang, setNumber: number, currentSearch: string, emblemId?: string): string {
  const route = buildSitePath({ lang, tab: 'emblemLab', detail: null });
  const tier = new URLSearchParams(currentSearch).get('tier')?.toUpperCase();
  const params = new URLSearchParams();
  if (tier && RANK_BRACKETS.includes(tier as RankBracket)) params.set('tier', tier);
  if (setNumber !== LIVE_SET_NUMBER) params.set('set', String(setNumber));
  if (emblemId) params.set('emblem', emblemId);
  return params.size ? `${route.pathname}?${params}` : route.pathname;
}
