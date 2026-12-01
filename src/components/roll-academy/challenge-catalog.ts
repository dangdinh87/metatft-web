import { champById } from '../../data/gameData';
import { tx } from '../../lib/i18n/tx';
import type {
  AcademyChampion, AcademyCost, AcademyDifficulty, AcademyStars, LobbyPreset, TrainingMode,
} from '../../lib/roll-academy/types';

export type ChallengeId = 'rolldown' | 'reroll' | 'fast9' | 'contested' | 'reaction';

export interface ChallengeDef {
  id: ChallengeId;
  mode: TrainingMode;
  lobby: LobbyPreset;
  difficulty: AcademyDifficulty;
  level: number;
  gold: number;
  /** 0 = no time limit. */
  seconds: number;
  stars: AcademyStars;
  contesting: number;
  /** Default targets: `count` units of `cost`, featured champions first, then carries. */
  targets: { cost: AcademyCost; count: number; prefer: readonly string[] };
  /** Quick-pick values offered in the config strip (the current value is always added). */
  levels: readonly number[];
  golds: readonly number[];
  times: readonly number[];
  /** Riot champion art (512px, official Set 19), one image or a left|right split. */
  art: readonly string[];
  /** Vertical focus (%) of the art in wide crops such as the setup modal header: where the face sits. */
  artFocus?: number;
}

const ART = '/art/roll-academy/challenges/';

export const CHALLENGES: readonly ChallengeDef[] = [
  {
    id: 'rolldown', mode: 'rolldown', lobby: 'realistic', difficulty: 'standard',
    level: 8, gold: 50, seconds: 45, stars: 2, contesting: 1,
    targets: { cost: 4, count: 2, prefer: ['DA_Ahri19', 'DA_Jhin19'] },
    levels: [7, 8, 9], golds: [30, 50, 70], times: [30, 45, 0], art: [`${ART}ahri.webp`], artFocus: 20,
  },
  {
    id: 'reroll', mode: 'reroll', lobby: 'realistic', difficulty: 'easy',
    level: 5, gold: 160, seconds: 60, stars: 3, contesting: 1,
    targets: { cost: 1, count: 1, prefer: ['DA_Katarina19'] },
    levels: [4, 5, 6], golds: [120, 160, 200], times: [45, 60, 0], art: [`${ART}katarina.webp`], artFocus: 32,
  },
  {
    id: 'fast9', mode: 'rolldown', lobby: 'realistic', difficulty: 'hard',
    level: 9, gold: 60, seconds: 45, stars: 1, contesting: 1,
    targets: { cost: 5, count: 2, prefer: ['DA_Zeri19', 'DA_MissFortune19'] },
    levels: [8, 9, 10], golds: [40, 60, 80], times: [30, 45, 0], art: [`${ART}aphelios.webp`], artFocus: 31,
  },
  {
    id: 'contested', mode: 'contested', lobby: 'contested', difficulty: 'standard',
    level: 8, gold: 50, seconds: 45, stars: 2, contesting: 2,
    targets: { cost: 4, count: 1, prefer: ['DA_Yone19'] },
    levels: [7, 8, 9], golds: [30, 50, 70], times: [30, 45, 0], art: [`${ART}yasuo.webp`, `${ART}yone.webp`], artFocus: 24,
  },
  {
    id: 'reaction', mode: 'reaction', lobby: 'free', difficulty: 'standard',
    level: 5, gold: 50, seconds: 30, stars: 1, contesting: 1,
    targets: { cost: 1, count: 2, prefer: ['DA_Kennen19'] },
    levels: [4, 5, 6], golds: [30, 50, 70], times: [20, 30, 45], art: [`${ART}kennen.webp`], artFocus: 20,
  },
];

export function challengeById(id: ChallengeId): ChallengeDef {
  return CHALLENGES.find((challenge) => challenge.id === id) ?? CHALLENGES[0];
}

/** The tile that matches a finished run's mode (daily runs have no tile). */
export function challengeForMode(mode: TrainingMode | undefined): ChallengeId {
  return CHALLENGES.find((challenge) => challenge.mode === mode)?.id ?? 'rolldown';
}

export function challengeText(id: ChallengeId): { title: string; help: string } {
  switch (id) {
    case 'reroll':
      return { title: tx('Reroll to 3★', 'Reroll 3★'), help: tx('Level one unit up to three stars.', 'Cày một tướng lên 3 sao.') };
    case 'fast9':
      return { title: tx('Fast 9, find 5-costs', 'Lên 9 tìm 5 vàng'), help: tx('You are level 9. Roll for two 5-costs.', 'Đã lên 9, roll tìm hai tướng 5 vàng.') };
    case 'contested':
      return { title: tx('Contested', 'Tranh bài'), help: tx('Bots go after your units too.', 'Bot cũng săn tướng của bạn, bể cạn nhanh hơn.') };
    case 'reaction':
      return { title: tx('Reaction', 'Phản xạ'), help: tx('The shop keeps changing. Buy targets on sight.', 'Shop tự đổi liên tục. Thấy tướng mục tiêu là mua ngay.') };
    default:
      return { title: tx('Roll Down 4-1', 'Roll Down 4-1'), help: tx('Spend your gold in one roll down and hit your targets.', 'Dồn vàng roll một lượt, gom đủ tướng mục tiêu.') };
  }
}

export function challengeMeta(challenge: Pick<ChallengeDef, 'level' | 'seconds'>): string {
  const params = { level: challenge.level, seconds: challenge.seconds };
  return challenge.seconds > 0
    ? tx('Level {level} · {seconds}s', 'Cấp {level} · {seconds}s', params)
    : tx('Level {level} · no limit', 'Cấp {level} · không giới hạn', params);
}

export function pickTargets(roster: readonly AcademyChampion[], spec: ChallengeDef['targets']): string[] {
  const pool = roster.filter((champion) => champion.cost === spec.cost).map((champion) => champion.id).sort();
  const carry = (id: string) => !['Tank', 'Support'].includes(champById.get(id)?.role ?? '');
  const ordered = [...spec.prefer.filter((id) => pool.includes(id)), ...pool.filter(carry), ...pool];
  const picked = [...new Set(ordered)].slice(0, spec.count);
  return picked.length ? picked : roster.slice(0, 1).map((champion) => champion.id);
}
