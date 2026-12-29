/**
 * Legal page copy (privacy, public player data, terms, data sources, contact) and support/donation
 * links — one source for the server-rendered /legal page (page-seo.ts), the React LegalPage and the
 * footer. VI and EN; other locales read the English text.
 *
 * Statements match what the site actually does (checked against the code, 2026-12-10): no accounts,
 * no ads; Google Analytics 4 on the production host with cookies, cookieless by default for visitors
 * in the EEA, the UK and Switzerland (Consent Mode, index.html); browser storage for preferences and a
 * copy of the chat; Choncc questions AND answers kept server-side for CHAT_LOG_RETENTION_DAYS with a
 * salted conversation hash instead of the IP (assistant-chat-log.ts); AI answers via Cloudflare
 * Workers AI through AI Gateway, with VietAPI or Google Gemini as fallback; problem reports (text,
 * page, optional contact, User-Agent) to Telegram; public ranked matches and profiles from the Riot
 * Games API, matches deleted after a few days (data-pipeline-tick.ts RETENTION_DAYS), while rank/LP
 * history (rank_snapshots) and looked-up profiles (players_cache) have no expiry and stay until a
 * deletion request; hosting on Cloudflare. Update the copy when any of that changes, and bump LEGAL_UPDATED.
 * Public copy names categories, not vendors or internals (owner 11/12/2026: "lộ hệ thống"): "third-party AI
 * providers", "sent to the site owner"; Google Analytics stays named because it sets cookies.
 */
import { RETENTION_DAYS as CHAT_LOG_RETENTION_DAYS } from './assistant/assistant-chat-log';
import type { SiteLang } from './seo/site-config';

export { CHAT_LOG_RETENTION_DAYS };

/** Public contacts for questions, copyright, privacy and terms. */
export const LEGAL_CONTACT_EMAIL = 'nguyendangdinh47@gmail.com';
export const CONTACT_TELEGRAM_URL = 'https://t.me/dangdinh87';
export const CONTACT_TELEGRAM_LABEL = 't.me/dangdinh87';

/** Date shown as "last updated" on the legal page (YYYY-MM-DD). */
export const LEGAL_UPDATED = '2026-12-29';

/**
 * Reader support buttons (Buy Me a Coffee, MoMo) on /legal and /lien-he. Hidden by audit P0-1 (Riot
 * allows monetization, donations included, only for Approved/Acknowledged products, and the site still
 * runs on a development key); turned back on by the owner on 11/12/2026, risk accepted.
 */
export const SUPPORT_ENABLED: boolean = true;

/** Optional reader support. MoMo is offered to Vietnamese readers only. */
export const SUPPORT_LINKS = {
  buyMeACoffee: 'https://buymeacoffee.com/deannguyen872k',
  momoQr: '/brand/momo-qr.png',
} as const;

export type LegalSectionId = 'privacy' | 'players' | 'terms' | 'sources' | 'contact';

export interface LegalSection {
  id: LegalSectionId;
  title: string;
  /** Paragraphs; each is plain text. */
  paragraphs: string[];
}

export interface LegalCopy {
  title: string;
  description: string;
  updated: (date: string) => string;
  toc: string;
  sections: LegalSection[];
}

const RIOT_VI =
  'MetaTFT.cc không được Riot Games bảo trợ và không phản ánh quan điểm hay ý kiến của Riot Games hoặc bất kỳ ai tham gia chính thức vào việc sản xuất hay quản lý các sản phẩm của Riot Games. Riot Games và mọi tài sản liên quan là nhãn hiệu hoặc nhãn hiệu đã đăng ký của Riot Games, Inc.';
const RIOT_EN =
  "MetaTFT.cc isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games, and all associated properties are trademarks or registered trademarks of Riot Games, Inc.";

const DAYS = CHAT_LOG_RETENTION_DAYS;

