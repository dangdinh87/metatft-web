import type { SiteLang } from './site-config';

/**
 * "Vì sao nên xem đội hình ở metatft.cc": the four-point block at the foot of the home page, each point with a Choncc
 * pose (public/mascots/why-*.webp, cut from the site's own mascot sheets). One source for the page (HomeWhySection) and
 * the server HTML (page-seo), so a crawler reads what a visitor sees, in every site language.
 *
 * Owner 23/12/2026: "các web đều có phần hình ảnh rất đẹp… làm cho web mình đi, SEO tốt hơn" (MetaTFT and others show
 * three illustrated selling points). Ours uses Choncc, not Riot's Pengu, so it reads as this site's own.
 *
 * Every claim is checked against the running site (23/12/2026): six ranked servers crawled (REGION_CODES), tier list
 * rebuilt about hourly (/api/health `rebuilds`), Emblem Lab / builder / Roll Academy / per-unit items exist, Choncc
 * answers from the site's own numbers. No hype words, no match counts (they move every day).
 */
export interface HomeWhyPoint {
  key: 'data' | 'fresh' | 'tools' | 'chat';
  /** /mascots/why-<key>.webp */
  image: string;
  title: string;
  text: string;
}

export interface HomeWhy {
  heading: string;
  points: HomeWhyPoint[];
}

type Copy = { heading: string } & Record<HomeWhyPoint['key'], [title: string, text: string]>;

