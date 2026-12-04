import { buildScenario } from '../lib/roll-academy/scenarios';
import type {
  AcademyArmorySetup, AcademyChampion, AcademyDifficulty, AcademyItemDefinition, AcademyLootOrbSetup, AcademyRules, AcademyStars, LobbyPreset,
} from '../lib/roll-academy/types';
import { GOLDEN_REMOVER, ITEM_REMOVER, REFORGER } from './roll-academy-items';

export interface StartingUnit {
  championId: string;
  stars: AcademyStars;
  zone: 'board' | 'bench';
  itemId?: string;
}

export interface RealisticDraft {
  level: number;
  gold: number;
  seconds: number;
  seed: string;
  difficulty: AcademyDifficulty;
  lobby: LobbyPreset;
  opponentCount: number;
  targetIds: string[];
  targetStars: AcademyStars;
  startingUnits: StartingUnit[];
  startingItems: string[];
  loot: string[];
  armories?: string[];
  /** Spread available drops over reproducible scenario waves. */
  lootWaves?: boolean;
  equipment: { championId: string; itemId: string }[];
}

const sword = 'TFT_Item_BFSword';
const glove = 'TFT_Item_SparringGloves';
const bow = 'TFT_Item_RecurveBow';
const cloak = 'TFT_Item_NegatronCloak';
const chain = 'TFT_Item_ChainVest';
const belt = 'TFT_Item_GiantsBelt';
const rod = 'TFT_Item_NeedlesslyLargeRod';
const tear = 'TFT_Item_TearOfTheGoddess';
const edge = 'TFT_Item_InfinityEdge';
const bloodthirster = 'TFT_Item_Bloodthirster';
const titans = 'TFT_Item_TitansResolve';
const stoneplate = 'TFT_Item_GargoyleStoneplate';
const warmogs = 'TFT_Item_WarmogsArmor';
const jhin = 'DA_Jhin19';
const katarina = 'DA_Katarina19';
const yone = 'DA_Yone19';
const neeko = 'DA_Neeko19';
const leona = 'DA_Leona19';
const ordinaryComponents = [sword, glove, bow, cloak, chain, belt, rod, tear];
const trainingCompleted = [edge, bloodthirster, titans, stoneplate, warmogs];
const trainingRadiant = ['DA_BloodthirsterRadiant', 'DA_GargoyleStoneplate_Radiant', 'DA_TitansResolve_Radiant', 'DA_WarmogsArmorRadiant'];
const trainingArtifacts = ['DA_Artifact_Dawncore', 'DA_Artifact_LudensTempest', 'DA_Artifact_LightshieldCrest', 'DA_Artifact_DeathsDefiance'];
const trainingEmblems = ['DA_DemonVision19_Emblem', 'DA_Bodyguard19_Emblem', 'DA_Jazz19_Emblem', 'DA_Choreographer19_Emblem'];

// Explicit scenario pools. These do not represent the distribution of rewards in Ranked TFT.
const trainingReforgePools = Object.fromEntries([ordinaryComponents, trainingCompleted, trainingRadiant, trainingArtifacts, trainingEmblems]
  .flatMap(group => group.map(id => [id, group.filter(other => other !== id)] as const)));

export const TRAINING_ARMORIES: readonly AcademyArmorySetup[] = [
  { id: 'components', kind: 'component', label: 'Rương chọn linh kiện', labelEn: 'Component armory', itemIds: ordinaryComponents, offerCount: 3 },
  { id: 'completed', kind: 'completed', label: 'Rương chọn đồ hoàn chỉnh', labelEn: 'Completed item armory', itemIds: trainingCompleted, offerCount: 3 },
  { id: 'radiant', kind: 'radiant', label: 'Rương chọn đồ Ánh Sáng', labelEn: 'Radiant item armory', itemIds: trainingRadiant, offerCount: 3 },
  { id: 'artifact', kind: 'artifact', label: 'Rương chọn Tạo Tác', labelEn: 'Artifact armory', itemIds: trainingArtifacts, offerCount: 3 },
];

export const TRAINING_LOOT: readonly AcademyLootOrbSetup[] = [
  { id: 'carry', kind: 'orb', label: 'Cầu linh kiện', labelEn: 'Component orb', reward: { itemIds: [sword, glove] } },
  { id: 'frontline', kind: 'box', label: 'Hộp đồ chống chịu', labelEn: 'Frontline item box', reward: { itemIds: [stoneplate, warmogs] } },
  { id: 'pivot', kind: 'box', label: 'Hộp chuyển bài', labelEn: 'Pivot item box', reward: { itemIds: [ITEM_REMOVER, cloak] } },
  { id: 'gold', kind: 'orb', label: 'Cầu vàng', labelEn: 'Gold orb', reward: { gold: 6 } },
  { id: 'variation', kind: 'orb', label: 'Cầu đổi bài theo seed', labelEn: 'Seeded practice orb',
    rewards: [{ itemIds: [belt] }, { itemIds: [chain] }] },
  { id: 'tools', kind: 'box', label: 'Hộp vật phẩm tiêu hao', labelEn: 'Consumable box', reward: { itemIds: [ITEM_REMOVER, REFORGER] } },
];

