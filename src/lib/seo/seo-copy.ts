/**
 * Localized SEO copy (titles, meta descriptions, headings, sentence templates) per site locale.
 * Entity names passed in are already in the locale's content language (VI or EN fallback).
 * Game naming follows each region's official/common term: ĐTCL (vi), 전략적 팀 전투 / 롤토체스 (ko),
 * 聯盟戰棋 (zh-tw), TFT elsewhere.
 */
import type { PageTab } from '../../components/Navbar';
import { CHEAT_SHEET_PATCH, CHEAT_SHEET_SET } from '../cheat-sheet/cheat-sheet-data';
import type { SiteLang } from './site-config';

/** The comp data's Vietnamese difficulty / contest labels in English (compPlan.style). */
const EN_LEVEL: Record<string, string> = { 'Dễ': 'easy', 'Trung bình': 'medium', 'Khó': 'hard', Cao: 'High', Thấp: 'Low' };

export interface SeoCopyContext {
  patch: string;
  set: number;
  champCount: number;
  traitCount: number;
}

type StandardPageTab = Exclude<PageTab, 'rollAcademy' | 'emblemLab'>;

export interface SeoCopy {
  game: string;
  tabLabel: Record<StandardPageTab, string>;
  tabTitle: (c: SeoCopyContext) => Record<StandardPageTab, string>;
  tabDesc: (c: SeoCopyContext) => Record<StandardPageTab, string>;
  sectionsLabel: string;
  notFound: string;
  // Tier list
  compsH1: (c: SeoCopyContext) => string;
  compTierList: string;
  tier: string;
  // Database lists
  champions: string;
  traits: string;
  craftableItems: string;
  gold: (n: number) => string;
  // Champion
  unitTitle: (name: string, c: SeoCopyContext) => string;
  unitH1: (name: string, c: SeoCopyContext) => string;
  unitIntro: (name: string, cost: number, traits: string[], c: SeoCopyContext) => string;
  recommendedItems: string;
  recommendedItemsText: (items: string[]) => string;
  ability: string;
  compsWith: (name: string) => string;
  /** Shown under an ability whose numbers Riot has not published yet */
  abilityValuesPending: string;
  // Item
  itemTitle: (name: string, c: SeoCopyContext) => string;
  /** An emblem page answers "which comp, who holds it"; several emblems have no recipe to promise */
  emblemTitle: (name: string, c: SeoCopyContext) => string;
  emblemDescTail?: string;
  itemH1: (name: string) => string;
  recipe: string;
  /** Item hub section headings per category (the hub printed raw keys like 'emblem') */
  itemCategory: Record<'component' | 'emblem' | 'radiant' | 'artifact', string>;
  recipeText: (a: string, b: string) => string;
  buildsInto: string;
  // Trait
  traitTitle: (name: string, c: SeoCopyContext) => string;
  traitH1: (name: string, c: SeoCopyContext) => string;
  /** A trait some comp activates: people search "đội hình <tộc/hệ>" (32 of 47 names in Google Suggest, 31/12/2026) */
  traitCompsTitle?: (name: string, c: SeoCopyContext) => string;
  traitCompsH1?: (name: string, c: SeoCopyContext) => string;
  traitComps?: (name: string) => string;
  traitCompsLead?: (name: string, comps: string[]) => string;
  breakpointsText: (bps: number[]) => string;
  championsText: (names: string[]) => string;
  traitChampions: (name: string) => string;
  // Augment
  augmentTier: Record<1 | 2 | 3, string>;
  augmentTitle: (name: string, tierLabel: string, c: SeoCopyContext) => string;
  /** Closing sentence for augment descriptions shorter than ~90 characters (optional per locale). */
  augmentDescTail?: string;
  /** Same closing sentence for short item descriptions (optional per locale). */
  itemDescTail?: string;
  augmentH1: (name: string) => string;
  // Comp
  compTitle: (name: string, c: SeoCopyContext) => string;
  /**
   * Optional opening of a comp page's meta description ("Đội hình X ĐTCL 19.1"), so the snippet
   * carries the query people type. Without it the description starts with the bare comp name.
   */
  compDescLead?: (name: string, c: SeoCopyContext) => string;
  /**
   * Optional opening of a champion page's meta description naming its best comps, for
   * "đội hình <tướng>" searches that land on champion pages (11/12/2026: Baron #2.8, 0 clicks).
   */
  unitCompsLead?: (name: string, comps: string[], c: SeoCopyContext) => string;
  /**
   * Champions with an unlock condition: title + snippet lead with how to unlock (what Vietnamese players
   * search: "đội hình baron tft 19" sat at #2.8 with 0 clicks, GSC 06–12/12/2026). vi only.
   */
  unitUnlockTitle?: (name: string, c: SeoCopyContext) => string;
  unitUnlockLead?: (name: string, cond: string) => string;
  howToUnlock?: string;
  /** One comp line on a champion page: tier, avg place, top 4 (numbers only when the comp has a sample) */
  compStatsNote?: (tier: string, avgPlace: number, top4: number) => string;
  compH1: (name: string, c: SeoCopyContext) => string;
  /** `scope` names the server the numbers come from (serverScope); omitted when unknown. No "#" before avg (DESIGN.md). */
  compStatLine: (tier: string, avg: string, top4: string, win: string, scope?: string) => string;
  carriesText: (names: string[]) => string;
  champsAndItems: string;
  howToPlay: string;
  /**
   * Optional "game plan" block on a comp page, built only from the live comp's own data (play style,
   * opening units, when to commit, components to slam, augments, how often it is contested). Comp pages
   * read thin to search engines without it (~800 characters before JS, GSC/SSR check 22/12/2026). vi/en.
   */
  compPlan?: {
    heading: string;
    style: (playstyle: string, difficulty: string, contested?: string) => string;
    early: string;
    when: string;
    carousel: string;
    augments: string;
    /** rate = % of the comp's games with another player on it too; avg place then vs alone */
    contest: (rate: string, together: string, alone: string) => string;
  };
  /** Short labelled average placement ("TB 3.89"), the client's tx('Avg {n}') wording. */
  avgShort: (avg: string) => string;
  /**
   * Where the SSR numbers come from: every server ('GLOBAL') or one server. The client shows one
   * server's numbers (VN2 for crawlers), so a page quoting another scope must say which (audit P2-14).
   */
  serverScope: (region: string) => string;
}

export const ROLL_ACADEMY_SEO: Record<SiteLang, { title: string; h1: string; description: string }> = {
  vi: {
    title: 'Luyện roll ĐTCL: tập roll down, reroll 3 sao | MetaTFT.cc',
    h1: 'Luyện roll',
    description: 'Tập roll ĐTCL với bể tướng chung như trong game: roll down, reroll 3 sao, tranh bài với bot. Chấm hạng S đến D và chỉ ra lỗi sau mỗi lượt.',
  },
  en: {
    title: 'TFT Roll Academy: practise rolling down and rerolling | MetaTFT.cc',
    h1: 'Roll Academy',
    description: 'Practise TFT rolling in a shared pool like the real game: roll downs, 3-star rerolls, contested units. Every run is graded S to D with the mistakes marked.',
  },
  ko: {
    title: '롤토체스 리롤 아카데미: 리롤·3성 연습 | MetaTFT.cc',
    h1: '리롤 아카데미',
    description: '실제 게임처럼 공용 챔피언 풀에서 롤토체스 리롤을 연습하세요: 레벨 리롤, 3성 리롤, 봇과의 경쟁. 매 판 S~D 등급과 실수를 알려 드립니다.',
  },
  ja: {
    title: 'TFT ロールアカデミー：リロールと★3集めの練習 | MetaTFT.cc',
    h1: 'ロールアカデミー',
    description: '実際のゲームと同じ共有プールでTFTのリロールを練習：ロールダウン、★3リロール、ボットとの取り合い。毎回S〜Dで評価し、ミスを指摘します。',
  },
  'zh-tw': {
    title: '聯盟戰棋搜牌特訓：練習搜牌與 3 星慢搜 | MetaTFT.cc',
    h1: '搜牌特訓',
    description: '在和實戰一樣的共用卡池中練習聯盟戰棋搜牌：升級搜牌、3 星慢搜、與機器人搶牌。每局以 S 到 D 評分並標出失誤。',
  },
  th: {
    title: 'ฝึกโรล TFT: ฝึกรีโรลและเก็บ 3 ดาว | MetaTFT.cc',
    h1: 'ฝึกโรล',
    description: 'ฝึกโรล TFT ในพูลแชมเปี้ยนร่วมเหมือนเกมจริง: roll down, รีโรล 3 ดาว และแย่งยูนิตกับบอท ทุกรอบได้เกรด S ถึง D พร้อมบอกจุดที่พลาด',
  },
  id: {
    title: 'Akademi Roll TFT: latihan roll down dan reroll | MetaTFT.cc',
    h1: 'Akademi Roll',
    description: 'Latihan roll TFT di pool bersama seperti game aslinya: roll down, reroll bintang 3, dan rebutan unit dengan bot. Tiap putaran dinilai S sampai D beserta kesalahannya.',
  },
  'pt-br': {
    title: 'Academia de Roll do TFT: treine roll down e reroll | MetaTFT.cc',
    h1: 'Academia de Roll',
    description: 'Treine roll no TFT com um pool compartilhado como no jogo: roll down, reroll de 3 estrelas e disputa de unidades com bots. Cada rodada recebe nota de S a D com os erros apontados.',
  },
  es: {
    title: 'Academia de Roll de TFT: practica roll down y reroll | MetaTFT.cc',
    h1: 'Academia de Roll',
    description: 'Practica el roll en TFT con un pool compartido como en el juego: roll down, reroll de 3 estrellas y disputa de unidades con bots. Cada ronda recibe nota de S a D con los errores marcados.',
  },
};

/**
 * Head and headings of /legal, /faq and /lien-he (/{lang}/contact) in every locale (audit P2-8: /ko pages
 * had English titles). Their body text stays VI/EN (legal-content.ts, home-faq.ts); the client marks it
 * lang="en" elsewhere. The React pages read the same titles, so the tab title and the H1 agree.
 */
export interface InfoPageCopy {
  legal: { title: string; description: string };
  faq: { title: string; description: string; h1: string };
  contact: { title: string; description: string; h1: string; intro: string; community: string };
}

/** Menu names (server HTML) of the two pages that are no tab: same words as the app's footer. */
export const OFFBEAT_NAV_LABEL: Record<SiteLang, string> = {
  vi: 'Bài dị',
  en: 'Offbeat comps',
  ko: '사파 덱',
  ja: '変わり種構成',
  'zh-tw': '非主流陣容',
  th: 'คอมพ์แปลก',
  id: 'Comp off-meta',
  'pt-br': 'Comps fora do meta',
  es: 'Comps fuera del meta',
};
/** Head and intro of the off-meta page (/offbeat-comps); `n` comps of set `set`. VI and EN have their own in page-seo.ts */
export const OFFBEAT_PAGE_COPY: Partial<Record<SiteLang, { title: (set: number) => string; h1: (set: number) => string; description: (n: number, set: number) => string; intro: string; video: string }>> = {
  ko: {
    title: (set) => `롤토체스 시즌 ${set} 사파 덱과 공략 영상`,
    h1: (set) => `롤토체스 시즌 ${set} 사파 덱`,
    description: (n, set) => `롤토체스 시즌 ${set} 사파 덱 ${n}개: 배치, 아이템, 운영법, 공략 영상.`,
    intro: '티어표에 없는 특이한 덱입니다. 덱마다 전체 배치, 캐리 아이템, 레벨업 계획과 TikTok 공략 영상이 있습니다.',
    video: '영상 보기',
  },
  ja: {
    title: (set) => `TFT セット${set}の変わり種構成と解説動画`,
    h1: (set) => `TFT セット${set}の変わり種構成`,
    description: (n, set) => `TFT セット${set}の変わり種構成${n}個：盤面、アイテム、立ち回り、解説動画。`,
    intro: 'ティアリストには載せていない変わった構成です。それぞれに最終盤面、キャリーのアイテム、レベル上げの流れ、TikTokの解説動画があります。',
    video: '動画を見る',
  },
  'zh-tw': {
    title: (set) => `聯盟戰棋 S${set} 非主流陣容與教學影片`,
    h1: (set) => `聯盟戰棋 S${set} 非主流陣容`,
    description: (n, set) => `聯盟戰棋 S${set} 的 ${n} 套非主流陣容：站位、裝備、玩法與教學影片。`,
    intro: '不列入陣容排行的特殊玩法。每套都有完整棋盤、主力裝備、升級節奏，以及 TikTok 教學影片。',
    video: '觀看影片',
  },
  th: {
    title: (set) => `คอมพ์แปลก TFT เซ็ต ${set} พร้อมวิดีโอสอนเล่น`,
    h1: (set) => `คอมพ์แปลก TFT เซ็ต ${set}`,
    description: (n, set) => `คอมพ์แปลก TFT เซ็ต ${set} จำนวน ${n} คอมพ์: การจัดบอร์ด ไอเทม วิธีเล่น และวิดีโอสอนเล่น`,
    intro: 'คอมพ์แปลกที่ไม่อยู่ในเทียร์ลิสต์ แต่ละคอมพ์มีบอร์ดเต็ม ไอเทมของตัวแครี่ แผนขึ้นเลเวล และวิดีโอสอนเล่นบน TikTok',
    video: 'ดูวิดีโอ',
  },
  id: {
    title: (set) => `Comp off-meta TFT Set ${set} dan video panduan`,
    h1: (set) => `Comp off-meta TFT Set ${set}`,
    description: (n, set) => `${n} comp off-meta TFT Set ${set}: board, item, cara main, dan video panduan.`,
    intro: 'Build unik di luar tier list. Tiap comp punya board lengkap, item carry, rencana naik level, dan video panduan di TikTok.',
    video: 'Tonton video',
  },
  'pt-br': {
    title: (set) => `Comps fora do meta do TFT Set ${set} com vídeos`,
    h1: (set) => `Comps fora do meta do TFT Set ${set}`,
    description: (n, set) => `${n} comps fora do meta do TFT Set ${set}: tabuleiro, itens, como jogar e vídeos de guia.`,
    intro: 'Composições diferentes, fora da tier list. Cada uma traz o tabuleiro completo, os itens do carregador, o plano de níveis e um vídeo de guia no TikTok.',
    video: 'Ver vídeo',
  },
  es: {
    title: (set) => `Comps fuera del meta de TFT Set ${set} con videos`,
    h1: (set) => `Comps fuera del meta de TFT Set ${set}`,
    description: (n, set) => `${n} comps fuera del meta de TFT Set ${set}: tablero, objetos, cómo jugarlas y videos guía.`,
    intro: 'Composiciones distintas, fuera de la tier list. Cada una trae el tablero completo, los objetos del carry, el plan de niveles y un video guía en TikTok.',
    video: 'Ver video',
  },
};
export const LEADERBOARD_NAV_LABEL: Record<SiteLang, string> = {
  vi: 'Bảng xếp hạng Thách Đấu',
  en: 'Challenger leaderboard',
  ko: '챌린저 랭킹',
  ja: 'チャレンジャーランキング',
  'zh-tw': '菁英排行榜',
  th: 'ลีดเดอร์บอร์ดชาเลนเจอร์',
  id: 'Papan peringkat Challenger',
  'pt-br': 'Ranking Desafiante',
  es: 'Clasificación Retador',
};

