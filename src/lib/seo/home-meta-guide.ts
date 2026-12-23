import type { MetaComp } from '../../types/tft';
import { isHeroCompId } from '../hero-comp-id';
import { isRareComp, isThinComp } from '../consensus/rare-comp';
import { hasObservedSample } from '../observed-stats';
import { trustedComps } from './home-faq';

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
}

export interface HomeMetaGuide {
  summaryHeading: string;
  summary: string;
  picks: MetaPick[];
  playHeading: string;
  plays: Array<{ situation: string; comps: MetaComp[] }>;
  readHeading: string;
  read: string[];
  faqHeading: string;
  faq: Array<{ question: string; answer: string }>;
}

const names = (xs: readonly MetaComp[]) => xs.map((c) => c.name).join(', ');

/** null without enough ranked comps (PBE preview, live numbers missing): no guide rather than one about seed data */
export function homeMetaGuide(all: MetaComp[], patch: string, set: number): HomeMetaGuide | null {
  // The comps the tier list shows, without the ones few people play or that need one exact augment
  const comps = trustedComps(all).filter((c) => hasObservedSample(c) && !c.offbeat && !isThinComp(c) && !isRareComp(c) && !isHeroCompId(c.id));
  if (comps.length < 6 || !patch) return null;
  const by = (f: (c: MetaComp) => number) => [...comps].sort((a, b) => f(a) - f(b))[0];
  const best = by((c) => c.avgPlace);
  const top4 = by((c) => -c.top4Rate);
  const win = by((c) => -c.winRate);
  const popular = by((c) => -c.pickRate);
  const isTop = (c: MetaComp) => c.tier === 'S+' || c.tier === 'S';
  const strong = comps.filter((c) => isTop(c) || c.tier === 'A');
  const tops = comps.filter(isTop);
  const pick = (f: (c: MetaComp) => boolean) => strong.filter(f).slice(0, 3);
  const easy = pick((c) => c.difficulty === 'Dễ');
  const plays = [
    { situation: 'Mới chơi hoặc muốn đội dễ lên', comps: easy },
    { situation: 'Thích giữ cấp thấp, lên tướng 3 sao', comps: pick((c) => /Roll/i.test(c.playstyle)) },
    { situation: 'Thích giữ vàng, lên cấp cao', comps: pick((c) => /Fast/i.test(c.playstyle)) },
    { situation: 'Sợ bị tranh tướng', comps: pick((c) => c.contested === 'Thấp') },
  ].filter((p) => p.comps.length > 0);

  return {
    summaryHeading: `Tóm tắt Meta TFT ${patch} hôm nay`,
    summary: `Meta TFT ${patch} lúc này có ${tops.length} đội bậc S trở lên và ${strong.length - tops.length} đội bậc A${tops.length ? `. Nhóm đầu gồm ${names(tops.slice(0, 5))}` : ''}.`,
    picks: [
      { label: 'Hạng trung bình tốt nhất', comp: best, value: best.avgPlace.toFixed(2) },
      { label: 'Vào Top 4 nhiều nhất', comp: top4, value: `${top4.top4Rate.toFixed(1)}%` },
      { label: 'Về nhất nhiều nhất', comp: win, value: `${win.winRate.toFixed(1)}%` },
      { label: 'Được chơi nhiều nhất', comp: popular, value: `${popular.pickRate.toFixed(1)}%` },
    ],
    playHeading: `Meta TFT ${patch}: nên chơi đội nào`,
    plays,
    readHeading: 'Cách đọc bảng xếp hạng Meta TFT',
    read: [
      'Bậc S+, S, A, B cho biết đội mạnh tới đâu ở bản hiện tại. Hạng trung bình càng thấp càng tốt: 4.50 là mức bình thường, quanh 4.00 là rất mạnh.',
      'Muốn leo rank đều thì nhìn Top 4, vì vào Top 4 là được cộng điểm. Muốn ăn đậm thì nhìn Top 1, nhưng đội dạng này thường khó chơi hơn.',
      'Tỉ lệ chọn cao nghĩa là nhiều người cùng chơi, dễ hết tướng trong bể. Bấm vào một đội để xem lên đồ, cách đứng và lúc nào nên theo.',
    ],
    faqHeading: 'Hỏi nhanh về Meta TFT',
    faq: [
      {
        question: 'Meta TFT là gì?',
        answer: `Meta là những đội hình, trang bị và cách chơi đang cho kết quả tốt nhất ở bản hiện tại. Meta TFT ${patch} là bức tranh đó của Đấu Trường Chân Lý Mùa ${set}, tính từ trận xếp hạng thật.`,
      },
      {
        question: `Đội hình nào mạnh nhất Meta TFT ${patch}?`,
        answer: `${best.name} đang có hạng trung bình tốt nhất (${best.avgPlace.toFixed(2)}, Top 4 ${best.top4Rate.toFixed(1)}%).${win !== best ? ` Nếu chỉ tính số lần về nhất thì ${win.name} dẫn đầu với ${win.winRate.toFixed(1)}%.` : ''}`,
      },
      ...(easy.length
        ? [
            {
              question: 'Người mới nên chơi đội meta nào?',
              answer: `${names(easy)} có độ khó Dễ mà vẫn ở bậc A trở lên. Hãy tập một đội cho quen trước khi học đội thứ hai.`,
            },
          ]
        : []),
      {
        question: 'Meta TFT bao lâu đổi một lần?',
        answer: 'Thường khoảng hai tuần, theo mỗi bản cập nhật. Giữa hai bản đôi khi có đợt chỉnh nhỏ, nên bảng này được cập nhật liên tục trong ngày.',
      },
      {
        question: 'MetaTFT.cc có phải là metatft.com không?',
        answer: 'Không. MetaTFT.cc là trang độc lập làm riêng cho người chơi ĐTCL Việt Nam, không liên quan tới metatft.com.',
      },
    ],
  };
}
