import { POOL_SIZE_BY_COST, SHOP_ODDS_BY_LEVEL, XP_PURCHASE, XP_TO_NEXT_LEVEL } from '../tft-shop';
import { SET19_ECONOMY } from '../roll-academy/rules';
import { MIN_GRADED_GAMES, MIN_HOLDER_GAMES, MIN_HOLDER_SERVERS } from '../stats/special-item-tiers';
import { tftData } from '../../data/gameData';
import { OFFBEAT_COMPS } from '../../data/metaComps';
import { AUGMENT_ROUNDS, augmentTierChance, type AugmentTier } from '../cheat-sheet/cheat-sheet-data';
import { emblemRecipes } from './recipe-guide';
import type { SiteLang } from './site-config';

/**
 * Short guide + questions under the tool pages, whose own UI is almost no text (59–68 words server-rendered,
 * 23/12/2026). One source for the server HTML (page-seo) and the page itself (ToolPageGuide), so a crawler never
 * reads text a visitor cannot see. Numbers come from lib/tft-shop, the table the tools use. vi/en; other locales
 * show no guide.
 */
export type ToolGuideKey = 'emblemLab' | 'rollAcademy' | 'tools' | 'builder' | 'players' | 'artifacts' | 'radiantItems' | 'cheatSheet' | 'universe' | 'items' | 'augments' | 'offbeat';

export interface ToolPageGuide {
  sections: Array<{ heading: string; text: string }>;
  faqHeading: string;
  faq: Array<{ question: string; answer: string }>;
}

const odds = (level: number, cost: number) => SHOP_ODDS_BY_LEVEL[level][cost - 1];
const pool = (cost: number) => POOL_SIZE_BY_COST[cost];
/** Gold for a whole level from 0 XP, buying only */
const levelGold = (level: number) => Math.ceil((XP_TO_NEXT_LEVEL[level] ?? 0) / XP_PURCHASE.xp) * XP_PURCHASE.gold;

const PATCH = /\d+\.\d+/.exec(tftData.patchLabel)?.[0] ?? '';
const emblems = emblemRecipes();
const names = (xs: ReadonlyArray<{ name: string; nameEn?: string }>, lang: 'vi' | 'en') => xs.map((x) => (lang === 'en' ? x.nameEn || x.name : x.name)).join(', ');
const tier = (t: AugmentTier, slot: 0 | 1 | 2) => Math.round(augmentTierChance(t, slot));
/** The three latest bài dị, as the page's own "Mới nhất" order */
const newestOffbeat = (lang: 'vi' | 'en') =>
  names([...OFFBEAT_COMPS].sort((a, b) => (b.offbeat?.addedAt ?? '').localeCompare(a.offbeat?.addedAt ?? '')).slice(0, 3), lang);

