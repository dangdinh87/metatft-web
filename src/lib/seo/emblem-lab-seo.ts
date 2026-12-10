import type { SiteLang } from './site-config';

interface EmblemLabCopy {
  title: string;
  description: string;
  breadcrumbsLabel: string;
  instructionsHeading: string;
  instructions: string;
  dataHeading: string;
  data: string;
  unavailable: string;
  interfaceNote?: string;
}

export const EMBLEM_LAB_SEO: Record<SiteLang, EmblemLabCopy> = {
  vi: {
    title: 'Xây đội hình ĐTCL theo ấn | MetaTFT',
    description: 'Lập đội hình ĐTCL từ các ấn đang có, kể cả ấn trùng. So sánh người cầm ấn, mốc tộc/hệ và lộ trình cấp 5–10.',
    breadcrumbsLabel: 'Vị trí trên trang',
    instructionsHeading: 'Cách lập đội hình',
    instructions: 'Thêm từng ấn bạn có, gồm cả các bản trùng, rồi chọn cấp mục tiêu. Bạn có thể chọn tướng muốn giữ, chủ lực và trang bị đang có. Công cụ đề xuất người cầm ấn hợp lệ và hiển thị các mốc tộc/hệ được kích hoạt. So sánh các phương án, xem thay đổi khi lên cấp và mở bàn đã chọn trong Xếp đội hình.',
    dataHeading: 'Phạm vi dữ liệu',
    data: 'Đề xuất dựa trên bộ luật của mùa đã được đối chiếu. Khi bản live mới hơn, hãy xem bản đã xác minh của công cụ trước khi dùng kết quả. Điểm đội hình đánh giá mức độ phù hợp theo cơ chế. Thống kê xếp hạng chỉ xuất hiện khi có dữ liệu đủ điều kiện.',
    unavailable: 'Mùa đang chọn chưa có bộ luật phù hợp để lập đội hình theo ấn.',
  },
  en: {
    title: 'TFT Emblem Lab lineup planner | MetaTFT',
    description: 'Build TFT lineups around your emblems, including duplicates. Compare holders, trait breakpoints, and boards from levels 5 to 10.',
    breadcrumbsLabel: 'Breadcrumb',
    instructionsHeading: 'How to plan a lineup',
    instructions: 'Add each emblem you own, including extra copies, then pick a target level. You can choose champions to keep, a preferred carry, and the items you have. The planner suggests legal holders and shows the trait breakpoints they activate. Compare plans, inspect the changes as you level up, and open the selected board in Team Builder.',
    dataHeading: 'Data and limitations',
    data: 'Recommendations use the rules verified for the current set. If the live patch is newer, check which patch the planner has verified before using the results. Scores reflect how each lineup fits the game mechanics. Ranked statistics appear only when qualifying data is available.',
    unavailable: 'Emblem Lab does not yet have a compatible ruleset for the selected set.',
  },
  ko: {
    title: 'TFT 롤토체스 상징 조합 설계 | MetaTFT',
    description: '보유한 상징으로 롤토체스 조합을 구성하세요. 중복 상징을 포함해 장착 대상, 시너지 구간과 5~10레벨 조합을 비교할 수 있습니다.',
    breadcrumbsLabel: '현재 위치',
    instructionsHeading: '조합을 구성하는 방법',
    instructions: '중복 상징까지 모두 추가한 뒤 목표 레벨을 선택하세요. 유지하고 싶은 챔피언, 선호하는 주력 챔피언, 보유 아이템도 지정할 수 있습니다. 장착 가능한 챔피언과 새로 활성화되는 시너지 구간을 확인하고, 레벨별 조합을 비교한 뒤 선택한 배치를 팀 빌더에서 열어 보세요.',
    dataHeading: '데이터 적용 범위',
    data: '추천은 해당 세트에서 검증된 규칙을 바탕으로 합니다. 라이브 패치가 더 최신이면 도구가 검증한 패치 버전을 확인하세요. 점수는 게임 규칙에 따른 조합의 적합도를 나타냅니다. 조건을 충족하는 데이터가 있을 때만 랭크 통계를 표시합니다.',
    unavailable: '선택한 세트에는 아직 상징 조합 설계에 사용할 수 있는 규칙이 없습니다.',
    interfaceNote: '이 안내는 한국어로 제공됩니다. 조합 도구의 전체 인터페이스는 영어와 베트남어로 이용할 수 있습니다.',
  },
  ja: {
    title: 'TFT 紋章チーム編成プランナー | MetaTFT',
    description: '持っている紋章からTFTの編成を計画できます。同じ紋章の複数使用、装備先、特性の発動段階、レベル5〜10の編成を比較できます。',
    breadcrumbsLabel: 'パンくずリスト',
    instructionsHeading: '編成の組み方',
    instructions: '同じ種類のものも含めて所持している紋章を追加し、目標レベルを選びます。残したいチャンピオン、希望するキャリー、手持ちのアイテムも指定できます。装備できるチャンピオンと特性の発動段階を確認し、レベルごとの編成を比較してから、チームビルダーで選んだ盤面を開けます。',
    dataHeading: 'データの適用範囲',
    data: 'おすすめ編成は、そのセットで確認したルールに基づきます。ライブパッチが更新された場合は、使用前に検証済みのパッチを確認してください。スコアはゲームの仕組みに沿った編成の相性を示します。ランク戦の統計は条件を満たすデータがある場合に表示します。',
    unavailable: '選択したセットには、紋章編成に対応する確認済みのルールがまだありません。',
    interfaceNote: 'この案内は日本語です。編成ツールの全機能の表示言語は英語とベトナム語です。',
  },
  'zh-tw': {
    title: '聯盟戰棋 TFT 紋章陣容規劃 | MetaTFT',
    description: '依照手上的紋章規劃聯盟戰棋陣容。支援重複紋章，可比較持有者、羈絆門檻與 5 至 10 級的棋盤。',
    breadcrumbsLabel: '頁面位置',
    instructionsHeading: '如何規劃陣容',
    instructions: '依序加入手上的每個紋章，包括重複的紋章，再選擇目標等級。你也可以指定想保留的英雄、主力角色和手上的裝備。工具會列出能裝備紋章的英雄，以及達成的羈絆門檻。比較方案並查看升級時的變化，最後在隊伍規劃器開啟選定的棋盤。',
    dataHeading: '資料適用範圍',
    data: '建議依據該賽季已核對的規則。若正式服已更新，請先確認工具採用的版本。分數反映陣容在遊戲機制下的適配程度。只有符合條件的資料才會顯示為積分對戰統計。',
    unavailable: '目前選擇的賽季還沒有適用於紋章規劃的已驗證規則。',
    interfaceNote: '本指南提供繁體中文。規劃工具的完整介面提供英文與越南文。',
  },
  th: {
    title: 'TFT วางแผนทีมตามตราสัญลักษณ์ | MetaTFT',
    description: 'จัดทีม TFT จากตราสัญลักษณ์ที่มี รวมถึงตราที่ซ้ำกัน เปรียบเทียบผู้ถือ เกณฑ์เปิดใช้งานคุณสมบัติ และบอร์ดเลเวล 5–10',
    breadcrumbsLabel: 'ตำแหน่งหน้าปัจจุบัน',
    instructionsHeading: 'วิธีวางแผนทีม',
    instructions: 'เพิ่มตราสัญลักษณ์ที่มีทีละชิ้น รวมถึงชิ้นที่ซ้ำกัน แล้วเลือกเลเวลเป้าหมาย คุณระบุแชมเปี้ยนที่อยากเก็บไว้ ตัวทำดาเมจหลัก และไอเทมที่มีได้ เครื่องมือจะแนะนำตัวที่ใส่ตราได้และแสดงเกณฑ์ของคุณสมบัติที่เปิดใช้งาน จากนั้นเปรียบเทียบแผน ดูการเปลี่ยนแปลงเมื่อเพิ่มเลเวล และเปิดบอร์ดที่เลือกในตัวจัดทีม',
    dataHeading: 'ขอบเขตของข้อมูล',
    data: 'คำแนะนำอิงกฎที่ตรวจสอบแล้วของเซ็ตนั้น หากแพตช์ปัจจุบันใหม่กว่า ให้ตรวจสอบเวอร์ชันที่เครื่องมือใช้ก่อน คะแนนแสดงความเหมาะสมของทีมตามกลไกเกม สถิติแรงก์จะแสดงเมื่อมีข้อมูลที่ตรงตามเงื่อนไข',
    unavailable: 'ยังไม่มีกฎที่ตรวจสอบแล้วสำหรับวางแผนทีมตามตราสัญลักษณ์ในเซ็ตที่เลือก',
    interfaceNote: 'คำแนะนำหน้านี้เป็นภาษาไทย ส่วนหน้าจอเครื่องมือแบบเต็มมีภาษาอังกฤษและภาษาเวียดนาม',
  },
  id: {
    title: 'TFT perencana tim berdasarkan emblem | MetaTFT',
    description: 'Rancang tim TFT dari emblem yang kamu punya, termasuk salinan. Bandingkan pemegang emblem, ambang trait, dan formasi level 5–10.',
    breadcrumbsLabel: 'Jalur navigasi',
    instructionsHeading: 'Cara merancang tim',
    instructions: 'Tambahkan setiap emblem yang kamu punya, termasuk salinan, lalu pilih level target. Kamu juga dapat menentukan champion yang ingin dipertahankan, carry pilihan, dan item yang tersedia. Alat ini menunjukkan siapa yang dapat memakai emblem dan ambang trait yang aktif. Bandingkan pilihan, lihat perubahan saat naik level, lalu buka formasi di pembuat tim.',
    dataHeading: 'Cakupan data',
    data: 'Rekomendasi memakai aturan set yang telah diperiksa. Jika patch live lebih baru, lihat patch yang dipakai alat sebelum mengikuti rekomendasi. Skor menunjukkan kecocokan formasi berdasarkan mekanik permainan. Statistik ranked hanya tampil jika datanya memenuhi syarat.',
    unavailable: 'Set yang dipilih belum memiliki aturan terverifikasi yang kompatibel dengan perencana emblem.',
    interfaceNote: 'Panduan ini tersedia dalam bahasa Indonesia. Antarmuka perencana lengkap tersedia dalam bahasa Inggris dan Vietnam.',
  },
  'pt-br': {
    title: 'TFT Planejador de equipes com emblemas | MetaTFT',
    description: 'Planeje equipes de TFT com os seus emblemas, inclusive repetidos. Compare portadores, ativações de características e formações dos níveis 5 a 10.',
    breadcrumbsLabel: 'Caminho de navegação',
    instructionsHeading: 'Como planejar uma equipe',
    instructions: 'Adicione todos os emblemas disponíveis, inclusive os repetidos, e escolha o nível desejado. Você pode indicar campeões para manter, um carregador de preferência e os itens que já possui. Veja quem pode equipar cada emblema e quais características serão ativadas. Compare as opções, confira as mudanças a cada nível e abra a formação escolhida no montador de equipes.',
    dataHeading: 'Cobertura dos dados',
    data: 'As recomendações seguem as regras verificadas do conjunto. Se o jogo estiver em uma atualização mais recente, confira a versão usada pela ferramenta. A pontuação avalia a formação pelas mecânicas do jogo. Estatísticas de partidas ranqueadas só aparecem quando os dados atendem aos critérios.',
    unavailable: 'O conjunto selecionado ainda não possui regras verificadas compatíveis com o planejador.',
    interfaceNote: 'Este guia está em português. A interface completa do planejador está disponível em inglês e vietnamita.',
  },
  es: {
    title: 'TFT Planificador de equipos con emblemas | MetaTFT',
    description: 'Planifica equipos de TFT con los emblemas que tienes, incluidos los repetidos. Compara portadores, umbrales de rasgos y formaciones de nivel 5 a 10.',
    breadcrumbsLabel: 'Ruta de navegación',
    instructionsHeading: 'Cómo planificar un equipo',
    instructions: 'Añade cada emblema que tengas, incluidas las copias, y elige el nivel objetivo. También puedes indicar qué campeones conservar, tu campeón principal y los objetos disponibles. La herramienta propone portadores válidos e indica los umbrales de rasgos que se activan. Compara planes, revisa los cambios al subir de nivel y abre el tablero en el creador de equipos.',
    dataHeading: 'Alcance de los datos',
    data: 'Las recomendaciones siguen las reglas verificadas del set. Si hay un parche más reciente en el juego, comprueba la versión que usa la herramienta. La puntuación valora el tablero según las mecánicas del juego. Las estadísticas de partidas clasificatorias se muestran cuando los datos cumplen los requisitos.',
    unavailable: 'El set seleccionado aún no tiene reglas verificadas compatibles con el planificador de emblemas.',
    interfaceNote: 'Esta guía está en español. La interfaz completa del planificador está disponible en inglés y vietnamita.',
  },
};
