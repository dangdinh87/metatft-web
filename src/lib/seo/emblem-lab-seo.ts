import type { SiteLang } from './site-config';

/**
 * Server-rendered copy of /emblem-lab in every site language. Titles carry no brand: page-seo adds the site's
 * " | MetaTFT.cc" when it fits, as on every other page. The opening answers the search it ranks for ("have
 * emblem X, what do I play"); the second section says where the order comes from (the tier list's "Đồ đang có" order:
 * usage first, tier and average place only on ties, comp-list-order.ts) without promising more than the numbers show
 * (how often an emblem is added is what players do, not proof it makes the comp stronger).
 */
interface EmblemLabCopy {
  title: string;
  description: string;
  breadcrumbsLabel: string;
  instructionsHeading: string;
  instructions: string;
  dataHeading: string;
  data: string;
  unavailable: string;
}

export const EMBLEM_LAB_SEO: Record<SiteLang, EmblemLabCopy> = {
  vi: {
    title: 'Có ấn nên chơi đội nào? Đội hình ĐTCL theo ấn',
    description: 'Có ấn rồi chơi đội nào, đưa ấn cho ai? Chọn 1 đến 3 ấn để xem các đội ĐTCL hay ghép ấn đó, tướng cầm ấn và hạng trung bình theo trận rank gần đây.',
    breadcrumbsLabel: 'Vị trí trên trang',
    instructionsHeading: 'Cách dùng',
    instructions: 'Chọn ấn bạn đang có hoặc sắp ghép, tối đa 3 ấn, được chọn trùng. Danh sách hiện các đội có thật trên bảng đội hình mà người chơi hay ghép ấn đó, tướng nên cầm ấn, mốc tộc hệ mà ấn mở thêm, hạng trung bình và tỉ lệ Top 4. Bấm Mở Xếp bài để xem bàn cờ đã gắn sẵn ấn.',
    dataHeading: 'Số liệu lấy từ đâu',
    data: 'Thứ tự dựa trên trận rank gần đây của máy chủ và rank bạn chọn, giống bộ lọc Đồ đang có ở bảng đội hình: đội người chơi hay ghép ấn nhất đứng trước, chia mức Rất hợp, Hợp, Tạm; bậc và hạng trung bình chỉ phân thứ tự khi hai đội ngang nhau. Đội ít người ghép ấn chỉ hiện ở dạng Gợi ý theo mốc tộc hệ. Tỉ lệ ghép ấn cho biết người chơi hay làm gì, không chứng minh ấn làm đội mạnh hơn.',
    unavailable: 'Chỉ có số liệu ấn cho mùa đang chạy.',
  },
  en: {
    title: 'Which TFT comp to play with your emblems',
    description: 'Got an emblem? Pick 1 to 3 emblems to see the TFT comps that run them, who holds each one, and how those comps place in recent ranked games.',
    breadcrumbsLabel: 'Breadcrumb',
    instructionsHeading: 'How to use it',
    instructions: 'Pick the emblems you have or are about to build, up to three, duplicates included. The list shows real tier list comps that players put those emblems in, the champion to give each one, the trait breakpoint it adds, the average placement and the top 4 rate. Open a comp in Team Builder with the emblems already placed.',
    dataHeading: 'Where the numbers come from',
    data: 'The order comes from recent ranked games on the server and rank you pick, the same order as the tier list\'s Items you have filter: the comps players add the emblem to most come first, grouped as Core, Good and Okay; tier and average placement only break ties. Comps that rarely use it only appear as suggestions based on trait breakpoints. How often an emblem is added shows what players do, not that it makes the comp stronger.',
    unavailable: 'Emblem picks cover the live set only.',
  },
  ko: {
    title: 'TFT 롤토체스 상징이 있을 때 할 덱',
    description: '상징을 얻었다면 어떤 덱을 하고 누구에게 줄까요? 상징을 1~3개 고르면 그 상징을 쓰는 롤토체스 덱, 장착 챔피언, 최근 랭크 게임 평균 등수를 보여 줍니다.',
    breadcrumbsLabel: '현재 위치',
    instructionsHeading: '사용 방법',
    instructions: '지금 가진 상징이나 곧 만들 상징을 최대 3개까지, 같은 상징도 중복으로 고르세요. 목록에는 플레이어들이 그 상징을 실제로 넣는 티어 리스트 덱과 상징을 줄 챔피언, 상징으로 추가되는 시너지 단계, 평균 등수와 순방률이 나옵니다. 덱 빌더에서 열면 상징이 이미 배치된 보드를 볼 수 있습니다.',
    dataHeading: '데이터 출처',
    data: '순서는 선택한 서버와 티어의 최근 랭크 게임을 기준으로 하며, 덱 티어 리스트의 보유 아이템 필터와 같습니다. 플레이어들이 그 상징을 가장 자주 넣는 덱이 먼저 나오고 핵심, 좋음, 무난 단계로 나뉩니다. 티어와 평균 등수는 두 덱이 같을 때만 순서를 정합니다. 상징을 거의 쓰지 않는 덱은 시너지 단계에 따른 추천으로만 표시됩니다. 상징 채용률은 플레이어의 선택을 보여 줄 뿐, 상징이 덱을 더 강하게 만든다는 뜻은 아닙니다.',
    unavailable: '상징 데이터는 현재 라이브 세트에만 있습니다.',
  },
  ja: {
    title: 'TFT エンブレムがあるときの構成',
    description: 'エンブレムを手に入れたら、どの構成で誰に持たせる？エンブレムを1〜3個選ぶと、それを使うTFTの構成、持たせるチャンピオン、最近のランク戦での平均順位がわかります。',
    breadcrumbsLabel: 'パンくずリスト',
    instructionsHeading: '使い方',
    instructions: '持っているエンブレム、またはこれから作るエンブレムを最大3個まで、同じものの重複も含めて選びます。リストには、プレイヤーが実際にそのエンブレムを入れているティアリストの構成、エンブレムを持たせるチャンピオン、エンブレムで上がる特性の段階、平均順位とトップ4率が表示されます。チームビルダーで開くと、エンブレムを装備した盤面を確認できます。',
    dataHeading: 'データの出どころ',
    data: '並び順は、選んだサーバーとランクの最近のランク戦にもとづき、ティアリストの手持ちアイテムの絞り込みと同じです。プレイヤーがそのエンブレムを最もよく入れる構成が先に並び、コア、良、まずまずの段階に分かれます。ティアと平均順位は、2つの構成が並んだときだけ順番を決めます。エンブレムをほとんど使わない構成は、特性の段階にもとづく提案としてのみ表示されます。エンブレムの採用率はプレイヤーの選択を示すもので、構成を強くする証拠ではありません。',
    unavailable: 'エンブレムのデータは現在のライブセットのみです。',
  },
  'zh-tw': {
    title: '聯盟戰棋 TFT 有紋章該玩哪個陣容',
    description: '拿到紋章該玩哪個陣容、給誰拿？選擇 1 到 3 個紋章，查看常用這些紋章的聯盟戰棋陣容、持有英雄，以及最近積分對戰的平均名次。',
    breadcrumbsLabel: '頁面位置',
    instructionsHeading: '使用方式',
    instructions: '選擇手上已有或即將合成的紋章，最多 3 個，可以重複選同一個。清單會列出玩家實際放入這些紋章的強度榜陣容、應該拿紋章的英雄、紋章多開的羈絆門檻、平均名次與前四率。在陣容模擬器中開啟，就能看到已裝上紋章的棋盤。',
    dataHeading: '資料來源',
    data: '排序依據你選擇的伺服器與牌位最近的積分對戰，與強度榜的「你的裝備」篩選相同：玩家最常放入該紋章的陣容排在前面，分為核心、良好、尚可三級；牌級與平均名次只在兩個陣容相同時決定先後。很少使用該紋章的陣容只會以依羈絆門檻的建議出現。紋章使用率只代表玩家的選擇，不代表紋章讓陣容變強。',
    unavailable: '紋章資料只涵蓋目前正式服的賽季。',
  },
  th: {
    title: 'TFT มีตราแล้วควรเล่นคอมพ์ไหน',
    description: 'ได้ตรามาแล้วควรเล่นคอมพ์ไหน และให้ใครถือ เลือกตรา 1 ถึง 3 อันเพื่อดูคอมพ์ TFT ที่ใช้ตรานั้น ตัวที่ถือตรา และอันดับเฉลี่ยจากเกมแรงค์ล่าสุด',
    breadcrumbsLabel: 'ตำแหน่งหน้าปัจจุบัน',
    instructionsHeading: 'วิธีใช้',
    instructions: 'เลือกตราที่มีอยู่หรือกำลังจะผสม ได้สูงสุด 3 อัน และเลือกซ้ำได้ รายการจะแสดงคอมพ์จริงในเทียร์ลิสต์ที่ผู้เล่นใส่ตรานั้น แชมเปี้ยนที่ควรถือตรา ระดับคุณสมบัติที่ตราเปิดเพิ่ม อันดับเฉลี่ย และอัตรา Top 4 เปิดในตัวจัดทีมเพื่อดูบอร์ดที่ใส่ตราไว้แล้ว',
    dataHeading: 'ข้อมูลมาจากไหน',
    data: 'ลำดับอิงจากเกมแรงค์ล่าสุดของเซิร์ฟเวอร์และแรงค์ที่คุณเลือก และเรียงแบบเดียวกับตัวกรองไอเทมที่มีในเทียร์ลิสต์ คอมพ์ที่ผู้เล่นใส่ตรานั้นบ่อยที่สุดขึ้นก่อน แบ่งเป็นระดับหลัก ดี และพอใช้ เทียร์และอันดับเฉลี่ยใช้ตัดสินเฉพาะเมื่อสองคอมพ์เท่ากัน คอมพ์ที่แทบไม่ใช้ตรานั้นจะแสดงเป็นคำแนะนำตามระดับคุณสมบัติเท่านั้น อัตราการใส่ตราบอกแค่สิ่งที่ผู้เล่นทำ ไม่ได้พิสูจน์ว่าตราทำให้คอมพ์แข็งแกร่งขึ้น',
    unavailable: 'ข้อมูลตรามีเฉพาะเซ็ตที่เปิดอยู่ตอนนี้',
  },
  id: {
    title: 'TFT punya emblem, main comp apa',
    description: 'Sudah dapat emblem, main comp apa dan siapa yang memegangnya? Pilih 1 sampai 3 emblem untuk melihat comp TFT yang memakainya, pemegangnya, dan rata-rata peringkat di game ranked terbaru.',
    breadcrumbsLabel: 'Jalur navigasi',
    instructionsHeading: 'Cara pakai',
    instructions: 'Pilih emblem yang sudah kamu punya atau akan kamu rakit, maksimal tiga, termasuk emblem yang sama. Daftar menampilkan comp nyata di tier list yang sering diberi emblem itu oleh pemain, champion yang sebaiknya memegangnya, tingkat trait yang ditambah emblem, rata-rata peringkat, dan tingkat top 4. Buka di pembuat tim untuk melihat papan dengan emblem sudah terpasang.',
    dataHeading: 'Asal angka',
    data: 'Urutan diambil dari game ranked terbaru di server dan rank yang kamu pilih, sama seperti filter Item yang kamu punya di tier list: comp yang paling sering diberi emblem itu oleh pemain tampil lebih dulu, dibagi menjadi Inti, Bagus, dan Lumayan; tier dan rata-rata peringkat hanya menentukan urutan saat dua comp setara. Comp yang jarang memakainya hanya muncul sebagai saran berdasarkan tingkat trait. Seberapa sering emblem dipakai menunjukkan pilihan pemain, bukan bukti emblem membuat comp lebih kuat.',
    unavailable: 'Data emblem hanya ada untuk set yang sedang berjalan.',
  },
  'pt-br': {
    title: 'TFT qual comp jogar com seus emblemas',
    description: 'Pegou um emblema? Escolha de 1 a 3 emblemas para ver as comps de TFT que os usam, quem segura cada um e a colocação média dessas comps nas partidas ranqueadas recentes.',
    breadcrumbsLabel: 'Caminho de navegação',
    instructionsHeading: 'Como usar',
    instructions: 'Escolha os emblemas que você já tem ou vai montar, até três, repetidos incluídos. A lista mostra comps reais da tier list em que os jogadores colocam esses emblemas, o campeão que deve segurar cada um, a ativação de característica que ele adiciona, a colocação média e a taxa de top 4. Abra no montador de equipes para ver o tabuleiro com os emblemas já posicionados.',
    dataHeading: 'De onde vêm os números',
    data: 'A ordem vem das partidas ranqueadas recentes no servidor e no ranque que você escolher, a mesma do filtro Itens que você tem da tier list: primeiro as comps em que os jogadores mais colocam o emblema, divididas em Núcleo, Boa e Razoável; tier e colocação média só desempatam. Comps que quase não o usam aparecem só como sugestões baseadas nas ativações de características. A frequência de um emblema mostra o que os jogadores fazem, não prova que ele deixa a comp mais forte.',
    unavailable: 'Os dados de emblemas cobrem apenas o conjunto atual do jogo.',
  },
  es: {
    title: 'TFT qué comp jugar con tus emblemas',
    description: '¿Te tocó un emblema? Elige de 1 a 3 emblemas para ver las comps de TFT que los usan, quién lleva cada uno y la posición media de esas comps en partidas clasificatorias recientes.',
    breadcrumbsLabel: 'Ruta de navegación',
    instructionsHeading: 'Cómo usarlo',
    instructions: 'Elige los emblemas que tienes o que vas a fabricar, hasta tres, incluidos los repetidos. La lista muestra comps reales de la tier list en las que los jugadores ponen esos emblemas, el campeón que debe llevar cada uno, el umbral de rasgo que añade, la posición media y la tasa de top 4. Ábrela en el creador de equipos para ver el tablero con los emblemas ya colocados.',
    dataHeading: 'De dónde salen los números',
    data: 'El orden sale de las partidas clasificatorias recientes del servidor y el rango que elijas, el mismo del filtro Objetos que tienes de la tier list: primero las comps en las que los jugadores más ponen el emblema, divididas en Núcleo, Bueno y Aceptable; el tier y la posición media solo desempatan. Las comps que casi no lo usan solo aparecen como sugerencias según los umbrales de rasgos. La frecuencia de un emblema muestra lo que hacen los jugadores, no demuestra que haga más fuerte la comp.',
    unavailable: 'Los datos de emblemas cubren solo el set actual del juego.',
  },
};