export const INFO_PAGE_COPY: Record<SiteLang, InfoPageCopy> = {
  vi: {
    legal: { title: 'Thông tin pháp lý', description: 'Chính sách bảo mật, dữ liệu kỳ thủ, điều khoản sử dụng và nguồn dữ liệu của MetaTFT.cc.' },
    faq: {
      title: 'Câu hỏi thường gặp về ĐTCL và MetaTFT.cc',
      description: 'Đội hình ĐTCL mạnh nhất, đội hình phổ biến nhất, nguồn dữ liệu và cách MetaTFT.cc xếp hạng đội hình.',
      h1: 'Câu hỏi thường gặp',
    },
    contact: {
      title: 'Liên hệ MetaTFT.cc',
      description: 'Liên hệ MetaTFT.cc qua Telegram, email hoặc báo lỗi ngay trên web. Theo dõi kênh cộng đồng để xem đội hình ĐTCL mỗi ngày.',
      h1: 'Liên hệ',
      intro: 'Góp ý, báo lỗi, hợp tác hay hỏi về số liệu: nhắn MetaTFT.cc qua kênh nào bên dưới cũng được.',
      community: 'Tham gia cộng đồng',
    },
  },
  en: {
    legal: { title: 'Legal information', description: 'Privacy policy, public player data, terms of use and data sources of MetaTFT.cc.' },
    faq: {
      title: 'TFT and MetaTFT.cc FAQ',
      description: 'Strongest and most played TFT comps, where MetaTFT.cc gets its data and how comps are ranked.',
      h1: 'Frequently asked questions',
    },
    contact: {
      title: 'Contact MetaTFT.cc',
      description: 'Reach MetaTFT.cc on Telegram, by email or with the on-site report form, and follow the community channels for daily TFT comps.',
      h1: 'Contact',
      intro: 'Feedback, bug reports, partnerships or questions about the data: message MetaTFT.cc on any channel below.',
      community: 'Join the community',
    },
  },
  ko: {
    legal: { title: '법적 고지', description: 'MetaTFT.cc의 개인정보 처리방침, 공개 플레이어 데이터, 이용약관, 데이터 출처.' },
    faq: {
      title: '롤토체스와 MetaTFT.cc 자주 묻는 질문',
      description: '가장 강한 덱과 가장 많이 쓰이는 롤토체스 덱, MetaTFT.cc의 데이터 출처와 덱 티어를 정하는 방법.',
      h1: '자주 묻는 질문',
    },
    contact: {
      title: 'MetaTFT.cc 문의',
      description: 'Telegram, 이메일 또는 사이트의 신고 양식으로 MetaTFT.cc에 연락하고, 커뮤니티 채널에서 매일 롤토체스 덱을 확인하세요.',
      h1: '문의',
      intro: '의견, 버그 신고, 제휴, 데이터 관련 질문은 아래 채널 중 어디로든 MetaTFT.cc에 보내 주세요.',
      community: '커뮤니티 참여',
    },
  },
  ja: {
    legal: { title: '法的情報', description: 'MetaTFT.cc のプライバシーポリシー、公開プレイヤーデータ、利用規約、データの出典。' },
    faq: {
      title: 'TFT と MetaTFT.cc のよくある質問',
      description: '最強の構成と最も使われている TFT 構成、MetaTFT.cc のデータの出どころと構成ティアの決め方。',
      h1: 'よくある質問',
    },
    contact: {
      title: 'MetaTFT.cc へのお問い合わせ',
      description: 'Telegram、メール、サイト内の報告フォームで MetaTFT.cc に連絡できます。コミュニティチャンネルでは毎日 TFT の構成を紹介しています。',
      h1: 'お問い合わせ',
      intro: 'ご意見、不具合の報告、提携、データに関する質問は、下のどのチャンネルからでも MetaTFT.cc に送れます。',
      community: 'コミュニティに参加',
    },
  },
  'zh-tw': {
    legal: { title: '法律資訊', description: 'MetaTFT.cc 的隱私權政策、公開玩家資料、使用條款與資料來源。' },
    faq: {
      title: '聯盟戰棋與 MetaTFT.cc 常見問題',
      description: '最強與最熱門的聯盟戰棋陣容、MetaTFT.cc 的資料來源，以及陣容評級的方式。',
      h1: '常見問題',
    },
    contact: {
      title: '聯絡 MetaTFT.cc',
      description: '透過 Telegram、電子郵件或站內回報表單聯絡 MetaTFT.cc，並追蹤社群頻道取得每日聯盟戰棋陣容。',
      h1: '聯絡我們',
      intro: '意見回饋、錯誤回報、合作或資料相關問題，都可以透過下方任一管道聯絡 MetaTFT.cc。',
      community: '加入社群',
    },
  },
  th: {
    legal: { title: 'ข้อมูลทางกฎหมาย', description: 'นโยบายความเป็นส่วนตัว ข้อมูลผู้เล่นสาธารณะ ข้อกำหนดการใช้งาน และแหล่งข้อมูลของ MetaTFT.cc' },
    faq: {
      title: 'คำถามที่พบบ่อยเกี่ยวกับ TFT และ MetaTFT.cc',
      description: 'คอมพ์ TFT ที่แข็งแกร่งและเล่นมากที่สุด แหล่งข้อมูลของ MetaTFT.cc และวิธีจัดเทียร์คอมพ์',
      h1: 'คำถามที่พบบ่อย',
    },
    contact: {
      title: 'ติดต่อ MetaTFT.cc',
      description: 'ติดต่อ MetaTFT.cc ทาง Telegram อีเมล หรือแบบฟอร์มรายงานบนเว็บไซต์ และติดตามช่องชุมชนเพื่อดูคอมพ์ TFT ทุกวัน',
      h1: 'ติดต่อ',
      intro: 'ข้อเสนอแนะ รายงานข้อผิดพลาด ความร่วมมือ หรือคำถามเกี่ยวกับข้อมูล ส่งถึง MetaTFT.cc ได้ทุกช่องทางด้านล่าง',
      community: 'เข้าร่วมชุมชน',
    },
  },
  id: {
    legal: { title: 'Informasi hukum', description: 'Kebijakan privasi, data pemain publik, ketentuan penggunaan, dan sumber data MetaTFT.cc.' },
    faq: {
      title: 'FAQ TFT dan MetaTFT.cc',
      description: 'Comp TFT terkuat dan paling sering dimainkan, sumber data MetaTFT.cc, dan cara comp diberi tier.',
      h1: 'Pertanyaan umum',
    },
    contact: {
      title: 'Hubungi MetaTFT.cc',
      description: 'Hubungi MetaTFT.cc lewat Telegram, email, atau formulir laporan di situs, dan ikuti kanal komunitas untuk comp TFT harian.',
      h1: 'Kontak',
      intro: 'Masukan, laporan bug, kerja sama, atau pertanyaan soal data: kirim ke MetaTFT.cc lewat kanal mana pun di bawah.',
      community: 'Gabung komunitas',
    },
  },
  'pt-br': {
    legal: { title: 'Informações legais', description: 'Política de privacidade, dados públicos de jogadores, termos de uso e fontes de dados do MetaTFT.cc.' },
    faq: {
      title: 'Perguntas frequentes sobre TFT e o MetaTFT.cc',
      description: 'As comps de TFT mais fortes e mais jogadas, de onde o MetaTFT.cc tira os dados e como as comps recebem tier.',
      h1: 'Perguntas frequentes',
    },
    contact: {
      title: 'Contato do MetaTFT.cc',
      description: 'Fale com o MetaTFT.cc pelo Telegram, por e-mail ou pelo formulário de relato no site, e siga os canais da comunidade para ver comps de TFT todos os dias.',
      h1: 'Contato',
      intro: 'Sugestões, relatos de bugs, parcerias ou dúvidas sobre os dados: mande uma mensagem ao MetaTFT.cc por qualquer canal abaixo.',
      community: 'Entre na comunidade',
    },
  },
  es: {
    legal: { title: 'Información legal', description: 'Política de privacidad, datos públicos de jugadores, términos de uso y fuentes de datos de MetaTFT.cc.' },
    faq: {
      title: 'Preguntas frecuentes sobre TFT y MetaTFT.cc',
      description: 'Las comps de TFT más fuertes y más jugadas, de dónde saca MetaTFT.cc sus datos y cómo se asigna el tier de cada comp.',
      h1: 'Preguntas frecuentes',
    },
    contact: {
      title: 'Contacto de MetaTFT.cc',
      description: 'Contacta con MetaTFT.cc por Telegram, correo electrónico o el formulario de reporte del sitio, y sigue los canales de la comunidad para ver comps de TFT cada día.',
      h1: 'Contacto',
      intro: 'Sugerencias, reportes de errores, colaboraciones o preguntas sobre los datos: escribe a MetaTFT.cc por cualquiera de los canales de abajo.',
      community: 'Únete a la comunidad',
    },
  },
};

const list = (xs: string[], sep = ', ') => xs.join(sep);