const unit = (championId: string, zone: StartingUnit['zone'] = 'board', stars: AcademyStars = 1, itemId?: string): StartingUnit =>
  ({ championId, zone, stars, itemId });

interface Preset {
  id: string;
  vi: string;
  en: string;
  /** One-line brief under the title in the setup modal. */
  helpVi: string;
  helpEn: string;
  /** Champions whose official art fronts the tile and modal (one, or a left|right split). */
  art: readonly string[];
  draft: Omit<RealisticDraft, 'seed'>;
}

export const REALISTIC_PRESETS: readonly Preset[] = [
  { id: 'fast8', vi: 'Fast 8 · Roll và gắn đồ', en: 'Fast 8 · Roll & equip',
    helpVi: 'Lên 8, roll tìm Jhin 2★ và ghép Vô Cực Kiếm.', helpEn: 'Level 8: roll for Jhin 2★ and build Infinity Edge.', art: [jhin], draft: {
    level: 8, gold: 55, seconds: 50, difficulty: 'standard', lobby: 'realistic', opponentCount: 1,
    targetIds: [jhin], targetStars: 2, startingUnits: [unit(neeko), unit(jhin, 'bench')],
    startingItems: [bow, chain], loot: ['carry', 'frontline'], equipment: [{ championId: jhin, itemId: edge }],
  } },
  { id: 'reroll3', vi: 'Reroll 3 sao', en: 'Three-star reroll',
    helpVi: 'Reroll Katarina lên 3★, vừa roll vừa nhặt đồ.', helpEn: 'Reroll Katarina to 3★ while you pick up loot.', art: [katarina], draft: {
    level: 5, gold: 38, seconds: 50, difficulty: 'easy', lobby: 'free', opponentCount: 0,
    targetIds: [katarina], targetStars: 3,
    startingUnits: [unit(katarina, 'board', 2), unit(katarina, 'bench', 2), unit(katarina, 'bench'), unit(katarina, 'bench')],
    startingItems: [sword, cloak, bow, chain], loot: ['gold', 'frontline'],
    equipment: [{ championId: katarina, itemId: bloodthirster }, { championId: katarina, itemId: titans }],
  } },
  { id: 'contested', vi: 'Tranh bài', en: 'Contested lobby',
    helpVi: 'Ba đối thủ cũng săn Yone, bể cạn nhanh.', helpEn: 'Three opponents hunt Yone too, so the pool runs dry.', art: [yone], draft: {
    level: 8, gold: 60, seconds: 55, difficulty: 'hard', lobby: 'contested', opponentCount: 3,
    targetIds: [yone], targetStars: 2, startingUnits: [unit(neeko), unit(yone, 'bench')],
    startingItems: [sword, cloak, chain, bow], loot: ['gold', 'variation'],
    equipment: [{ championId: yone, itemId: bloodthirster }],
  } },
  { id: 'pivot', vi: 'Chuyển bài', en: 'Pivot',
    helpVi: 'Tháo Vô Cực Kiếm khỏi Gnar, lắp sang Jhin.', helpEn: 'Take Infinity Edge off Gnar and move it to Jhin.', art: ['DA_Gnar19', jhin], draft: {
    level: 8, gold: 52, seconds: 55, difficulty: 'standard', lobby: 'dynamic', opponentCount: 2,
    targetIds: [jhin], targetStars: 2, startingUnits: [unit(neeko), unit('DA_Gnar19', 'board', 2, edge), unit(jhin, 'bench')],
    startingItems: [sword], loot: ['pivot', 'gold'],
    equipment: [{ championId: jhin, itemId: edge }],
  } },
  { id: 'pressure', vi: 'Roll khẩn cấp', en: 'Emergency roll down',
    helpVi: '25 giây, 40 vàng, tìm đủ hai chủ lực.', helpEn: '25 seconds, 40 gold, two carries to find.', art: [leona, jhin], draft: {
    level: 8, gold: 40, seconds: 25, difficulty: 'hard', lobby: 'dynamic', opponentCount: 2,
    targetIds: [jhin, leona], targetStars: 2, startingUnits: [unit(jhin), unit(jhin, 'bench'), unit(leona, 'bench')],
    startingItems: [glove, belt, belt], loot: ['carry', 'gold', 'frontline'],
    equipment: [{ championId: jhin, itemId: edge }],
  } },
  { id: 'loot', vi: 'Quản lý chiến lợi phẩm', en: 'Loot management',
    helpVi: 'Ít vàng, bốn rương chọn đồ. Chọn đúng món.', helpEn: 'Low gold and four armories. Pick the right items.', art: [leona], draft: {
    level: 8, gold: 25, seconds: 60, difficulty: 'easy', lobby: 'free', opponentCount: 0,
    targetIds: [jhin, leona], targetStars: 2, startingUnits: [unit(jhin, 'board', 2), unit(leona, 'board', 2)],
    startingItems: [sword, glove], loot: ['gold', 'tools'], armories: ['components', 'completed', 'radiant', 'artifact'],
    equipment: [{ championId: jhin, itemId: edge }],
  } },
  { id: 'preparation', vi: 'Chuẩn bị toàn diện', en: 'Full preparation',
    helpVi: 'Rèn lại, tháo đồ, lắp lại trước giao tranh.', helpEn: 'Reforge, remove and re-equip before the fight.', art: [katarina, neeko], draft: {
    level: 5, gold: 65, seconds: 75, difficulty: 'standard', lobby: 'dynamic', opponentCount: 2,
    targetIds: [katarina], targetStars: 3,
    startingUnits: [unit(katarina, 'board', 2), unit('DA_Gnar19', 'board', 2, edge), unit(neeko, 'board', 1, bow),
      unit(katarina, 'bench', 2), unit(katarina, 'bench'), unit(katarina, 'bench')],
    startingItems: [GOLDEN_REMOVER, REFORGER, sword, cloak, chain, bow], loot: ['gold', 'tools'], armories: ['components', 'completed'],
    equipment: [{ championId: katarina, itemId: bloodthirster }, { championId: katarina, itemId: titans }],
  } },
  { id: 'arena-loot', vi: 'Roll và nhặt cầu 4-2', en: '4-2 roll & loot',
    helpVi: 'Cầu rơi theo đợt trong lúc roll ở 4-2.', helpEn: 'Loot drops in waves while you roll at 4-2.', art: [jhin, leona], draft: {
    level: 8, gold: 72, seconds: 75, difficulty: 'standard', lobby: 'dynamic', opponentCount: 2,
    targetIds: [jhin, leona], targetStars: 2,
    startingUnits: [unit(neeko), unit(jhin, 'bench'), unit(jhin, 'bench'), unit(leona, 'bench')],
    startingItems: [sword, glove, chain, cloak],
    loot: ['gold', 'carry', 'frontline', 'variation', 'tools'], armories: ['components', 'completed'], lootWaves: true,
    equipment: [{ championId: jhin, itemId: edge }],
  } },
];

