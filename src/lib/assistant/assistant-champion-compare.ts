/**
 * "A hay B mạnh hơn": one number of the same kind for each champion. Given every stat of both, the model set one's average
 * with its best item against the other's plain average (01/01/2027). Runs in the Worker: no browser module in here.
 */
import { champById } from '../../data/gameData';
import { foldSearch } from '../search/fold-search';
import type { UnitItemInsight } from '../stats/insights-types';
import { champName } from './assistant-knowledge';

type Lang = 'vi' | 'en';

const MAX_COMPARED = 4;
/** Fewer of the champion's boards than this at a star level (a 3-star 4-cost) say nothing about it */
const MIN_STAR_SHARE = 1;
/** Averages closer than this are the same */
const SAME = 0.1;

const asksToCompare = (text: string): boolean => /\b(?:hay|hoac|vs|or|than|so sanh|compared?|(?:manh|khoe|tot|ngon|on|trau|cung) hon|better|stronger)\b/.test(foldSearch(text));
const starsNamed = (text: string): number | undefined => {
  const found = [...foldSearch(text).matchAll(/\b([123]) ?(?:sao|s|stars?)\b/g)].map((m) => Number(m[1]));
  return new Set(found).size === 1 ? found[0] : undefined;
};

/** The champions asked about, best first, by average place at the star level named (overall when none is) */
export function compareLine(text: string, champIds: readonly string[], insights: ReadonlyMap<string, UnitItemInsight | null>, lang: Lang): string {
  if (champIds.length < 2 || champIds.length > MAX_COMPARED || !asksToCompare(text)) return '';
  const stars = starsNamed(text);
  const at = (id: string, star?: number): number | undefined => {
    const insight = insights.get(id);
    return star ? insight?.stars?.find((s) => s.key === star && s.share >= MIN_STAR_SHARE)?.avgPlace : insight?.avgPlace;
  };
  const everyone = (star?: number) => champIds.every((id) => at(id, star) !== undefined);
  const star = stars && everyone(stars) ? stars : undefined;
  if (!everyone(star)) return '';
  const rows = champIds.map((id) => ({ id, avg: at(id, star)! })).sort((a, b) => a.avg - b.avg);
  const vi = lang === 'vi';
  const list = rows.map(({ id, avg }) => `${champName(id, lang)} (${champById.get(id)?.cost}${vi ? ' vàng' : '-cost'}) ${avg.toFixed(2)}`).join(', ');
  const best = champName(rows[0].id, lang);
  const isClose = rows[1].avg - rows[0].avg < SAME;
  return vi
    ? `- so sánh: hạng trung bình${star ? ` khi ${star} sao` : ' chung'}: ${list} → ${isClose ? 'ngang nhau, chọn theo đội đang chơi' : `${best} tốt hơn`}. Kết luận theo dòng này; đừng lấy hạng của một tướng khi cầm món nào đó so với hạng chung của tướng kia`
    : `- comparison: average placement${star ? ` at ${star} stars` : ' overall'}: ${list} → ${isClose ? 'level, go by the comp being played' : `${best} is better`}. Conclude from this line; never set one champion's average with an item against the other's overall one`;
}
