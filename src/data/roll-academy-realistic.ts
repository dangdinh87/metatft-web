import { buildScenario } from '../lib/roll-academy/scenarios';
import type {
  AcademyChampion, AcademyDifficulty, AcademyItemDefinition, AcademyLootOrbSetup, AcademyRules, AcademyStars, LobbyPreset,
} from '../lib/roll-academy/types';
import { ITEM_REMOVER } from './roll-academy-items';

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
  equipment: { championId: string; itemId: string }[];
}

const sword = 'TFT_Item_BFSword';
const glove = 'TFT_Item_SparringGloves';
const bow = 'TFT_Item_RecurveBow';
const cloak = 'TFT_Item_NegatronCloak';
const chain = 'TFT_Item_ChainVest';
const belt = 'TFT_Item_GiantsBelt';
const edge = 'TFT_Item_InfinityEdge';
const bloodthirster = 'TFT_Item_Bloodthirster';
const titans = 'TFT_Item_TitansResolve';
const stoneplate = 'TFT_Item_GargoyleStoneplate';
const warmogs = 'TFT_Item_WarmogsArmor';
const jhin = 'DA_Jhin19';
const katarina = 'DA_Katarina19';
const yone = 'DA_Yone19';
const neeko = 'DA_Neeko19';

export const TRAINING_LOOT: readonly AcademyLootOrbSetup[] = [
  { id: 'carry', kind: 'orb', label: 'Cầu linh kiện', labelEn: 'Component orb', reward: { itemIds: [sword, glove] } },
  { id: 'frontline', kind: 'box', label: 'Hộp đồ chống chịu', labelEn: 'Frontline item box', reward: { itemIds: [stoneplate, warmogs] } },
  { id: 'pivot', kind: 'box', label: 'Hộp chuyển bài', labelEn: 'Pivot item box', reward: { itemIds: [ITEM_REMOVER, cloak] } },
  { id: 'gold', kind: 'orb', label: 'Cầu vàng', labelEn: 'Gold orb', reward: { gold: 6 } },
  { id: 'variation', kind: 'orb', label: 'Cầu đổi bài theo seed', labelEn: 'Seeded practice orb',
    rewards: [{ itemIds: [belt] }, { itemIds: [chain] }] },
];

const unit = (championId: string, zone: StartingUnit['zone'] = 'board', stars: AcademyStars = 1, itemId?: string): StartingUnit =>
  ({ championId, zone, stars, itemId });

interface Preset {
  id: string;
  vi: string;
  en: string;
  draft: Omit<RealisticDraft, 'seed'>;
}

export const REALISTIC_PRESETS: readonly Preset[] = [
  { id: 'fast8', vi: 'Fast 8', en: 'Fast 8', draft: {
    level: 8, gold: 55, seconds: 50, difficulty: 'standard', lobby: 'realistic', opponentCount: 1,
    targetIds: [jhin], targetStars: 2, startingUnits: [unit(neeko), unit(jhin, 'bench')],
    startingItems: [bow, chain], loot: ['carry', 'frontline'], equipment: [{ championId: jhin, itemId: edge }],
  } },
  { id: 'reroll3', vi: 'Reroll 3 sao', en: 'Three-star reroll', draft: {
    level: 5, gold: 38, seconds: 50, difficulty: 'easy', lobby: 'free', opponentCount: 0,
    targetIds: [katarina], targetStars: 3,
    startingUnits: [unit(katarina, 'board', 2), unit(katarina, 'bench', 2), unit(katarina, 'bench'), unit(katarina, 'bench')],
    startingItems: [sword, cloak, bow, chain], loot: ['gold', 'frontline'],
    equipment: [{ championId: katarina, itemId: bloodthirster }, { championId: katarina, itemId: titans }],
  } },
  { id: 'contested', vi: 'Tranh bài', en: 'Contested lobby', draft: {
    level: 8, gold: 60, seconds: 55, difficulty: 'hard', lobby: 'contested', opponentCount: 3,
    targetIds: [yone], targetStars: 2, startingUnits: [unit(neeko), unit(yone, 'bench')],
    startingItems: [sword, cloak, chain, bow], loot: ['gold', 'variation'],
    equipment: [{ championId: yone, itemId: bloodthirster }],
  } },
  { id: 'pivot', vi: 'Chuyển bài', en: 'Pivot', draft: {
    level: 8, gold: 52, seconds: 55, difficulty: 'standard', lobby: 'dynamic', opponentCount: 2,
    targetIds: [jhin], targetStars: 2, startingUnits: [unit(neeko), unit('DA_Gnar19', 'board', 2, edge), unit(jhin, 'bench')],
    startingItems: [sword], loot: ['pivot', 'gold'],
    equipment: [{ championId: jhin, itemId: edge }],
  } },
  { id: 'pressure', vi: 'Áp lực cao', en: 'High pressure', draft: {
    level: 8, gold: 40, seconds: 25, difficulty: 'hard', lobby: 'dynamic', opponentCount: 2,
    targetIds: [jhin, 'DA_Leona19'], targetStars: 2, startingUnits: [unit(jhin), unit(jhin, 'bench'), unit('DA_Leona19', 'bench')],
    startingItems: [glove, belt, belt], loot: ['carry', 'gold', 'frontline'],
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

  return buildScenario(rules, {
    mode: draft.lobby === 'contested' ? 'contested' : 'rolldown', lobby: draft.lobby,
    targetIds: draft.targetIds, targetStars: draft.targetStars, level: draft.level, gold: draft.gold, seed: draft.seed,
    difficulty: draft.difficulty, opponentCount: draft.lobby === 'free' ? 0 : draft.opponentCount,
    durationMs: draft.seconds * 1_000,
    itemSetup: {
      catalog, startingUnits, startingItems: draft.startingItems, loot,
      equipmentTargets: Array.from(goals, ([championId, itemIds]) => ({ championId, itemIds, minStars: draft.targetStars })),
    },
  });
}
