import { LIVE_SET_NUMBER } from '../../data/set-registry';
import { keepViewFilters } from '../ui/keep-view-filters';
import type { SiteLang } from './site-config';
import { buildSitePath } from './site-routes';

/** The page's name, phrased as the question it answers: its H1 (app and server-rendered HTML) and breadcrumb */
export const EMBLEM_LAB_LABEL: Record<SiteLang, string> = {
  vi: 'Có ấn nên chơi đội nào',
  en: 'Which comp to play with your emblems',
  ko: '상징이 있을 때 할 덱',
  ja: '紋章があるときの構成',
  'zh-tw': '有徽章該玩哪個陣容',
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
  ja: '紋章別構成',
  'zh-tw': '依徽章選陣容',
  th: 'คอมพ์ตามตรา',
  id: 'Comp per emblem',
  'pt-br': 'Comps por emblema',
  es: 'Comps por emblema',
};

/** `emblems`: the picks the page opens with (a repeat is a second copy), at most three */
export function emblemLabHref(lang: SiteLang, setNumber: number, currentSearch: string, emblems: string | readonly string[] = []): string {
  const route = buildSitePath({ lang, tab: 'emblemLab', detail: null });
  const params = new URLSearchParams();
  if (setNumber !== LIVE_SET_NUMBER) params.set('set', String(setNumber));
  const ids = [emblems].flat().slice(0, 3);
  // Written by hand: URLSearchParams would escape the comma, and the page's own links do not
  const search = [params.toString(), ids.length ? `emblem=${ids.map(encodeURIComponent).join(',')}` : ''].filter(Boolean).join('&');
  return keepViewFilters(search ? `${route.pathname}?${search}` : route.pathname, currentSearch);
}