const vi: SeoCopy = {
  game: 'ĐTCL',
  tabLabel: { comps: 'Đội hình Meta', explorer: 'Thống kê', builder: 'Xếp đội hình', players: 'Tra cứu kỳ thủ', database: 'Dữ liệu', tools: 'Công cụ' },
  tabTitle: ({ patch, set }) => ({
    // "Meta TFT" first, for what it means (the TFT meta): home-meta-guide.ts says why (23/12/2026)
    comps: `Meta TFT ${patch} Mùa ${set}: Đội Hình ĐTCL Mạnh Nhất`,
    explorer: `Thống kê tướng, trang bị, lõi ĐTCL ${patch}`,
    builder: `Xếp Đội Hình ĐTCL Mùa ${set} – Team Builder TFT`,
    players: 'Tra cứu ĐTCL – Lịch sử đấu & hồ sơ kỳ thủ TFT',
    database: `Dữ liệu ĐTCL Mùa ${set}: tướng, tộc hệ, trang bị, lõi`,
    tools: 'Công cụ ĐTCL: tính xác suất roll, phân tích lõi',
  }),
  tabDesc: ({ patch, set, champCount, traitCount }) => ({
    comps: `Meta TFT ${patch} hôm nay: top đội hình ĐTCL Mùa ${set} mạnh nhất, kèm hạng trung bình, tỉ lệ Top 4, cách lên đồ và Lõi Nâng Cấp. Cập nhật liên tục.`,
    explorer: `Thống kê tướng, trang bị và tộc hệ ĐTCL ${patch}: hạng trung bình, tỉ lệ Top 4, so sánh theo khu vực và mức rank. Có mô tả đầy đủ các lõi nâng cấp.`,
    builder: 'Công cụ xếp đội hình ĐTCL trực quan: kéo thả tướng lên bàn cờ, xem tộc hệ kích hoạt, ghép trang bị và chia sẻ đội hình bằng một đường link.',
    players: 'Tra cứu hồ sơ kỳ thủ ĐTCL theo Riot ID: rank, lịch sử 20 trận gần nhất, đội hình hay chơi và phân tích điểm yếu.',
    database: `Toàn bộ dữ liệu ĐTCL Mùa ${set}: ${champCount} tướng, ${traitCount} tộc hệ, bảng ghép trang bị và Lõi Nâng Cấp.`,
    tools: 'Công cụ cho kỳ thủ ĐTCL: tính xác suất ra tướng khi roll, phân tích vị trí và gợi ý lõi nâng cấp.',
  }),
  sectionsLabel: 'Mục',
  notFound: 'Không tìm thấy trang',
  compsH1: ({ patch, set }) => `Meta TFT ${patch}: đội hình ĐTCL mạnh nhất Mùa ${set}`,
  compTierList: 'Bảng xếp hạng đội hình',
  tier: 'Bậc',
  champions: 'Tướng',
  traits: 'Tộc / Hệ',
  craftableItems: 'Trang bị ghép',
  gold: (n) => `${n} vàng`,
  // "đội hình <tướng> tft 19": both names of the game + the patch, like the sites ranking above (13/12/2026)
  unitTitle: (n, { patch }) => `Đội Hình ${n} ĐTCL TFT ${patch}: Lên Đồ Chuẩn`,
  unitUnlockTitle: (n, { patch }) => `${n} ĐTCL TFT ${patch}: Cách Mở Khóa, Đội Hình, Lên Đồ`,
  unitUnlockLead: (n, cond) => {
    // "Từ cấp 7: có 85 Vàng…" → "Cách mở khóa Pyke (từ cấp 7): có 85 Vàng…"
    const [, level, rest] = /^Từ cấp (\d+): (.*)$/s.exec(cond) ?? [];
    return `Cách mở khóa ${n}${level ? ` (từ cấp ${level})` : ''}: ${(rest ?? cond).replace(/\.$/, '')}.`;
  },
  howToUnlock: 'Cách mở khóa',
  compStatsNote: (tier, avg, top4) => `Bậc ${tier} · hạng TB ${avg.toFixed(2)} · Top 4 ${top4.toFixed(1)}%`,
  unitH1: (n, { set }) => `${n} ĐTCL Mùa ${set}: đội hình, lên đồ`,
  unitIntro: (n, cost, tr, { set }) => `${n} là tướng ${cost} vàng trong ĐTCL Mùa ${set}${tr.length ? `, thuộc tộc hệ ${list(tr)}` : ''}.`,
  recommendedItems: 'Trang bị đề xuất',
  recommendedItemsText: (xs) => ` Trang bị đề xuất: ${list(xs)}.`,
  ability: 'Kỹ năng',
  compsWith: (n) => `Đội hình có ${n}`,
  abilityValuesPending: 'Riot chưa công bố chỉ số kỹ năng của mùa này.',
  itemTitle: (n, { set }) => `${n} ĐTCL Mùa ${set}: Công Thức & Tướng Nên Cầm`,
  emblemTitle: (n, { set }) => `${n} ĐTCL Mùa ${set}: Chơi Đội Nào, Ai Cầm`,
  emblemDescTail: 'Xem đội hợp ấn này và tướng nên cầm trong ĐTCL.',
  itemH1: (n) => `${n} – trang bị ĐTCL`,
  recipe: 'Công thức ghép',
  itemCategory: { component: 'Mảnh trang bị', emblem: 'Ấn', radiant: 'Trang bị Ánh Sáng', artifact: 'Tạo Tác' },
  recipeText: (a, b) => ` Công thức: ${a} + ${b}.`,
  buildsInto: 'Dùng để ghép',
  traitTitle: (n, { set }) => `Tộc/Hệ ${n} ĐTCL Mùa ${set}: Mốc Kích Hoạt & Tướng`,
  traitCompsTitle: (n, { set, patch }) => `Đội Hình ${n} ĐTCL Mùa ${set} (${patch}): Tướng, Mốc Kích Hoạt`,
  traitCompsH1: (n, { set }) => `${n} – đội hình ${n} ĐTCL Mùa ${set}`,
  traitComps: (n) => `Đội hình ${n}`,
  traitCompsLead: (n, comps) => `Đội hình ${n}: ${comps.join(', ')}.`,
  traitH1: (n, { set }) => `${n} – tộc hệ ĐTCL Mùa ${set}`,
  breakpointsText: (b) => ` Mốc kích hoạt: ${list(b.map(String), ' / ')}.`,
  championsText: (xs) => ` Tướng: ${list(xs)}.`,
  traitChampions: (n) => `Tướng ${n}`,
  augmentTier: { 1: 'Lõi Bạc', 2: 'Lõi Vàng', 3: 'Lõi Kim Cương' },
  augmentTitle: (n, _t, { set }) => `Lõi ${n} ĐTCL Mùa ${set}: Hiệu Ứng & Cách Dùng`,
  // No promise of comps: most augment pages have none (audit P2-15); the page lists them when it does
  augmentDescTail: 'Xem hiệu ứng đầy đủ và bậc của lõi này trong ĐTCL.',
  itemDescTail: 'Xem công thức, công dụng và tướng nên cầm món này trong ĐTCL.',
  augmentH1: (n) => `${n} – Lõi Nâng Cấp ĐTCL`,
  compTitle: (n, { set }) => `Đội Hình ${n} ĐTCL Mùa ${set}: Cách Chơi & Lên Đồ`,
  compDescLead: (n, { patch }) => `Đội hình ${n} ĐTCL ${patch}`,
  unitCompsLead: (n, xs, { patch }) => `Đội hình ${n} mạnh nhất ĐTCL ${patch}: ${list(xs)}.`,
  compH1: (n, { patch }) => `Đội hình ${n} – ĐTCL ${patch}`,
  compStatLine: (t, a, f, w, s) => `Bậc ${t} · hạng trung bình ${a} · Top 4 ${f}% · Top 1 ${w}%${s ? ` (${s})` : ''}.`,
  carriesText: (xs) => ` Chủ lực: ${list(xs)}.`,
  champsAndItems: 'Tướng & trang bị',
  howToPlay: 'Cách chơi',
  compPlan: {
    heading: 'Kế hoạch trận đấu',
    style: (p, d, c) => `Lối chơi ${p}, độ khó ${d.toLowerCase()}${c ? `, mức tranh tướng ${c.toLowerCase()}` : ''}.`,
    early: 'Tướng đầu game',
    when: 'Nên theo khi có',
    carousel: 'Mảnh đồ nên giữ',
    augments: 'Lõi Nâng Cấp nên chọn',
    contest: (r, t, a) =>
      `Trong ${r}% số trận, sảnh có thêm người chơi cùng đội hình: lúc đó hạng trung bình ${t}, còn khi chơi một mình là ${a}.`,
  },
  avgShort: (a) => `TB ${a}`,
  serverScope: (r) => (r === 'GLOBAL' ? 'toàn cầu' : `máy chủ ${r}`),
};

const en: SeoCopy = {
  game: 'TFT',
  tabLabel: { comps: 'Meta comps', explorer: 'Stats', builder: 'Team builder', players: 'Player lookup', database: 'Database', tools: 'Tools' },
  tabTitle: ({ patch, set }) => ({
    comps: `Best TFT Comps & Meta Tier List Set ${set} (${patch})`,
    explorer: `TFT ${patch} Stats: Champions, Items, Augments`,
    builder: `TFT Team Builder – Set ${set} Comp Planner`,
    players: 'TFT Player Lookup – Match History & Profiles',
    database: `TFT Set ${set} Database: Champions, Traits, Items`,
    tools: 'TFT Tools: Rolldown Odds & Augment Coach',
  }),
  tabDesc: ({ patch, set, champCount, traitCount }) => ({
    comps: `Best TFT comps and Set ${set} meta tier list for patch ${patch}, updated daily: average placement, top 4 rate, item builds, augments and positioning for every comp.`,
    explorer: `TFT ${patch} stats for champions, items and traits: average placement and top 4 rate by region and rank. Every augment is listed with its description.`,
    builder: 'Visual TFT team builder: drag champions onto the board, see active traits, plan items and share your comp with one link.',
    players: 'Look up any TFT player by Riot ID: rank, last 20 matches, favourite comps and improvement tips.',
    database: `Complete TFT Set ${set} database: ${champCount} champions, ${traitCount} traits, item recipes and augments.`,
    tools: 'TFT tools: rolldown odds calculator, spot analyzer and augment coach.',
  }),
  sectionsLabel: 'Sections',
  notFound: 'Page not found',
  compsH1: ({ patch }) => `Best TFT comps – patch ${patch}`,
  compTierList: 'Comp tier list',
  tier: 'Tier',
  champions: 'Champions',
  traits: 'Traits',
  craftableItems: 'Craftable items',
  gold: (n) => `${n} gold`,
  unitTitle: (n, { set }) => `${n} TFT Set ${set} Build: Best Items & Comps`,
  unitH1: (n, { set }) => `${n} – TFT Set ${set} champion`,
  unitIntro: (n, cost, tr, { set }) => `${n} is a ${cost}-cost champion in TFT Set ${set}${tr.length ? ` with the ${list(tr)} traits` : ''}.`,
  recommendedItems: 'Recommended items',
  recommendedItemsText: (xs) => ` Recommended items: ${list(xs)}.`,
  ability: 'Ability',
  compsWith: (n) => `Comps with ${n}`,
  abilityValuesPending: 'Riot has not published the ability numbers for this set yet.',
  itemTitle: (n) => `${n} – TFT item recipe & stats`,
  emblemTitle: (n) => `${n} – best TFT comps and who holds it`,
  emblemDescTail: 'See the comps that run this emblem and who should hold it in TFT.',
  itemH1: (n) => `${n} (TFT item)`,
  recipe: 'Recipe',
  itemCategory: { component: 'Components', emblem: 'Emblems', radiant: 'Radiant items', artifact: 'Artifacts' },
  recipeText: (a, b) => ` Recipe: ${a} + ${b}.`,
  buildsInto: 'Builds into',
  traitTitle: (n, { patch }) => `${n} TFT ${patch}: Breakpoints & Champions`,
  traitH1: (n, { set }) => `${n} – TFT Set ${set} trait`,
  breakpointsText: (b) => ` Breakpoints: ${list(b.map(String), ' / ')}.`,
  championsText: (xs) => ` Champions: ${list(xs)}.`,
  traitChampions: (n) => `${n} champions`,
  augmentTier: { 1: 'Silver augment', 2: 'Gold augment', 3: 'Prismatic augment' },
  augmentTitle: (n, t) => `${n} – TFT augment (${t})`,
  augmentDescTail: 'See the full effect and tier of this augment in TFT.',
  itemDescTail: 'See the recipe, what it does and who should hold this item in TFT.',
  augmentH1: (n) => `${n} – TFT augment`,
  compTitle: (n, { patch }) => `${n} – TFT ${patch} comp guide & items`,
  compH1: (n) => `${n} – TFT comp`,
  compStatLine: (t, a, f, w, s) => `Tier ${t} · average placement ${a} · top 4 ${f}% · win ${w}%${s ? ` (${s})` : ''}.`,
  carriesText: (xs) => ` Carries: ${list(xs)}.`,
  champsAndItems: 'Champions & items',
  howToPlay: 'How to play',
  compPlan: {
    heading: 'Game plan',
    style: (p, d, c) => `${p}, ${EN_LEVEL[d] ?? d} difficulty${c ? `, ${(EN_LEVEL[c] ?? c).toLowerCase()} contest` : ''}.`,
    early: 'Opening units',
    when: 'Commit when you have',
    carousel: 'Components to take',
    augments: 'Best augments',
    contest: (r, t, a) => `In ${r}% of its games another player runs the same comp: it then averages ${t}, against ${a} when alone.`,
  },
  avgShort: (a) => `Avg ${a}`,
  serverScope: (r) => (r === 'GLOBAL' ? 'all servers' : `${r} server`),
};

const ko: SeoCopy = {
  game: '롤토체스',
  tabLabel: { comps: '메타 덱', explorer: '통계', builder: '덱 빌더', players: '전적 검색', database: '데이터베이스', tools: '도구' },
  tabTitle: ({ patch, set }) => ({
    comps: `롤토체스 ${patch} 추천 덱 – TFT 메타 티어표`,
    explorer: `롤토체스 ${patch} 통계: 챔피언, 아이템, 증강`,
    builder: `롤토체스 덱 빌더 – TFT 시즌 ${set} 덱 짜기`,
    players: '롤토체스 전적 검색 – TFT 매치 기록 & 프로필',
    database: `롤토체스 시즌 ${set} 데이터베이스: 챔피언, 시너지, 아이템`,
    tools: '롤토체스 도구: 리롤 확률 계산기 & 증강 코치',
  }),
  tabDesc: ({ patch, set, champCount, traitCount }) => ({
    comps: `롤토체스(TFT) ${patch} 추천 덱 티어표: 평균 등수, 순방률(Top 4), 아이템 빌드와 배치.`,
    explorer: `롤토체스 ${patch} 챔피언·아이템·시너지·증강 통계: 지역과 티어별 평균 등수와 순방률.`,
    builder: '직관적인 롤토체스 덱 빌더: 챔피언을 보드에 배치하고 활성 시너지와 아이템을 확인한 뒤 링크 하나로 공유하세요.',
    players: 'Riot ID로 롤토체스 전적 검색: 티어, 최근 20게임, 자주 쓰는 덱과 개선 팁.',
    database: `롤토체스 시즌 ${set} 전체 데이터: 챔피언 ${champCount}명, 시너지 ${traitCount}개, 아이템 조합표와 증강.`,
    tools: '롤토체스 도구: 리롤 확률 계산기, 배치 분석기, 증강 코치.',
  }),
  sectionsLabel: '메뉴',
  notFound: '페이지를 찾을 수 없습니다',
  compsH1: ({ patch }) => `롤토체스 ${patch} 추천 덱`,
  compTierList: '덱 티어표',
  tier: '티어',
  champions: '챔피언',
  traits: '시너지',
  craftableItems: '조합 아이템',
  gold: (n) => `${n}골드`,
  unitTitle: (n, { patch }) => `${n} 롤토체스 ${patch}: 아이템, 시너지, 스킬`,
  unitH1: (n, { set }) => `${n} – 롤토체스 시즌 ${set} 챔피언`,
  unitIntro: (n, cost, tr, { set }) => `${n}은(는) 롤토체스 시즌 ${set}의 ${cost}코스트 챔피언입니다${tr.length ? ` (시너지: ${list(tr)})` : ''}.`,
  recommendedItems: '추천 아이템',
  recommendedItemsText: (xs) => ` 추천 아이템: ${list(xs)}.`,
  ability: '스킬',
  compsWith: (n) => `${n} 포함 덱`,
  abilityValuesPending: 'Riot이 이번 시즌 스킬 수치를 아직 공개하지 않았습니다.',
  itemTitle: (n) => `${n} – 롤토체스 아이템 조합법`,
  emblemTitle: (n) => `${n} – 롤토체스 추천 덱과 장착 챔피언`,
  itemH1: (n) => `${n} (롤토체스 아이템)`,
  recipe: '조합법',
  itemCategory: { component: '재료 아이템', emblem: '상징', radiant: '찬란한 아이템', artifact: '유물' },
  recipeText: (a, b) => ` 조합: ${a} + ${b}.`,
  buildsInto: '상위 아이템',
  traitTitle: (n, { patch }) => `${n} 롤토체스 ${patch}: 시너지 단계 & 챔피언`,
  traitH1: (n, { set }) => `${n} – 롤토체스 시즌 ${set} 시너지`,
  traitComps: (n) => `${n} 시너지 덱`,
  breakpointsText: (b) => ` 단계: ${list(b.map(String), ' / ')}.`,
  championsText: (xs) => ` 챔피언: ${list(xs)}.`,
  traitChampions: (n) => `${n} 챔피언`,
  augmentTier: { 1: '실버 증강', 2: '골드 증강', 3: '프리즘 증강' },
  augmentTitle: (n, t) => `${n} – 롤토체스 증강 (${t})`,
  augmentH1: (n) => `${n} – 롤토체스 증강`,
  augmentDescTail: '이 증강의 전체 효과와 등급, 사용법을 확인하세요.',
  itemDescTail: '조합법과 효과, 이 아이템을 들면 좋은 챔피언을 확인하세요.',
  compTitle: (n, { patch }) => `${n} – 롤토체스 ${patch} 덱 공략 & 아이템`,
  compH1: (n) => `${n} – 롤토체스 덱`,
  compStatLine: (t, a, f, w, s) => `${t}티어 · 평균 등수 ${a} · 순방률 ${f}% · 1등률 ${w}%${s ? ` (${s})` : ''}.`,
  carriesText: (xs) => ` 메인 딜러: ${list(xs)}.`,
  champsAndItems: '챔피언 & 아이템',
  howToPlay: '운영법',
  avgShort: (a) => `평균 ${a}`,
  serverScope: (r) => (r === 'GLOBAL' ? '전체 서버' : `${r} 서버`),
};

