import type { MetaComp } from '../../types/tft';
import { isHeroCompId } from '../hero-comp-id';
import { isRareComp, isThinComp, RARE_TIER_RULES } from '../consensus/rare-comp';
import { hasObservedSample } from '../observed-stats';
import { rankComps, trustedComps } from './home-faq';
import { homeTopComps, type TopComp } from './home-top-comps';

/**
 * The "Meta TFT hôm nay" part of the Vietnamese home page: today's leaders, what to play, how to read the table,
 * short questions. One source for the server HTML (page-seo) and the page (HomeMetaGuide), so a crawler reads what a
 * visitor sees. Vietnamese only.
 *
 * Why (23/12/2026): the page text said "Meta TFT" zero times, while metatft.me ranks under metatft.com for "meta tft" /
 * "metatft" with it in the H1 and body. The phrase is used for what it means, the current TFT meta; the last question
 * says plainly that this is not metatft.com (site-config: the name itself is never claimed).
 */
export interface MetaPick {
  label: string;
  comp: MetaComp;
  /** "Top 4 60.9%" */
  value: string;
  /** What else the number needs to be read right: "Bậc C · TB 4.65" under the most played comp */
  note?: string;
}

export interface HomeMetaGuide {
  summaryHeading: string;
  summary: string;
  picks: MetaPick[];
  topHeading: string;
  topLead: string;
  tops: TopComp[];
  playHeading: string;
  plays: Array<{ situation: string; comps: MetaComp[] }>;
  readHeading: string;
  /** "Cách đọc bảng": one row per column of the tier list (a table, as metatft.me does) */
  read: Array<{ term: string; meaning: string }>;
  faqHeading: string;
  faq: Array<{ question: string; answer: string }>;
}

const names = (xs: readonly MetaComp[]) => xs.map((c) => c.name).join(', ');

