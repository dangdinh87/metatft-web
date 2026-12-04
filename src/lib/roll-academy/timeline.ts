import type { AcademyAction, Session, TimelineEvent } from './types';

/** The champion an action is about, read before it runs (a buy empties its slot, a sell empties its tile). */
export function actionSubject(state: Session, action: AcademyAction): string | undefined {
  if (action.type === 'buy') return state.player.shop[action.slot]?.championId;
  if (action.type === 'sell') return state.player[action.at.zone]?.[action.at.index]?.championId;
  return undefined;
}

/** What the report charts for a player action that just succeeded; null for actions that move neither gold nor shop. */
export function timelineEvent(
  next: Session,
  action: AcademyAction,
  before: { subject: string | undefined; bought: number; missed: number; gold: number },
): TimelineEvent | null {
  const base = { t: next.elapsedMs, gold: next.player.gold };
  switch (action.type) {
    case 'refresh':
      return { ...base, kind: 'roll', missed: next.metrics.targetsMissed - before.missed };
    case 'buyXp':
      return { ...base, kind: 'xp' };
    case 'sell':
      return { ...base, kind: 'sell', championId: before.subject };
    case 'collectLoot':
      return base.gold > before.gold ? { ...base, kind: 'loot' } : null;
    case 'buy': {
      const target = next.metrics.targetsBought > before.bought;
      const times = next.metrics.reactionTimesMs;
      return { ...base, kind: 'buy', championId: before.subject, target, reactionMs: target ? times[times.length - 1] : undefined };
    }
    default:
      return null;
  }
}