const ja: SeoCopy = {
  game: 'TFT',
  tabLabel: { comps: 'メタ構成', explorer: '統計', builder: 'チームビルダー', players: 'プレイヤー検索', database: 'データベース', tools: 'ツール' },
  tabTitle: ({ patch, set }) => ({
    comps: `TFT ${patch} 最強構成 – メタ ティアリスト`,
    explorer: `TFT ${patch} 統計: チャンピオン・アイテム・オーグメント`,
    builder: `TFT チームビルダー – セット${set} 構成シミュレーター`,
    players: 'TFT プレイヤー検索 – 戦績・プロフィール',
    database: `TFT セット${set} データベース: チャンピオン・特性・アイテム`,
    tools: 'TFT ツール: リロール確率計算・オーグメントコーチ',
  }),
  tabDesc: ({ patch, set, champCount, traitCount }) => ({
    comps: `TFT ${patch} の最強構成ティアリスト。平均順位、トップ4率、アイテムと配置を構成ごとに掲載。`,
    explorer: `TFT ${patch} のチャンピオン・アイテム・特性・オーグメント統計。地域とランク別の平均順位とトップ4率。`,
    builder: 'ビジュアルな TFT チームビルダー。チャンピオンを盤面に置き、発動中の特性とアイテムを確認してリンクで共有。',
    players: 'Riot ID で TFT プレイヤーを検索: ランク、直近20試合、よく使う構成と改善のヒント。',
    database: `TFT セット${set} の全データ: チャンピオン${champCount}体、特性${traitCount}種、アイテム合成表とオーグメント。`,
    tools: 'TFT ツール: リロール確率計算機、配置アナライザー、オーグメントコーチ。',
  }),
  sectionsLabel: 'メニュー',
  notFound: 'ページが見つかりません',
  compsH1: ({ patch }) => `TFT ${patch} 最強構成`,
  compTierList: '構成ティアリスト',
  tier: 'ティア',
  champions: 'チャンピオン',
  traits: '特性',
  craftableItems: '合成アイテム',
  gold: (n) => `${n}ゴールド`,
  unitTitle: (n, { patch }) => `${n} TFT ${patch}: アイテム・特性・スキル`,
  unitH1: (n, { set }) => `${n} – TFT セット${set} チャンピオン`,
  unitIntro: (n, cost, tr, { set }) => `${n}は TFT セット${set}の${cost}コストチャンピオンです${tr.length ? `（特性: ${list(tr)}）` : ''}。`,
  recommendedItems: 'おすすめアイテム',
  recommendedItemsText: (xs) => ` おすすめアイテム: ${list(xs)}。`,
  ability: 'スキル',
  compsWith: (n) => `${n}を使う構成`,
  abilityValuesPending: 'Riotはこのセットのスキル数値をまだ公開していません。',
  itemTitle: (n) => `${n} – TFT アイテム合成レシピ`,
  emblemTitle: (n) => `${n} – TFT おすすめ構成と持たせるチャンピオン`,
  itemH1: (n) => `${n}（TFT アイテム）`,
  recipe: '合成レシピ',
  itemCategory: { component: '素材アイテム', emblem: '紋章', radiant: 'レディアントアイテム', artifact: 'アーティファクト' },
  recipeText: (a, b) => ` レシピ: ${a} + ${b}。`,
  buildsInto: '合成先',
  traitTitle: (n, { patch }) => `${n} TFT ${patch}: 発動段階とチャンピオン`,
  traitH1: (n, { set }) => `${n} – TFT セット${set} 特性`,
  traitComps: (n) => `${n}の構成`,
  breakpointsText: (b) => ` 発動段階: ${list(b.map(String), ' / ')}。`,
  championsText: (xs) => ` チャンピオン: ${list(xs)}。`,
  traitChampions: (n) => `${n}のチャンピオン`,
  augmentTier: { 1: 'シルバーオーグメント', 2: 'ゴールドオーグメント', 3: 'プリズムオーグメント' },
  augmentTitle: (n, t) => `${n} – TFT オーグメント（${t}）`,
  augmentH1: (n) => `${n} – TFT オーグメント`,
  augmentDescTail: '効果の全文とティア、使い方を確認できます。',
  itemDescTail: '合成レシピと効果、持たせたいチャンピオンを確認できます。',
  compTitle: (n, { patch }) => `${n} – TFT ${patch} 構成ガイドとアイテム`,
  compH1: (n) => `${n} – TFT 構成`,
  compStatLine: (t, a, f, w, s) => `ティア${t} · 平均順位 ${a} · トップ4率 ${f}% · 1位率 ${w}%${s ? `（${s}）` : ''}。`,
  carriesText: (xs) => ` キャリー: ${list(xs)}。`,
  champsAndItems: 'チャンピオンとアイテム',
  howToPlay: '立ち回り',
  avgShort: (a) => `平均 ${a}`,
  serverScope: (r) => (r === 'GLOBAL' ? '全サーバー' : `${r}サーバー`),
};

const zhTw: SeoCopy = {
  game: '聯盟戰棋',
  tabLabel: { comps: '強勢陣容', explorer: '數據統計', builder: '陣容模擬', players: '玩家查詢', database: '資料庫', tools: '工具' },
  tabTitle: ({ patch, set }) => ({
    comps: `聯盟戰棋 ${patch} 最強陣容 – TFT 版本強度排行`,
    explorer: `聯盟戰棋 ${patch} 數據: 英雄、裝備、增幅裝置`,
    builder: `聯盟戰棋陣容模擬器 – 第${set}季排陣容`,
    players: '聯盟戰棋玩家查詢 – 對戰紀錄與個人資料',
    database: `聯盟戰棋第${set}季資料庫: 英雄、羈絆、裝備`,
    tools: '聯盟戰棋工具: 洗牌機率計算與增幅裝置建議',
  }),
  tabDesc: ({ patch, set, champCount, traitCount }) => ({
    comps: `聯盟戰棋 ${patch} 最強陣容排行: 平均名次、前四率、各陣容的出裝與站位。`,
    explorer: `聯盟戰棋 ${patch} 英雄、裝備、羈絆與增幅裝置數據: 依伺服器與牌位的平均名次和前四率。`,
    builder: '視覺化聯盟戰棋陣容模擬器: 把英雄放上棋盤、查看啟動的羈絆與裝備，一個連結即可分享。',
    players: '用 Riot ID 查詢聯盟戰棋玩家: 牌位、最近 20 場、常用陣容與改進建議。',
    database: `聯盟戰棋第${set}季完整資料: ${champCount} 位英雄、${traitCount} 種羈絆、裝備合成表與增幅裝置。`,
    tools: '聯盟戰棋工具: 洗牌機率計算器、站位分析與增幅裝置建議。',
  }),
  sectionsLabel: '選單',
  notFound: '找不到頁面',
  compsH1: ({ patch }) => `聯盟戰棋 ${patch} 最強陣容`,
  compTierList: '陣容強度排行',
  tier: '等級',
  champions: '英雄',
  traits: '羈絆',
  craftableItems: '合成裝備',
  gold: (n) => `${n} 金幣`,
  unitTitle: (n, { patch }) => `${n} 聯盟戰棋 ${patch}: 出裝、羈絆、技能`,
  unitH1: (n, { set }) => `${n} – 聯盟戰棋第${set}季英雄`,
  unitIntro: (n, cost, tr, { set }) => `${n} 是聯盟戰棋第${set}季的 ${cost} 費英雄${tr.length ? `，羈絆為 ${list(tr, '、')}` : ''}。`,
  recommendedItems: '推薦裝備',
  recommendedItemsText: (xs) => ` 推薦裝備: ${list(xs, '、')}。`,
  ability: '技能',
  compsWith: (n) => `含有 ${n} 的陣容`,
  abilityValuesPending: 'Riot 尚未公布本賽季的技能數值。',
  itemTitle: (n) => `${n} – 聯盟戰棋裝備合成`,
  emblemTitle: (n) => `${n} – 聯盟戰棋推薦陣容與持有英雄`,
  itemH1: (n) => `${n}（聯盟戰棋裝備）`,
  recipe: '合成公式',
  itemCategory: { component: '基礎裝備', emblem: '徽章', radiant: '聖光裝備', artifact: '神器' },
  recipeText: (a, b) => ` 合成: ${a} + ${b}。`,
  buildsInto: '可合成',
  traitTitle: (n, { patch }) => `${n} 聯盟戰棋 ${patch}: 羈絆階段與英雄`,
  traitH1: (n, { set }) => `${n} – 聯盟戰棋第${set}季羈絆`,
  traitComps: (n) => `${n} 陣容`,
  breakpointsText: (b) => ` 啟動階段: ${list(b.map(String), ' / ')}。`,
  championsText: (xs) => ` 英雄: ${list(xs, '、')}。`,
  traitChampions: (n) => `${n} 英雄`,
  augmentTier: { 1: '白銀增幅裝置', 2: '黃金增幅裝置', 3: '稜鏡增幅裝置' },
  augmentTitle: (n, t) => `${n} – 聯盟戰棋${t}: 效果與用法`,
  augmentH1: (n) => `${n} – 聯盟戰棋增幅裝置`,
  augmentDescTail: '查看這個增幅裝置的完整效果、階級與使用方式。',
  itemDescTail: '查看合成方式、效果，以及適合持有的英雄。',
  compTitle: (n, { patch }) => `${n} – 聯盟戰棋 ${patch} 陣容攻略與出裝`,
  compH1: (n) => `${n} – 聯盟戰棋陣容`,
  compStatLine: (t, a, f, w, s) => `${t} 級 · 平均名次 ${a} · 前四率 ${f}% · 吃雞率 ${w}%${s ? `（${s}）` : ''}。`,
  carriesText: (xs) => ` 主力: ${list(xs, '、')}。`,
  champsAndItems: '英雄與裝備',
  howToPlay: '玩法',
  avgShort: (a) => `平均 ${a}`,
  serverScope: (r) => (r === 'GLOBAL' ? '全伺服器' : `${r} 伺服器`),
};

