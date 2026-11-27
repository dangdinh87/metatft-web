import type { BoardUnit, StatsRegion } from '../../types/tft';

export type DetailEntityKind = 'comp' | 'unit' | 'item' | 'trait' | 'augment';

export interface DetailRoute {
  kind: DetailEntityKind;
  id: string;
}

export interface DetailPageCommonProps {
  id: string;
  region: StatsRegion;
  rankFilter: string;
  onNavigateDetail: (route: DetailRoute) => void;
  onBack: () => void;
  onOpenInBuilder: (units: BoardUnit[], title?: string) => void;
}

export const OPEN_DETAIL_EVENT = 'metatft:open-detail';

export function openEntityDetail(kind: DetailEntityKind, id: string): void {
  if (typeof window === 'undefined' || !id) return;
  window.dispatchEvent(
    new CustomEvent<DetailRoute>(OPEN_DETAIL_EVENT, { detail: { kind, id } })
  );
}

/** Open a player profile (/players/{region}/{name-tag}) from anywhere in the app. */
export const OPEN_PLAYER_EVENT = 'metatft:open-player';

export interface PlayerProfileRef {
  region: string;
  riotId: string;
}

export function openPlayerProfile(region: string, riotId: string): void {
  if (typeof window === 'undefined' || !riotId) return;
  window.dispatchEvent(
    new CustomEvent<PlayerProfileRef>(OPEN_PLAYER_EVENT, { detail: { region, riotId } })
  );
}