export function realisticDraft(preset = REALISTIC_PRESETS[0]): RealisticDraft {
  return { ...preset.draft, seed: `realistic:v1:${preset.id}` };
}

export function buildRealisticScenario(rules: AcademyRules, roster: readonly AcademyChampion[],
  catalog: readonly AcademyItemDefinition[], draft: RealisticDraft,
) {
  if (catalog.length === 0 || !draft.targetIds.every(id => roster.some(champion => champion.id === id))) {
    throw new RangeError('Training requires the active Set 19 catalog and shop targets');
  }
  const nextSlot = { bench: 0, board: 0 };
  const startingUnits = draft.startingUnits.map(({ championId, stars, zone, itemId }) => ({
    championId, stars, at: { zone, index: nextSlot[zone]++ }, itemIds: itemId ? [itemId] : [],
  }));
  const goals = new Map<string, string[]>();
  for (const { championId, itemId } of draft.equipment) {
    if (!draft.targetIds.includes(championId)) throw new RangeError('Equipment must target a practice champion');
    const items = goals.get(championId) ?? [];
    goals.set(championId, [...items, itemId]);
  }
  const loot = draft.loot.map((id, index) => {
    const result = TRAINING_LOOT.find(orb => orb.id === id);
    if (!result) throw new RangeError('Unknown training reward');
    return { ...result, id: `${id}-${index}` };
  });
  const armories = (draft.armories ?? []).map((id, index) => {
    const armory = TRAINING_ARMORIES.find(candidate => candidate.id === id);
    if (!armory) throw new RangeError('Unknown training armory');
    return { ...armory, id: `${id}-${index}` };
  });
  const drops = [...loot, ...armories];
  const waveInterval = Math.min(6_000, Math.floor(draft.seconds * 550 / Math.max(1, drops.length - 2)));
  const arenaLoot = draft.lootWaves ? Object.fromEntries(drops.map(({ id }, index) => [id, Math.max(0, index - 1) * waveInterval])) : undefined;

  return buildScenario(rules, {
    mode: draft.lobby === 'contested' ? 'contested' : 'rolldown', lobby: draft.lobby,
    targetIds: draft.targetIds, targetStars: draft.targetStars, level: draft.level, gold: draft.gold, seed: draft.seed,
    difficulty: draft.difficulty, opponentCount: draft.lobby === 'free' ? 0 : draft.opponentCount,
    durationMs: draft.seconds * 1_000,
    itemSetup: {
      catalog, startingUnits, startingItems: draft.startingItems, loot, armories, ...(arenaLoot && { arenaLoot }),
      reforgePools: trainingReforgePools, goldenRemoverConvertsTo: REFORGER,
      equipmentTargets: Array.from(goals, ([championId, itemIds]) => ({ championId, itemIds, minStars: draft.targetStars })),
    },
  });
}