const th: SeoCopy = {
  game: 'TFT',
  tabLabel: { comps: 'คอมพ์เมต้า', explorer: 'สถิติ', builder: 'จัดทีม', players: 'ค้นหาผู้เล่น', database: 'ฐานข้อมูล', tools: 'เครื่องมือ' },
  tabTitle: ({ patch, set }) => ({
    comps: `คอมพ์ TFT ที่ดีที่สุด ${patch} – เทียร์ลิสต์เมต้า`,
    explorer: `สถิติ TFT ${patch}: แชมเปี้ยน ไอเทม ออคเมนต์`,
    builder: `จัดทีม TFT – วางแผนคอมพ์เซ็ต ${set}`,
    players: 'ค้นหาผู้เล่น TFT – ประวัติการแข่งและโปรไฟล์',
    database: `ฐานข้อมูล TFT เซ็ต ${set}: แชมเปี้ยน เทรท ไอเทม`,
    tools: 'เครื่องมือ TFT: คำนวณโอกาสรีโรล และโค้ชออคเมนต์',
  }),
  tabDesc: ({ patch, set, champCount, traitCount }) => ({
    comps: `เทียร์ลิสต์คอมพ์ TFT แพตช์ ${patch}: อันดับเฉลี่ย อัตราท็อป 4 การออกไอเทม และการวางตำแหน่ง`,
    explorer: `สถิติ TFT ${patch} ของแชมเปี้ยน ไอเทม เทรท และออคเมนต์: อันดับเฉลี่ยและอัตราท็อป 4 แยกตามภูมิภาคและแรงก์`,
    builder: 'เครื่องมือจัดทีม TFT แบบเห็นภาพ: วางแชมเปี้ยนบนกระดาน ดูเทรทที่ทำงาน วางแผนไอเทม และแชร์ด้วยลิงก์เดียว',
    players: 'ค้นหาผู้เล่น TFT ด้วย Riot ID: แรงก์ 20 เกมล่าสุด คอมพ์ที่ใช้บ่อย และคำแนะนำ',
    database: `ข้อมูล TFT เซ็ต ${set} ครบถ้วน: แชมเปี้ยน ${champCount} ตัว เทรท ${traitCount} แบบ ตารางรวมไอเทม และออคเมนต์`,
    tools: 'เครื่องมือ TFT: คำนวณโอกาสรีโรล วิเคราะห์ตำแหน่ง และโค้ชออคเมนต์',
  }),
  sectionsLabel: 'เมนู',
  notFound: 'ไม่พบหน้านี้',
  compsH1: ({ patch }) => `คอมพ์ TFT ที่ดีที่สุด – แพตช์ ${patch}`,
  compTierList: 'เทียร์ลิสต์คอมพ์',
  tier: 'เทียร์',
  champions: 'แชมเปี้ยน',
  traits: 'เทรท',
  craftableItems: 'ไอเทมรวม',
  gold: (n) => `${n} ทอง`,
  unitTitle: (n, { patch }) => `${n} TFT ${patch}: ไอเทม เทรท สกิล`,
  unitH1: (n, { set }) => `${n} – แชมเปี้ยน TFT เซ็ต ${set}`,
  unitIntro: (n, cost, tr, { set }) => `${n} เป็นแชมเปี้ยน ${cost} ทองใน TFT เซ็ต ${set}${tr.length ? ` มีเทรท ${list(tr)}` : ''}`,
  recommendedItems: 'ไอเทมแนะนำ',
  recommendedItemsText: (xs) => ` ไอเทมแนะนำ: ${list(xs)}`,
  ability: 'สกิล',
  compsWith: (n) => `คอมพ์ที่มี ${n}`,
  abilityValuesPending: 'Riot ยังไม่ได้เปิดเผยตัวเลขสกิลของเซ็ตนี้',
  itemTitle: (n) => `${n} – สูตรรวมไอเทม TFT`,
  emblemTitle: (n) => `${n} – คอมพ์ TFT ที่เหมาะและตัวที่ควรถือ`,
  itemH1: (n) => `${n} (ไอเทม TFT)`,
  recipe: 'สูตรรวม',
  itemCategory: { component: 'ไอเทมพื้นฐาน', emblem: 'ตราสัญลักษณ์', radiant: 'ไอเทมเรเดียนท์', artifact: 'อาร์ติแฟกต์' },
  recipeText: (a, b) => ` สูตร: ${a} + ${b}`,
  buildsInto: 'รวมเป็น',
  traitTitle: (n, { patch }) => `${n} TFT ${patch}: ขั้นเทรทและแชมเปี้ยน`,
  traitH1: (n, { set }) => `${n} – เทรท TFT เซ็ต ${set}`,
  breakpointsText: (b) => ` ขั้น: ${list(b.map(String), ' / ')}`,
  championsText: (xs) => ` แชมเปี้ยน: ${list(xs)}`,
  traitChampions: (n) => `แชมเปี้ยน ${n}`,
  augmentTier: { 1: 'ออคเมนต์เงิน', 2: 'ออคเมนต์ทอง', 3: 'ออคเมนต์ปริซึม' },
  augmentTitle: (n, t) => `${n} – ออคเมนต์ TFT (${t})`,
  augmentH1: (n) => `${n} – ออคเมนต์ TFT`,
  compTitle: (n, { patch }) => `${n} – คู่มือคอมพ์ TFT ${patch} และไอเทม`,
  compH1: (n) => `${n} – คอมพ์ TFT`,
  compStatLine: (t, a, f, w, s) => `เทียร์ ${t} · อันดับเฉลี่ย ${a} · ท็อป 4 ${f}% · ชนะ ${w}%${s ? ` (${s})` : ''}`,
  carriesText: (xs) => ` ตัวแครี่: ${list(xs)}`,
  champsAndItems: 'แชมเปี้ยนและไอเทม',
  howToPlay: 'วิธีเล่น',
  avgShort: (a) => `เฉลี่ย ${a}`,
  serverScope: (r) => (r === 'GLOBAL' ? 'ทุกเซิร์ฟเวอร์' : `เซิร์ฟเวอร์ ${r}`),
};

const id: SeoCopy = {
  game: 'TFT',
  tabLabel: { comps: 'Comp meta', explorer: 'Statistik', builder: 'Team builder', players: 'Cari pemain', database: 'Database', tools: 'Alat' },
  tabTitle: ({ patch, set }) => ({
    comps: `Comp TFT Terbaik ${patch} – Tier List Meta`,
    explorer: `Statistik TFT ${patch}: Champion, Item, Augment`,
    builder: `TFT Team Builder – Perencana Comp Set ${set}`,
    players: 'Cari Pemain TFT – Riwayat Match & Profil',
    database: `Database TFT Set ${set}: Champion, Trait, Item`,
    tools: 'Alat TFT: Peluang Reroll & Pelatih Augment',
  }),
  tabDesc: ({ patch, set, champCount, traitCount }) => ({
    comps: `Tier list comp TFT patch ${patch}: rata-rata peringkat, rasio top 4, build item dan posisi untuk setiap comp.`,
    explorer: `Statistik TFT ${patch} untuk champion, item, trait dan augment: rata-rata peringkat dan rasio top 4 per region dan rank.`,
    builder: 'Team builder TFT visual: taruh champion di papan, lihat trait aktif, rencanakan item dan bagikan comp dengan satu link.',
    players: 'Cari pemain TFT dengan Riot ID: rank, 20 match terakhir, comp favorit dan tips perbaikan.',
    database: `Database lengkap TFT Set ${set}: ${champCount} champion, ${traitCount} trait, resep item dan augment.`,
    tools: 'Alat TFT: kalkulator peluang reroll, analisis posisi dan pelatih augment.',
  }),
  sectionsLabel: 'Menu',
  notFound: 'Halaman tidak ditemukan',
  compsH1: ({ patch }) => `Comp TFT terbaik – patch ${patch}`,
  compTierList: 'Tier list comp',
  tier: 'Tier',
  champions: 'Champion',
  traits: 'Trait',
  craftableItems: 'Item gabungan',
  gold: (n) => `${n} gold`,
  unitTitle: (n, { patch }) => `${n} TFT ${patch}: Item, Trait, Skill`,
  unitH1: (n, { set }) => `${n} – champion TFT Set ${set}`,
  unitIntro: (n, cost, tr, { set }) => `${n} adalah champion ${cost} gold di TFT Set ${set}${tr.length ? ` dengan trait ${list(tr)}` : ''}.`,
  recommendedItems: 'Item rekomendasi',
  recommendedItemsText: (xs) => ` Item rekomendasi: ${list(xs)}.`,
  ability: 'Skill',
  compsWith: (n) => `Comp dengan ${n}`,
  abilityValuesPending: 'Riot belum merilis angka skill untuk set ini.',
  itemTitle: (n) => `${n} – resep item TFT`,
  emblemTitle: (n) => `${n} – comp TFT yang cocok dan pemegangnya`,
  itemH1: (n) => `${n} (item TFT)`,
  recipe: 'Resep',
  itemCategory: { component: 'Komponen', emblem: 'Emblem', radiant: 'Item Radiant', artifact: 'Artefak' },
  recipeText: (a, b) => ` Resep: ${a} + ${b}.`,
  buildsInto: 'Menjadi',
  traitTitle: (n, { patch }) => `${n} TFT ${patch}: Tahap Trait & Champion`,
  traitH1: (n, { set }) => `${n} – trait TFT Set ${set}`,
  breakpointsText: (b) => ` Tahap: ${list(b.map(String), ' / ')}.`,
  championsText: (xs) => ` Champion: ${list(xs)}.`,
  traitChampions: (n) => `Champion ${n}`,
  augmentTier: { 1: 'Augment Silver', 2: 'Augment Gold', 3: 'Augment Prismatic' },
  augmentTitle: (n, t) => `${n} – augment TFT (${t})`,
  augmentH1: (n) => `${n} – augment TFT`,
  compTitle: (n, { patch }) => `${n} – panduan comp TFT ${patch} & item`,
  compH1: (n) => `${n} – comp TFT`,
  compStatLine: (t, a, f, w, s) => `Tier ${t} · rata-rata peringkat ${a} · top 4 ${f}% · menang ${w}%${s ? ` (${s})` : ''}.`,
  carriesText: (xs) => ` Carry: ${list(xs)}.`,
  champsAndItems: 'Champion & item',
  howToPlay: 'Cara main',
  avgShort: (a) => `Rata-rata ${a}`,
  serverScope: (r) => (r === 'GLOBAL' ? 'semua server' : `server ${r}`),
};

const ptBr: SeoCopy = {
  game: 'TFT',
  tabLabel: { comps: 'Comps meta', explorer: 'Estatísticas', builder: 'Montador de time', players: 'Buscar jogador', database: 'Banco de dados', tools: 'Ferramentas' },
  tabTitle: ({ patch, set }) => ({
    comps: `Melhores Comps TFT ${patch} – Tier List do Meta`,
    explorer: `Estatísticas TFT ${patch}: Campeões, Itens, Aprimoramentos`,
    builder: `Montador de Time TFT – Planejador do Set ${set}`,
    players: 'Buscar Jogador TFT – Histórico de Partidas e Perfil',
    database: `Banco de Dados TFT Set ${set}: Campeões, Características, Itens`,
    tools: 'Ferramentas TFT: Chances de Rolagem e Coach de Aprimoramentos',
  }),
  tabDesc: ({ patch, set, champCount, traitCount }) => ({
    comps: `Tier list das melhores comps de TFT no patch ${patch}: colocação média, taxa de top 4, itens e posicionamento de cada comp.`,
    explorer: `Estatísticas de TFT ${patch} para campeões, itens, características e aprimoramentos: colocação média e taxa de top 4 por região e elo.`,
    builder: 'Montador de time de TFT visual: coloque campeões no tabuleiro, veja características ativas, planeje itens e compartilhe com um link.',
    players: 'Busque qualquer jogador de TFT pelo Riot ID: elo, últimas 20 partidas, comps favoritas e dicas de melhoria.',
    database: `Banco de dados completo do TFT Set ${set}: ${champCount} campeões, ${traitCount} características, receitas de itens e aprimoramentos.`,
    tools: 'Ferramentas de TFT: calculadora de chances de rolagem, analisador de posição e coach de aprimoramentos.',
  }),
  sectionsLabel: 'Seções',
  notFound: 'Página não encontrada',
  compsH1: ({ patch }) => `Melhores comps TFT – patch ${patch}`,
  compTierList: 'Tier list de comps',
  tier: 'Tier',
  champions: 'Campeões',
  traits: 'Características',
  craftableItems: 'Itens combinados',
  gold: (n) => `${n} de ouro`,
  unitTitle: (n, { patch }) => `${n} TFT ${patch}: Itens, Características, Habilidade`,
  unitH1: (n, { set }) => `${n} – campeão do TFT Set ${set}`,
  unitIntro: (n, cost, tr, { set }) => `${n} é um campeão de custo ${cost} no TFT Set ${set}${tr.length ? ` com as características ${list(tr)}` : ''}.`,
  recommendedItems: 'Itens recomendados',
  recommendedItemsText: (xs) => ` Itens recomendados: ${list(xs)}.`,
  ability: 'Habilidade',
  compsWith: (n) => `Comps com ${n}`,
  abilityValuesPending: 'A Riot ainda não publicou os números das habilidades deste set.',
  itemTitle: (n) => `${n} – receita de item TFT`,
  emblemTitle: (n) => `${n} – comps de TFT e quem segura`,
  itemH1: (n) => `${n} (item de TFT)`,
  recipe: 'Receita',
  itemCategory: { component: 'Componentes', emblem: 'Emblemas', radiant: 'Itens Radiantes', artifact: 'Artefatos' },
  recipeText: (a, b) => ` Receita: ${a} + ${b}.`,
  buildsInto: 'Vira',
  traitTitle: (n, { patch }) => `${n} TFT ${patch}: Níveis e Campeões da Característica`,
  traitH1: (n, { set }) => `${n} – característica do TFT Set ${set}`,
  traitComps: (n) => `Comps de ${n}`,
  breakpointsText: (b) => ` Níveis: ${list(b.map(String), ' / ')}.`,
  championsText: (xs) => ` Campeões: ${list(xs)}.`,
  traitChampions: (n) => `Campeões ${n}`,
  augmentTier: { 1: 'Aprimoramento de Prata', 2: 'Aprimoramento de Ouro', 3: 'Aprimoramento Prismático' },
  augmentTitle: (n, t) => `${n} TFT – ${t}: Efeito e Como Usar`,
  augmentH1: (n) => `${n} – aprimoramento de TFT`,
  augmentDescTail: 'Veja o efeito completo, o nível e como usar este aprimoramento.',
  itemDescTail: 'Veja a receita, o que o item faz e quem deve segurá-lo.',
  compTitle: (n, { patch }) => `${n} – guia de comp TFT ${patch} e itens`,
  compH1: (n) => `${n} – comp de TFT`,
  compStatLine: (t, a, f, w, s) => `Tier ${t} · colocação média ${a} · top 4 ${f}% · vitória ${w}%${s ? ` (${s})` : ''}.`,
  carriesText: (xs) => ` Carregadores: ${list(xs)}.`,
  champsAndItems: 'Campeões e itens',
  howToPlay: 'Como jogar',
  avgShort: (a) => `Média ${a}`,
  serverScope: (r) => (r === 'GLOBAL' ? 'todos os servidores' : `servidor ${r}`),
};

