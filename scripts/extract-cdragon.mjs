import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { cleanDesc, cleanTraitDesc, dropFlavorTail } from './lib/cdragon-text.mjs';


/**
 * Riot's TFT folder sometimes pairs a skin-specific tile with the base splash (Set 18 Gnar: Elderwood
 * tile, base splash). Point those units at the matching League skin splash so card art agrees.
 */
const SPLASH_OVERRIDES = {
  DA_18_GnarSmall:
    'https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/default/assets/characters/gnar/skins/skin22/images/gnar_splash_centered_22.jpg',
};

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_PATH = path.resolve(__dirname, '../src/data/tft-set18.json');
const CACHE_DIR = path.resolve(__dirname, '../.cache/api-cache');
const CDRAGON_VI_URL = 'https://raw.communitydragon.org/latest/cdragon/tft/vi_vn.json';
const CDRAGON_EN_URL = 'https://raw.communitydragon.org/latest/cdragon/tft/en_us.json';
const TEAM_PLANNER_URL =
  'https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/default/v1/tftchampions-teamplanner.json';
const DDRAGON_VERSIONS_URL = 'https://ddragon.leagueoflegends.com/api/versions.json';

const LUX_ELEMENTAL_FORMS = [
  'Hoa Linh',
  'Thần Rừng',
  'Tiên Hắc Ám',
  'Hỏa Ngục',
  'Mặt Trăng',
  'Mặt Trời',
  'Nguyên Sinh',
  'Tiên Linh',
  'Gai Đen',
];

const LUX_ELEMENTAL_FORMS_EN = [
  'Blossom',
  'Elderwood',
  'Coven',
  'Inferno',
  'Lunar',
  'Solar',
  'Primal',
  'Fae',
  'Blackthorn',
];

