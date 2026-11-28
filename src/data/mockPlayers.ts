import { META_COMPS } from './metaComps';
import { champById, tftData } from './gameData';
import type {
  LeaderboardEntry,
  LobbyParticipant,
  MatchParticipant,
  PlayerProfile,
} from '../types/tft';

const LP_BY_PLACEMENT = [42, 30, 19, 10, -10, -21, -33, -46];

const LOBBY_HANDLES_BY_REGION: Record<'VN2' | 'KR' | 'NA1' | 'EUW1', string[]> = {
  VN2: [
    'GD Royal#VN2',
    'Khar1ch#VN2',
    'YBY1#VN2',
    'Đức Mạnh#VN2',
    'Bánh Mì Chảo#VN2',
    'P1nky#VN2',
    'Táo Đỏ#VN2',
    'Stillness#VN2',
    'MidFeed#VN2',
    'Trà Đá#VN2',
    'Lẩu Thái#VN2',
    'Phở Bò#VN2',
    'Kazuha#VN2',
    'Hải Dương#VN2',
    'Nấm Lùn#VN2',
    'Asta1 nè#0497',
    'pk1#2311',
    'FEEDLATAO#2508',
    'StarshineNTheSky#vn2',
    'SofM#VN2',
    'GAM Levi#VN2',
    'T1 Bebe872#KR',
    'KeriaTFT#KR',
  ],
  KR: [
    'T1 Bebe872#KR',
    'KeriaTFT#KR',
    'sologesangKR#KR',
    'Binteum#KR',
    'OhNo#KR',
    'Ddalgi#KR',
    'Gopchang#KR',
    'JaeJae#KR',
    'Minsoo#KR',
    'ChovyTFT#KR',
    'Broccoli#KR1',
    'Dunizuni#KR1',
    'KanaviTFT#KR1',
    'ShowMaker#KR1',
    'DeftTFT#KR1',
    'YBY1#VN2',
  ],
  NA1: [
    'Dishsoap#NA1',
    'setsuko#NA1',
    'k3soju#NA1',
    'Frodan#NA1',
    'prestivent#NA1',
    'robinsongz#NA1',
    'wasianiverson#NA1',
    'Kiyoon#NA1',
    'EmilyWang#NA1',
    'SpencerTFT#NA1',
    'milala#NA1',
    'Milk#NA1',
    'BoxBox#NA1',
    'Kurumx#NA1',
  ],
  EUW1: [
    'Skipaeus#EUW',
    'Double61#EUW',
    'Enzosx#EUW',
    'PasDeBol#EUW',
    'Brank#EUW',
    'Xperion#EUW',
    'Deisik#EUW',
    'Canbizz#EUW',
    'Voltariux#EUW',
    'Sly#EUW',
    'L3SCoco#EUW',
    'ZyK0o#EUW',
    'Tarteman#EUW',
    'Lyyyress#EUW',
  ],
};

export const FEATURED_PLAYERS: PlayerProfile[] = [
  buildPlayerProfile('Asta1 nè#0497', 'VN2', 1729, 1, 0.01),
  buildPlayerProfile('pk1#2311', 'VN2', 1663, 2, 0.01),
  buildPlayerProfile('FEEDLATAO#2508', 'VN2', 1644, 3, 0.01),
  buildPlayerProfile('StarshineNTheSky#vn2', 'VN2', 1631, 4, 0.01),
];

function hashSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function makeRng(seed: number) {
  let s = seed || 123456789;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967295;
  };
}

