import { CheckCircleIcon } from '@solar-icons/react/bold-duotone/check-circle';
import { DangerCircleIcon } from '@solar-icons/react/bold-duotone/danger-circle';
import { DangerTriangleIcon } from '@solar-icons/react/bold-duotone/danger-triangle';
import { QuestionCircleIcon } from '@solar-icons/react/bold-duotone/question-circle';
import { RefreshCircleIcon } from '@solar-icons/react/bold-duotone/refresh-circle';
import type { Level } from '../lib/types';
import { cx } from './parts';

const LOOK = { error: [DangerTriangleIcon, 'text-bad'], warn: [DangerCircleIcon, 'text-gold'], recovering: [RefreshCircleIcon, 'text-teal'], unknown: [QuestionCircleIcon, 'text-dim'], ok: [CheckCircleIcon, 'text-good'] } as const;
export const LEVEL_TEXT: Record<Level, string> = { error: 'text-bad', warn: 'text-gold-soft', recovering: 'text-teal', unknown: 'text-dim', ok: 'text-soft' };
export function LevelIcon({ level, className }: { level: Level; className?: string }) {
  const [Icon, color] = LOOK[level];
  return <Icon className={cx('size-5 shrink-0', color, className)} aria-hidden />;
}