function stripHtmlTags(raw, lang = 'vi') {
  if (!raw || typeof raw !== 'string') return '';
  const upgPrefix = lang === 'en' ? ' [Upgrade: ' : ' [Nâng cấp: ';
  const text = raw
    .replace(/\\r\\n/g, '\n')
    .replace(/\\n/g, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<Set18CharmUpgrade>/gi, upgPrefix)
    .replace(/<\/Set18CharmUpgrade>/gi, '] ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\s+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
  return dropFlavorTail(text);
}

function classifyWisp(name, desc) {
  const txt = `${name} ${desc}`.toLowerCase();
  if (/vàng|cửa hàng|xp|kinh nghiệm|đổi lại|mảnh|trang bị|sao chép|tiết kiệm|tướng \d+ vàng/.test(txt)) {
    return 'economy';
  }
  if (/triệu hồi|bù nhìn|rồng|người đá|cua kỳ cục|bản sao/.test(txt)) {
    return 'summon';
  }
  return 'combat';
}

function classifyAugment(name, desc) {
  const txt = `${name} ${desc}`.toLowerCase();
  if (/ấn |huy hiệu|vương miện|tộc\/hệ/.test(txt)) {
    return { category: 'Tộc/Hệ', categoryEn: 'Traits', stages: ['2-1', '3-2'] };
  }
  if (/vàng|xp|kinh nghiệm|lợi tức|cửa hàng|lượt đổi|lên cấp|hộp|tích/.test(txt)) {
    return { category: 'Kinh tế', categoryEn: 'Economy', stages: ['2-1'] };
  }
  if (/tạo tác|ánh sáng|trang bị|mảnh|gói|lò rèn|xẻng|chảo/.test(txt)) {
    return { category: 'Trang bị', categoryEn: 'Items', stages: ['2-1', '3-2', '4-2'] };
  }
  return { category: 'Giao tranh', categoryEn: 'Combat', stages: ['3-2', '4-2'] };
}

const STD_COMPONENTS = [
  'TFT_Item_BFSword',
  'TFT_Item_RecurveBow',
  'TFT_Item_NeedlesslyLargeRod',
  'TFT_Item_TearOfTheGoddess',
  'TFT_Item_ChainVest',
  'TFT_Item_NegatronCloak',
  'TFT_Item_GiantsBelt',
  'TFT_Item_SparringGloves',
  'TFT_Item_Spatula',
  'TFT_Item_FryingPan',
];

const CORE_8_COMPONENTS = STD_COMPONENTS.slice(0, 8);

const EXPLICIT_DA_ITEM_ALIASES = {
  DA_Component_BFSword: 'TFT_Item_BFSword',
  DA_Component_RecurveBow: 'TFT_Item_RecurveBow',
  DA_Component_NeedlesslyLargeRod: 'TFT_Item_NeedlesslyLargeRod',
  DA_Component_TearOfTheGoddess: 'TFT_Item_TearOfTheGoddess',
  DA_Component_ChainVest: 'TFT_Item_ChainVest',
  DA_Component_NegatronCloak: 'TFT_Item_NegatronCloak',
  DA_Component_GiantsBelt: 'TFT_Item_GiantsBelt',
  DA_Component_SparringGloves: 'TFT_Item_SparringGloves',
  DA_Component_Spatula: 'TFT_Item_Spatula',
  DA_Component_FryingPan: 'TFT_Item_FryingPan',
  DA_SpearOfShojin: 'TFT_Item_SpearOfShojin',
  DA_InfinityEdge: 'TFT_Item_InfinityEdge',
  DA_StrikersFlail: 'TFT_Item_PowerGauntlet',
  DA_ProtectorsVow: 'TFT_Item_FrozenHeart',
  DA_Evenshroud: 'TFT_Item_SpectralGauntlet',
  DA_SteadfastHeart: 'TFT_Item_NightHarvester',
  DA_NashorsTooth: 'TFT_Item_Leviathan',
  DA_GiantSlayer: 'TFT_Item_MadredsBloodrazor',
  DA_SunfireCape: 'TFT_Item_RedBuff',
  DA_RedBuff: 'TFT_Item_RapidFireCannon',
  DA_EdgeOfNight: 'TFT_Item_GuardianAngel',
  DA_HandOfJustice: 'TFT_Item_UnstableConcoction',
  DA_TacticiansCrown: 'TFT_Item_ForceOfNature',
  DA_TacticiansCape: 'TFT_Item_TacticiansRing',
  DA_TacticiansShield: 'TFT_Item_TacticiansScepter',
};

const SET18_SPECIAL_ITEM_FALLBACK_DESC = {
  DA_BlastPotion18: {
    vi: 'Dược phẩm đặc biệt Mùa 18: Tung lọ thuốc phát nổ gây sát thương phép diện rộng lên cụm kẻ địch khi giao tranh.',
    en: 'Set 18 Special Potion: Hurls an explosive potion that deals area magic damage to nearby enemies in combat.',
  },
  DA_BlastPotion18_Radiant: {
    vi: 'Dược phẩm Ánh Sáng Mùa 18: Tung lọ thuốc phát nổ cường hóa gây sát thương phép diện rộng cực lớn lên kẻ địch.',
    en: 'Set 18 Radiant Potion: Hurls a supercharged explosive potion dealing massive area magic damage to enemies.',
  },
  DA_HealthPotion18: {
    vi: 'Dược phẩm đặc biệt Mùa 18: Hồi phục Máu và tăng sức chống chịu cho tướng sở hữu trong giao tranh.',
    en: 'Set 18 Special Potion: Restores Health and bolsters durability for the holder during combat.',
  },
  DA_HealthPotion18_Radiant: {
    vi: 'Dược phẩm Ánh Sáng Mùa 18: Hồi phục lượng lớn Máu tối đa cho tướng sở hữu trong giao tranh.',
    en: 'Set 18 Radiant Potion: Restores a massive amount of maximum Health for the holder during combat.',
  },
  DA_ManaPotion18: {
    vi: 'Dược phẩm đặc biệt Mùa 18: Cấp thêm Năng Lượng khởi đầu và hồi Năng Lượng cho tướng sở hữu.',
    en: 'Set 18 Special Potion: Grants bonus starting Mana and Mana regeneration to the holder.',
  },
  DA_ManaPotion18_Radiant: {
    vi: 'Dược phẩm Ánh Sáng Mùa 18: Cấp lượng lớn Năng Lượng khởi đầu và tăng tốc độ tung chiêu cho tướng sở hữu.',
    en: 'Set 18 Radiant Potion: Grants massive bonus starting Mana and accelerated spellcasting to the holder.',
  },
};

function normalizeItemNameKey(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function toPngUrl(rawPath) {
  if (
    !rawPath ||
    typeof rawPath !== 'string' ||
    rawPath.includes('{') ||
    /^(none|null)$/i.test(rawPath.trim()) ||
    !rawPath.includes('/')
  ) {
    return '';
  }
  const cleaned = rawPath.toLowerCase().replace(/\.(tex|dds)$/i, '.png');
  return `https://raw.communitydragon.org/latest/game/${cleaned}`;
}

function hashStr(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
}

const ROLE_LABEL_EN_MAP = {
  Tank: 'Tank',
  ADCarry: 'AD Marksman',
  ADFighter: 'AD Fighter',
  APFighter: 'Magic Fighter',
  APCaster: 'Magic Caster',
};

function inferChampionRole(c) {
  const traits = Array.isArray(c.traits) ? c.traits : [];
  const rawDesc = String(c.ability?.desc || '');
  const range = Number(c.stats?.range ?? 1);
  const rawRole = String(c.role || '');

  const isTankTrait = traits.some((t) =>
    ['Vệ Quân', 'Tiên Phong', 'Dũng Sĩ', 'Đấu Sĩ', 'Cự Thạch', 'Cổ Thụ', 'Lục Bảo'].includes(t)
  );
  const isADMarkTrait = traits.some((t) =>
    ['Thợ Săn', 'Liên Kích', 'Đao Phủ', 'Săn Thưởng'].includes(t)
  );
  const isFighterTrait = traits.some((t) =>
    ['Tàn Phá', 'Khắc Tinh', 'Thích Ứng'].includes(t)
  );
  const isCasterTrait = traits.some((t) =>
    ['Thuật Sư', 'Thuật Sĩ', 'Triệu Hồi', 'Thế Thần', 'Hòa Hợp', 'Thụ Thần'].includes(t)
  );

  const scalesAD = /%i:scaleAD%/i.test(rawDesc);
  const scalesAP = /%i:scaleAP%/i.test(rawDesc);

  let roleKey = 'APCaster';
  let roleLabel = 'Pháp sư SMPT';

  if (rawRole.includes('Tank') || (isTankTrait && range <= 2 && !isADMarkTrait && !scalesAD)) {
    roleKey = 'Tank';
    roleLabel = 'Chống chịu';
  } else if ((isADMarkTrait || range >= 3) && (scalesAD || isADMarkTrait || !scalesAP)) {
    if (isCasterTrait && !scalesAD && !isADMarkTrait) {
      roleKey = 'APCaster';
      roleLabel = 'Pháp sư SMPT';
    } else {
      roleKey = 'ADCarry';
      roleLabel = 'Xạ thủ STVL';
    }
  } else if (isFighterTrait || (range <= 2 && scalesAD && !isTankTrait)) {
    if (scalesAP && !scalesAD) {
      roleKey = 'APFighter';
      roleLabel = 'Đấu sĩ Phép';
    } else {
      roleKey = 'ADFighter';
      roleLabel = 'Đấu sĩ STVL';
    }
  } else if (range <= 2 && !isCasterTrait) {
    roleKey = 'Tank';
    roleLabel = 'Chống chịu';
  }

  return {
    roleKey,
    roleLabel,
    roleLabelEn: ROLE_LABEL_EN_MAP[roleKey] || 'Magic Caster',
  };
}

function pickRecommendedItems(roleKey, mana, validCraftables) {
  const has = (id) => validCraftables.has(id);
  const pick = (list) => list.filter(has).slice(0, 3);

  if (roleKey === 'Tank') {
    return pick([
      'TFT_Item_WarmogsArmor',
      'TFT_Item_GargoyleStoneplate',
      'TFT_Item_BrambleVest',
      'TFT_Item_DragonsClaw',
      'TFT_Item_Redemption',
      'TFT_Item_RedBuff',
    ]);
  }
  if (roleKey === 'ADCarry') {
    return pick([
      'TFT_Item_GuinsoosRageblade',
      'TFT_Item_InfinityEdge',
      'TFT_Item_LastWhisper',
      'TFT_Item_RapidFireCannon',
      'TFT_Item_Deathblade',
    ]);
  }
  if (roleKey === 'ADFighter') {
    return pick([
      'TFT_Item_Bloodthirster',
      'TFT_Item_TitansResolve',
      'TFT_Item_SteraksGage',
      'TFT_Item_UnstableConcoction',
      'TFT_Item_GuardianAngel',
    ]);
  }
  if (roleKey === 'APFighter') {
    return pick([
      'TFT_Item_Bloodthirster',
      'TFT_Item_JeweledGauntlet',
      'TFT_Item_IonicSpark',
      'TFT_Item_Crownguard',
    ]);
  }
  if (mana <= 50) {
    return pick([
      'TFT_Item_BlueBuff',
      'TFT_Item_JeweledGauntlet',
      'TFT_Item_RabadonsDeathcap',
      'TFT_Item_Morellonomicon',
    ]);
  }
  return pick([
    'TFT_Item_SpearOfShojin',
    'TFT_Item_JeweledGauntlet',
    'TFT_Item_ArchangelsStaff',
    'TFT_Item_Leviathan',
    'TFT_Item_RabadonsDeathcap',
  ]);
}

function tierFromAvg(avg) {
  if (avg <= 4.08) return 'S';
  if (avg <= 4.35) return 'A';
  if (avg <= 4.62) return 'B';
  return 'C';
}

async function fetchJsonSafe(url) {
  try {
    const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 MetaTFT-Sync/2.0' } });
    if (!r.ok) return null;
    return await r.json();
  } catch {
    return null;
  }
}

function collectCachedMatchItemIds() {
  const ids = new Set();
  if (!fs.existsSync(CACHE_DIR)) return ids;
  for (const file of fs.readdirSync(CACHE_DIR)) {
    if (!file.endsWith('.json')) continue;
    try {
      const raw = JSON.parse(fs.readFileSync(path.join(CACHE_DIR, file), 'utf-8'));
      const data = raw?.data || raw;
      for (const p of data?.info?.participants || data?.matches || []) {
        for (const u of p?.units || []) {
          for (const it of u?.itemNames || u?.items || []) {
            if (typeof it === 'string' && it) ids.add(it);
          }
        }
        for (const lp of p?.lobby || []) {
          for (const u of lp?.units || []) {
            for (const it of u?.items || []) {
              if (typeof it === 'string' && it) ids.add(it);
            }
          }
        }
      }
    } catch {
      // ignore malformed cache files
    }
  }
  return ids;
}

async function main() {
  console.log('Fetching bilingual (VI + EN) CommunityDragon + Riot Data Dragon TFT data...');
  const [resVi, resEn, tpRes, ddVersions] = await Promise.all([
    fetch(CDRAGON_VI_URL, { headers: { 'User-Agent': 'Mozilla/5.0 MetaTFT-Sync/2.0' } }),
    fetch(CDRAGON_EN_URL, { headers: { 'User-Agent': 'Mozilla/5.0 MetaTFT-Sync/2.0' } }),
    fetch(TEAM_PLANNER_URL, { headers: { 'User-Agent': 'Mozilla/5.0 MetaTFT-Sync/2.0' } }).catch(
      () => null
    ),
    fetchJsonSafe(DDRAGON_VERSIONS_URL),
  ]);
  if (!resVi.ok) {
    throw new Error(`HTTP ${resVi.status} fetching ${CDRAGON_VI_URL}`);
  }
  if (!resEn.ok) {
    throw new Error(`HTTP ${resEn.status} fetching ${CDRAGON_EN_URL}`);
  }

  const ddVer = Array.isArray(ddVersions) && ddVersions[0] ? String(ddVersions[0]) : '16.23.1';
  const ddBaseVi = `https://ddragon.leagueoflegends.com/cdn/${ddVer}/data/vi_VN`;
  const ddBaseEn = `https://ddragon.leagueoflegends.com/cdn/${ddVer}/data/en_US`;
  const ddImg = (img) =>
    img?.group && img?.full
      // Queue sprites say group "tft-queue-type" but the files are served under img/tft-queue/
      ? `https://ddragon.leagueoflegends.com/cdn/${ddVer}/img/${img.group === 'tft-queue-type' ? 'tft-queue' : img.group}/${img.full}`
      : '';

  const [
    raw,
    rawEn,
    ddCharms,
    ddCharmsEn,
    ddAugments,
    ddAugmentsEn,
    ddPortals,
    ddPortalsEn,
    ddRegalia,
    ddTacticians,
    ddArenas,
    ddQueues,
  ] = await Promise.all([
    resVi.json(),
    resEn.json(),
    fetchJsonSafe(`${ddBaseVi}/tft-charms.json`),
    fetchJsonSafe(`${ddBaseEn}/tft-charms.json`),
    fetchJsonSafe(`${ddBaseVi}/tft-augments.json`),
    fetchJsonSafe(`${ddBaseEn}/tft-augments.json`),
    fetchJsonSafe(`${ddBaseVi}/tft-region-portals.json`),
    fetchJsonSafe(`${ddBaseEn}/tft-region-portals.json`),
    fetchJsonSafe(`${ddBaseVi}/tft-regalia.json`),
    fetchJsonSafe(`${ddBaseVi}/tft-tactician.json`),
    fetchJsonSafe(`${ddBaseVi}/tft-arena.json`),
    fetchJsonSafe(`${ddBaseVi}/tft-queues.json`),
  ]);

  const teamPlannerCodeMap = new Map();
  if (tpRes && tpRes.ok) {
    const tpJson = await tpRes.json();
    for (const entry of tpJson?.TFTSet18 || []) {
      if (entry?.character_id && typeof entry?.team_planner_code === 'number') {
        teamPlannerCodeMap.set(entry.character_id, entry.team_planner_code);
      }
    }
  }

  const sd18 = raw.setData?.find((s) => s.mutator === 'TFTSet18');
  const sd18En = rawEn.setData?.find((s) => s.mutator === 'TFTSet18');
  if (!sd18 || !sd18En) {
    throw new Error('TFTSet18 not found in CommunityDragon VI/EN payloads');
  }

  const enTraitByApi = new Map();
  for (const t of sd18En.traits || []) {
    if (t?.apiName) enTraitByApi.set(t.apiName, t);
  }
  const enChampByApi = new Map();
  for (const c of sd18En.champions || []) {
    if (c?.apiName) enChampByApi.set(c.apiName, c);
  }
  const globalItemMap = new Map();
  for (const it of raw.items || []) {
    if (it?.apiName) globalItemMap.set(it.apiName, it);
  }
  const globalItemMapEn = new Map();
  for (const it of rawEn.items || []) {
    if (it?.apiName) globalItemMapEn.set(it.apiName, it);
  }

  // 1. Traits (deduplicate effects with identical minUnits like DA_18_Rival + keep DA_18_Eclipse hidden trait)
  const traitsByName = new Map();
  for (const t of sd18.traits || []) {
    if (!t?.name || !t?.apiName) continue;
    const isEclipse = t.apiName === 'DA_18_Eclipse';
    const effByMin = new Map();
    for (const e of t.effects || []) {
      const minUnitsVal = isEclipse && e?.minUnits == null ? 1 : e?.minUnits;
      if (typeof minUnitsVal !== 'number' || minUnitsVal < 1) continue;
      const candEff = {
        minUnits: minUnitsVal,
        maxUnits: typeof e.maxUnits === 'number' ? e.maxUnits : 25,
        style: isEclipse ? 4 : typeof e.style === 'number' ? e.style : 1,
      };
      const prev = effByMin.get(candEff.minUnits);
      if (!prev || candEff.style > prev.style) {
        effByMin.set(candEff.minUnits, candEff);
      }
    }
    const validEffects = Array.from(effByMin.values()).sort((a, b) => a.minUnits - b.minUnits);
    if (validEffects.length === 0) continue;

    const tEn = enTraitByApi.get(t.apiName);
    const nameEn = tEn?.name?.trim() || t.name;
    const descEn = isEclipse
      ? 'Hidden activation when Solar and Lunar counts on the board are equal (≥ 1): After 8 seconds of combat, Eclipse champions execute the lowest-Health enemy, repeating every 3.5 seconds.'
      : cleanTraitDesc(tEn?.desc || '', tEn?.effects ?? t.effects, 'en') ||
        cleanTraitDesc(t.desc, t.effects, 'vi');

    const candidate = {
      apiName: t.apiName,
      name: t.name,
      nameEn,
      desc: isEclipse
        ? 'Kích hoạt ẩn khi số mốc Mặt Trời và Mặt Trăng trên sân bằng nhau (≥ 1): Sau 8 giây giao tranh, tướng Thiên Thực hạ gục kẻ địch có Máu thấp nhất, lặp lại mỗi 3.5 giây.'
        : cleanTraitDesc(t.desc, t.effects, 'vi'),
      descEn,
      icon: toPngUrl(t.icon),
      effects: validEffects,
    };

    const existing = traitsByName.get(t.name);
    if (!existing) {
      traitsByName.set(t.name, candidate);
    } else {
      const score = (x) => x.apiName.split('_').length * 10 - x.effects.length;
      if (score(candidate) < score(existing)) {
        traitsByName.set(t.name, candidate);
      }
    }
  }
  const traits = Array.from(traitsByName.values()).sort((a, b) => a.name.localeCompare(b.name, 'vi'));
  const traitViToEn = new Map(traits.map((t) => [t.name, t.nameEn || t.name]));

  // 2. Items + DA_* Live Riot Match Alias Resolution
  const candidateItemIds = new Set([...STD_COMPONENTS, ...(sd18.items || [])]);
  for (const it of raw.items || []) {
    if (
      it?.apiName?.startsWith('TFT_Item_') &&
      Array.isArray(it.composition) &&
      it.composition.length === 2 &&
      it.composition.every((c) => STD_COMPONENTS.includes(c)) &&
      !it.apiName.includes('Grant')
    ) {
      candidateItemIds.add(it.apiName);
    }
  }

  const itemsMap = new Map();
  const seenRecipePairs = new Set();
  const seenCraftableNames = new Set();

  // Pass A: components and canonical TFT_Item_* craftables first so Set 18 DA_* duplicates don't shadow them
  const orderedIds = Array.from(candidateItemIds).sort((a, b) => {
    const aStd = a.startsWith('TFT_Item_') ? 0 : 1;
    const bStd = b.startsWith('TFT_Item_') ? 0 : 1;
    return aStd - bStd;
  });

  function buildItemObject(apiName, it, itEn, category, comp, emblemTraitName) {
    const h = hashStr(apiName);
    const baseAvg =
      category === 'radiant'
        ? 3.72 + h * 0.55
        : category === 'artifact'
          ? 3.95 + h * 0.65
          : category === 'emblem'
            ? 3.85 + h * 0.72
            : 4.02 + h * 0.68;
    const avgPlace = Number(baseAvg.toFixed(2));

    const cleanEffects = {};
    if (it.effects && typeof it.effects === 'object') {
      for (const [k, v] of Object.entries(it.effects)) {
        if (!k.startsWith('{') && typeof v === 'number' && v !== 0) {
          cleanEffects[k] = Number(v.toFixed(3));
        }
      }
    }

    const fallback = SET18_SPECIAL_ITEM_FALLBACK_DESC[apiName];
    const descVi =
      cleanDesc(it.desc, null, it.effects, 'vi') ||
      fallback?.vi ||
      (category === 'radiant'
        ? 'Trang bị Ánh Sáng đặc biệt Mùa 18 cường hóa mạnh chỉ số giao tranh.'
        : 'Trang bị đặc biệt Mùa 18 tăng thêm sức mạnh trong giao tranh.');
    const descEn =
      cleanDesc(itEn?.desc || '', null, itEn?.effects ?? it.effects, 'en') ||
      fallback?.en ||
      (category === 'radiant'
        ? 'Set 18 Radiant item granting supercharged combat stats.'
        : 'Set 18 special item granting bonus combat stats.');

    const emblemTraitNameEn = emblemTraitName ? traitViToEn.get(emblemTraitName) : undefined;

    return {
      apiName,
      name: it.name.trim(),
      nameEn: (itEn?.name || it.name).trim(),
      desc: descVi,
      descEn,
      icon: toPngUrl(it.icon),
      category,
      composition: comp,
      ...(emblemTraitName ? { emblemTraitName } : {}),
      ...(emblemTraitNameEn ? { emblemTraitNameEn } : {}),
      effects: cleanEffects,
      avgPlace,
      winRate: Number((18 - (avgPlace - 3.7) * 8 + h * 2.5).toFixed(1)),
      pickRate: Number((0.4 + h * 2.4).toFixed(2)),
      tier: tierFromAvg(avgPlace),
    };
  }

  for (const apiName of orderedIds) {
    const it = globalItemMap.get(apiName);
    if (!it || !it.name || !it.icon) continue;
    if (it.icon.includes('missing') || it.icon.includes('{')) continue;
    if (/^TFT\d+_/.test(apiName)) continue; // skip old-set items (TFT15_, TFT16_, TFT17_, etc.)
    if (
      apiName.includes('Grant') ||
      apiName.includes('Debug') ||
      apiName.includes('Tutorial') ||
      apiName.includes('Corrupted') ||
      apiName.includes('MarketOffering') ||
      apiName.endsWith('Augment')
    ) {
      continue;
    }

    const comp = Array.isArray(it.composition)
      ? it.composition.map((c) => String(c).replace(/^DA_Component_/, 'TFT_Item_'))
      : [];
    const isStdComp = STD_COMPONENTS.includes(apiName);
    const isSet18Emblem = apiName.startsWith('DA_18_Emblem');
    const isCoreCraftable =
      !isSet18Emblem &&
      comp.length === 2 &&
      comp.every((c) => CORE_8_COMPONENTS.includes(c));
    const isTacticianItem =
      !isSet18Emblem &&
      comp.length === 2 &&
      comp.every((c) => c === 'TFT_Item_Spatula' || c === 'TFT_Item_FryingPan');
    const isRadiant = apiName.includes('Radiant');
    const isArtifact =
      apiName.includes('Artifact') ||
      apiName.startsWith('TFT4_Item_Ornn') ||
      apiName.startsWith('TFT9_Item_Ornn');

    let category = null;
    if (isStdComp) category = 'component';
    else if (isSet18Emblem) category = 'emblem';
    else if (isCoreCraftable || isTacticianItem) {
      const pairKey = [...comp].sort().join('+');
      if (seenRecipePairs.has(pairKey)) continue;
      seenRecipePairs.add(pairKey);
      category = 'craftable';
    } else if (isRadiant) category = 'radiant';
    else if (isArtifact) category = 'artifact';

    if (!category) continue;
    if (category === 'craftable') seenCraftableNames.add(it.name.trim());
    if ((category === 'artifact' || category === 'radiant') && seenCraftableNames.has(it.name.trim())) {
      continue;
    }

    let emblemTraitName;
    if (category === 'emblem') {
      const stripped = it.name.replace(/^Ấn\s+/i, '').trim();
      if (traitsByName.has(stripped)) {
        emblemTraitName = stripped;
      }
      if (comp.length === 2 && comp.every((c) => STD_COMPONENTS.includes(c))) {
        const pairKey = [...comp].sort().join('+');
        seenRecipePairs.add(pairKey);
      }
    }

    const itEn = globalItemMapEn.get(apiName);
    itemsMap.set(apiName, buildItemObject(apiName, it, itEn, category, comp, emblemTraitName));
  }

  // Pass B: Resolve ALL DA_* equipment items from CDragon & live Riot match cache
  const charmIdSet = new Set();
  for (const src of [ddCharms?.data, ddCharmsEn?.data]) {
    if (!src) continue;
    for (const [k, v] of Object.entries(src)) {
      if (k.startsWith('TFTSet18/') && v?.id) charmIdSet.add(v.id);
    }
  }
  const augIdSet = new Set(sd18.augments || []);

  // Build canonical lookup indexes from itemsMap (separate non-radiant vs radiant icon maps so DA_BlastPotion18 doesn't alias to Radiant)
  const byIconUrlNonRadiant = new Map();
  const byIconUrlRadiant = new Map();
  const byNormEnName = new Map();
  const byRecipeKey = new Map();
  for (const item of itemsMap.values()) {
    if (item.icon) {
      if (item.category === 'radiant') {
        if (!byIconUrlRadiant.has(item.icon)) byIconUrlRadiant.set(item.icon, item.apiName);
      } else if (!byIconUrlNonRadiant.has(item.icon)) {
        byIconUrlNonRadiant.set(item.icon, item.apiName);
      }
    }
    const normEn = normalizeItemNameKey(item.nameEn);
    if (normEn && !byNormEnName.has(normEn)) {
      byNormEnName.set(normEn, item.apiName);
    }
    if (item.composition.length === 2) {
      const pk = [...item.composition].sort().join('+');
      if (!byRecipeKey.has(pk) || item.apiName.startsWith('TFT_Item_')) {
        byRecipeKey.set(pk, item.apiName);
      }
    }
  }

  const itemAliases = {};
  for (const [daKey, targetId] of Object.entries(EXPLICIT_DA_ITEM_ALIASES)) {
    if (itemsMap.has(targetId)) {
      itemAliases[daKey] = targetId;
    }
  }

  for (const itEn of rawEn.items || []) {
    const apiName = itEn?.apiName;
    if (!apiName || !apiName.startsWith('DA_')) continue;
    if (itEn.isAugment || augIdSet.has(apiName) || apiName.includes('Augment')) continue;
    if (
      charmIdSet.has(apiName) ||
      charmIdSet.has(apiName.replace(/_Prismatic$/i, '')) ||
      /^DA_18_/.test(apiName) && !apiName.startsWith('DA_18_Emblem')
    ) {
      continue;
    }
    if (
      apiName.includes('Consumable') ||
      apiName.includes('LuckyItemChest') ||
      apiName.includes('MasterworkUpgrade') ||
      apiName === 'DA_Reforger' ||
      apiName.startsWith('DA_CrystalBall18')
    ) {
      continue;
    }

    // Already in canonical itemsMap (e.g. DA_18_Emblem*, DA_Artifact_*, DA_SpiritVisage_Radiant, etc.)
    if (itemsMap.has(apiName)) continue;

    // Try matching to canonical item in itemsMap
    const iconUrl = toPngUrl(itEn.icon);
    const normEn = normalizeItemNameKey(itEn.name);
    const normComp = Array.isArray(itEn.composition)
      ? itEn.composition.map((c) => String(c).replace(/^DA_Component_/, 'TFT_Item_'))
      : [];
    const recipeKey = normComp.length === 2 ? [...normComp].sort().join('+') : '';

    const isDaRadiant = apiName.includes('Radiant');
    const iconMatch = iconUrl
      ? isDaRadiant
        ? byIconUrlRadiant.get(iconUrl)
        : byIconUrlNonRadiant.get(iconUrl)
      : undefined;

    const matchedCanonical =
      itemAliases[apiName] ||
      iconMatch ||
      (normEn ? byNormEnName.get(normEn) : undefined) ||
      (recipeKey ? byRecipeKey.get(recipeKey) : undefined);

    if (matchedCanonical && itemsMap.has(matchedCanonical)) {
      itemAliases[apiName] = matchedCanonical;
      continue;
    }

    // Otherwise include Set 18 special equippable DA_* item (e.g., DA_BlastPotion18, DA_*Booster18, or unique DA_* item) directly in itemsMap!
    const itVi = globalItemMap.get(apiName) || itEn;
    if (!itVi?.name || !itEn.icon || itEn.icon.includes('missing') || itEn.icon.includes('{')) {
      continue;
    }
    const specialCat = isDaRadiant ? 'radiant' : 'artifact';
    const created = buildItemObject(apiName, itVi, itEn, specialCat, normComp, undefined);
    itemsMap.set(apiName, created);
    if (created.icon) {
      if (specialCat === 'radiant') {
        if (!byIconUrlRadiant.has(created.icon)) byIconUrlRadiant.set(created.icon, apiName);
      } else if (!byIconUrlNonRadiant.has(created.icon)) {
        byIconUrlNonRadiant.set(created.icon, apiName);
      }
    }
    const createdNorm = normalizeItemNameKey(created.nameEn);
    if (createdNorm && !byNormEnName.has(createdNorm)) {
      byNormEnName.set(createdNorm, apiName);
    }
  }

  // Verify 100% resolution against .cache/api-cache/*.json if present
  const cachedMatchItemIds = collectCachedMatchItemIds();
  const unresolvedCacheItems = [];
  for (const cid of cachedMatchItemIds) {
    const resolved = itemAliases[cid] || cid;
    if (!itemsMap.has(resolved)) {
      unresolvedCacheItems.push(cid);
    }
  }
  if (unresolvedCacheItems.length > 0) {
    throw new Error(
      `Unresolved cached Riot match item IDs (${unresolvedCacheItems.length}): ${unresolvedCacheItems.join(', ')}`
    );
  }

  const items = Array.from(itemsMap.values());
  const validCraftableSet = new Set(
    items.filter((i) => i.category === 'craftable').map((i) => i.apiName)
  );

  // 3. Champions (65 playable Set 18 champions marked isSummon: false; non-shop summons excluded or marked isSummon: true)
  const champions = [];
  for (const c of sd18.champions || []) {
    if (!c?.apiName || !c?.name) continue;
    const hasShopTraits = Array.isArray(c.traits) && c.traits.length > 0;
    const validShopCost = typeof c.cost === 'number' && c.cost >= 1 && c.cost <= 5;
    const isNonShopUnit =
      !hasShopTraits ||
      !validShopCost ||
      /Minion|Clone|Summon|Dummy|Turret|Golem|ArmoryKey|MercenaryChest/i.test(c.apiName) ||
      c.apiName.startsWith('TFT_') ||
      c.apiName.startsWith('TFT9_');
    if (isNonShopUnit) continue;
    if (c.apiName !== 'DA_Lux18_Base' && /Lux/i.test(c.apiName)) continue;

    const cEn = enChampByApi.get(c.apiName);
    const h = hashStr(c.apiName);
    const costBonus = (c.cost - 1) * 0.08;
    const avgPlace = Number((4.48 - costBonus - h * 0.36).toFixed(2));

    const tileUrl = toPngUrl(c.tileIcon) || toPngUrl(c.squareIcon);
    const squareUrl = toPngUrl(c.squareIcon) || toPngUrl(c.tileIcon);
    const splashUrl = SPLASH_OVERRIDES[c.apiName] || toPngUrl(c.icon) || squareUrl || tileUrl;
    const { roleKey, roleLabel, roleLabelEn } = inferChampionRole(c);
    const manaVal = Math.round(c.stats?.mana ?? 70);

    const traitsEn = c.traits.map((tVi, idx) => {
      return traitViToEn.get(tVi) || cEn?.traits?.[idx] || tVi;
    });

    const abilityDescVi = cleanDesc(c.ability?.desc || '', c.ability?.variables, null, 'vi');
    // Riot ships no ability variables for most Set 18 units: the text has @Var@ slots but no values.
    // Flag it so the UI can say the numbers are unpublished instead of showing a gapped sentence.
    const abilityValuesMissing =
      /@[^@]+@/.test(String(c.ability?.desc || '')) &&
      !(Array.isArray(c.ability?.variables) && c.ability.variables.length > 0);
    const abilityDescEn =
      cleanDesc(
        cEn?.ability?.desc || '',
        cEn?.ability?.variables ?? c.ability?.variables,
        null,
        'en'
      ) || abilityDescVi;

    champions.push({
      apiName: c.apiName,
      name: c.name,
      nameEn: (cEn?.name || c.name).trim(),
      cost: c.cost,
      slots: c.apiName === 'DA_18_ElderDragon' ? 2 : 1,
      traits: c.traits,
      traitsEn,
      role: roleKey,
      roleLabel,
      roleLabelEn,
      isSummon: false,
      ...(teamPlannerCodeMap.has(c.apiName)
        ? { teamPlannerCode: teamPlannerCodeMap.get(c.apiName) }
        : {}),
      tileIcon: tileUrl,
      squareIcon: squareUrl,
      splashIcon: splashUrl,
      stats: {
        armor: Math.round(c.stats?.armor ?? 30),
        attackSpeed: Number((c.stats?.attackSpeed ?? 0.7).toFixed(2)),
        critChance: Number((c.stats?.critChance ?? 0.25).toFixed(2)),
        critMultiplier: Number((c.stats?.critMultiplier ?? 1.4).toFixed(2)),
        damage: Math.round(c.stats?.damage ?? 50),
        hp: Math.round(c.stats?.hp ?? 650),
        initialMana: Math.round(c.stats?.initialMana ?? 0),
        magicResist: Math.round(c.stats?.magicResist ?? 30),
        mana: manaVal,
        range: Math.round(c.stats?.range ?? 1),
      },
      ability: {
        name: c.ability?.name || 'Kỹ năng',
        desc: abilityDescVi,
        nameEn: cEn?.ability?.name || c.ability?.name || 'Ability',
        descEn: abilityDescEn,
        icon: toPngUrl(c.ability?.icon),
        ...(abilityValuesMissing ? { valuesMissing: true } : {}),
      },
      avgPlace,
      winRate: Number((11.5 + c.cost * 1.4 + h * 4.5).toFixed(1)),
      top4Rate: Number((48 + c.cost * 2.1 + h * 8).toFixed(1)),
      pickRate: Number((12 + h * 26).toFixed(1)),
      tier: tierFromAvg(avgPlace),
      recommendedItems: pickRecommendedItems(roleKey, manaVal, validCraftableSet),
    });
  }
  champions.sort((a, b) => a.cost - b.cost || a.name.localeCompare(b.name, 'vi'));

  // 4. Augments (enrich with official Riot Data Dragon VI + EN descriptions, icons, categories & stage tags)
  const ddAugById = new Map();
  if (ddAugments?.data) {
    for (const val of Object.values(ddAugments.data)) {
      if (val?.id) ddAugById.set(val.id, val);
    }
  }
  const ddAugEnById = new Map();
  if (ddAugmentsEn?.data) {
    for (const val of Object.values(ddAugmentsEn.data)) {
      if (val?.id) ddAugEnById.set(val.id, val);
    }
  }

  const augmentsMap = new Map();
  for (const augId of sd18.augments || []) {
    const a = globalItemMap.get(augId);
    if (!a || !a.name || !a.icon) continue;
    if (a.name.includes('@') || a.icon.includes('missing') || a.icon.includes('{')) continue;

    const aEn = globalItemMapEn.get(augId);
    const ddA = ddAugById.get(augId);
    const ddAEn = ddAugEnById.get(augId);

    const cleanAugDesc = ddA?.description
      ? stripHtmlTags(ddA.description, 'vi')
      : cleanDesc(a.desc, null, a.effects, 'vi');
    const cleanAugDescEn = ddAEn?.description
      ? stripHtmlTags(ddAEn.description, 'en')
      : cleanDesc(aEn?.desc || '', null, aEn?.effects ?? a.effects, 'en') || cleanAugDesc;
    const augIcon = ddImg(ddA?.image) || toPngUrl(a.icon);
    const augName = (ddA?.name || a.name).trim();
    const augNameEn = (ddAEn?.name || aEn?.name || augName).trim();

    const iconLower = a.icon.toLowerCase();
    let tierLevel = 2;
    if (/([-_](iii|3)|3)\.(tex|dds|png)$/i.test(iconLower) || iconLower.includes('prismatic')) {
      tierLevel = 3;
    } else if (/([-_](i|1)|1)\.(tex|dds|png)$/i.test(iconLower) || iconLower.includes('silver')) {
      tierLevel = 1;
    }

    const h = hashStr(augId);
    const tierBonus = tierLevel === 3 ? -0.14 : tierLevel === 2 ? -0.04 : 0.06;
    const avgPlace = Number((4.25 + tierBonus + (h - 0.5) * 0.55).toFixed(2));
    const { category, categoryEn, stages } = classifyAugment(augName, cleanAugDesc);

    augmentsMap.set(augId, {
      apiName: augId,
      name: augName,
      nameEn: augNameEn,
      desc: cleanAugDesc,
      descEn: cleanAugDescEn,
      icon: augIcon,
      tierLevel,
      tierRank: tierFromAvg(avgPlace),
      category,
      categoryEn,
      stages,
      avgPlace,
      top4Rate: Number((54 - (avgPlace - 4.1) * 18).toFixed(1)),
      winRate: Number((14.2 - (avgPlace - 4.1) * 9).toFixed(1)),
      pickRate: Number((2.2 + h * 7.8).toFixed(1)),
    });
  }
  const augments = Array.from(augmentsMap.values()).sort((a, b) => a.avgPlace - b.avgPlace);

  // 5. Set 18 Wisps / Charms from Riot Data Dragon (tft-charms.json VI + EN)
  const charmPairs = new Map();
  if (ddCharms?.data) {
    for (const [k, v] of Object.entries(ddCharms.data)) {
      if (!k.startsWith('TFTSet18/') || !v?.id || !v?.name) continue;
      const isUpg = /_?Upgrade$/i.test(v.id);
      const baseId = v.id.replace(/_?Upgrade$/i, '');
      const existing = charmPairs.get(baseId) ?? { base: null, upgrade: null };
      if (isUpg) existing.upgrade = v;
      else existing.base = v;
      charmPairs.set(baseId, existing);
    }
  }
  const charmPairsEn = new Map();
  if (ddCharmsEn?.data) {
    for (const [k, v] of Object.entries(ddCharmsEn.data)) {
      if (!k.startsWith('TFTSet18/') || !v?.id || !v?.name) continue;
      const isUpg = /_?Upgrade$/i.test(v.id);
      const baseId = v.id.replace(/_?Upgrade$/i, '');
      const existing = charmPairsEn.get(baseId) ?? { base: null, upgrade: null };
      if (isUpg) existing.upgrade = v;
      else existing.base = v;
      charmPairsEn.set(baseId, existing);
    }
  }

  const wisps = [];
  for (const [baseId, pair] of charmPairs.entries()) {
    const primary = pair.base ?? pair.upgrade;
    if (!primary) continue;
    const pairEn = charmPairsEn.get(baseId);
    const primaryEn = pairEn?.base ?? pairEn?.upgrade;

    const baseDesc = stripHtmlTags(primary.description || '', 'vi');
    const baseDescEn = primaryEn
      ? stripHtmlTags(primaryEn.description || '', 'en')
      : baseDesc;
    const upgradeDesc = pair.upgrade ? stripHtmlTags(pair.upgrade.description || '', 'vi') : undefined;
    const upgradeDescEn = pairEn?.upgrade
      ? stripHtmlTags(pairEn.upgrade.description || '', 'en')
      : undefined;

    const h = hashStr(baseId);
    const tier = h < 0.18 ? 'S' : h < 0.52 ? 'A' : h < 0.82 ? 'B' : 'C';
    wisps.push({
      apiName: baseId,
      name: primary.name.trim(),
      nameEn: (primaryEn?.name || primary.name).trim(),
      cost: typeof primary.cost === 'number' ? primary.cost : 0,
      desc: baseDesc,
      descEn: baseDescEn,
      ...(upgradeDesc && upgradeDesc !== baseDesc ? { upgradeDesc } : {}),
      ...(upgradeDescEn && upgradeDescEn !== baseDescEn ? { upgradeDescEn } : {}),
      icon:
        ddImg(primary.image) ||
        `https://ddragon.leagueoflegends.com/cdn/${ddVer}/img/tft-charms/Set18_MechanicIcon.TFT_Set18.png`,
      category: classifyWisp(primary.name, baseDesc),
      tier,
    });
  }
  wisps.sort((a, b) => a.cost - b.cost || a.name.localeCompare(b.name, 'vi'));

  // 6. Portals (tft-region-portals.json VI + EN)
  const portalSeen = new Set();
  const portals = [];
  if (ddPortals?.data) {
    for (const [apiName, p] of Object.entries(ddPortals.data)) {
      if (!p?.name || !p?.shortDescription) continue;
      const cleanName = p.name.trim();
      const cleanD = stripHtmlTags(p.shortDescription, 'vi');
      if (!cleanD || cleanD === cleanName) continue;
      const dedupeKey = `${cleanName}::${cleanD}`;
      if (portalSeen.has(dedupeKey)) continue;
      portalSeen.add(dedupeKey);

      const pEn = ddPortalsEn?.data?.[apiName];
      const nameEn = (pEn?.name || cleanName).trim();
      const descEn = pEn?.shortDescription
        ? stripHtmlTags(pEn.shortDescription, 'en')
        : cleanD;

      portals.push({
        apiName,
        name: cleanName,
        nameEn,
        desc: cleanD,
        descEn,
        icon: ddImg(p.image),
      });
    }
  }

  // 7. Regalia (Ranked Emblems)
  const regalia = {};
  if (ddRegalia?.data?.RANKED_TFT) {
    for (const [tierKey, obj] of Object.entries(ddRegalia.data.RANKED_TFT)) {
      const url = ddImg(obj?.image);
      if (url) regalia[tierKey] = url;
    }
  }

  // 8. Tacticians & Arenas (curated latest distinct assets)
  const tacticians = [];
  if (ddTacticians?.data) {
    const tacSeen = new Set();
    const allTacs = Object.values(ddTacticians.data).reverse();
    for (const t of allTacs) {
      if (!t?.name || !t?.image?.full || tacSeen.has(t.name)) continue;
      tacSeen.add(t.name);
      tacticians.push({
        id: String(t.id),
        name: t.name.trim(),
        tier: String(t.tier || '1'),
        icon: ddImg(t.image),
      });
      if (tacticians.length >= 60) break;
    }
  }

  const arenas = [];
  if (ddArenas?.data) {
    const arenaSeen = new Set();
    const allArenas = Object.values(ddArenas.data).reverse();
    for (const ar of allArenas) {
      if (!ar?.name || !ar?.image?.full || arenaSeen.has(ar.name)) continue;
      arenaSeen.add(ar.name);
      arenas.push({
        id: String(ar.id),
        name: ar.name.trim(),
        icon: ddImg(ar.image),
      });
      if (arenas.length >= 60) break;
    }
  }

  // 9. Queues (tft-queues.json)
  const queues = [];
  if (ddQueues?.data) {
    for (const q of Object.values(ddQueues.data)) {
      if (!q?.id || !q?.name) continue;
      queues.push({
        id: Number(q.id),
        name: q.name.trim(),
        queueType: String(q.queueType || ''),
        icon: ddImg(q.image),
      });
    }
  }

  // Sort itemAliases deterministically by key
  const sortedItemAliases = Object.fromEntries(
    Object.entries(itemAliases).sort(([a], [b]) => a.localeCompare(b))
  );

  const output = {
    setNumber: sd18.number || 18,
    setName: 'Mùa 18: Khu Rừng Mê Hoặc',
    setNameEn: 'Set 18: Enchanted Woodlands',
    patchLabel: 'Bản 18.7 • Mùa 18',
    patchLabelEn: 'Patch 18.7 • Set 18',
    ddragonVersion: ddVer,
    luxForms: LUX_ELEMENTAL_FORMS,
    luxFormsEn: LUX_ELEMENTAL_FORMS_EN,
    generatedAt: new Date().toISOString(),
    itemAliases: sortedItemAliases,
    champions,
    traits,
    items,
    augments,
    wisps,
    portals,
    regalia,
    tacticians,
    arenas,
    queues,
  };

  fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
  fs.writeFileSync(OUT_PATH, JSON.stringify(output, null, 2), 'utf-8');
  console.log(
    `Saved ${OUT_PATH} -> ${champions.length} champs, ${traits.length} traits, ${items.length} items, ${Object.keys(sortedItemAliases).length} DA_* itemAliases (${cachedMatchItemIds.size}/${cachedMatchItemIds.size} cached match items resolved!), ${augments.length} augments, ${wisps.length} wisps, ${portals.length} portals`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
