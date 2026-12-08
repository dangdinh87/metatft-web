/**
 * Legal page copy (privacy, terms, data sources, contact) and support/donation links — one source
 * for the server-rendered /legal page (page-seo.ts), the React LegalPage and the footer.
 * VI and EN; other locales read the English text.
 *
 * Statements match what the site actually does (checked against the code, 2026-11-28): no accounts,
 * no ads, Google Analytics 4 page-view counting on the production host (index.html), browser storage only for preferences and chat history, Riot ID lookups via the
 * Riot Games API, AI answers via Cloudflare Workers AI / Google Gemini, problem reports to Telegram,
 * hosting on Cloudflare. Update the copy when any of that changes.
 */
import type { SiteLang } from './seo/site-config';

/** Public contacts for questions, copyright, privacy and terms. */
export const LEGAL_CONTACT_EMAIL = 'nguyendangdinh47@gmail.com';
export const CONTACT_TELEGRAM_URL = 'https://t.me/dangdinh87';
export const CONTACT_TELEGRAM_LABEL = 't.me/dangdinh87';

/** Date shown as "last updated" on the legal page (YYYY-MM-DD). */
export const LEGAL_UPDATED = '2026-12-08';

/** Optional reader support. MoMo is offered to Vietnamese readers only. */
export const SUPPORT_LINKS = {
  buyMeACoffee: 'https://buymeacoffee.com/deannguyen872k',
  momoQr: '/brand/momo-qr.png',
} as const;

export type LegalSectionId = 'privacy' | 'terms' | 'sources' | 'contact';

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

const vi: LegalCopy = {
  title: 'Thông tin pháp lý',
  description: 'Chính sách bảo mật, điều khoản sử dụng và nguồn dữ liệu của MetaTFT.cc.',
  updated: (d) => `Cập nhật: ${d.split('-').reverse().join('/')}`,
  toc: 'Trong trang này',
  sections: [
    {
      id: 'privacy',
      title: 'Chính sách bảo mật',
      paragraphs: [
        'MetaTFT.cc không có tài khoản và không quảng cáo. Trang dùng Google Analytics để đếm lượt xem và trang được xem nhiều (số liệu tổng hợp, không gắn với tên hay tài khoản của bạn).',
        'Trình duyệt của bạn tự lưu ngôn ngữ, mùa giải đang xem và lịch sử chat với trợ lý AI. Dữ liệu này chỉ nằm trên máy bạn.',
        'Khi tra cứu kỳ thủ, Riot ID bạn nhập được dùng để lấy dữ liệu trận công khai từ Riot Games API.',
        'Câu hỏi gửi trợ lý AI được xử lý qua Cloudflare Workers AI hoặc Google Gemini. Báo lỗi được gửi tới quản trị viên qua Telegram.',
        'Chúng tôi không bán dữ liệu của bạn.',
      ],
    },
    {
      id: 'terms',
      title: 'Điều khoản sử dụng',
      paragraphs: [
        'MetaTFT.cc miễn phí, dùng để tham khảo khi chơi Đấu Trường Chân Lý. Số liệu có thể sai lệch hoặc thay đổi theo bản cập nhật.',
        'Vui lòng không dùng công cụ tự động gửi quá nhiều yêu cầu tới trang.',
        RIOT_VI,
      ],
    },
    {
      id: 'sources',
      title: 'Nguồn dữ liệu',
      paragraphs: [
        'Trận đấu, xếp hạng và hồ sơ kỳ thủ: Riot Games API. Tên, mô tả và hình ảnh trong game: CommunityDragon và Riot Data Dragon.',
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
  description: 'Privacy policy, terms of use and data sources of MetaTFT.cc.',
  updated: (d) => `Updated: ${d}`,
  toc: 'On this page',
  sections: [
    {
      id: 'privacy',
      title: 'Privacy policy',
      paragraphs: [
        'MetaTFT.cc has no accounts and no ads. It uses Google Analytics to count visits and popular pages (aggregate numbers, not tied to your name or any account).',
        'Your browser saves your language, the set you are viewing and your AI assistant chat history. This data stays on your device.',
        'When you look up a player, the Riot ID you enter is used to fetch public match data from the Riot Games API.',
        'Questions to the AI assistant are processed by Cloudflare Workers AI or Google Gemini. Problem reports are sent to the site owner via Telegram.',
        'We do not sell your data.',
      ],
    },
    {
      id: 'terms',
      title: 'Terms of use',
      paragraphs: [
        'MetaTFT.cc is free and meant as a reference for playing Teamfight Tactics. Numbers may be inaccurate or change with patches.',
        'Please do not use automated tools to send excessive requests to the site.',
        RIOT_EN,
      ],
    },
    {
      id: 'sources',
      title: 'Data sources',
      paragraphs: [
        'Matches, rankings and player profiles: Riot Games API. In-game names, descriptions and images: CommunityDragon and Riot Data Dragon.',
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