const vi: LegalCopy = {
  title: 'Thông tin pháp lý',
  description: 'Chính sách bảo mật, dữ liệu kỳ thủ, điều khoản sử dụng và nguồn dữ liệu của MetaTFT.cc.',
  updated: (d) => `Cập nhật: ${d.split('-').reverse().join('/')}`,
  toc: 'Trong trang này',
  sections: [
    {
      id: 'privacy',
      title: 'Chính sách bảo mật',
      paragraphs: [
        'MetaTFT.cc không có tài khoản và không quảng cáo. Chúng tôi không bán dữ liệu của bạn.',
        'Trang dùng Google Analytics 4 để đếm lượt xem, trang được xem nhiều và các nút được bấm (ví dụ chép mã đội hình, dùng bộ lọc, mở Choncc). Câu bạn chat với Choncc không được gửi tới Google Analytics. Google Analytics đặt cookie (_ga) trên trình duyệt để nhận ra lượt truy cập lặp lại; chúng tôi chỉ xem số liệu tổng hợp, không gắn với tên hay tài khoản. Với khách truy cập từ Khu vực kinh tế châu Âu (EEA), Vương quốc Anh và Thụy Sĩ, Google Analytics mặc định chạy không cookie.',
        'Trang cũng tự đếm các nút được bấm và bấm ở trang nào, video đưa bạn tới trang và lỗi làm hỏng trang, để biết phần nào cần sửa. Với trang của một người chơi, bộ đếm không ghi Riot ID. Bộ đếm này không đặt cookie và không lưu địa chỉ IP: để không đếm một người nhiều lần, máy chủ tạo một mã từ IP và trình duyệt, mã đổi mỗi ngày và không đổi ngược lại được. Khách từ EEA, Vương quốc Anh và Thụy Sĩ không có mã này. Số liệu gốc tự xóa sau ba tháng.',
        'Trình duyệt của bạn tự lưu ngôn ngữ, mùa giải đang xem và một bản lịch sử chat với Choncc để hiện lại khi bạn quay lại. Nút "Cuộc trò chuyện mới" xóa bản này. Trình duyệt cũng giữ 10 kỳ thủ bạn xem gần nhất ở trang Tra cứu; danh sách này không gửi đi đâu, bạn xóa được bằng nút "Xóa lịch sử".',
        `Câu hỏi bạn gửi Choncc và câu trả lời của Choncc được lưu trên máy chủ ${DAYS} ngày, kèm trang bạn đang xem, ngôn ngữ và máy chủ ĐTCL đang chọn, để chủ trang đọc lại và sửa câu trả lời sai; quá ${DAYS} ngày thì tự xóa.`,
        'Chúng tôi không lưu địa chỉ IP, tên hay thông tin trình duyệt cùng các câu chat. Đừng gửi thông tin cá nhân trong khung chat.',
        'Để trả lời, câu hỏi và vài lượt chat gần nhất được gửi tới nhà cung cấp AI bên thứ ba mà MetaTFT.cc dùng để tạo câu trả lời; nhà cung cấp có thể ghi nhật ký yêu cầu theo chính sách của họ.',
        'Khi bạn tra cứu kỳ thủ, Riot ID bạn nhập được gửi tới Riot Games API để lấy hồ sơ và trận đấu công khai; kết quả được lưu trên máy chủ để hiện trang hồ sơ, không có hạn tự xóa (xem mục Dữ liệu kỳ thủ công khai).',
        'Khi bạn gửi báo lỗi hoặc góp ý, nội dung bạn viết, trang đang xem, thông tin liên hệ (nếu bạn điền), câu hỏi và câu trả lời bị báo (nếu có) cùng thông tin trình duyệt được gửi tới chủ trang.',
        'Muốn hỏi về dữ liệu của mình hoặc yêu cầu xóa, liên hệ qua email hoặc Telegram ở mục Liên hệ bên dưới.',
      ],
    },
    {
      id: 'players',
      title: 'Dữ liệu kỳ thủ công khai',
      paragraphs: [
        'Để tính tier list và thống kê, MetaTFT.cc lấy các trận Xếp hạng công khai từ Riot Games API, gồm Riot ID, thứ hạng cuối trận và đội hình của từng người chơi. Trận đấu được giữ vài ngày rồi xóa; số liệu tổng hợp theo đội hình, tướng và trang bị (không gắn tên người chơi) được giữ lâu hơn.',
        'Hai loại dữ liệu theo từng người chơi không có hạn tự xóa: lịch sử rank và LP (tối đa một mốc mỗi 6 giờ, để vẽ biểu đồ rank) của người chơi trên bảng xếp hạng Cao Thủ trở lên và của người chơi từng được tra cứu; và hồ sơ lưu sẵn của người chơi từng được tra cứu (rank và tóm tắt các trận gần đây). Chúng được giữ tới khi có yêu cầu xóa.',
        'Trang hồ sơ kỳ thủ hiện rank và các trận gần đây lấy từ Riot Games API. Một số hồ sơ có trong sitemap để công cụ tìm kiếm tìm thấy.',
        'Muốn gỡ trang hồ sơ của bạn, gửi Riot ID kèm máy chủ (ví dụ Tên#TAG, VN2) tới email hoặc Telegram ở mục Liên hệ.',
      ],
    },
    {
      id: 'terms',
      title: 'Điều khoản sử dụng',
      paragraphs: [
        'MetaTFT.cc miễn phí, dùng để tham khảo khi chơi Đấu Trường Chân Lý. Số liệu có thể sai lệch hoặc thay đổi theo bản cập nhật.',
        'Vui lòng không dùng công cụ tự động gửi quá nhiều yêu cầu tới trang.',
        'MetaTFT.cc là trang độc lập, không liên quan tới metatft.com.',
        RIOT_VI,
      ],
    },
    {
      id: 'sources',
      title: 'Nguồn dữ liệu',
      paragraphs: [
        'Trận đấu, xếp hạng và hồ sơ kỳ thủ: Riot Games API. Tên, mô tả và hình ảnh trong game: CommunityDragon và Riot Data Dragon.',
        'Một số biểu tượng tộc hệ lấy từ League of Legends Wiki (wiki.leagueoflegends.com), dùng theo giấy phép CC BY-SA 3.0.',
        'Tier list và các thống kê do MetaTFT.cc tự tính từ những trận đã thu thập.',
      ],
    },
    {
      id: 'contact',
      title: 'Liên hệ',
      paragraphs: [`Telegram: ${CONTACT_TELEGRAM_LABEL} · Email: ${LEGAL_CONTACT_EMAIL}`],
    },
  ],
};