const VI: Record<ToolGuideKey, ToolPageGuide> = {
  emblemLab: {
    sections: [
      {
        heading: 'Cách chọn đội theo ấn',
        text: 'Chọn ấn bạn đang có hoặc sắp ghép, tối đa 3 ấn, chọn trùng cũng được. Đội dùng được nhiều ấn bạn chọn nhất đứng trước, sau đó xét người chơi hay ghép ấn đó tới đâu và hạng trung bình của đội. Mỗi hàng ghi rõ tướng cầm ấn.',
      },
      {
        heading: 'Khi nào xem tab Đội gợi ý',
        text: 'Khi ấn của bạn ít người chơi, hoặc bạn cầm 2, 3 ấn mà không đội nào dùng hết. Tab này lấy một đội trên bảng xếp hạng, đổi vài tướng để ấn nào cũng có tác dụng rồi chỉ tướng nên cầm. Đây là đội gợi ý nên chưa có hạng trung bình.',
      },
    ],
    faqHeading: 'Hỏi nhanh về ấn',
    faq: [
      {
        question: 'Ấn nên đưa cho tướng nào?',
        answer: 'Tướng chưa thuộc tộc/hệ của ấn và còn trống ô đồ. Ấn cộng sát thương thì đưa cho tướng gây sát thương, ấn cộng máu hay giáp thì đưa cho tướng đỡ đòn. Tướng đã có sẵn tộc/hệ đó không cầm được ấn của chính nó.',
      },
      {
        question: 'Có Xẻng Vàng hoặc Chảo Vàng thì có nên ghép ấn không?',
        answer: 'Nên, khi ấn đưa đội bạn lên mốc tộc/hệ mới. Nếu ghép xong mà mốc vẫn đứng yên thì ấn gần như phí một ô đồ: giữ Xẻng, Chảo lại hoặc chọn ấn khác.',
      },
      {
        question: 'Có 2 ấn khác nhau thì chơi đội nào?',
        answer: 'Chọn cả 2 ấn ở trên. Đội dùng được cả hai sẽ đứng đầu; không có đội nào thì xem tab Đội gợi ý.',
      },
    ],
  },
  rollAcademy: {
    sections: [
      {
        heading: 'Luyện roll để làm gì',
        text: 'Roll down là lúc bạn đổ gần hết vàng trong một vòng để tìm đủ tướng. Đồng hồ chỉ chạy vài chục giây, nên roll chậm hoặc bấm trượt là mất tướng. Ở đây bạn tập đúng khoảnh khắc đó: bể tướng chung, tỉ lệ cửa hàng theo cấp và giá roll 2 vàng như trong game.',
      },
      {
        heading: 'Nên bắt đầu từ bài nào',
        text: 'Mới chơi thì chọn Phản xạ để quen tay, rồi Reroll 3★ để tập nhận mặt một tướng. Khi đã quen, chuyển sang Roll Down 4-1 và Tranh bài, nơi bot cũng lấy tướng của bạn. Xong mỗi lượt, bảng điểm chỉ ra tướng bỏ lỡ và vàng roll thừa.',
      },
    ],
    faqHeading: 'Hỏi nhanh về roll',
    faq: [
      {
        question: 'Roll ở cấp mấy để tìm tướng 4 vàng?',
        answer: `Cấp 8 là mốc thường dùng: mỗi ô cửa hàng có ${odds(8, 4)}% ra tướng 4 vàng, so với ${odds(7, 4)}% ở cấp 7. Lên cấp 9 thì tướng 4 vàng là ${odds(9, 4)}% và tướng 5 vàng là ${odds(9, 5)}%.`,
      },
      {
        question: 'Reroll tướng 1, 2, 3 vàng nên dừng ở cấp mấy?',
        answer: `Tỉ lệ ra cao nhất: tướng 2 vàng ở cấp 6 (${odds(6, 2)}%), tướng 3 vàng ở cấp 7 (${odds(7, 3)}%). Tướng 1 vàng giảm dần khi lên cấp: cấp 4 là ${odds(4, 1)}%, cấp 5 còn ${odds(5, 1)}%.`,
      },
      {
        question: 'Bị tranh tướng thì khó lên 3 sao tới mức nào?',
        answer: `Mỗi tướng 3 vàng chỉ có ${pool(3)} bản cho cả sảnh, mà lên 3 sao cần 9. Hai người cùng theo là vừa hết bể. Tướng 4 vàng có ${pool(4)} bản, nên chỉ cần người khác giữ 2 bản là bạn không thể lên 3 sao.`,
      },
    ],
  },
  tools: {
    sections: [
      {
        heading: 'Các công cụ trên trang này',
        text: 'Xác suất roll cho biết với số vàng đang có, bạn có bao nhiêu phần trăm tìm được tướng cần, tính cả số bản người khác đang giữ. Chọn lõi so sánh các lõi bạn được mời. Phân tích thế trận gợi ý hướng đi từ tướng và đồ đang có. Mùa 19 tra điều kiện mở khóa tướng.',
      },
      {
        heading: 'Cách đọc xác suất roll',
        text: 'Nhập tướng mục tiêu, cấp, số vàng và số bản đã có. Nếu tỉ lệ lên 2 sao dưới một nửa, hãy cân nhắc giữ vàng hoặc lên cấp trước. Đừng quên ô Nhà khác giữ: đi một vòng xem sân đối thủ rồi điền vào, kết quả sẽ sát hơn nhiều.',
      },
    ],
    faqHeading: 'Hỏi nhanh',
    faq: [
      {
        question: 'Tỉ lệ ra tướng ĐTCL theo từng cấp là bao nhiêu?',
        answer: [5, 6, 7, 8, 9, 10].map((l) => `Cấp ${l}: ${SHOP_ODDS_BY_LEVEL[l].join('/')}%`).join('; ') + ' (lần lượt tướng 1, 2, 3, 4, 5 vàng).',
      },
      {
        question: 'Lên cấp tốn bao nhiêu vàng?',
        answer: `Mỗi lần mua là ${XP_PURCHASE.gold} vàng cho ${XP_PURCHASE.xp} XP. Mua trọn từ cấp 7 lên 8 hết ${levelGold(7)} vàng, từ cấp 8 lên 9 hết ${levelGold(8)} vàng. XP nhận miễn phí mỗi vòng sẽ giảm bớt con số này.`,
      },
      {
        question: 'Mỗi tướng có bao nhiêu bản trong bể chung?',
        answer: `Tướng 1 vàng ${pool(1)} bản, 2 vàng ${pool(2)}, 3 vàng ${pool(3)}, 4 vàng ${pool(4)}, 5 vàng ${pool(5)}. Cả 8 người dùng chung bể này.`,
      },
    ],
  },
  builder: {
    sections: [
      {
        heading: 'Cách xếp đội hình',
        text: 'Kéo tướng từ danh sách vào bàn cờ, bấm tướng trên sân để đổi sao và gắn đồ. Cột Tộc/hệ cập nhật ngay mốc đang kích hoạt và còn thiếu mấy tướng. Kiểm tra đội hình nhắc bạn nếu thiếu tướng đỡ đòn, giảm hồi máu hoặc xuyên giáp.',
      },
      {
        heading: 'Mang đội hình vào game',
        text: 'Bấm Chia sẻ để lấy đường link gửi bạn bè, hoặc chép mã, rồi vào Chuẩn Bị Đội Hình trong game và bấm Dán Đội. Khi vào trận, cửa hàng sẽ đánh dấu các tướng có trong đội hình đã lưu.',
      },
    ],
    faqHeading: 'Hỏi nhanh',
    faq: [
      {
        question: 'Nên xếp chủ lực đứng ở đâu?',
        answer: 'Xạ thủ và pháp sư đứng hàng cuối, thường ở góc, để tướng cận chiến của đối thủ tới chậm nhất. Tướng đỡ đòn đứng hàng đầu, cùng phía với chủ lực.',
      },
      {
        question: 'Chưa biết xếp đội nào thì bắt đầu từ đâu?',
        answer: 'Mở một đội trong bảng đội hình mạnh nhất rồi bấm Mở Xếp bài. Bàn cờ, sao và đồ được điền sẵn, bạn chỉ cần đổi vài tướng theo ý mình.',
      },
    ],
  },
  players: {
    sections: [
      {
        heading: 'Tra cứu được những gì',
        text: 'Nhập Riot ID để xem rank hiện tại, 20 trận gần nhất, đội hình hay chơi và điểm cần cải thiện. Mỗi trận hiện hạng, tướng, đồ và tộc hệ, nên bạn xem lại được mình thua vì đội hình hay vì lên đồ.',
      },
      {
        heading: 'Dùng để học từ cao thủ',
        text: 'Vào Bảng xếp hạng Thách Đấu, bấm tên một kỳ thủ rồi xem họ lặp lại đội nào nhiều nhất. Nhìn vài người cùng rank sẽ thấy đội nào đang thật sự được tin dùng.',
      },
    ],
    faqHeading: 'Hỏi nhanh',
    faq: [
      {
        question: 'Riot ID viết thế nào cho đúng?',
        answer: 'Viết đủ tên và thẻ, cách nhau bằng dấu #, ví dụ TenBan#VN2. Thẻ nằm ngay sau tên trong Riot Client và không phải lúc nào cũng là VN2.',
      },
      {
        question: 'Vì sao không tìm thấy kỳ thủ?',
        answer: 'Thường do thiếu thẻ sau dấu # hoặc chọn sai máy chủ. Người chưa đánh trận Xếp hạng nào ở mùa này cũng chưa có số liệu.',
      },
    ],
  },
  artifacts: {
    sections: [
      {
        heading: 'Chọn tạo tác thế nào',
        text: 'Nhìn tướng mình đang có trước, rồi mới nhìn bậc. Bấm vào tướng ở đầu trang để xem món nào hợp với nó, hoặc bấm vào một món để xem công dụng và tướng cầm tốt nhất.',
      },
    ],
    faqHeading: 'Hỏi nhanh',
    faq: [
      {
        question: 'Bậc của tạo tác tính thế nào?',
        answer: `Lấy hạng trung bình của các đội có món đó trong những trận xếp hạng gần nhất rồi so với các tạo tác khác. Món càng ít trận càng được kéo về mức giữa, để vài trận may mắn không đẩy nó lên bậc S. Dưới ${MIN_GRADED_GAMES} trận thì không xếp bậc.`,
      },
      {
        question: 'Tướng hợp cầm chọn ra sao?',
        answer: `Là những tướng đạt hạng tốt hơn mức chung của món đó, có từ ${MIN_HOLDER_GAMES} trận trở lên và ở ít nhất ${MIN_HOLDER_SERVERS} máy chủ.`,
      },
    ],
  },
  radiantItems: {
    sections: [
      {
        heading: 'Chọn Đồ Ánh Sáng thế nào',
        text: 'Đồ Ánh Sáng là bản mạnh hơn của món thường cùng tên, nên tướng hay cầm món thường thì cũng hợp với bản Ánh Sáng. Chọn món mà tướng chủ lực của bạn đang thiếu, rồi mới nhìn bậc.',
      },
    ],
    faqHeading: 'Hỏi nhanh',
    faq: [
      {
        question: 'Bậc của Đồ Ánh Sáng tính thế nào?',
        answer: `Lấy hạng trung bình của các đội có món đó trong những trận xếp hạng gần nhất rồi so với các món Ánh Sáng khác. Các món này chênh nhau ít hơn tạo tác, nên hơn kém một bậc không phải là khác biệt lớn. Dưới ${MIN_GRADED_GAMES} trận thì không xếp bậc.`,
      },
      {
        question: 'Vì sao có món tính tướng cầm theo bản thường?',
        answer: 'Nhiều món Ánh Sáng chưa đủ trận cho từng tướng. Khi đó trang lấy những tướng có hạng tốt lên rõ nhất khi cầm bản thường của món đó.',
      },
    ],
  },
  cheatSheet: {
    sections: [
      {
        heading: 'Dùng sổ tay thế nào',
        text: 'Mở trang này cạnh trận đấu, hoặc tải ảnh về điện thoại. Trước khi roll, nhìn hàng cấp hiện tại xem giá tướng bạn tìm có tỉ lệ bao nhiêu. Trước khi mua XP, nhìn cột cuối để biết còn thiếu bao nhiêu.',
      },
    ],
    faqHeading: 'Hỏi nhanh',
    faq: [
      {
        question: 'Nên roll tìm tướng 4 vàng ở cấp mấy?',
        answer: `Cấp 7 mỗi ô có ${odds(7, 4)}% ra tướng 4 vàng, cấp 8 là ${odds(8, 4)}%, cấp 9 là ${odds(9, 4)}%. Vì vậy đa số đội hình 4 vàng chờ tới cấp 8 mới roll mạnh.`,
      },
      {
        question: 'Giữ bao nhiêu vàng thì được lợi tức tối đa?',
        answer: `${SET19_ECONOMY.interestMax * SET19_ECONOMY.interestStepGold} vàng. Mỗi ${SET19_ECONOMY.interestStepGold} vàng cho thêm 1 vàng mỗi vòng, tối đa ${SET19_ECONOMY.interestMax}.`,
      },
      {
        question: 'Lên cấp 8 tốn bao nhiêu XP?',
        answer: `Từ cấp 7 cần ${XP_TO_NEXT_LEVEL[7]} XP, tức ${levelGold(7)} vàng nếu mua hết. Mỗi vòng tự được 2 XP nên thực tế tốn ít hơn.`,
      },
    ],
  },
  universe: {
    sections: [
      {
        heading: 'Vũ Trụ ĐTCL có gì',
        text: 'Đây là nơi xem linh thú, sân đấu, chưởng lực, cổng dịch chuyển và các chế độ chơi của Đấu Trường Chân Lý. Tất cả chỉ thay đổi hình ảnh và hiệu ứng, không làm tướng mạnh hơn hay dễ thắng hơn.',
      },
    ],
    faqHeading: 'Hỏi nhanh',
    faq: [
      {
        question: 'Linh thú có giúp dễ thắng hơn không?',
        answer: 'Không. Linh thú, sân đấu, chưởng lực và cổng dịch chuyển chỉ là đồ trang trí. Muốn lên hạng, hãy bắt đầu từ bảng đội hình và cách lên đồ.',
      },
    ],
  },
  items: {
    sections: [
      {
        heading: 'Cách ghép đồ trong ĐTCL',
        text: 'Đưa hai mảnh vào cùng một tướng, chúng tự ghép thành một trang bị. Mỗi tướng cầm tối đa 3 trang bị. Ở bảng trên cùng, hai hình nhỏ dưới tên món là hai mảnh cần ghép; bấm vào món để xem công dụng và tướng nên cầm.',
      },
      {
        heading: 'Cách ghép ấn tộc/hệ',
        text: `Lấy Xẻng Vàng hoặc Chảo Vàng ghép với một mảnh thường. Mùa ${tftData.setNumber} có ${emblems.built.length} ấn ghép được. ${names(emblems.notBuilt, 'vi')} thì không ghép được.`,
      },
    ],
    faqHeading: 'Hỏi nhanh về ghép đồ',
    faq: [
      {
        question: 'Bảng ghép đồ DTCL này là của mùa nào?',
        answer: `Mùa ${tftData.setNumber}, bản ${PATCH}. Ấn thay đổi theo từng mùa, nên bảng của mùa cũ không còn đúng cho ấn.`,
      },
      {
        question: 'Ghép nhầm đồ thì làm sao?',
        answer: 'Món đã ghép không tách lại thành hai mảnh. Muốn đưa món đó cho tướng khác, bán tướng đang cầm thì đồ sẽ về hàng chờ.',
      },
      {
        question: 'Xẻng Vàng ghép với Chảo Vàng ra gì?',
        answer: 'Ra Áo Choàng Chiến Thuật, cho đội ra sân thêm 1 tướng. Hai Xẻng Vàng ra Vương Miện Chiến Thuật, hai Chảo Vàng ra Lá Chắn Chiến Thuật, cũng thêm 1 tướng.',
      },
    ],
  },
  augments: {
    sections: [
      {
        heading: 'Lõi xuất hiện lúc nào',
        text: `Mỗi trận bạn chọn Lõi 3 lần, ở vòng ${AUGMENT_ROUNDS.join(', ')}. Số nhỏ dưới tên Lõi là những vòng Lõi đó có thể hiện ra.`,
      },
      {
        heading: 'Tỉ lệ ra Lõi Bạc, Vàng, Kim Cương',
        text: `${([0, 1, 2] as const).map((i) => `Lần ${i + 1}: Bạc ${tier('silver', i)}%, Vàng ${tier('gold', i)}%, Kim Cương ${tier('prismatic', i)}%.`).join(' ')} Vài kỳ ngộ mở màn định sẵn bậc Lõi, lúc đó tỉ lệ này không áp dụng.`,
      },
    ],
    faqHeading: 'Hỏi nhanh về Lõi',
    faq: [
      {
        question: 'Có Lõi này thì chơi đội hình nào?',
        answer: 'Bấm vào Lõi. Trang của từng Lõi ghi công dụng và các đội hình hợp với Lõi đó.',
      },
      {
        question: 'Lõi DTCL và Lõi Nâng Cấp có khác nhau không?',
        answer: 'Không. Lõi, Lõi Nâng Cấp hay Augment đều là một thứ: phần thưởng bạn chọn 3 lần trong trận.',
      },
    ],
  },
  offbeat: {
    sections: [
      {
        heading: 'Bài dị là gì',
        text: 'Bài dị là đội hình ít người chơi, dựa vào một món đồ, một Lõi hay một cách mở khóa mà đa số bỏ qua. Ít người tranh tướng nên dễ gom đủ hơn, nhưng thiếu món chính thì yếu hẳn.',
      },
      {
        heading: 'Khi nào nên chơi bài dị',
        text: 'Khi bạn đã có món đồ hoặc tướng mà bài đó cần. Bấm vào từng bài để xem đội hình, đồ, đội đầu game và vòng nên lên cấp.',
      },
    ],
    faqHeading: 'Hỏi nhanh về bài dị',
    faq: [
      {
        question: 'Bài dị DTCL nào mới nhất?',
        answer: `Mới thêm: ${newestOffbeat('vi')}. Bài mới luôn nằm đầu danh sách.`,
      },
      {
        question: 'Không đủ đồ cho bài dị thì chơi gì?',
        answer: 'Chuyển sang một đội trong bảng xếp hạng đội hình ở trang chủ: các đội đó dễ vào hơn.',
      },
    ],
  },
};

