/**
 * GET /api/tft/insights: one endpoint for the match-derived insights, shared by the Worker and the
 * dev server so both answer identically.
 *
 *   kind=unit-items     &unit=<champion id>            item and 3-item build stats of one champion
 *   kind=top-items                                     the most-held items of every champion (tooltips)
 *   kind=augment-stages [&augment=<id>]                avg place by pick stage (2-1 / 3-2 / 4-2)
 *   kind=patch-impact   [&patch=18.7]                  biggest champion / comp movers vs the previous patch
 *   kind=patch-trend    &unit=<champion id>            a champion's average place over recent patches
 *
 * Common: region (server or GLOBAL), tier (rank bracket). Answers `{ data }`, `data` null when the
 * numbers are missing or too thin to show; the UI then renders nothing (or its static fallback).
 */
import { parseStatsRegion } from '../riot/client';
import { parseRankBracket } from '../rank-brackets';
import type { DbAdapter } from '../db/adapter';
import { readAugmentStages, readItemHolders, readPatchImpact, readRoleItems, readTopItems, readUnitItems, readUnitPatchTrend } from './insights-store';

export type InsightKind = 'unit-items' | 'top-items' | 'role-items' | 'item-holders' | 'augment-stages' | 'patch-impact' | 'patch-trend';

const ID_RE = /^[A-Za-z0-9_.-]{1,80}$/;
const PATCH_RE = /^\d{1,2}\.\d{1,2}$/;
/** A role has ~15 champions in a set; the cap only bounds the query string. */
const MAX_ROLE_UNITS = 40;

export const INSIGHTS_PATH = '/api/tft/insights';

export async function handleInsightsRequest(
  db: DbAdapter,
  params: URLSearchParams
): Promise<{ status: number; body: { data: unknown } | { error: string } }> {
  const region = parseStatsRegion(params.get('region'));
  if (!region) return { status: 400, body: { error: 'Khu vực không hợp lệ.' } };
  const bracket = parseRankBracket(params.get('tier'));
  const kind = params.get('kind') as InsightKind | null;
  const unit = params.get('unit') || '';
  const augment = params.get('augment') || '';
  const patch = params.get('patch') || '';

  switch (kind) {
    case 'unit-items':
      if (!ID_RE.test(unit)) return { status: 400, body: { error: 'Thiếu mã tướng.' } };
      return { status: 200, body: { data: await readUnitItems(db, region, bracket, unit) } };
    case 'top-items':
      return { status: 200, body: { data: await readTopItems(db, region, bracket) } };
    case 'patch-trend':
      if (!ID_RE.test(unit)) return { status: 400, body: { error: 'Thiếu mã tướng.' } };
      return { status: 200, body: { data: await readUnitPatchTrend(db, region, bracket, unit) } };
    case 'role-items': {
      // Champions of one role, comma-separated (the client picks them from the set data)
      const units = (params.get('units') || '').split(',').filter(Boolean);
      if (units.length === 0 || units.length > MAX_ROLE_UNITS || !units.every((u) => ID_RE.test(u))) {
        return { status: 400, body: { error: 'Danh sách tướng không hợp lệ.' } };
      }
      return { status: 200, body: { data: await readRoleItems(db, region, bracket, units) } };
    }
    case 'item-holders': {
      const item = params.get('item') || '';
      if (!ID_RE.test(item)) return { status: 400, body: { error: 'Thiếu mã trang bị.' } };
      return { status: 200, body: { data: await readItemHolders(db, region, bracket, item) } };
    }
    case 'augment-stages':
      if (augment && !ID_RE.test(augment)) return { status: 400, body: { error: 'Mã lõi không hợp lệ.' } };
      return { status: 200, body: { data: await readAugmentStages(db, region, bracket, augment || undefined) } };
    case 'patch-impact':
      if (patch && !PATCH_RE.test(patch)) return { status: 400, body: { error: 'Bản cập nhật không hợp lệ.' } };
      return { status: 200, body: { data: await readPatchImpact(db, region, bracket, patch || undefined) } };
    default:
      return { status: 400, body: { error: 'Loại dữ liệu không hợp lệ.' } };
  }
}
