import type { SiteLang } from './site-config';
import { buildSitePath } from './site-routes';

export const ROLL_ACADEMY_PARAMS = ['raUnits', 'raLevel', 'raName', 'raExcluded'] as const;
const [UNIT_PARAM, LEVEL_PARAM, NAME_PARAM, EXCLUDED_PARAM] = ROLL_ACADEMY_PARAMS;
const MAX_TARGETS = 12;
const UNIT_ID = /^[a-z0-9_]{1,64}$/i;

export interface RollAcademyPreset {
  level?: number;
  championIds?: string[];
  label?: string;
  excludedCount?: number;
}

export function buildRollAcademyLink(locale: SiteLang, preset: Required<RollAcademyPreset>): string {
  const { pathname } = buildSitePath({ lang: locale, tab: 'rollAcademy', detail: null });
  const params = new URLSearchParams({
    [UNIT_PARAM]: preset.championIds.slice(0, MAX_TARGETS).join(','),
    [LEVEL_PARAM]: String(preset.level),
    [NAME_PARAM]: preset.label.slice(0, 120),
    [EXCLUDED_PARAM]: String(preset.excludedCount),
  });
  return `${pathname}?${params}`;
}

function readBoundedInt(value: string | null, min: number, max: number): number | undefined {
  if (value === null || !/^\d{1,2}$/.test(value)) return undefined;
  const number = Number(value);
  return number >= min && number <= max ? number : undefined;
}

export function readRollAcademyPreset(search: string): RollAcademyPreset | undefined {
  const params = new URLSearchParams(search);
  if (!ROLL_ACADEMY_PARAMS.some((param) => params.has(param))) return undefined;
  const unitIds = (params.get(UNIT_PARAM) ?? '').slice(0, MAX_TARGETS * 65).split(',');
  return {
    championIds: [...new Set(unitIds.filter((id) => UNIT_ID.test(id)))].slice(0, MAX_TARGETS),
    level: readBoundedInt(params.get(LEVEL_PARAM), 1, 10),
    label: params.get(NAME_PARAM)?.slice(0, 120).trim() || undefined,
    excludedCount: readBoundedInt(params.get(EXCLUDED_PARAM), 0, 28),
  };
}