const EN: Record<ToolGuideKey, ToolPageGuide> = {
  emblemLab: {
    sections: [
      {
        heading: 'How to pick a comp for your emblems',
        text: 'Pick the emblems you have or are about to build, up to three, duplicates included. Comps that use the most of your emblems come first, then the order follows how often players build the emblem on the comp and how the comp places. Every row names the champion who holds each emblem.',
      },
      {
        heading: 'When to open the Suggested comps tab',
        text: 'When few players run your emblem, or no comp uses all two or three you hold. The tab takes a comp from the tier list, swaps a few champions until every emblem does something, and names the holder. These are suggestions, so they have no average placement yet.',
      },
    ],
    faqHeading: 'Quick questions about emblems',
    faq: [
      {
        question: 'Who should hold an emblem?',
        answer: 'A champion without that trait and with a free item slot. Damage emblems go on damage dealers, health and resistance emblems on frontliners. A champion who already has the trait cannot equip its emblem.',
      },
      {
        question: 'I have a Spatula or a Frying Pan. Should I build an emblem?',
        answer: 'Yes, when it takes your board to a new trait breakpoint. If the breakpoint does not change, the emblem mostly wastes an item slot: keep the component or build another emblem.',
      },
      {
        question: 'Which comp fits two different emblems?',
        answer: 'Pick both above. Comps that use both come first; if there is none, open the Suggested comps tab.',
      },
    ],
  },
  rollAcademy: {
    sections: [
      {
        heading: 'Why practise rolling',
        text: 'A roll down spends most of your gold in one round, with only seconds on the clock. Slow clicks cost you units. Here you practise exactly that moment: a shared pool, the real shop odds per level and 2-gold rerolls.',
      },
      {
        heading: 'Where to start',
        text: 'New players can warm up with Reflex, then Reroll to 3★ to learn spotting one unit. After that, try Roll Down 4-1 and Contested, where bots take your units too. The score after each run lists the units you missed and the gold you wasted.',
      },
    ],
    faqHeading: 'Quick answers',
    faq: [
      {
        question: 'What level should I roll at for 4-cost units?',
        answer: `Level 8 is the usual spot: each shop slot has a ${odds(8, 4)}% chance of a 4-cost, against ${odds(7, 4)}% at level 7. Level 9 gives ${odds(9, 4)}% for 4-costs and ${odds(9, 5)}% for 5-costs.`,
      },
      {
        question: 'What level should I reroll at?',
        answer: `The odds peak at level 6 for 2-costs (${odds(6, 2)}%) and level 7 for 3-costs (${odds(7, 3)}%). 1-costs get rarer as you level: ${odds(4, 1)}% at level 4, ${odds(5, 1)}% at level 5.`,
      },
      {
        question: 'How much does being contested hurt a 3-star?',
        answer: `The whole lobby shares ${pool(3)} copies of each 3-cost, and a 3-star needs 9, so two players on it empty the pool. A 4-cost has ${pool(4)} copies: if others hold 2, you cannot reach 3 stars.`,
      },
    ],
  },
  tools: {
    sections: [
      {
        heading: 'What is on this page',
        text: 'Roll odds shows how likely your gold is to find a unit, counting the copies other players hold. Augment picker compares the augments you are offered. Spot check suggests a direction from your units and items. Set 19 lists how to unlock champions.',
      },
      {
        heading: 'How to read the roll odds',
        text: 'Enter the target, your level, your gold and the copies you own. If the 2-star chance is under half, think about saving or levelling first. Scout the lobby and fill in Held by others: the answer gets much closer to your real game.',
      },
    ],
    faqHeading: 'Quick answers',
    faq: [
      {
        question: 'What are the TFT shop odds per level?',
        answer: [5, 6, 7, 8, 9, 10].map((l) => `Level ${l}: ${SHOP_ODDS_BY_LEVEL[l].join('/')}%`).join('; ') + ' (1, 2, 3, 4 and 5-cost units in that order).',
      },
      {
        question: 'How much gold does levelling cost?',
        answer: `Each purchase is ${XP_PURCHASE.gold} gold for ${XP_PURCHASE.xp} XP. Buying all of level 7 to 8 costs ${levelGold(7)} gold, level 8 to 9 costs ${levelGold(8)}. The free XP each round lowers that.`,
      },
      {
        question: 'How many copies of each champion are in the pool?',
        answer: `1-costs have ${pool(1)}, 2-costs ${pool(2)}, 3-costs ${pool(3)}, 4-costs ${pool(4)} and 5-costs ${pool(5)}, shared by all 8 players.`,
      },
    ],
  },
  builder: {
    sections: [
      {
        heading: 'How to build a comp',
        text: 'Drag champions onto the board, then tap one to set its stars and items. The trait column updates the active breakpoints and how many units the next one needs. The comp check warns you when a frontline, healing reduction or armor shred is missing.',
      },
      {
        heading: 'Take it into the game',
        text: 'Use Share for a link, or copy the code and paste it into the Team Planner in TFT. In game, the shop then marks the champions of your saved comp.',
      },
    ],
    faqHeading: 'Quick answers',
    faq: [
      {
        question: 'Where should my carry stand?',
        answer: 'Marksmen and casters go in the back row, usually a corner, so melee enemies reach them last. Tanks stand in front, on the same side as the carry.',
      },
      {
        question: 'I do not know what to build. Where do I start?',
        answer: 'Open a comp from the tier list and send it to the Team Builder. The board, stars and items come filled in, and you only swap a few units.',
      },
    ],
  },
  players: {
    sections: [
      {
        heading: 'What you can look up',
        text: 'Enter a Riot ID to see the current rank, the last 20 games, favourite comps and what to work on. Every game shows the placement, units, items and traits, so you can tell a bad comp from bad items.',
      },
      {
        heading: 'Learn from top players',
        text: 'Open the Challenger ladder, pick a player and see which comp they repeat most. A few players at the same rank show you what is really trusted.',
      },
    ],
    faqHeading: 'Quick answers',
    faq: [
      {
        question: 'How do I write a Riot ID?',
        answer: 'Name and tag with a # between them, such as YourName#EUW. The tag is next to your name in the Riot Client.',
      },
      {
        question: 'Why is a player not found?',
        answer: 'Usually the tag after # is missing or the server is wrong. Players with no Ranked game this set have no numbers yet.',
      },
    ],
  },
  artifacts: {
    sections: [
      {
        heading: 'How to pick an artifact',
        text: 'Look at the champions you have first, then at the tier. Tap a champion at the top of the page to see what suits it, or tap an item to read what it does and who holds it best.',
      },
    ],
    faqHeading: 'Quick answers',
    faq: [
      {
        question: 'How are artifact tiers worked out?',
        answer: `From the average place of teams that had the item in the latest ranked games, compared with the other artifacts. The fewer games an item has, the more it is pulled toward the middle, so a few lucky games cannot make it S tier. Under ${MIN_GRADED_GAMES} games an item gets no tier.`,
      },
      {
        question: 'How are the best holders chosen?',
        answer: `They are the champions that place better with the item than its usual holder does, over at least ${MIN_HOLDER_GAMES} games on at least ${MIN_HOLDER_SERVERS} servers.`,
      },
    ],
  },
  radiantItems: {
    sections: [
      {
        heading: 'How to pick a radiant item',
        text: 'A radiant item is a stronger version of the normal item with the same name, so it suits the champions that already like the normal one. Take the item your main carry or tank is missing, then look at the tier.',
      },
    ],
    faqHeading: 'Quick answers',
    faq: [
      {
        question: 'How are radiant item tiers worked out?',
        answer: `From the average place of teams that had the item in the latest ranked games, compared with the other radiant items. They sit closer together than artifacts do, so one tier apart is not a big gap. Under ${MIN_GRADED_GAMES} games an item gets no tier.`,
      },
      {
        question: 'Why are some holders taken from the normal version?',
        answer: 'Many radiant items have too few games per champion. The page then lists the champions that gain the most from the normal version of that item.',
      },
    ],
  },
  cheatSheet: {
    sections: [
      {
        heading: 'How to use the cheat sheet',
        text: 'Keep this page open next to your game, or save the image to your phone. Before you roll, read the row of your level to see the odds of the cost you need. Before you buy XP, read the last column to see what is missing.',
      },
    ],
    faqHeading: 'Quick answers',
    faq: [
      {
        question: 'At what level should I roll for 4-cost units?',
        answer: `Each shop slot has a ${odds(7, 4)}% chance of a 4-cost at level 7, ${odds(8, 4)}% at level 8 and ${odds(9, 4)}% at level 9. That is why most 4-cost comps wait for level 8 to roll down.`,
      },
      {
        question: 'How much gold gives maximum interest?',
        answer: `${SET19_ECONOMY.interestMax * SET19_ECONOMY.interestStepGold} gold. Every ${SET19_ECONOMY.interestStepGold} gold saved pays 1 gold a round, up to ${SET19_ECONOMY.interestMax}.`,
      },
      {
        question: 'How much XP is level 8?',
        answer: `${XP_TO_NEXT_LEVEL[7]} XP from level 7, or ${levelGold(7)} gold if you buy all of it. Every round gives 2 XP, so it costs less in practice.`,
      },
    ],
  },
  universe: {
    sections: [
      {
        heading: 'What is in the TFT Universe',
        text: 'Browse the tacticians, arenas, booms, portals and game modes of Teamfight Tactics. They only change how the game looks: none of them makes your units stronger.',
      },
    ],
    faqHeading: 'Quick answers',
    faq: [
      {
        question: 'Do tacticians help you win?',
        answer: 'No. Tacticians, arenas, booms and portals are cosmetic. To climb, start with the comp tier list and the item guides.',
      },
    ],
  },
  items: {
    sections: [
      {
        heading: 'How to combine items in TFT',
        text: 'Put two components on the same champion and they turn into one item. A champion holds up to 3 items. In the first table, the two small pictures under a name are the components it needs; open an item to see what it does and who should hold it.',
      },
      {
        heading: 'How to make an emblem',
        text: `Combine a Spatula or a Frying Pan with a normal component. Set ${tftData.setNumber} has ${emblems.built.length} emblems you can build. These cannot be built: ${names(emblems.notBuilt, 'en')}.`,
      },
    ],
    faqHeading: 'Quick answers',
    faq: [
      {
        question: 'Which set are these recipes for?',
        answer: `Set ${tftData.setNumber}, patch ${PATCH}. Emblems change with every set, so an older table is wrong for them.`,
      },
      {
        question: 'I built the wrong item. Can I undo it?',
        answer: 'A finished item does not split back into components. To move it to another champion, sell the one holding it and the item returns to your bench.',
      },
      {
        question: 'What do a Spatula and a Frying Pan make?',
        answer: "Tactician's Cape, which lets you field 1 more champion. Two Spatulas make Tactician's Crown and two Frying Pans make Tactician's Shield, with the same bonus.",
      },
    ],
  },
  augments: {
    sections: [
      {
        heading: 'When augments are offered',
        text: `You pick an augment 3 times a game, at ${AUGMENT_ROUNDS.join(', ')}. The small numbers under a name are the rounds that augment can show up in.`,
      },
      {
        heading: 'Silver, Gold and Prismatic odds',
        text: `${([0, 1, 2] as const).map((i) => `Pick ${i + 1}: Silver ${tier('silver', i)}%, Gold ${tier('gold', i)}%, Prismatic ${tier('prismatic', i)}%.`).join(' ')} Some opening encounters set the tiers themselves; these odds do not apply then.`,
      },
    ],
    faqHeading: 'Quick answers',
    faq: [
      {
        question: 'Which comp should I play with an augment?',
        answer: 'Open the augment. Its page says what it does and lists the comps that fit it.',
      },
    ],
  },
  offbeat: {
    sections: [
      {
        heading: 'What an offbeat comp is',
        text: 'A comp few people play, built around one item, augment or unlock that most players skip. Fewer players want its champions, so it is easier to finish, but it is weak without its key piece.',
      },
      {
        heading: 'When to play one',
        text: 'When you already hold the item or the champion it needs. Open a comp to see its board, items, early game and when to level.',
      },
    ],
    faqHeading: 'Quick answers',
    faq: [
      {
        question: 'Which offbeat comps are new?',
        answer: `Just added: ${newestOffbeat('en')}. New comps are always at the top of the list.`,
      },
    ],
  },
};

export function toolPageGuide(lang: SiteLang, key: ToolGuideKey): ToolPageGuide | null {
  return lang === 'vi' ? VI[key] : lang === 'en' ? EN[key] : null;
}
