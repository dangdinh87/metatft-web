import { useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { tx } from '../../lib/i18n/tx';
import type { AcademyChampion, AcademyRules } from '../../lib/roll-academy/types';
import { CloseIcon, PlusIcon } from '../common/ui-icons';
import { TftSegmented } from '../primitives/TftSegmented';
import { AcademyArtwork } from './AcademyArtwork';
import { useAcademyNames } from './academy-display';
import type { ChallengeDef } from './challenge-catalog';
import { CostPill } from './challenge-pills';
import type { AcademyPreset, SetupState } from './challenge-state';
import { TargetPicker } from './TargetPicker';

/** Quick-pick values plus the current one, so an exact value from Advanced never disappears. */
function withCurrent(values: readonly number[], current: number): number[] {
  const key = (value: number) => (value === 0 ? Infinity : value);
  return (values.includes(current) ? [...values] : [...values, current]).sort((a, b) => key(a) - key(b));
}

const spring = { type: 'spring', stiffness: 520, damping: 40, mass: 0.7 } as const;

/** Body of the setup modal: target champions, level / gold / time quick picks and the notes that explain a blocked start. */
export function ChallengeConfig({ def, state, set, rules, roster, preset, absent, error, preparing, onToggleTarget }: {
  def: ChallengeDef;
  state: SetupState;
  set: (patch: Partial<SetupState>) => void;
  rules: AcademyRules;
  roster: readonly AcademyChampion[];
  preset?: AcademyPreset;
  absent: readonly string[];
  error: string;
  preparing: boolean;
  onToggleTarget: (id: string) => void;
}) {
  const name = useAcademyNames();
  const [open, setOpen] = useState(false);
  const picker = useRef<HTMLDivElement>(null);
  const costOf = new Map(roster.map((champion) => [champion.id, champion.cost]));
  const reaction = def.mode === 'reaction';
  const numeric = (values: readonly number[], current: number, label: (value: number) => string) =>
    withCurrent(values, current).filter((value) => !(reaction && value === 0)).map((value) => ({ value: String(value), label: label(value) }));
  const levelOptions = numeric(def.levels, state.level, String).filter(({ value }) => Number(value) >= rules.minLevel && Number(value) <= rules.maxLevel);

  return (
    <div className="ra-config">
      <div className="ra-config-group ra-config-targets">
        <span className="ra-config-label">
          {tx('Target champions', 'Tướng mục tiêu')}
          {preset?.label && <em>{tx('From comp: {name}', 'Từ đội hình: {name}', { name: preset.label })}</em>}
        </span>
        <div className="ra-chips">
          <AnimatePresence initial={false} mode="popLayout">
            {state.targetIds.map((id) => (
              <motion.button
                layout
                key={id}
                type="button"
                className="ra-chip"
                aria-label={tx('Remove {name}', 'Bỏ {name}', { name: name(id) })}
                onClick={() => onToggleTarget(id)}
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                transition={spring}
              >
                <AcademyArtwork rules={rules} id={id} cost={costOf.get(id)} type="square" className="ra-chip-art" />
                <span className="ra-chip-name">{name(id)}</span>
                {costOf.has(id) && <CostPill cost={costOf.get(id) ?? 1} />}
                <CloseIcon className="ra-chip-x" />
              </motion.button>
            ))}
          </AnimatePresence>
          <button type="button" className="ra-add" aria-expanded={open} data-open={open}
            aria-label={tx('Add target champions', 'Thêm tướng mục tiêu')} onClick={() => setOpen(!open)}>
            <PlusIcon className="size-4" />
          </button>
        </div>
        <AnimatePresence initial={false}>
          {open && (
            <motion.div key="picker" ref={picker} className="ra-picker-wrap" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.32, ease: [0.23, 1, 0.32, 1] }}
              onAnimationComplete={() => picker.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })}>
              <TargetPicker rules={rules} roster={roster} targetIds={state.targetIds} single={def.mode === 'reroll'} onToggle={onToggleTarget} />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      <div className="ra-config-segs">
        <div className="ra-config-group">
          <span className="ra-config-label">{tx('Level', 'Cấp')}</span>
          <TftSegmented size="md" value={String(state.level)} options={levelOptions}
            onChange={(value) => set({ level: Number(value) })} ariaLabel={tx('Starting level', 'Cấp khởi đầu')} />
        </div>
        <div className="ra-config-group">
          <span className="ra-config-label">{tx('Gold', 'Vàng')}</span>
          <TftSegmented size="md" value={String(state.gold)} options={numeric(def.golds, state.gold, String)}
            onChange={(value) => set({ gold: Number(value) })} ariaLabel={tx('Starting gold', 'Vàng khởi đầu')} />
        </div>
        <div className="ra-config-group">
          <span className="ra-config-label">{tx('Time', 'Thời gian')}</span>
          <TftSegmented size="md" value={String(state.seconds)} options={numeric(def.times, state.seconds, (value) => (value === 0 ? '∞' : `${value}s`))}
            onChange={(value) => set({ seconds: Number(value) })} ariaLabel={tx('Time limit', 'Giới hạn thời gian')} />
        </div>
      </div>
      <div className="ra-config-notes" aria-live="polite">
        {preset?.excludedCount ? <p className="ra-setting-help">{tx('{n} comp units cannot be practised', '{n} tướng của đội hình không luyện được', { n: preset.excludedCount })}</p> : null}
        {absent.length > 0 && <p className="ra-setting-help">{tx('Not in the shop at this level: {names}', 'Cấp này shop chưa ra: {names}', { names: absent.map(name).join(', ') })}</p>}
        {state.targetIds.length === 0 && <p className="ra-setting-help">{tx('No target yet.', 'Chưa chọn tướng mục tiêu.')}</p>}
        {preparing && <p role="status" className="ra-setting-help">{tx('Loading champion art…', 'Đang tải hình tướng…')}</p>}
        {error && <p role="alert" className="ra-error">{error}</p>}
      </div>
    </div>
  );
}