/** null without enough ranked comps (PBE preview, live numbers missing): no guide rather than one about seed data */
export function homeMetaGuide(all: MetaComp[], patch: string, set: number): HomeMetaGuide | null {
  // The comps the tier list shows, without the ones few people play or that need one exact augment
  const comps = trustedComps(all).filter((c) => hasObservedSample(c) && !c.offbeat && !isThinComp(c) && !isRareComp(c) && !isHeroCompId(c.id));
  if (comps.length < 6 || !patch) return null;
  // "Best" is only quoted among comps played enough to hold S / A (RARE_TIER_RULES.minPickTop): a comp on under 1% of
  // boards has a flattering average, which is why the tier list caps it at B. Owner 24/12/2026 ("nghiên cứu kĩ số
  // liệu này"): VN2 Phi Thường Malzahar Leona, 0.6% / 564 games, B on the tier list, took all three "best" cards
  // (3.63, 64.3% top 4, 25.7% top 1) over the five S comps; its Braum version, same carry on 1,455 games, sits at 4.77.
  const quotable = comps.filter((c) => !isRareComp(c, RARE_TIER_RULES.minPickTop));
  const by = (f: (c: MetaComp) => number, from: MetaComp[] = quotable.length ? quotable : comps) =>
    [...from].sort((a, b) => f(a) - f(b))[0];
  const best = by((c) => c.avgPlace);
  const top4 = by((c) => -c.top4Rate);
  const win = by((c) => -c.winRate);
  const popular = by((c) => -c.pickRate, comps);
  const isTop = (c: MetaComp) => c.tier === 'S+' || c.tier === 'S';
  const strong = comps.filter((c) => isTop(c) || c.tier === 'A');
  const tops = comps.filter(isTop);
  const pick = (f: (c: MetaComp) => boolean) => strong.filter(f).slice(0, 3);
  const easy = pick((c) => c.difficulty === 'Dễ');
  const plays = [
    { situation: 'Mới chơi, muốn đội dễ', comps: easy },
    { situation: 'Thích reroll lên 3 sao', comps: pick((c) => /Roll/i.test(c.playstyle)) },
    { situation: 'Thích lên cấp nhanh (Fast 8, Fast 9)', comps: pick((c) => /Fast/i.test(c.playstyle)) },
    { situation: 'Muốn đội ít người tranh', comps: pick((c) => c.contested === 'Thấp') },
  ].filter((p) => p.comps.length > 0);

  const topComps = homeTopComps(rankComps(quotable.length ? quotable : comps));

  // Owner 23/12/2026 on the first version: "gớm quá, rối, wording ko chuẩn". The site's own words (TB, Top 4, Top 1,
  // TL chọn, reroll, Fast 8), one idea per line, no hype words
  return {
    summaryHeading: `Tóm tắt Meta TFT ${patch}`,
    // Every S comp the count names (the list cut at 4 left out VN2's fifth, Illbeats Draven, 24/12/2026)
    summary: `Bản ${patch} đang có ${tops.length} đội bậc S và ${strong.length - tops.length} đội bậc A${tops.length ? `. Dẫn đầu: ${names(tops)}` : ''}.`,
    picks: [
      { label: 'Hạng TB tốt nhất', comp: best, value: best.avgPlace.toFixed(2) },
      { label: 'Top 4 nhiều nhất', comp: top4, value: `${top4.top4Rate.toFixed(1)}%` },
      { label: 'Top 1 nhiều nhất', comp: win, value: `${win.winRate.toFixed(1)}%` },
      // Most played is not strongest (VN2 24/12/2026: Heartsteel Aphelios, 8.0%, tier C): say where it stands
      {
        label: 'Được chơi nhiều nhất',
        comp: popular,
        value: `${popular.pickRate.toFixed(1)}%`,
        note: `Bậc ${popular.tier} · TB ${popular.avgPlace.toFixed(2)}`,
      },
    ],
    topHeading: `Đội hình ĐTCL Mùa ${set} mạnh nhất: tướng, đồ và cách chơi`,
    topLead: `${topComps.length} đội đứng đầu tier list TFT bản ${patch}. Mỗi đội có đủ tướng, tộc/hệ, ai cầm đồ gì và lên cấp lúc nào.`,
    tops: topComps,
    playHeading: `Nên chơi đội nào ở bản ${patch}`,
    plays,
    readHeading: 'Cách đọc bảng xếp hạng Meta TFT',
    read: [
      { term: 'Bậc', meaning: 'S+, S, A, B, C: đội mạnh tới đâu ở bản hiện tại. S+ là đội đứng đầu.' },
      { term: 'Hạng TB', meaning: 'Hạng trung bình từ 1 đến 8, càng thấp càng tốt. 4.50 là mức bình thường, quanh 4.00 là rất mạnh.' },
      { term: 'Top 4', meaning: 'Tỉ lệ vào Top 4, mốc được cộng điểm rank. Cao là đội chắc, hợp để leo đều.' },
      { term: 'Top 1', meaning: 'Tỉ lệ về nhất. Cao là đội ăn đậm, thường khó chơi hơn.' },
      { term: 'TL chọn', meaning: 'Bao nhiêu phần trăm người chơi dùng đội này. Cao thì dễ bị tranh tướng.' },
      { term: 'Lối chơi', meaning: 'Cấp 6, Cấp 7: giữ cấp thấp để lên tướng 3 sao. Fast 8, Fast 9: giữ vàng, lên cấp nhanh để có tướng đắt.' },
    ],
    faqHeading: 'Câu hỏi thường gặp về Meta TFT',
    faq: [
      {
        question: 'Meta TFT là gì?',
        answer: `Là những đội hình, trang bị và lối chơi đang cho thứ hạng tốt nhất ở bản hiện tại. Meta TFT ${patch} là meta của Đấu Trường Chân Lý Mùa ${set}, tính từ trận rank thật.`,
      },
      {
        question: `Đội nào đang dẫn đầu Meta TFT ${patch}?`,
        answer: `${best.name} có hạng TB tốt nhất: ${best.avgPlace.toFixed(2)}, vào Top 4 ở ${best.top4Rate.toFixed(1)}% số trận.${win !== best ? ` Nếu tính số lần về nhất thì ${win.name} dẫn đầu với ${win.winRate.toFixed(1)}%.` : ''}`,
      },
      ...(easy.length
        ? [
            {
              question: 'Người mới nên chơi đội nào?',
              answer: `${names(easy)} vừa dễ chơi vừa ở bậc A trở lên. Tập thạo một đội trước rồi mới học thêm đội thứ hai.`,
            },
          ]
        : []),
      {
        question: 'Meta TFT bao lâu thay đổi một lần?',
        answer: 'Theo mỗi bản cập nhật, khoảng hai tuần một lần. Giữa hai bản còn có đợt chỉnh cân bằng nhỏ, nên bảng xếp hạng ở đây làm mới khoảng mỗi giờ.',
      },
      {
        question: 'MetaTFT.cc có phải là metatft.com không?',
        answer: 'Không. MetaTFT.cc là trang độc lập làm cho người chơi ĐTCL Việt Nam, không liên quan tới metatft.com.',
      },
    ],
  };
}