const es: SeoCopy = {
  game: 'TFT',
  tabLabel: { comps: 'Comps meta', explorer: 'Estadísticas', builder: 'Creador de equipos', players: 'Buscar jugador', database: 'Base de datos', tools: 'Herramientas' },
  tabTitle: ({ patch, set }) => ({
    comps: `Mejores Comps de TFT ${patch} – Tier List del Meta`,
    explorer: `Estadísticas de TFT ${patch}: Campeones, Objetos, Aumentos`,
    builder: `Creador de Equipos TFT – Planificador del Set ${set}`,
    players: 'Buscar Jugador de TFT – Historial de Partidas y Perfil',
    database: `Base de Datos de TFT Set ${set}: Campeones, Rasgos, Objetos`,
    tools: 'Herramientas de TFT: Probabilidades de Reroll y Coach de Aumentos',
  }),
  tabDesc: ({ patch, set, champCount, traitCount }) => ({
    comps: `Tier list de las mejores comps de TFT en el parche ${patch}: posición media, tasa de top 4, objetos y posicionamiento de cada comp.`,
    explorer: `Estadísticas de TFT ${patch} de campeones, objetos, rasgos y aumentos: posición media y tasa de top 4 por región y rango.`,
    builder: 'Creador de equipos de TFT visual: coloca campeones en el tablero, mira los rasgos activos, planea objetos y compártelo con un enlace.',
    players: 'Busca a cualquier jugador de TFT por Riot ID: rango, últimas 20 partidas, comps favoritas y consejos de mejora.',
    database: `Base de datos completa de TFT Set ${set}: ${champCount} campeones, ${traitCount} rasgos, recetas de objetos y aumentos.`,
    tools: 'Herramientas de TFT: calculadora de probabilidades de reroll, analizador de posición y coach de aumentos.',
  }),
  sectionsLabel: 'Secciones',
  notFound: 'Página no encontrada',
  compsH1: ({ patch }) => `Mejores comps de TFT – parche ${patch}`,
  compTierList: 'Tier list de comps',
  tier: 'Tier',
  champions: 'Campeones',
  traits: 'Rasgos',
  craftableItems: 'Objetos combinados',
  gold: (n) => `${n} de oro`,
  unitTitle: (n, { patch }) => `${n} TFT ${patch}: Objetos, Rasgos, Habilidad`,
  unitH1: (n, { set }) => `${n} – campeón de TFT Set ${set}`,
  unitIntro: (n, cost, tr, { set }) => `${n} es un campeón de costo ${cost} en TFT Set ${set}${tr.length ? ` con los rasgos ${list(tr)}` : ''}.`,
  recommendedItems: 'Objetos recomendados',
  recommendedItemsText: (xs) => ` Objetos recomendados: ${list(xs)}.`,
  ability: 'Habilidad',
  compsWith: (n) => `Comps con ${n}`,
  abilityValuesPending: 'Riot aún no ha publicado los números de las habilidades de este set.',
  itemTitle: (n) => `${n} – receta de objeto de TFT`,
  emblemTitle: (n) => `${n} – comps de TFT y quién lo lleva`,
  itemH1: (n) => `${n} (objeto de TFT)`,
  recipe: 'Receta',
  itemCategory: { component: 'Componentes', emblem: 'Emblemas', radiant: 'Objetos radiantes', artifact: 'Artefactos' },
  recipeText: (a, b) => ` Receta: ${a} + ${b}.`,
  buildsInto: 'Se convierte en',
  traitTitle: (n, { patch }) => `${n} TFT ${patch}: Niveles del Rasgo y Campeones`,
  traitH1: (n, { set }) => `${n} – rasgo de TFT Set ${set}`,
  traitComps: (n) => `Comps de ${n}`,
  breakpointsText: (b) => ` Niveles: ${list(b.map(String), ' / ')}.`,
  championsText: (xs) => ` Campeones: ${list(xs)}.`,
  traitChampions: (n) => `Campeones ${n}`,
  augmentTier: { 1: 'Aumento de Plata', 2: 'Aumento de Oro', 3: 'Aumento Prismático' },
  augmentTitle: (n, t) => `${n} – aumento de TFT (${t})`,
  augmentH1: (n) => `${n} – aumento de TFT`,
  augmentDescTail: 'Mira el efecto completo, el nivel y cómo usar este aumento.',
  itemDescTail: 'Mira la receta, qué hace el objeto y quién debería llevarlo.',
  compTitle: (n, { patch }) => `${n} – guía de comp de TFT ${patch} y objetos`,
  compH1: (n) => `${n} – comp de TFT`,
  compStatLine: (t, a, f, w, s) => `Tier ${t} · posición media ${a} · top 4 ${f}% · victoria ${w}%${s ? ` (${s})` : ''}.`,
  carriesText: (xs) => ` Carries: ${list(xs)}.`,
  champsAndItems: 'Campeones y objetos',
  howToPlay: 'Cómo jugar',
  avgShort: (a) => `Media ${a}`,
  serverScope: (r) => (r === 'GLOBAL' ? 'todos los servidores' : `servidor ${r}`),
};

export const SEO_COPY: Record<SiteLang, SeoCopy> = {
  vi,
  en,
  ko,
  ja,
  'zh-tw': zhTw,
  th,
  id,
  'pt-br': ptBr,
  es,
};

/** Copy for /players/{region}/{name-tag} profile pages. */
export interface PlayerCopy {
  title: (riotId: string, region: string) => string;
  h1: (riotId: string) => string;
  /** Rates only: match counts are never shown publicly */
  intro: (riotId: string, region: string, avg: string, top4: string, win: string) => string;
  /** Description for a player we hold no games for yet (page stays noindex). */
  noData: (riotId: string, region: string) => string;
  rank: (tier: string, lp: number) => string;
  recentPlacements: string;
  mostPlayedComps: string;
  mostPlayedChampions: string;
}

export const PLAYER_COPY: Record<SiteLang, PlayerCopy> = {
  vi: {
    title: (r, reg) => `${r} (${reg}) – Lịch sử đấu ĐTCL & hạng TB`,
    h1: (r) => `${r} – hồ sơ kỳ thủ ĐTCL`,
    intro: (r, reg, a, f, w) => `${r} (${reg}) trong các trận xếp hạng gần đây: hạng trung bình ${a}, Top 4 ${f}%, Top 1 ${w}%.`,
    noData: (r, reg) => `Tra cứu hồ sơ ĐTCL của ${r} (${reg}): rank, lịch sử đấu gần nhất và đội hình hay chơi.`,
    rank: (t, lp) => `Rank: ${t} ${lp} LP.`,
    recentPlacements: 'Thứ hạng gần đây',
    mostPlayedComps: 'Đội hình hay chơi',
    mostPlayedChampions: 'Tướng hay dùng',
  },
  en: {
    title: (r, reg) => `${r} (${reg}) – TFT Match History & Stats`,
    h1: (r) => `${r} – TFT player profile`,
    intro: (r, reg, a, f, w) => `${r} (${reg}) in recent ranked games: average placement ${a}, top 4 ${f}%, win ${w}%.`,
    noData: (r, reg) => `TFT profile of ${r} (${reg}): rank, recent match history and favourite comps.`,
    rank: (t, lp) => `Rank: ${t} ${lp} LP.`,
    recentPlacements: 'Recent placements',
    mostPlayedComps: 'Most played comps',
    mostPlayedChampions: 'Most played champions',
  },
  ko: {
    title: (r, reg) => `${r} – 롤토체스 전적 ${reg}: 매치 기록, 평균 등수, 덱`,
    h1: (r) => `${r} – 롤토체스 전적`,
    intro: (r, reg, a, f, w) => `${r} (${reg})의 최근 랭크 게임: 평균 등수 ${a}, 순방률 ${f}%, 1등률 ${w}%.`,
    noData: (r, reg) => `${r} (${reg})의 롤토체스 전적: 티어, 최근 매치 기록, 자주 쓰는 덱.`,
    rank: (t, lp) => `티어: ${t} ${lp} LP.`,
    recentPlacements: '최근 등수',
    mostPlayedComps: '자주 쓰는 덱',
    mostPlayedChampions: '자주 쓰는 챔피언',
  },
  ja: {
    title: (r, reg) => `${r} – TFT 戦績 ${reg}: 試合履歴・平均順位・構成`,
    h1: (r) => `${r} – TFT プレイヤー戦績`,
    intro: (r, reg, a, f, w) => `${r}（${reg}）の最近のランク戦: 平均順位 ${a}、トップ4率 ${f}%、1位率 ${w}%。`,
    noData: (r, reg) => `${r}（${reg}）の TFT 戦績: ランク、最近の試合履歴、よく使う構成。`,
    rank: (t, lp) => `ランク: ${t} ${lp} LP。`,
    recentPlacements: '最近の順位',
    mostPlayedComps: 'よく使う構成',
    mostPlayedChampions: 'よく使うチャンピオン',
  },
  'zh-tw': {
    title: (r, reg) => `${r} – 聯盟戰棋戰績 ${reg}: 對戰紀錄、平均名次、陣容`,
    h1: (r) => `${r} – 聯盟戰棋玩家戰績`,
    intro: (r, reg, a, f, w) => `${r}（${reg}）近期積分對戰: 平均名次 ${a}、前四率 ${f}%、吃雞率 ${w}%。`,
    noData: (r, reg) => `${r}（${reg}）的聯盟戰棋戰績: 牌位、最近對戰紀錄與常用陣容。`,
    rank: (t, lp) => `牌位: ${t} ${lp} LP。`,
    recentPlacements: '最近名次',
    mostPlayedComps: '常用陣容',
    mostPlayedChampions: '常用英雄',
  },
  th: {
    title: (r, reg) => `${r} – โปรไฟล์ TFT ${reg}: ประวัติการแข่ง อันดับเฉลี่ย คอมพ์`,
    h1: (r) => `${r} – โปรไฟล์ผู้เล่น TFT`,
    intro: (r, reg, a, f, w) => `${r} (${reg}) ในเกมแรงก์ล่าสุด: อันดับเฉลี่ย ${a} ท็อป 4 ${f}% ชนะ ${w}%`,
    noData: (r, reg) => `โปรไฟล์ TFT ของ ${r} (${reg}): แรงก์ ประวัติการแข่งล่าสุด และคอมพ์ที่ใช้บ่อย`,
    rank: (t, lp) => `แรงก์: ${t} ${lp} LP`,
    recentPlacements: 'อันดับล่าสุด',
    mostPlayedComps: 'คอมพ์ที่ใช้บ่อย',
    mostPlayedChampions: 'แชมเปี้ยนที่ใช้บ่อย',
  },
  id: {
    title: (r, reg) => `${r} – Profil TFT ${reg}: Riwayat Match, Rata-rata, Comp`,
    h1: (r) => `${r} – profil pemain TFT`,
    intro: (r, reg, a, f, w) => `${r} (${reg}) di game ranked terbaru: rata-rata peringkat ${a}, top 4 ${f}%, menang ${w}%.`,
    noData: (r, reg) => `Profil TFT ${r} (${reg}): rank, riwayat match terbaru dan comp favorit.`,
    rank: (t, lp) => `Rank: ${t} ${lp} LP.`,
    recentPlacements: 'Peringkat terbaru',
    mostPlayedComps: 'Comp paling sering',
    mostPlayedChampions: 'Champion paling sering',
  },
  'pt-br': {
    title: (r, reg) => `${r} – Perfil TFT ${reg}: Histórico, Colocação Média, Comps`,
    h1: (r) => `${r} – perfil de jogador de TFT`,
    intro: (r, reg, a, f, w) => `${r} (${reg}) nas partidas ranqueadas recentes: colocação média ${a}, top 4 ${f}%, vitória ${w}%.`,
    noData: (r, reg) => `Perfil de TFT de ${r} (${reg}): elo, histórico recente e comps favoritas.`,
    rank: (t, lp) => `Elo: ${t} ${lp} PDL.`,
    recentPlacements: 'Colocações recentes',
    mostPlayedComps: 'Comps mais jogadas',
    mostPlayedChampions: 'Campeões mais usados',
  },
  es: {
    title: (r, reg) => `${r} – Perfil de TFT ${reg}: Historial, Posición Media, Comps`,
    h1: (r) => `${r} – perfil de jugador de TFT`,
    intro: (r, reg, a, f, w) => `${r} (${reg}) en partidas clasificatorias recientes: posición media ${a}, top 4 ${f}%, victoria ${w}%.`,
    noData: (r, reg) => `Perfil de TFT de ${r} (${reg}): rango, historial reciente y comps favoritas.`,
    rank: (t, lp) => `Rango: ${t} ${lp} PL.`,
    recentPlacements: 'Posiciones recientes',
    mostPlayedComps: 'Comps más jugadas',
    mostPlayedChampions: 'Campeones más usados',
  },
};

/** Copy for the entity list pages /champions, /items, /traits, /augments. */
export interface HubCopy {
  title: string;
  description: string;
  h1: string;
}
type HubKey = 'champions' | 'items' | 'traits' | 'augments' | 'artifacts' | 'radiant-items' | 'cheat-sheet' | 'universe';

