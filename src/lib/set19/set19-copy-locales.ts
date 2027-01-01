/**
 * Set 19 page copy for the site's extra locales (VI/EN live in set19-copy.ts). Our own UI wording;
 * the set name and the "Prismatic Quests" term follow Riot's localized Set 19 overview articles
 * (ko 프리즘 투어 / 프리즘 퀘스트, ja プリズムツアー / プリズムクエスト, zh-tw 稜鏡巡演 / 稜鏡任務,
 * th Prismatic Tour / ภารกิจระดับ Prismatic, pt-br Turnê Prismática / Missões Prismáticas,
 * es Tour Prismático / Misiones prismáticas; Riot has no Indonesian article, so id keeps English names).
 */
import type { SiteLang } from '../seo/site-config';
import type { Set19SeoCopy } from './set19-copy';

export const SET19_SEO_COPY_EXTRA: Partial<Record<SiteLang, Set19SeoCopy>> = {
  ko: {
    title: '롤토체스 시즌 19 프리즘 투어: 해금 챔피언 & 출시일',
    description: (locked) =>
      `롤토체스 시즌 19 프리즘 투어 2026년 12월 2일 출시: 해금 챔피언 ${locked}명의 조건, 프리즘 퀘스트, K/DA·펜타킬·Heartsteel 밴드 시너지.`,
    h1: '롤토체스 시즌 19: 프리즘 투어',
    intro: (units, locked) =>
      `롤토체스 시즌 19 프리즘 투어는 음악 축제를 테마로 2026년 12월 2일 출시됩니다. 이번 시즌에는 유닛 ${units}개가 있으며, 그중 ${locked}명은 게임 중 퀘스트를 완료해야 해금됩니다. 이 페이지에서 모든 해금 조건을 확인하고 진행 상황을 체크할 수 있습니다.`,
    provisional: '해금 조건은 현재 PBE(테스트 서버) 데이터 기준이며, 아직 라이엇의 19.1 패치 노트가 아니므로 이후 패치에서 바뀔 수 있습니다.',
    unlockHeading: '시즌 19 챔피언 해금 조건',
    unlockLead: '퀘스트를 완료하면 다음 상점 새로고침에 해당 챔피언이 등장합니다.',
    costLabel: (c) => `${c}골드`,
    newHeading: '시즌 19의 새로운 점',
    new: [
      { title: '해금 챔피언', text: '일부 챔피언은 게임 중 퀘스트를 완료해야 상점에 등장합니다.' },
      { title: '프리즘 퀘스트', text: '증강으로 얻는 희귀한 시너지 퀘스트로, 완료하면 해당 시너지의 프리즘 단계가 열립니다.' },
      { title: '다이내믹 음악', text: '보드 위의 밴드마다 전투 음악에 한 겹씩 더해집니다.' },
    ],
    bandsHeading: '밴드 시너지',
    moreHeading: '더 보기',
    compsLink: '시즌 19 덱',
    articleLink: '기사: 롤토체스 시즌 19 프리즘 투어 (베트남어)',
    itemListName: '롤토체스 시즌 19 해금 챔피언',
  },
  ja: {
    title: 'TFT セット19 プリズムツアー: 解放チャンピオンと実装日',
    description: (locked) =>
      `TFT セット19 プリズムツアーは2026年12月2日実装: 解放が必要な${locked}体のチャンピオンの条件、プリズムクエスト、K/DA・Pentakill・Heartsteelのバンド特性。`,
    h1: 'TFT セット19: プリズムツアー',
    intro: (units, locked) =>
      `TFT セット19 プリズムツアーは音楽フェスがテーマで、2026年12月2日に実装されます。ユニットは${units}体で、そのうち${locked}体は試合中のクエストを達成すると解放されます。このページでは全チャンピオンの解放条件を確認し、進行状況を記録できます。`,
    provisional: '解放条件は現在のPBE（テストサーバー）のデータに基づいており、まだRiotの19.1パッチノートではないため、今後のパッチで変わる可能性があります。',
    unlockHeading: 'セット19 チャンピオン解放条件',
    unlockLead: 'クエストを達成すると、次のショップ更新でそのチャンピオンが出現します。',
    costLabel: (c) => `${c}コスト`,
    newHeading: 'セット19の新要素',
    new: [
      { title: '解放チャンピオン', text: '一部のチャンピオンは試合中にクエストを達成するとショップに出現します。' },
      { title: 'プリズムクエスト', text: 'オーグメントから得られる珍しい特性クエスト。達成するとその特性のプリズム段階が発動します。' },
      { title: 'ダイナミックBGM', text: '盤面のバンドごとに戦闘BGMのパートが重なっていきます。' },
    ],
    bandsHeading: 'バンド特性',
    moreHeading: 'もっと見る',
    compsLink: 'セット19の構成',
    articleLink: '記事: TFT セット19 プリズムツアー（ベトナム語）',
    itemListName: 'TFT セット19 解放が必要なチャンピオン',
  },
  'zh-tw': {
    title: '聯盟戰棋 S19「稜鏡巡演」：解鎖英雄與上線日期',
    description: (locked) =>
      `聯盟戰棋 S19「稜鏡巡演」於 2026 年 12 月 2 日上線：${locked} 名需解鎖英雄的條件、稜鏡任務，以及 K/DA、殺五社、心鋼之聲等樂團羈絆。`,
    h1: '聯盟戰棋 S19：稜鏡巡演',
    intro: (units, locked) =>
      `聯盟戰棋 S19「稜鏡巡演」以音樂祭為主題，將於 2026 年 12 月 2 日上線。本季共有 ${units} 個單位，其中 ${locked} 名英雄需在對戰中完成任務才能解鎖。本頁列出所有解鎖條件，並讓你記錄自己的進度。`,
    provisional: '解鎖條件依據目前 PBE（測試伺服器）資料，尚非 Riot 的 19.1 版本更新資訊，之後的版本可能會調整。',
    unlockHeading: 'S19 英雄解鎖條件',
    unlockLead: '完成任務後，該英雄會在下一次刷新商店時出現。',
    costLabel: (c) => `${c} 費`,
    newHeading: 'S19 新內容',
    new: [
      { title: '解鎖英雄', text: '部分英雄要在對戰中完成任務後才會出現在商店。' },
      { title: '稜鏡任務', text: '從增幅裝置取得的稀有羈絆任務，完成後即可開啟該羈絆的稜鏡階段。' },
      { title: '動態音樂', text: '棋盤上的每個樂團都會為戰鬥音樂加上一層旋律。' },
    ],
    bandsHeading: '樂團羈絆',
    moreHeading: '更多內容',
    compsLink: 'S19 陣容',
    articleLink: '文章：聯盟戰棋 S19 稜鏡巡演（越南文）',
    itemListName: '聯盟戰棋 S19 需解鎖的英雄',
  },
  th: {
    title: 'TFT เซ็ต 19 Prismatic Tour: แชมเปี้ยนที่ต้องปลดล็อกและวันเปิดตัว',
    description: (locked) =>
      `TFT เซ็ต 19 Prismatic Tour เปิดตัว 2 ธ.ค. 2026: เงื่อนไขปลดล็อกแชมเปี้ยน ${locked} ตัว ภารกิจระดับ Prismatic และเทรตวง K/DA, Pentakill, Heartsteel`,
    h1: 'TFT เซ็ต 19: Prismatic Tour',
    intro: (units, locked) =>
      `TFT เซ็ต 19 Prismatic Tour มาในธีมเทศกาลดนตรีและเปิดตัววันที่ 2 ธ.ค. 2026 เซ็ตนี้มี ${units} ยูนิต โดย ${locked} ตัวต้องปลดล็อกด้วยภารกิจระหว่างเกม หน้านี้รวมเงื่อนไขปลดล็อกทั้งหมดและให้คุณติดตามความคืบหน้าได้`,
    provisional: 'เงื่อนไขปลดล็อกอ้างอิงข้อมูลเซิร์ฟเวอร์ทดสอบ (PBE) ปัจจุบัน ยังไม่ใช่แพตช์โน้ต 19.1 ของ Riot และอาจเปลี่ยนในแพตช์ถัดไป',
    unlockHeading: 'เงื่อนไขปลดล็อกแชมเปี้ยนเซ็ต 19',
    unlockLead: 'เมื่อทำภารกิจสำเร็จ แชมเปี้ยนจะปรากฏในการรีเฟรชร้านค้าครั้งถัดไป',
    costLabel: (c) => `${c} โกลด์`,
    newHeading: 'มีอะไรใหม่ในเซ็ต 19',
    new: [
      { title: 'แชมเปี้ยนที่ต้องปลดล็อก', text: 'แชมเปี้ยนบางตัวจะเข้าร้านค้าก็ต่อเมื่อคุณทำภารกิจในเกมสำเร็จ' },
      { title: 'ภารกิจระดับ Prismatic', text: 'ภารกิจเทรตที่หายากซึ่งได้จากออคเมนต์ ทำสำเร็จแล้วจะเปิดระดับ Prismatic ของเทรตนั้น' },
      { title: 'เพลงแบบไดนามิก', text: 'แต่ละวงบนบอร์ดจะเพิ่มเลเยอร์ให้เพลงระหว่างการต่อสู้' },
    ],
    bandsHeading: 'เทรตวงดนตรี',
    moreHeading: 'ดูเพิ่มเติม',
    compsLink: 'คอมพ์เซ็ต 19',
    articleLink: 'บทความ: TFT เซ็ต 19 Prismatic Tour (ภาษาเวียดนาม)',
    itemListName: 'แชมเปี้ยนที่ต้องปลดล็อกใน TFT เซ็ต 19',
  },
  id: {
    title: 'TFT Set 19 Prismatic Tour: Champion Unlock & Tanggal Rilis',
    description: (locked) =>
      `TFT Set 19 Prismatic Tour rilis 2 Desember 2026: syarat unlock ${locked} champion, Prismatic Quest, dan trait band K/DA, Pentakill, Heartsteel.`,
    h1: 'TFT Set 19: Prismatic Tour',
    intro: (units, locked) =>
      `TFT Set 19 Prismatic Tour bertema festival musik dan rilis pada 2 Desember 2026. Set ini punya ${units} unit, ${locked} di antaranya harus di-unlock lewat quest di dalam game. Halaman ini memuat semua syarat unlock dan bisa kamu pakai untuk mencatat progres.`,
    provisional: 'Syarat unlock mengikuti data server uji (PBE) saat ini, belum patch notes 19.1 dari Riot, dan bisa berubah di patch berikutnya.',
    unlockHeading: 'Syarat unlock champion Set 19',
    unlockLead: 'Selesaikan quest-nya dan champion akan muncul di refresh toko berikutnya.',
    costLabel: (c) => `${c} gold`,
    newHeading: 'Yang baru di Set 19',
    new: [
      { title: 'Champion unlock', text: 'Beberapa champion baru masuk toko setelah kamu menyelesaikan quest-nya di dalam game.' },
      { title: 'Prismatic Quest', text: 'Quest trait langka dari Augment; selesaikan untuk membuka tier Prismatic trait tersebut.' },
      { title: 'Musik dinamis', text: 'Setiap band di board menambah satu lapisan ke musik pertarungan.' },
    ],
    bandsHeading: 'Trait band',
    moreHeading: 'Lainnya',
    compsLink: 'Comp Set 19',
    articleLink: 'Artikel: TFT Set 19 Prismatic Tour (bahasa Vietnam)',
    itemListName: 'Champion yang harus di-unlock di TFT Set 19',
  },
  'pt-br': {
    title: 'TFT Set 19 Turnê Prismática: Campeões Desbloqueáveis e Lançamento',
    description: (locked) =>
      `TFT Set 19: Turnê Prismática chega em 2 de dezembro de 2026: condições de desbloqueio dos ${locked} campeões bloqueados, Missões Prismáticas e as bandas K/DA, Pentakill e Heartsteel.`,
    h1: 'TFT Set 19: Turnê Prismática',
    intro: (units, locked) =>
      `O TFT Set 19, Turnê Prismática, chega em 2 de dezembro de 2026 com tema de festival de música. O set tem ${units} unidades, e ${locked} delas precisam ser desbloqueadas com uma missão durante a partida. Esta página lista todas as condições de desbloqueio e permite acompanhar seu progresso.`,
    provisional: 'As condições de desbloqueio seguem os dados atuais do servidor de testes (PBE), ainda não as notas da atualização 19.1 da Riot, e podem mudar em atualizações futuras.',
    unlockHeading: 'Condições de desbloqueio dos campeões do Set 19',
    unlockLead: 'Conclua a missão e o campeão aparece na próxima atualização da loja.',
    costLabel: (c) => `custo ${c}`,
    newHeading: 'Novidades do Set 19',
    new: [
      { title: 'Campeões desbloqueáveis', text: 'Alguns campeões só entram na sua loja depois que você conclui a missão deles na partida.' },
      { title: 'Missões Prismáticas', text: 'Uma missão rara de Característica obtida por Aprimoramento; ao concluí-la, você ganha o nível Prismático da Característica.' },
      { title: 'Música dinâmica', text: 'Cada banda no tabuleiro adiciona uma camada à música do combate.' },
    ],
    bandsHeading: 'Características de banda',
    moreHeading: 'Mais',
    compsLink: 'Comps do Set 19',
    articleLink: 'Artigo: TFT Set 19 Turnê Prismática (em vietnamita)',
    itemListName: 'Campeões que você precisa desbloquear no TFT Set 19',
  },
  es: {
    title: 'TFT Set 19 Tour Prismático: campeones desbloqueables y lanzamiento',
    description: (locked) =>
      `El Set 19 de TFT, Tour Prismático, llega el 2 de diciembre de 2026: condiciones de desbloqueo de ${locked} campeones bloqueados, Misiones prismáticas y las bandas K/DA, Pentakill y Heartsteel.`,
    h1: 'Set 19 de TFT: Tour Prismático',
    intro: (units, locked) =>
      `El Set 19 de TFT, Tour Prismático, llega el 2 de diciembre de 2026 con temática de festival de música. El set tiene ${units} unidades y ${locked} de ellas se desbloquean con una misión durante la partida. Esta página reúne todas las condiciones de desbloqueo y te permite seguir tu progreso.`,
    provisional: 'Las condiciones de desbloqueo siguen los datos actuales del servidor de pruebas (PBE), todavía no las notas del parche 19.1 de Riot, y pueden cambiar en parches posteriores.',
    unlockHeading: 'Condiciones de desbloqueo de campeones del Set 19',
    unlockLead: 'Completa la misión y el campeón aparecerá en la siguiente actualización de la tienda.',
    costLabel: (c) => `costo ${c}`,
    newHeading: 'Novedades del Set 19',
    new: [
      { title: 'Campeones desbloqueables', text: 'Algunos campeones solo entran en tu tienda después de completar su misión en la partida.' },
      { title: 'Misiones prismáticas', text: 'Una misión de rasgo poco común que obtienes de un Aumento; al completarla, consigues el nivel prismático de ese rasgo.' },
      { title: 'Música dinámica', text: 'Cada banda del tablero añade una capa a la música de combate.' },
    ],
    bandsHeading: 'Rasgos de banda',
    moreHeading: 'Más',
    compsLink: 'Comps del Set 19',
    articleLink: 'Artículo: Set 19 de TFT Tour Prismático (en vietnamita)',
    itemListName: 'Campeones que debes desbloquear en el Set 19 de TFT',
  },
};
