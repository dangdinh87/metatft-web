/** Browser fetch for GET /api/tft/rank-history. Failures read as "no history" so the chart just stays hidden. */
import type { RankHistoryPoint } from './rank-score';

export async function fetchRankHistory(region: string, riotId: string, signal?: AbortSignal): Promise<RankHistoryPoint[]> {
  try {
    const res = await fetch(
      `/api/tft/rank-history?region=${encodeURIComponent(region)}&riotId=${encodeURIComponent(riotId)}`,
      { signal }
    );
    if (!res.ok) return [];
    const data = (await res.json()) as { points?: RankHistoryPoint[] };
    return Array.isArray(data.points) ? data.points : [];
  } catch {
    return [];
  }
}