export const HUB_COPY: Record<SiteLang, (c: SeoCopyContext) => Record<HubKey, HubCopy>> = {
  vi: ({ set, patch, champCount, traitCount }) => ({
    champions: { title: `Tướng ĐTCL Mùa ${set} (${patch}): ${champCount} Tướng, Tộc Hệ & Đồ Chuẩn`, h1: `Danh sách tướng ĐTCL Mùa ${set}`, description: `Toàn bộ ${champCount} tướng Đấu Trường Chân Lý Mùa ${set} theo giá vàng: tộc hệ, kỹ năng, trang bị chuẩn và đội hình mạnh nhất cho từng tướng.` },
    items: { title: `Cách Ghép Đồ ĐTCL Mùa ${set} (${patch}): Bảng Ghép Đồ TFT Đầy Đủ`, h1: `Cách ghép đồ ĐTCL Mùa ${set}`, description: `Bảng ghép đồ ĐTCL (DTCL) Mùa ${set}, bản ${patch}: mảnh nào ghép ra trang bị nào, cách ghép ấn, công dụng từng món và tướng nên cầm.` },
    traits: { title: `Tộc Hệ ĐTCL Mùa ${set} (${patch}): Mốc Kích Hoạt & Tướng`, h1: `Tộc hệ ĐTCL Mùa ${set}`, description: `Tất cả ${traitCount} tộc hệ ĐTCL Mùa ${set}: mốc kích hoạt, hiệu ứng và danh sách tướng của từng tộc/hệ, bản ${patch}.` },
    augments: { title: `Lõi ĐTCL Mùa ${set} (${patch}): Lõi Nâng Cấp Bạc, Vàng, Kim Cương`, h1: `Lõi Nâng Cấp ĐTCL Mùa ${set}`, description: `Danh sách Lõi Nâng Cấp ĐTCL Mùa ${set} theo bậc Bạc, Vàng, Kim Cương kèm hiệu ứng, cập nhật bản ${patch}.` },
    artifacts: { title: `Xếp Hạng Tạo Tác ĐTCL Mùa ${set} (${patch}): Món Nào Mạnh, Ai Cầm Hợp`, h1: `Xếp hạng Tạo tác ĐTCL Mùa ${set}`, description: `Xếp hạng tạo tác ĐTCL Mùa ${set} theo trận xếp hạng thật, bản ${patch}: món nào nên lấy, tướng nào cầm hợp nhất, hạng trung bình và số trận của từng món.` },
    'radiant-items': { title: `Xếp Hạng Đồ Ánh Sáng ĐTCL Mùa ${set} (${patch}): Nên Chọn Món Nào`, h1: `Xếp hạng Đồ Ánh Sáng ĐTCL Mùa ${set}`, description: `Xếp hạng trang bị Ánh Sáng ĐTCL Mùa ${set} theo trận xếp hạng thật, bản ${patch}: món nào nên chọn, tướng nào cầm hợp nhất, hạng trung bình của từng món.` },
    'cheat-sheet': { title: `Sổ Tay ĐTCL Mùa ${CHEAT_SHEET_SET} (Cheat Sheet ${CHEAT_SHEET_PATCH}): Tỉ Lệ Ra Tướng, XP, Vàng`, h1: `Sổ tay ĐTCL Mùa ${CHEAT_SHEET_SET}`, description: `Sổ tay (cheat sheet) ĐTCL Mùa ${CHEAT_SHEET_SET} bản ${CHEAT_SHEET_PATCH}: tỉ lệ ra tướng theo cấp, XP lên cấp, lợi tức, chuỗi thắng thua, máu mất, lịch vòng đấu, tỉ lệ bậc Lõi, Kỳ ngộ. Có ảnh tải về.` },
    universe: { title: `Vũ Trụ ĐTCL: Linh Thú, Tí Nị, Sân Đấu & Chưởng Lực`, h1: `Vũ trụ ĐTCL`, description: `Toàn bộ Linh Thú, Tí Nị, Sân Đấu, Chưởng Lực và Cổng Dịch Chuyển ĐTCL theo bậc từ Tiêu Chuẩn tới Trác Việt, mới nhất đứng đầu, kèm các chế độ chơi.` },
  }),
  en: ({ set, patch, champCount, traitCount }) => ({
    champions: { title: `TFT Set ${set} Champions (${patch}): All ${champCount} Units, Traits & Builds`, h1: `TFT Set ${set} champions`, description: `All ${champCount} Teamfight Tactics Set ${set} champions by cost: traits, abilities, best items and top comps for each unit.` },
    items: { title: `TFT Set ${set} Item Cheat Sheet (${patch}): All Item Recipes`, h1: `TFT Set ${set} item recipes`, description: `Every TFT Set ${set} item recipe: which components combine into which item, what each item does and who should hold it, patch ${patch}.` },
    traits: { title: `TFT Set ${set} Traits (${patch}): Breakpoints & Champions`, h1: `TFT Set ${set} traits`, description: `All ${traitCount} TFT Set ${set} traits: breakpoints, effects and the champions of each trait, patch ${patch}.` },
    augments: { title: `TFT Set ${set} Augments (${patch}): Silver, Gold & Prismatic List`, h1: `TFT Set ${set} augments`, description: `Every TFT Set ${set} augment by tier (Silver, Gold, Prismatic) with its effect, updated for patch ${patch}.` },
    artifacts: { title: `TFT Set ${set} Artifact Tier List (${patch}): Best Artifacts & Holders`, h1: `TFT Set ${set} artifact tier list`, description: `TFT Set ${set} artifacts ranked from real ranked games, patch ${patch}: which one to take, which champion should hold it, average place and games for each.` },
    'radiant-items': { title: `TFT Set ${set} Radiant Item Tier List (${patch}): Best Radiants & Holders`, h1: `TFT Set ${set} radiant item tier list`, description: `TFT Set ${set} radiant items ranked from real ranked games, patch ${patch}: which one to take, which champion should hold it, and the average place of each.` },
    'cheat-sheet': { title: `TFT Set ${CHEAT_SHEET_SET} Cheat Sheet (${CHEAT_SHEET_PATCH}): Shop Odds, XP, Gold & Augments`, h1: `TFT Set ${CHEAT_SHEET_SET} cheat sheet`, description: `TFT Set ${CHEAT_SHEET_SET} on one page, patch ${CHEAT_SHEET_PATCH}: shop odds by level, XP to level, interest, streak gold, stage damage, augment tiers and encounter odds. Free image to save.` },
    universe: { title: `TFT Universe: Little Legends, Chibis, Arenas & Booms`, h1: `TFT universe`, description: `Every TFT Little Legend, Chibi, arena, boom and portal by rarity (Standard to Exalted), newest first, and the game modes.` },
  }),
  ko: ({ set, patch, champCount, traitCount }) => ({
    champions: { title: `롤토체스 시즌 ${set} 챔피언 (${patch}): 챔피언 ${champCount}명, 시너지 & 추천 아이템`, h1: `롤토체스 시즌 ${set} 챔피언`, description: `롤토체스 시즌 ${set} 챔피언 ${champCount}명을 코스트별로: 시너지, 스킬, 추천 아이템과 추천 덱.` },
    items: { title: `롤토체스 시즌 ${set} 아이템 조합표 (${patch})`, h1: `롤토체스 시즌 ${set} 아이템 조합표`, description: `롤토체스 시즌 ${set} 아이템 조합법 전체: 재료 조합, 아이템 효과와 추천 챔피언, ${patch} 패치 기준.` },
    traits: { title: `롤토체스 시즌 ${set} 시너지 (${patch}): 단계 & 챔피언`, h1: `롤토체스 시즌 ${set} 시너지`, description: `롤토체스 시즌 ${set} 시너지 ${traitCount}개: 단계별 효과와 시너지별 챔피언, ${patch} 패치.` },
    augments: { title: `롤토체스 시즌 ${set} 증강 (${patch}): 실버·골드·프리즘 목록`, h1: `롤토체스 시즌 ${set} 증강`, description: `롤토체스 시즌 ${set} 증강 전체를 실버, 골드, 프리즘 등급별로 효과와 함께 정리, ${patch} 패치.` },
    artifacts: { title: `롤토체스 시즌 ${set} 유물 티어표 (${patch}): 추천 유물과 챔피언`, h1: `롤토체스 시즌 ${set} 유물 티어표`, description: `롤토체스 시즌 ${set} 유물을 실제 랭크 게임으로 정리한 ${patch} 티어표: 어떤 유물을 고를지, 어떤 챔피언에게 줄지, 유물별 평균 등수와 게임 수.` },
    'radiant-items': { title: `롤토체스 시즌 ${set} 찬란한 아이템 티어표 (${patch}): 추천 순위`, h1: `롤토체스 시즌 ${set} 찬란한 아이템 티어표`, description: `롤토체스 시즌 ${set} 찬란한 아이템을 실제 랭크 게임으로 정리한 ${patch} 티어표: 어떤 아이템을 고를지, 어떤 챔피언에게 줄지, 아이템별 평균 등수.` },
    'cheat-sheet': { title: `롤토체스 시즌 ${CHEAT_SHEET_SET} 치트 시트 (${CHEAT_SHEET_PATCH}): 상점 확률·경험치·골드`, h1: `롤토체스 시즌 ${CHEAT_SHEET_SET} 치트 시트`, description: `롤토체스 시즌 ${CHEAT_SHEET_SET} 요약표: 레벨별 상점 확률, 필요 경험치, 이자, 연승·연패 골드, 스테이지 피해, ${CHEAT_SHEET_PATCH} 패치.` },
    universe: { title: `롤토체스 유니버스: 꼬마 전설이, 경기장, 폭발 효과`, h1: `롤토체스 유니버스`, description: `모든 꼬마 전설이·꼬마 챔피언·경기장·폭발 효과·차원문을 등급별·최신순으로, 그리고 게임 모드까지.` },
  }),
  ja: ({ set, patch, champCount, traitCount }) => ({
    champions: { title: `TFT セット${set} チャンピオン一覧 (${patch}): 全${champCount}体・特性・おすすめアイテム`, h1: `TFT セット${set} チャンピオン一覧`, description: `TFT セット${set}の全${champCount}チャンピオンをコスト別に掲載: 特性、スキル、おすすめアイテムと構成。` },
    items: { title: `TFT セット${set} アイテム合成表 (${patch})`, h1: `TFT セット${set} アイテム合成表`, description: `TFT セット${set}の全アイテム合成レシピ: 素材の組み合わせ、効果、持たせるべきチャンピオン。パッチ${patch}。` },
    traits: { title: `TFT セット${set} 特性一覧 (${patch}): 発動段階とチャンピオン`, h1: `TFT セット${set} 特性一覧`, description: `TFT セット${set}の全${traitCount}特性: 発動段階、効果、各特性のチャンピオン。パッチ${patch}。` },
    augments: { title: `TFT セット${set} オーグメント一覧 (${patch})`, h1: `TFT セット${set} オーグメント一覧`, description: `TFT セット${set}の全オーグメントをシルバー・ゴールド・プリズム別に効果付きで掲載。パッチ${patch}。` },
    artifacts: { title: `TFT セット${set} アーティファクト ティア表 (${patch}): おすすめと持ち主`, h1: `TFT セット${set} アーティファクト ティア表`, description: `TFT セット${set}のアーティファクトを実際のランク戦から順位付け（パッチ${patch}）: どれを取るか、誰に持たせるか、平均順位と試合数。` },
    'radiant-items': { title: `TFT セット${set} レディアントアイテム ティア表 (${patch}): おすすめ順`, h1: `TFT セット${set} レディアントアイテム ティア表`, description: `TFT セット${set}のレディアントアイテムを実際のランク戦から順位付け（パッチ${patch}）: どれを選ぶか、誰に持たせるか、平均順位。` },
    'cheat-sheet': { title: `TFT セット${CHEAT_SHEET_SET} 早見表 (${CHEAT_SHEET_PATCH}): ショップ確率・XP・ゴールド`, h1: `TFT セット${CHEAT_SHEET_SET} 早見表`, description: `TFT セット${CHEAT_SHEET_SET}の早見表: レベル別ショップ確率、必要XP、利子、連勝・連敗ゴールド、ステージダメージ。パッチ${CHEAT_SHEET_PATCH}。` },
    universe: { title: `TFT ユニバース: リトルレジェンド、アリーナ、ブーム`, h1: `TFT ユニバース`, description: `すべてのリトルレジェンド、ちび、アリーナ、ブーム、ポータルをレアリティ別・新しい順に、ゲームモードも掲載。` },
  }),
  'zh-tw': ({ set, patch, champCount, traitCount }) => ({
    champions: { title: `聯盟戰棋第${set}季英雄 (${patch}): 全 ${champCount} 位英雄、羈絆與推薦裝備`, h1: `聯盟戰棋第${set}季英雄`, description: `聯盟戰棋第${set}季全部 ${champCount} 位英雄依費用排列: 羈絆、技能、推薦裝備與陣容。` },
    items: { title: `聯盟戰棋第${set}季裝備合成表 (${patch})`, h1: `聯盟戰棋第${set}季裝備合成表`, description: `聯盟戰棋第${set}季全部裝備合成公式: 基礎裝備組合、效果與適合的英雄，${patch} 版本。` },
    traits: { title: `聯盟戰棋第${set}季羈絆 (${patch}): 階段與英雄`, h1: `聯盟戰棋第${set}季羈絆`, description: `聯盟戰棋第${set}季全部 ${traitCount} 種羈絆: 啟動階段、效果與各羈絆英雄，${patch} 版本。` },
    augments: { title: `聯盟戰棋第${set}季增幅裝置 (${patch}): 白銀、黃金、稜鏡`, h1: `聯盟戰棋第${set}季增幅裝置`, description: `聯盟戰棋第${set}季全部增幅裝置，依白銀、黃金、稜鏡分級並附效果，${patch} 版本。` },
    artifacts: { title: `聯盟戰棋第${set}季神器排行 (${patch}): 該拿哪件、給誰帶`, h1: `聯盟戰棋第${set}季神器排行`, description: `依真實積分對局整理的聯盟戰棋第${set}季神器排行，版本${patch}: 該拿哪件、哪位英雄最適合、每件的平均名次與場數。` },
    'radiant-items': { title: `聯盟戰棋第${set}季聖光裝備排行 (${patch}): 該選哪件`, h1: `聯盟戰棋第${set}季聖光裝備排行`, description: `依真實積分對局整理的聯盟戰棋第${set}季聖光裝備排行，版本${patch}: 該選哪件、哪位英雄最適合、每件的平均名次。` },
    'cheat-sheet': { title: `聯盟戰棋第${CHEAT_SHEET_SET}季速查表 (${CHEAT_SHEET_PATCH}): 商店機率、經驗、金幣`, h1: `聯盟戰棋第${CHEAT_SHEET_SET}季速查表`, description: `聯盟戰棋第${CHEAT_SHEET_SET}季一頁速查: 各等級商店機率、升級經驗、利息、連勝連敗金幣與階段傷害，${CHEAT_SHEET_PATCH} 版本。` },
    universe: { title: `聯盟戰棋宇宙: 小小英雄、競技場與擊殺特效`, h1: `聯盟戰棋宇宙`, description: `依稀有度、由新到舊整理所有小小英雄、Q 版英雄、競技場、擊殺特效與傳送門，並附遊戲模式。` },
  }),
  th: ({ set, patch, champCount, traitCount }) => ({
    champions: { title: `แชมเปี้ยน TFT เซ็ต ${set} (${patch}): ทั้งหมด ${champCount} ตัว เทรตและไอเทม`, h1: `แชมเปี้ยน TFT เซ็ต ${set}`, description: `แชมเปี้ยน TFT เซ็ต ${set} ทั้ง ${champCount} ตัวเรียงตามราคา: เทรต สกิล ไอเทมแนะนำ และคอมพ์` },
    items: { title: `สูตรรวมไอเทม TFT เซ็ต ${set} (${patch})`, h1: `สูตรรวมไอเทม TFT เซ็ต ${set}`, description: `สูตรรวมไอเทม TFT เซ็ต ${set} ทั้งหมด: ชิ้นส่วนที่ใช้ ผลของไอเทม และแชมเปี้ยนที่ควรถือ แพตช์ ${patch}` },
    traits: { title: `เทรต TFT เซ็ต ${set} (${patch}): ขั้นและแชมเปี้ยน`, h1: `เทรต TFT เซ็ต ${set}`, description: `เทรต TFT เซ็ต ${set} ทั้ง ${traitCount} แบบ: ขั้นการทำงาน ผล และแชมเปี้ยนของแต่ละเทรต แพตช์ ${patch}` },
    augments: { title: `ออคเมนต์ TFT เซ็ต ${set} (${patch}): เงิน ทอง ปริซึม`, h1: `ออคเมนต์ TFT เซ็ต ${set}`, description: `ออคเมนต์ TFT เซ็ต ${set} ทั้งหมดแยกตามระดับเงิน ทอง ปริซึม พร้อมผล แพตช์ ${patch}` },
    artifacts: { title: `จัดอันดับอาร์ติแฟกต์ TFT เซ็ต ${set} (${patch}): ควรเลือกชิ้นไหน ใครถือดี`, h1: `จัดอันดับอาร์ติแฟกต์ TFT เซ็ต ${set}`, description: `จัดอันดับอาร์ติแฟกต์ TFT เซ็ต ${set} จากเกมแรงก์จริง แพตช์ ${patch}: ควรเลือกชิ้นไหน แชมเปี้ยนตัวไหนถือดีที่สุด อันดับเฉลี่ยและจำนวนเกมของแต่ละชิ้น` },
    'radiant-items': { title: `จัดอันดับไอเทมเรเดียนท์ TFT เซ็ต ${set} (${patch}): ควรเลือกชิ้นไหน`, h1: `จัดอันดับไอเทมเรเดียนท์ TFT เซ็ต ${set}`, description: `จัดอันดับไอเทมเรเดียนท์ TFT เซ็ต ${set} จากเกมแรงก์จริง แพตช์ ${patch}: ควรเลือกชิ้นไหน แชมเปี้ยนตัวไหนถือดีที่สุด และอันดับเฉลี่ยของแต่ละชิ้น` },
    'cheat-sheet': { title: `ชีตสรุป TFT เซ็ต ${CHEAT_SHEET_SET} (${CHEAT_SHEET_PATCH}): เรทร้านค้า XP และทอง`, h1: `ชีตสรุป TFT เซ็ต ${CHEAT_SHEET_SET}`, description: `สรุป TFT เซ็ต ${CHEAT_SHEET_SET} ในหน้าเดียว: เรทร้านค้าตามเลเวล XP ดอกเบี้ย ทองสตรีค และดาเมจตามสเตจ แพตช์ ${CHEAT_SHEET_PATCH}` },
    universe: { title: `จักรวาล TFT: Little Legends สนาม และบูม`, h1: `จักรวาล TFT`, description: `Little Legends ชิบิ สนาม บูม และประตูมิติทั้งหมดแยกตามระดับ เรียงจากใหม่สุด พร้อมโหมดการเล่น` },
  }),
  id: ({ set, patch, champCount, traitCount }) => ({
    champions: { title: `Champion TFT Set ${set} (${patch}): ${champCount} Champion, Trait & Item`, h1: `Champion TFT Set ${set}`, description: `Semua ${champCount} champion TFT Set ${set} per cost: trait, skill, item rekomendasi dan comp terbaik.` },
    items: { title: `Resep Item TFT Set ${set} (${patch}): Semua Kombinasi`, h1: `Resep item TFT Set ${set}`, description: `Semua resep item TFT Set ${set}: komponen yang digabung, efek item dan champion yang cocok, patch ${patch}.` },
    traits: { title: `Trait TFT Set ${set} (${patch}): Tahap & Champion`, h1: `Trait TFT Set ${set}`, description: `Semua ${traitCount} trait TFT Set ${set}: tahap aktif, efek dan champion tiap trait, patch ${patch}.` },
    augments: { title: `Augment TFT Set ${set} (${patch}): Silver, Gold & Prismatic`, h1: `Augment TFT Set ${set}`, description: `Semua augment TFT Set ${set} per tier (Silver, Gold, Prismatic) beserta efeknya, patch ${patch}.` },
    artifacts: { title: `Tier List Artefak TFT Set ${set} (${patch}): Pilihan & Pemegang Terbaik`, h1: `Tier list artefak TFT Set ${set}`, description: `Peringkat artefak TFT Set ${set} dari game ranked asli, patch ${patch}: mana yang sebaiknya diambil, champion mana yang cocok memegangnya, rata-rata posisi dan jumlah game.` },
    'radiant-items': { title: `Tier List Item Radiant TFT Set ${set} (${patch}): Pilihan Terbaik`, h1: `Tier list Item Radiant TFT Set ${set}`, description: `Peringkat Item Radiant TFT Set ${set} dari game ranked asli, patch ${patch}: mana yang sebaiknya dipilih, champion mana yang cocok memegangnya, dan rata-rata posisinya.` },
    'cheat-sheet': { title: `Cheat Sheet TFT Set ${CHEAT_SHEET_SET} (${CHEAT_SHEET_PATCH}): Odds Shop, XP & Gold`, h1: `Cheat sheet TFT Set ${CHEAT_SHEET_SET}`, description: `Ringkasan TFT Set ${CHEAT_SHEET_SET} satu halaman: odds shop per level, XP, bunga, gold streak, dan damage per stage, patch ${CHEAT_SHEET_PATCH}.` },
    universe: { title: `Semesta TFT: Little Legend, Arena & Boom`, h1: `Semesta TFT`, description: `Semua Little Legend, Chibi, arena, boom, dan portal TFT per rarity, terbaru di atas, beserta mode permainan.` },
  }),
  'pt-br': ({ set, patch, champCount, traitCount }) => ({
    champions: { title: `Campeões do TFT Set ${set} (${patch}): ${champCount} Campeões, Características e Itens`, h1: `Campeões do TFT Set ${set}`, description: `Todos os ${champCount} campeões do TFT Set ${set} por custo: características, habilidades, itens recomendados e comps.` },
    items: { title: `Receitas de Itens do TFT Set ${set} (${patch})`, h1: `Receitas de itens do TFT Set ${set}`, description: `Todas as receitas de itens do TFT Set ${set}: componentes, efeito de cada item e quem deve usar, patch ${patch}.` },
    traits: { title: `Características do TFT Set ${set} (${patch}): Níveis e Campeões`, h1: `Características do TFT Set ${set}`, description: `Todas as ${traitCount} características do TFT Set ${set}: níveis, efeitos e campeões de cada característica, patch ${patch}.` },
    augments: { title: `Aprimoramentos do TFT Set ${set} (${patch}): Prata, Ouro e Prismático`, h1: `Aprimoramentos do TFT Set ${set}`, description: `Todos os aprimoramentos do TFT Set ${set} por nível (Prata, Ouro, Prismático) com efeitos, patch ${patch}.` },
    artifacts: { title: `Tier List de Artefatos do TFT Set ${set} (${patch}): Melhores Escolhas`, h1: `Tier list de artefatos do TFT Set ${set}`, description: `Artefatos do TFT Set ${set} classificados por partidas ranqueadas reais, patch ${patch}: qual pegar, qual campeão deve usar, colocação média e número de partidas.` },
    'radiant-items': { title: `Tier List de Itens Radiantes do TFT Set ${set} (${patch}): Qual Escolher`, h1: `Tier list de itens radiantes do TFT Set ${set}`, description: `Itens radiantes do TFT Set ${set} classificados por partidas ranqueadas reais, patch ${patch}: qual escolher, qual campeão deve usar e a colocação média de cada um.` },
    'cheat-sheet': { title: `Cheat Sheet do TFT Set ${CHEAT_SHEET_SET} (${CHEAT_SHEET_PATCH}): Chances da Loja, XP e Ouro`, h1: `Cheat sheet do TFT Set ${CHEAT_SHEET_SET}`, description: `TFT Set ${CHEAT_SHEET_SET} em uma página: chances da loja por nível, XP, juros, ouro por sequência e dano por estágio, patch ${CHEAT_SHEET_PATCH}.` },
    universe: { title: `Universo do TFT: Pequenas Lendas, Arenas e Explosões`, h1: `Universo do TFT`, description: `Todas as Pequenas Lendas, chibis, arenas, explosões e portais do TFT por raridade, as mais novas primeiro, e os modos de jogo.` },
  }),
  es: ({ set, patch, champCount, traitCount }) => ({
    champions: { title: `Campeones de TFT Set ${set} (${patch}): ${champCount} Campeones, Rasgos y Objetos`, h1: `Campeones de TFT Set ${set}`, description: `Los ${champCount} campeones de TFT Set ${set} por costo: rasgos, habilidades, objetos recomendados y comps.` },
    items: { title: `Recetas de Objetos de TFT Set ${set} (${patch})`, h1: `Recetas de objetos de TFT Set ${set}`, description: `Todas las recetas de objetos de TFT Set ${set}: componentes, efecto de cada objeto y quién debe llevarlo, parche ${patch}.` },
    traits: { title: `Rasgos de TFT Set ${set} (${patch}): Niveles y Campeones`, h1: `Rasgos de TFT Set ${set}`, description: `Los ${traitCount} rasgos de TFT Set ${set}: niveles, efectos y campeones de cada rasgo, parche ${patch}.` },
    augments: { title: `Aumentos de TFT Set ${set} (${patch}): Plata, Oro y Prismático`, h1: `Aumentos de TFT Set ${set}`, description: `Todos los aumentos de TFT Set ${set} por nivel (Plata, Oro, Prismático) con su efecto, parche ${patch}.` },
    artifacts: { title: `Tier List de Artefactos de TFT Set ${set} (${patch}): Cuál Elegir`, h1: `Tier list de artefactos de TFT Set ${set}`, description: `Artefactos de TFT Set ${set} ordenados con partidas clasificatorias reales, parche ${patch}: cuál elegir, qué campeón debe llevarlo, puesto promedio y número de partidas.` },
    'radiant-items': { title: `Tier List de Objetos Radiantes de TFT Set ${set} (${patch}): Cuál Elegir`, h1: `Tier list de objetos radiantes de TFT Set ${set}`, description: `Objetos radiantes de TFT Set ${set} ordenados con partidas clasificatorias reales, parche ${patch}: cuál elegir, qué campeón debe llevarlo y el puesto promedio de cada uno.` },
    'cheat-sheet': { title: `Cheat Sheet de TFT Set ${CHEAT_SHEET_SET} (${CHEAT_SHEET_PATCH}): Tienda, XP y Oro`, h1: `Cheat sheet de TFT Set ${CHEAT_SHEET_SET}`, description: `TFT Set ${CHEAT_SHEET_SET} en una página: probabilidades de la tienda por nivel, XP, interés, oro por racha y daño por fase, parche ${CHEAT_SHEET_PATCH}.` },
    universe: { title: `Universo de TFT: Leyendas Pequeñas, Arenas y Explosiones`, h1: `Universo de TFT`, description: `Todas las Leyendas Pequeñas, chibis, arenas, explosiones y portales de TFT por rareza, primero lo más nuevo, y los modos de juego.` },
  }),
};