export function buildPlayerProfile(
  rawRiotId: string,
  region: 'VN2' | 'KR' | 'NA1' | 'EUW1',
  overrideLp?: number,
  overrideRank?: number,
  overrideTopPct?: number
): PlayerProfile {
  const riotId = rawRiotId.includes('#') ? rawRiotId.trim() : `${rawRiotId.trim()}#${region}`;
  const rng = makeRng(hashSeed(`${riotId.toUpperCase()}@${region}`));

  const tiers = [
    { name: 'Thách Đấu', key: 'Challenger' },
    { name: 'Đại Cao Thủ', key: 'Grandmaster' },
    { name: 'Cao Thủ', key: 'Master' },
    { name: 'Kim Cương I', key: 'Diamond' },
  ];
  const lp = overrideLp ?? Math.round(280 + rng() * 1150);
  const tierObj =
    lp >= 1050 ? tiers[0] : lp >= 750 ? tiers[1] : lp >= 450 ? tiers[2] : tiers[3];
  const regionRank = overrideRank ?? Math.max(1, Math.round(15 + (1 - lp / 1500) * 1400));
  const topPercent = overrideTopPct ?? Number(Math.max(0.01, (regionRank / 45000) * 100).toFixed(2));

  const recentPlacements: number[] = [];
  const matches: MatchParticipant[] = [];
  const timeLabels = [
    '24 phút trước',
    '1 giờ trước',
    '2 giờ trước',
    '4 giờ trước',
    '7 giờ trước',
    'Hôm qua',
    'Hôm qua',
    '2 ngày trước',
    '2 ngày trước',
    '3 ngày trước',
    '3 ngày trước',
    '4 ngày trước',
    '4 ngày trước',
    '5 ngày trước',
    '5 ngày trước',
    '6 ngày trước',
    '6 ngày trước',
    '1 tuần trước',
    '1 tuần trước',
    '1 tuần trước',
  ];

  const poolAugments = tftData.augments.slice(0, 60);
  const tacs = tftData.tacticians || [];
  const ddVer = tftData.ddragonVersion || '16.23.1';
  const iconIds = [29, 588, 4657, 5047, 5792, 6025, 6501];
  const profileIconId = iconIds[Math.floor(rng() * iconIds.length)];

  for (let i = 0; i < 20; i++) {
    const r = rng();
    const placement =
      r < 0.17 ? 1 : r < 0.34 ? 2 : r < 0.50 ? 3 : r < 0.65 ? 4 : r < 0.77 ? 5 : r < 0.87 ? 6 : r < 0.94 ? 7 : 8;
    recentPlacements.push(placement);

    const comp = META_COMPS[Math.floor(rng() * META_COMPS.length)];
    const level = comp.playstyle === 'Fast 9' && placement <= 3 ? 9 : placement >= 7 ? 7 : 8;
    const pickedUnits = comp.units.slice(0, Math.min(comp.units.length, level)).map((u) => {
      const ch = champById.get(u.champId);
      let stars: 1 | 2 | 3 = u.stars;
      if (placement >= 6 && ch && ch.cost >= 4 && u.items.length === 0) {
        stars = 1;
      } else if (placement <= 2 && ch && ch.cost <= 3 && u.items.length >= 2 && rng() > 0.55) {
        stars = 3;
      } else if (placement >= 5 && u.stars === 3) {
        stars = 2;
      } else if (ch && ch.cost === 1 && u.items.length === 0 && rng() > 0.5) {
        stars = 1;
      }
      return {
        ...u,
        stars,
        items: [...u.items],
      };
    });

    const augs: string[] = [];
    for (let a = 0; a < 3; a++) {
      const candidate =
        a === 0 && comp.bestAugments[0]
          ? comp.bestAugments[0]
          : poolAugments[Math.floor(rng() * poolAugments.length)].apiName;
      if (!augs.includes(candidate)) augs.push(candidate);
    }

    const lpDelta = LP_BY_PLACEMENT[placement - 1] + Math.round((rng() - 0.5) * 6);
    const tac = tacs.length > 0 ? tacs[Math.floor(rng() * Math.min(18, tacs.length))] : undefined;
    const myDamageDealt = Math.round(95 + (9 - placement) * 18 + rng() * 35);
    const myGoldLeft = Math.floor(rng() * (placement >= 6 ? 38 : 22));

    const lobbyRng = makeRng(hashSeed(`${riotId.toUpperCase()}@${region}:lobby:${i}`));
    const handlePool = (LOBBY_HANDLES_BY_REGION[region] ?? LOBBY_HANDLES_BY_REGION.VN2).filter(
      (h) => h.toLowerCase() !== riotId.toLowerCase()
    );
    const pickedHandles: string[] = [];
    let handleCursor = Math.floor(lobbyRng() * handlePool.length);
    while (pickedHandles.length < 7 && handlePool.length > 0) {
      const candidate = handlePool[handleCursor % handlePool.length];
      if (!pickedHandles.includes(candidate)) {
        pickedHandles.push(candidate);
      }
      handleCursor += 1 + Math.floor(lobbyRng() * 3);
    }

    let oppIdx = 0;
    const compOffset = Math.floor(lobbyRng() * META_COMPS.length);
    const lobby: LobbyParticipant[] = [];
    for (let pPlace = 1; pPlace <= 8; pPlace++) {
      if (pPlace === placement) {
        lobby.push({
          placement,
          riotId,
          level,
          goldLeft: myGoldLeft,
          damageDealt: myDamageDealt,
          augments: [...augs],
          units: pickedUnits.map((u) => ({ ...u, items: [...u.items] })),
          isMe: true,
        });
        continue;
      }

      const oppHandle = pickedHandles[oppIdx] ?? `Kỳ thủ Hạng #${pPlace}`;
      oppIdx += 1;
      const oppComp =
        META_COMPS[(compOffset + pPlace * 2 + Math.floor(lobbyRng() * 2)) % META_COMPS.length];
      const oppLevel =
        pPlace <= 2
          ? oppComp.playstyle === 'Fast 9' || lobbyRng() > 0.35
            ? 9
            : 8
          : pPlace <= 5
            ? lobbyRng() > 0.78
              ? 9
              : 8
            : lobbyRng() > 0.45
              ? 8
              : 7;

      const oppUnits = oppComp.units
        .slice(0, Math.min(oppComp.units.length, oppLevel))
        .map((u) => {
          const ch = champById.get(u.champId);
          let stars: 1 | 2 | 3 = u.stars;
          if (pPlace >= 6 && ch && ch.cost >= 4 && u.items.length === 0) {
            stars = 1;
          } else if (pPlace <= 2 && ch && ch.cost <= 3 && u.items.length >= 2 && lobbyRng() > 0.55) {
            stars = 3;
          } else if (pPlace >= 5 && u.stars === 3) {
            stars = 2;
          } else if (ch && ch.cost === 1 && u.items.length === 0 && lobbyRng() > 0.5) {
            stars = 1;
          }
          return {
            ...u,
            stars,
            items: [...u.items],
          };
        });

      const oppAugs: string[] = [];
      if (oppComp.bestAugments[0]) {
        oppAugs.push(oppComp.bestAugments[0]);
      }
      let guard = 0;
      while (oppAugs.length < 3 && guard < 20 && poolAugments.length > 0) {
        const cand = poolAugments[Math.floor(lobbyRng() * poolAugments.length)].apiName;
        if (!oppAugs.includes(cand)) oppAugs.push(cand);
        guard += 1;
      }

      lobby.push({
        placement: pPlace,
        riotId: oppHandle,
        level: oppLevel,
        goldLeft: Math.floor(lobbyRng() * (pPlace <= 2 ? 28 : pPlace >= 6 ? 34 : 18)),
        damageDealt: Math.round(55 + (9 - pPlace) * 19 + lobbyRng() * 32),
        augments: oppAugs,
        units: oppUnits,
      });
    }

    matches.push({
      placement,
      lpDelta,
      level,
      timeAgo: timeLabels[i] || '1 tuần trước',
      duration: `${Math.round(28 + rng() * 11)}:${String(Math.floor(rng() * 60)).padStart(2, '0')}`,
      queueType: i === 4 && rng() > 0.7 ? 'Double Up' : 'Xếp hạng',
      queueId: 1100,
      tacticianIcon: tac?.icon,
      compName: comp.name,
      augments: augs,
      units: pickedUnits,
      damageDealt: myDamageDealt,
      goldLeft: myGoldLeft,
      lobby,
    });
  }

  // Compute LP progression over last 20 games (oldest -> newest)
  const recentLpTrend: number[] = [];
  let cursorLp = lp;
  const reverseDeltas = [...recentPlacements].map((p) => LP_BY_PLACEMENT[p - 1]);
  for (let i = 0; i < reverseDeltas.length; i++) {
    recentLpTrend.unshift(cursorLp);
    cursorLp = Math.max(0, cursorLp - reverseDeltas[i]);
  }

  const avgPlace = Number(
    (recentPlacements.reduce((a, b) => a + b, 0) / recentPlacements.length).toFixed(2)
  );
  const top4Rate = Number(
    ((recentPlacements.filter((p) => p <= 4).length / recentPlacements.length) * 100).toFixed(1)
  );
  const winRate = Number(
    ((recentPlacements.filter((p) => p === 1).length / recentPlacements.length) * 100).toFixed(1)
  );

  return {
    riotId,
    profileIconUrl: `https://ddragon.leagueoflegends.com/cdn/${ddVer}/img/profileicon/${profileIconId}.png`,
    region,
    tierName: tierObj.name,
    tierKey: tierObj.key,
    lp,
    regionRank,
    topPercent,
    gamesPlayed: Math.round(140 + rng() * 260),
    avgPlace,
    top4Rate,
    winRate,
    recentPlacements,
    recentLpTrend,
    matches,
    source: 'demo',
  };
}

