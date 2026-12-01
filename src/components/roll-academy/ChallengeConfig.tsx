import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { tx } from '../../lib/i18n/tx';
import type { AcademyChampion, AcademyRules } from '../../lib/roll-academy/types';
import { CloseIcon, PlusIcon } from '../common/ui-icons';
import { TftSegmented } from '../primitives/TftSegmented';
import { AcademyArtwork } from './AcademyArtwork';
import { useAcademyNames } from './academy-display';
import { challengeText, type ChallengeDef } from './challenge-catalog';
import { CostPill, DifficultyPill } from './challenge-pills';
import type { AcademyPreset, SetupState } from './challenge-state';
import { TargetPicker } from './TargetPicker';

/** Quick-pick values plus the current one, so an exact value from Advanced never disappears. */
function withCurrent(values: readonly number[], current: number): number[] {
  const key = (value: number) => (value === 0 ? Infinity : value);
  return (values.includes(current) ? [...values] : [...values, current]).sort((a, b) => key(a) - key(b));
}

const spring = { type: 'spring', stiffness: 520, damping: 40, mass: 0.7 } as const;

/** Compact strip under the tiles: targets, level, gold, time and the start button. */
export function ChallengeConfig({ def, state, set, rules, roster, preset, absent, error, disabled, preparing, onToggleTarget, onStart }: {
  def: ChallengeDef;
  state: SetupState;
  set: (patch: Partial<SetupState>) => void;
  rules: AcademyRules;
  roster: readonly AcademyChampion[];
  preset?: AcademyPreset;
  absent: readonly string[];
  error: string;
  disabled: boolean;
  preparing: boolean;
  onToggleTarget: (id: string) => void;
  onStart: () => void;
}) {
  const name = useAcademyNames();
  const [open, setOpen] = useState(false);
  const costOf = new Map(roster.map((champion) => [champion.id, champion.cost]));
  const { title, help } = challengeText(def.id);
  const reaction = def.mode === 'reaction';
  const numeric = (values: readonly number[], current: number, label: (value: number) => string) =>
    withCurrent(values, current).filter((value) => !(reaction && value === 0)).map((value) => ({ value: String(value), label: label(value) }));
  const levelOptions = numeric(def.levels, state.level, String).filter(({ value }) => Number(value) >= rules.minLevel && Number(value) <= rules.maxLevel);

  return (
    <section className="ra-config" aria-label={tx('Exercise setup', 'Thiết lập bài tập')}>
      <div className="ra-config-swap" key={def.id}>
        <div className="ra-config-head">
          <h2>{title}</h2>
          <DifficultyPill difficulty={def.difficulty} />
          <p>{preset?.label ? tx('From comp: {name}', 'Từ đội hình: {name}', { name: preset.label }) : help}</p>
        </div>
        <div className="ra-config-body">
          <div className="ra-config-group ra-config-targets">
            <span className="ra-config-label">{tx('Target champions', 'Tướng mục tiêu')}</span>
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
          <div className="ra-config-start">
            <button type="button" className="ra-cta" disabled={disabled} onClick={onStart}>{tx('Start practice', 'Bắt đầu luyện')}</button>
          </div>
        </div>
      </div>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div key="picker" className="ra-picker-wrap" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.32, ease: [0.23, 1, 0.32, 1] }}>
            <TargetPicker rules={rules} roster={roster} targetIds={state.targetIds} single={def.mode === 'reroll'} onToggle={onToggleTarget} />
          </motion.div>
        )}
      </AnimatePresence>
      <div className="ra-config-notes" aria-live="polite">
        {preset?.excludedCount ? <p className="ra-setting-help">{tx('{n} comp units unavailable', '{n} tướng trong đội hình không có sẵn', { n: preset.excludedCount })}</p> : null}
        {absent.length > 0 && <p className="ra-setting-help">{tx('Not in shop at this level: {names}', 'Chưa ra ở cấp này: {names}', { names: absent.map(name).join(', ') })}</p>}
        {state.targetIds.length === 0 && <p className="ra-setting-help">{tx('No target yet.', 'Chưa chọn tướng.')}</p>}
        {preparing && <p role="status" className="ra-setting-help">{tx('Preparing practice art…', 'Đang chuẩn bị hình ảnh…')}</p>}
        {error && <p role="alert" className="ra-error">{error}</p>}
      </div>
    </section>
  );
}