const COPY: Record<SiteLang, Copy> = {
  vi: {
    heading: 'Vì sao nên xem đội hình ở metatft.cc',
    data: [
      'Số liệu từ trận rank thật',
      'Mỗi đội hình được xếp theo hạng trung bình, tỉ lệ Top 4 và tỉ lệ chọn từ các trận rank gần đây ở máy chủ Việt Nam, Hàn Quốc, Nhật Bản, Bắc Mỹ, châu Âu và châu Đại Dương.',
    ],
    fresh: [
      'Cập nhật theo giờ',
      'Tier list làm mới khoảng mỗi giờ, theo kịp bản cập nhật mới và các đợt chỉnh cân bằng giữa phiên bản, nên đội đang lên là bạn thấy ngay.',
    ],
    tools: [
      'Đủ công cụ cho một ván',
      'Xếp đội hình, tìm đội hợp với ấn đang có, luyện roll và xem đồ chuẩn cho từng tướng, dùng đúng tên tướng, tộc hệ và trang bị trong game.',
    ],
    chat: [
      'Hỏi Choncc bằng tiếng Việt',
      'Chưa biết chơi gì thì hỏi trợ lý Choncc. Câu trả lời lấy từ chính số liệu trên web, kèm link tới đội hình để xem ngay.',
    ],
  },
  en: {
    heading: 'Why check TFT comps on metatft.cc',
    data: [
      'Numbers from real ranked games',
      'Every comp is ranked by average place, top 4 rate and pick rate from recent ranked games on the Vietnam, Korea, Japan, North America, Europe and Oceania servers.',
    ],
    fresh: [
      'Updated every hour',
      'The tier list refreshes about every hour and follows new patches and mid-patch balance changes, so a rising comp shows up right away.',
    ],
    tools: [
      'Tools for the whole game',
      'Team builder, comps for the emblems you hold, roll practice and best items for each champion, with the names the game uses.',
    ],
    chat: [
      'Ask Choncc',
      'Not sure what to play? Ask the Choncc assistant. Its answers come from the numbers on this site, with links to the comps.',
    ],
  },
  ko: {
    heading: 'metatft.cc에서 TFT 덱을 봐야 하는 이유',
    data: ['실제 랭크 게임 통계', '모든 덱은 베트남, 한국, 일본, 북미, 유럽, 오세아니아 서버의 최근 랭크 게임에서 나온 평균 등수, 4등 안 비율, 픽률로 순위가 매겨집니다.'],
    fresh: ['매시간 업데이트', '티어 리스트는 약 1시간마다 새로 고쳐지고 새 패치와 패치 중간 밸런스 조정을 따라가므로 떠오르는 덱을 바로 볼 수 있습니다.'],
    tools: ['한 판에 필요한 도구', '덱 빌더, 가진 상징에 맞는 덱, 리롤 연습, 챔피언별 추천 아이템을 게임 속 이름 그대로 제공합니다.'],
    chat: ['Choncc에게 물어보기', '무엇을 할지 모르겠다면 Choncc 도우미에게 물어보세요. 답변은 이 사이트의 통계를 바탕으로 하고 덱 링크도 함께 줍니다.'],
  },
  ja: {
    heading: 'metatft.ccでTFT構成を見る理由',
    data: ['実際のランク戦のデータ', '構成はベトナム、韓国、日本、北米、ヨーロッパ、オセアニアの各サーバーの最近のランク戦から、平均順位、トップ4率、ピック率で並べています。'],
    fresh: ['1時間ごとに更新', 'ティアリストは約1時間ごとに更新され、新パッチやパッチ途中のバランス調整にも追従するので、伸びている構成がすぐ分かります。'],
    tools: ['1試合に必要なツール', 'チームビルダー、手持ちの紋章に合う構成、リロール練習、チャンピオンごとのおすすめアイテムを、ゲーム内の名前のまま使えます。'],
    chat: ['Chonccに聞く', '何をプレイするか迷ったらアシスタントのChonccに聞いてください。回答はこのサイトのデータに基づき、構成へのリンク付きです。'],
  },
  'zh-tw': {
    heading: '為什麼在 metatft.cc 看 TFT 陣容',
    data: ['來自真實排位對局的數據', '每個陣容都依越南、韓國、日本、北美、歐洲和大洋洲伺服器近期排位對局的平均名次、前四率和選用率排序。'],
    fresh: ['每小時更新', '排行榜約每小時更新一次，跟上新版本和版本中途的平衡調整，正在變強的陣容馬上就看得到。'],
    tools: ['一場對局需要的工具', '陣容模擬器、適合手上紋章的陣容、刷新練習和每位英雄的推薦裝備，名稱與遊戲內一致。'],
    chat: ['問問 Choncc', '不知道玩什麼？問問 Choncc 助手。答案來自本站的數據，並附上陣容連結。'],
  },
  th: {
    heading: 'ทำไมต้องดูทีม TFT ที่ metatft.cc',
    data: ['สถิติจากเกมแรงก์จริง', 'ทุกทีมจัดอันดับด้วยอันดับเฉลี่ย อัตราติดท็อป 4 และอัตราการเลือกใช้ จากเกมแรงก์ล่าสุดในเซิร์ฟเวอร์เวียดนาม เกาหลี ญี่ปุ่น อเมริกาเหนือ ยุโรป และโอเชียเนีย'],
    fresh: ['อัปเดตทุกชั่วโมง', 'Tier list รีเฟรชประมาณทุกชั่วโมง ตามแพตช์ใหม่และการปรับสมดุลกลางแพตช์ ทีมที่กำลังมาแรงจึงเห็นได้ทันที'],
    tools: ['เครื่องมือครบสำหรับหนึ่งเกม', 'จัดทีม หาทีมที่เข้ากับตราที่มีอยู่ ฝึกรีโรล และดูไอเทมแนะนำของแต่ละแชมเปี้ยน โดยใช้ชื่อเดียวกับในเกม'],
    chat: ['ถาม Choncc', 'ไม่รู้จะเล่นอะไรก็ถามผู้ช่วย Choncc ได้ คำตอบมาจากสถิติบนเว็บนี้ พร้อมลิงก์ไปยังทีม'],
  },
  id: {
    heading: 'Kenapa cek komposisi TFT di metatft.cc',
    data: ['Angka dari game ranked asli', 'Setiap komposisi diurutkan berdasarkan peringkat rata-rata, rasio top 4, dan rasio pilih dari game ranked terbaru di server Vietnam, Korea, Jepang, Amerika Utara, Eropa, dan Oseania.'],
    fresh: ['Diperbarui tiap jam', 'Tier list diperbarui sekitar setiap jam dan mengikuti patch baru serta penyesuaian keseimbangan di tengah patch, jadi komposisi yang sedang naik langsung terlihat.'],
    tools: ['Alat untuk satu game penuh', 'Team builder, komposisi untuk emblem yang kamu punya, latihan roll, dan item terbaik tiap champion, dengan nama yang sama seperti di game.'],
    chat: ['Tanya Choncc', 'Bingung mau main apa? Tanya asisten Choncc. Jawabannya diambil dari angka di situs ini, lengkap dengan tautan ke komposisi.'],
  },
  'pt-br': {
    heading: 'Por que ver comps de TFT no metatft.cc',
    data: ['Números de partidas ranqueadas reais', 'Cada comp é ordenada por colocação média, taxa de top 4 e taxa de escolha em partidas ranqueadas recentes nos servidores do Vietnã, Coreia, Japão, América do Norte, Europa e Oceania.'],
    fresh: ['Atualizado a cada hora', 'A tier list é atualizada mais ou menos a cada hora e acompanha patches novos e ajustes de balanceamento no meio do patch, então uma comp em alta aparece na hora.'],
    tools: ['Ferramentas para a partida toda', 'Montador de times, comps para os emblemas que você tem, treino de roll e os melhores itens de cada campeão, com os nomes usados no jogo.'],
    chat: ['Pergunte ao Choncc', 'Sem saber o que jogar? Pergunte ao assistente Choncc. As respostas vêm dos números deste site, com links para as comps.'],
  },
  es: {
    heading: 'Por qué ver composiciones de TFT en metatft.cc',
    data: ['Datos de partidas clasificatorias reales', 'Cada composición se ordena por puesto medio, tasa de top 4 y tasa de elección en partidas clasificatorias recientes de los servidores de Vietnam, Corea, Japón, Norteamérica, Europa y Oceanía.'],
    fresh: ['Actualizado cada hora', 'La tier list se actualiza más o menos cada hora y sigue los parches nuevos y los ajustes de equilibrio a mitad de parche, así que una composición en alza aparece enseguida.'],
    tools: ['Herramientas para toda la partida', 'Creador de equipos, composiciones para los emblemas que tienes, práctica de roll y los mejores objetos de cada campeón, con los nombres del juego.'],
    chat: ['Pregunta a Choncc', '¿No sabes qué jugar? Pregunta al asistente Choncc. Sus respuestas salen de los datos de este sitio, con enlaces a las composiciones.'],
  },
};

const ORDER: HomeWhyPoint['key'][] = ['data', 'fresh', 'tools', 'chat'];

/** The block in one site language (an unknown one reads English) */
export function homeWhy(lang: SiteLang): HomeWhy {
  const copy = COPY[lang] ?? COPY.en;
  return {
    heading: copy.heading,
    points: ORDER.map((key) => ({ key, image: `/mascots/why-${key}.webp`, title: copy[key][0], text: copy[key][1] })),
  };
}
