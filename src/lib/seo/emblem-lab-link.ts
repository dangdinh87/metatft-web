import { LIVE_SET_NUMBER } from '../../data/set-registry';
import { RANK_BRACKETS, type RankBracket } from '../rank-brackets';
import type { SiteLang } from './site-config';
import { buildSitePath } from './site-routes';

/** The page's name, phrased as the question it answers: its H1 (app and server-rendered HTML) and breadcrumb */
export const EMBLEM_LAB_LABEL: Record<SiteLang, string> = {
  vi: 'Có ấn nên chơi đội nào',
  en: 'Which comp to play with your emblems',
  ko: '상징이 있을 때 할 덱',
  ja: 'エンブレムがあるときの構成',
  'zh-tw': '有紋章該玩哪個陣容',
  th: 'มีตราแล้วควรเล่นคอมพ์ไหน',
  id: 'Punya emblem, main comp apa',
  'pt-br': 'Qual comp jogar com seus emblemas',
  es: 'Qué comp jugar con tus emblemas',
};

/** Short name for menus and buttons (Navbar "Công cụ", ⌘K, Team Builder), where the question would not fit */
export const EMBLEM_LAB_NAV_LABEL: Record<SiteLang, string> = {
  vi: 'Đội hình theo ấn',
  en: 'Comps by emblem',
  ko: '상징별 덱',
  ja: 'エンブレム別構成',
  'zh-tw': '依紋章選陣容',
  th: 'คอมพ์ตามตรา',
  id: 'Comp per emblem',
  'pt-br': 'Comps por emblema',
  es: 'Comps por emblema',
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