/** /pbe hub copy (VI/EN only: PBE data exists in those two languages). */
export interface PbeCopy {
  title: (set: number, patch: string) => string;
  description: (set: number, patch: string, compCount: number) => string;
  h1: (set: number, patch: string) => string;
  provisional: string;
  comps: string;
  champions: string;
}
export const PBE_COPY: Partial<Record<SiteLang, PbeCopy>> = {
  vi: {
    title: (s, p) => `MetaTFT.cc PBE Mùa ${s} – Đội Hình ĐTCL PBE Mạnh Nhất (${p})`,
    description: (s, p, n) => `Đội hình ĐTCL Mùa ${s} trên máy chủ PBE (bản ${p}): ${n} đội hình xếp theo hạng, tướng mới, tộc hệ và cách lên đồ trước khi mùa mới ra mắt.`,
    h1: (s, p) => `Đội hình ĐTCL PBE Mùa ${s} mạnh nhất (bản ${p})`,
    provisional: 'Dữ liệu PBE là tạm thời và có thể thay đổi trước khi mùa mới ra mắt chính thức.',
    comps: 'Đội hình PBE theo hạng',
    champions: 'Tướng Mùa mới',
  },
  en: {
    title: (s, p) => `MetaTFT.cc PBE: TFT Set ${s} Comps & Tier List (${p})`,
    description: (s, p, n) => `TFT Set ${s} on the PBE (patch ${p}): ${n} comps ranked by tier, new champions, traits and item builds before the set goes live.`,
    h1: (s, p) => `Best TFT Set ${s} PBE comps (patch ${p})`,
    provisional: 'PBE data is provisional and may change before the set goes live.',
    comps: 'PBE comps by tier',
    champions: 'New set champions',
  },
};