const en: LegalCopy = {
  title: 'Legal information',
  description: 'Privacy policy, public player data, terms of use and data sources of MetaTFT.cc.',
  updated: (d) => `Updated: ${d}`,
  toc: 'On this page',
  sections: [
    {
      id: 'privacy',
      title: 'Privacy policy',
      paragraphs: [
        'MetaTFT.cc has no accounts and no ads. We do not sell your data.',
        'The site uses Google Analytics 4 to count visits, popular pages and the buttons people use (for example copying a team code, filtering, opening Choncc). What you write to Choncc is never sent to Google Analytics. Google Analytics sets cookies (_ga) in your browser to recognise repeat visits; we only look at aggregate numbers, not tied to your name or any account. For visitors from the European Economic Area (EEA), the United Kingdom and Switzerland, Google Analytics runs without cookies by default.',
        'The site also counts by itself the buttons people press and on which page, the video that brought them here and errors that break a page, to know what needs fixing. On the page of a player, the Riot ID is not recorded. This counter sets no cookie and stores no IP address: so that one person is not counted many times, the server makes a code from the IP and the browser that changes every day and cannot be turned back. Visitors from the EEA, the United Kingdom and Switzerland get no such code. The raw counts are deleted after three months.',
        'Your browser saves your language, the set you are viewing and a copy of your chat with Choncc so it is there when you come back. The "New chat" button clears it. It also keeps the last 10 players you viewed on the lookup page; that list is sent nowhere and "Clear history" removes it.',
        `Questions you send to Choncc and Choncc's answers are stored on our server for ${DAYS} days, with the page you were on, the language and the TFT server you selected, so the site owner can review them and fix wrong answers; they are deleted after ${DAYS} days.`,
        'We do not store your IP address, name or browser details with the chat. Please do not share personal information in the chat.',
        'To answer, your question and the last few chat turns are sent to the third-party AI providers MetaTFT.cc uses to generate replies; they may log requests under their own policies.',
        'When you look up a player, the Riot ID you enter is sent to the Riot Games API to fetch the public profile and matches; the result is stored on our server to show the profile page, with no automatic deletion (see Public player data).',
        'When you send a problem report or feedback, your text, the page you were on, your contact details (if you add them), the reported question and answer (if any) and basic browser details are sent to the site owner.',
        'For questions about your data or to ask for deletion, use the email or Telegram under Contact below.',
      ],
    },
    {
      id: 'players',
      title: 'Public player data',
      paragraphs: [
        "To build the tier list and stats, MetaTFT.cc collects public ranked matches from the Riot Games API, including each player's Riot ID, final placement and board. Matches are kept for a few days, then deleted; aggregate numbers per comp, champion and item (not tied to any player) are kept longer.",
        'Two kinds of per-player data have no automatic deletion: the rank and LP history (at most one point every 6 hours, for the rank chart) of players on the Master+ ladder and of players who were looked up; and the cached profile of players who were looked up (rank and a summary of recent matches). They are kept until a deletion request.',
        'Player profile pages show the rank and recent matches from the Riot Games API. Some profiles are listed in the sitemap so search engines can find them.',
        'To have your profile page removed, send your Riot ID and server (for example Name#TAG, EUW1) to the email or Telegram under Contact.',
      ],
    },
    {
      id: 'terms',
      title: 'Terms of use',
      paragraphs: [
        'MetaTFT.cc is free and meant as a reference for playing Teamfight Tactics. Numbers may be inaccurate or change with patches.',
        'Please do not use automated tools to send excessive requests to the site.',
        'MetaTFT.cc is an independent site, not affiliated with metatft.com.',
        RIOT_EN,
      ],
    },
    {
      id: 'sources',
      title: 'Data sources',
      paragraphs: [
        'Matches, rankings and player profiles: Riot Games API. In-game names, descriptions and images: CommunityDragon and Riot Data Dragon.',
        'Some trait icons come from the League of Legends Wiki (wiki.leagueoflegends.com), used under the CC BY-SA 3.0 license.',
        'The tier list and other stats are calculated by MetaTFT.cc from the collected games.',
      ],
    },
    {
      id: 'contact',
      title: 'Contact',
      paragraphs: [`Telegram: ${CONTACT_TELEGRAM_LABEL} · Email: ${LEGAL_CONTACT_EMAIL}`],
    },
  ],
};

export function legalCopy(lang: SiteLang): LegalCopy {
  return lang === 'vi' ? vi : en;
}
