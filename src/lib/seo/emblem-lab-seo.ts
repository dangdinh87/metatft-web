import type { SiteLang } from './site-config';

/**
 * Server-rendered copy of /emblem-lab in every site language. Titles carry no brand: page-seo adds the site's
 * " | MetaTFT.cc" when it fits, as on every other page. The opening answers the search it ranks for ("have
 * emblem X, what do I play"), and the list under it is what the page opens with; the guide below comes from
 * tool-page-guides.ts, which the page shows too, so a crawler reads nothing a visitor cannot see.
 */
interface EmblemLabCopy {
  title: string;
  description: string;
  breadcrumbsLabel: string;
  /** Over the list of every emblem with its first comp, the page's own opening screen */
  listHeading: string;
  /** An emblem's item page: the comps for it */
  compsFor: (name: string) => string;
  unavailable: string;
}

export const EMBLEM_LAB_SEO: Record<SiteLang, EmblemLabCopy> = {
  vi: {
    title: 'Có ấn nên chơi đội nào? Đội hình ĐTCL theo ấn',
    description: 'Có ấn rồi chơi đội nào, đưa ấn cho ai? Chọn 1 đến 3 ấn để xem các đội ĐTCL hay ghép ấn đó, tướng cầm ấn và hạng trung bình theo trận rank gần đây.',
    breadcrumbsLabel: 'Vị trí trên trang',
    listHeading: 'Đội hợp nhất với từng ấn',
    compsFor: (name) => `Đội hợp ${name}`,
    unavailable: 'Chỉ có số liệu ấn cho mùa đang chạy.',
  },
  en: {
    title: 'Which TFT comp to play with your emblems',
    description: 'Got an emblem? Pick 1 to 3 emblems to see the TFT comps that run them, who holds each one, and how those comps place in recent ranked games.',
    breadcrumbsLabel: 'Breadcrumb',
    listHeading: 'Best comp for each emblem',
    compsFor: (name) => `Comps for ${name}`,
    unavailable: 'Emblem picks cover the live set only.',
  },
  ko: {
    title: 'TFT 롤토체스 상징이 있을 때 할 덱',
    description: '상징을 얻었다면 어떤 덱을 하고 누구에게 줄까요? 상징을 1~3개 고르면 그 상징을 쓰는 롤토체스 덱, 장착 챔피언, 최근 랭크 게임 평균 등수를 보여 줍니다.',
    breadcrumbsLabel: '현재 위치',
    listHeading: '상징별 추천 덱',
    compsFor: (name) => `${name} 덱`,
    unavailable: '상징 데이터는 현재 라이브 세트에만 있습니다.',
  },
  ja: {
    title: 'TFT 紋章があるときの構成',
    description: '紋章を手に入れたら、どの構成で誰に持たせる？紋章を1〜3個選ぶと、それを使うTFTの構成、持たせるチャンピオン、最近のランク戦での平均順位がわかります。',
    breadcrumbsLabel: 'パンくずリスト',
    listHeading: '紋章ごとのおすすめ構成',
    compsFor: (name) => `${name}の構成`,
    unavailable: '紋章のデータは現在のライブセットのみです。',
  },
  'zh-tw': {
    title: '聯盟戰棋 TFT 有徽章該玩哪個陣容',
    description: '拿到徽章該玩哪個陣容、給誰拿？選擇 1 到 3 個徽章，查看常用這些徽章的聯盟戰棋陣容、持有英雄，以及最近積分對戰的平均名次。',
    breadcrumbsLabel: '頁面位置',
    listHeading: '每個徽章最適合的陣容',
    compsFor: (name) => `適合${name}的陣容`,
    unavailable: '徽章資料只涵蓋目前正式服的賽季。',
  },
  th: {
    title: 'TFT มีตราแล้วควรเล่นคอมพ์ไหน',
    description: 'ได้ตรามาแล้วควรเล่นคอมพ์ไหน และให้ใครถือ เลือกตรา 1 ถึง 3 อันเพื่อดูคอมพ์ TFT ที่ใช้ตรานั้น ตัวที่ถือตรา และอันดับเฉลี่ยจากเกมแรงค์ล่าสุด',
    breadcrumbsLabel: 'ตำแหน่งหน้าปัจจุบัน',
    listHeading: 'คอมพ์ที่เหมาะที่สุดกับแต่ละตรา',
    compsFor: (name) => `คอมพ์สำหรับ${name}`,
    unavailable: 'ข้อมูลตรามีเฉพาะเซ็ตที่เปิดอยู่ตอนนี้',
  },
  id: {
    title: 'TFT punya emblem, main comp apa',
    description: 'Sudah dapat emblem, main comp apa dan siapa yang memegangnya? Pilih 1 sampai 3 emblem untuk melihat comp TFT yang memakainya, pemegangnya, dan rata-rata peringkat di game ranked terbaru.',
    breadcrumbsLabel: 'Jalur navigasi',
    listHeading: 'Comp terbaik untuk tiap emblem',
    compsFor: (name) => `Comp untuk ${name}`,
    unavailable: 'Data emblem hanya ada untuk set yang sedang berjalan.',
  },
  'pt-br': {
    title: 'TFT qual comp jogar com seus emblemas',
    description: 'Pegou um emblema? Escolha de 1 a 3 emblemas para ver as comps de TFT que os usam, quem segura cada um e a colocação média dessas comps nas partidas ranqueadas recentes.',
    breadcrumbsLabel: 'Caminho de navegação',
    listHeading: 'Melhor comp para cada emblema',
    compsFor: (name) => `Comps para ${name}`,
    unavailable: 'Os dados de emblemas cobrem apenas o conjunto atual do jogo.',
  },
  es: {
    title: 'TFT qué comp jugar con tus emblemas',
    description: '¿Te tocó un emblema? Elige de 1 a 3 emblemas para ver las comps de TFT que los usan, quién lleva cada uno y la posición media de esas comps en partidas clasificatorias recientes.',
    breadcrumbsLabel: 'Ruta de navegación',
    listHeading: 'Mejor comp para cada emblema',
    compsFor: (name) => `Comps para ${name}`,
    unavailable: 'Los datos de emblemas cubren solo el set actual del juego.',
  },
};
