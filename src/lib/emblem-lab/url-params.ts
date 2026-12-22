/**
 * Emblem Lab's query parameter names, apart from url-state.ts on purpose: App.tsx imports this list on every
 * page, and url-state.ts pulls the emblem rules and finder, which would then ship in the entry chunk instead of
 * the Emblem Lab one. Keep this module free of imports.
 */

/** The picked emblems: `?emblem=a,b` */
export const EMBLEM_PARAM = 'emblem';

/** The page's tab: absent = "Đội có số liệu", `build` = "Tự xếp đội" */
export const EMBLEM_VIEW_PARAM = 'view';

/**
 * Query parameters the Emblem Lab page owns; App.tsx drops them on every other page. The `el-*` ones belong
 * to the removed planner (level, goal, budget…): links carrying them still open, the page reads only
 * `emblem` and drops the rest on its first URL write.
 */
export const EMBLEM_PLANNER_PARAMS = [
  EMBLEM_PARAM, EMBLEM_VIEW_PARAM, 'el-level', 'el-goal', 'el-mode', 'el-budget', 'el-path', 'el-required', 'el-excluded',
  'el-carry', 'el-items', 'el-unlocked', 'el-owned', 'el-rules',
] as const;