export function buildDemoLeaderboard(region: 'VN2' | 'KR' | 'NA1' | 'EUW1'): LeaderboardEntry[] {
  const handlesByRegion: Record<string, string[]> = {
    VN2: [
      'GD Royal#VN2',
      'Khar1ch#VN2',
      'YBY1#VN2',
      'Đức Mạnh#VN2',
      'Bánh Mì Chảo#VN2',
      'P1nky#VN2',
      'Táo Đỏ#VN2',
      'Stillness#VN2',
      'MidFeed#VN2',
      'Trà Đá#VN2',
      'Lẩu Thái#VN2',
      'Phở Bò#VN2',
      'Kazuha#VN2',
      'Hải Dương#VN2',
      'Nấm Lùn#VN2',
    ],
    KR: [
      'T1 Bebe872#KR',
      'KeriaTFT#KR',
      'sologesangKR#KR',
      'Binteum#KR',
      'OhNo#KR',
      'Ddalgi#KR',
      'Gopchang#KR',
      'JaeJae#KR',
      'Minsoo#KR',
      'ChovyTFT#KR',
    ],
    NA1: [
      'Dishsoap#NA1',
      'setsuko#NA1',
      'k3soju#NA1',
      'Frodan#NA1',
      'prestivent#NA1',
      'robinsongz#NA1',
      'wasianiverson#NA1',
      'Kiyoon#NA1',
      'EmilyWang#NA1',
      'SpencerTFT#NA1',
    ],
    EUW1: [
      'Skipaeus#EUW',
      'Double61#EUW',
      'Enzosx#EUW',
      'PasDeBol#EUW',
      'Bränk#EUW',
      'Xperion#EUW',
      'Deisik#EUW',
      'Canbizz#EUW',
      'Voltariux#EUW',
      'Sly#EUW',
    ],
  };

  const names = handlesByRegion[region] ?? handlesByRegion.VN2;
  const rng = makeRng(hashSeed(`LB@${region}`));
  let topLp = region === 'KR' ? 1640 : region === 'VN2' ? 1580 : 1530;

  return names.map((riotId, idx) => {
    const wins = Math.round(95 + rng() * 140);
    const losses = Math.round(70 + rng() * 110);
    const lp = idx === 0 ? topLp : (topLp = Math.max(920, topLp - Math.round(18 + rng() * 45)));
    return {
      rank: idx + 1,
      riotId,
      lp,
      wins,
      losses,
      winRate: Number(((wins / Math.max(1, wins + losses)) * 100).toFixed(1)),
      tierKey: lp >= 1050 ? 'Challenger' : 'Grandmaster',
    };
  });
}

export function findOrCreatePlayer(
  query: string,
  region: 'VN2' | 'KR' | 'NA1' | 'EUW1'
): PlayerProfile {
  const normalized = query.trim().toLowerCase();
  const featured = FEATURED_PLAYERS.find(
    (p) =>
      p.riotId.toLowerCase() === normalized ||
      p.riotId.split('#')[0].toLowerCase() === normalized
  );
  if (featured) return featured;
  return buildPlayerProfile(query.trim() || 'Kỳ Thủ TFT#VN2', region);
}
