import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { getAcademyItemCatalog } from '../../data/roll-academy-items';
import { buildRealisticScenario, realisticDraft, REALISTIC_PRESETS, TRAINING_ARMORIES, TRAINING_LOOT, type RealisticDraft } from '../../data/roll-academy-realistic';
import { tx } from '../../lib/i18n/tx';
import { preloadAcademyIcons } from '../../lib/roll-academy/academy-assets';
import type { AcademyChampion, AcademyRules, AcademyStars, TrainingScenario } from '../../lib/roll-academy/types';
import { useAcademyNames } from './academy-display';
import './realistic-setup.css';

const stars = [1, 2, 3] as const;

interface Option { id: string; label: string }

function Choice({ label, values, value, onChange }: {
  label: string; values: readonly Option[]; value: string; onChange: (value: string) => void;
}) {
  return <select aria-label={label} value={value} onChange={event => onChange(event.target.value)}>
    {values.map(option => <option key={option.id} value={option.id}>{option.label}</option>)}
  </select>;
}

function Rows<T>({ title, values, limit, addValue, set, render }: {
  title: string; values: readonly T[]; limit: number; addValue: T; set: (next: T[]) => void;
  render: (value: T, update: (next: T) => void) => ReactNode;
}) {
  return <fieldset className="ra-realistic-rows">
    <legend>{title}</legend>
    {values.map((value, index) => <div className="ra-realistic-row" key={index}>
      {render(value, next => set(values.map((previous, current) => current === index ? next : previous)))}
      <button type="button" className="ra-realistic-remove" aria-label={tx('Remove row {n}', 'Xóa dòng {n}', { n: index + 1 })}
        onClick={() => set(values.filter((_, current) => current !== index))}>×</button>
    </div>)}
    <button type="button" className="ra-realistic-add" disabled={values.length >= limit}
      onClick={() => set([...values, addValue])}>{tx('Add', 'Thêm')}</button>
  </fieldset>;
}

export function RealisticSetup({ rules, roster, disabled, onStart }: {
  rules: AcademyRules; roster: readonly AcademyChampion[]; disabled: boolean;
  onStart: (scenario: TrainingScenario, highlight: boolean) => void;
}) {
  const catalog = useMemo(() => getAcademyItemCatalog(rules), [rules]);
  const name = useAcademyNames();
  const [selected, setSelected] = useState(REALISTIC_PRESETS[0].id);
  const [draft, setDraft] = useState(realisticDraft);
  const [error, setError] = useState('');
  const { startingItems, startingUnits, equipment: goals, loot, armories } = draft;
  useEffect(() => {
    const needed = new Set(startingItems);
    for (const { itemId } of startingUnits) if (itemId) needed.add(itemId);
    for (const { itemId } of goals) needed.add(itemId);
    for (const orb of TRAINING_LOOT) {
      if (!loot.includes(orb.id)) continue;
      for (const reward of orb.reward ? [orb.reward] : orb.rewards ?? []) {
        for (const id of reward.itemIds ?? []) needed.add(id);
      }
    }
    for (const armory of TRAINING_ARMORIES) {
      if (armories?.includes(armory.id)) for (const id of armory.itemIds) needed.add(id);
    }
    const icons = catalog.flatMap(item => item.icon && (needed.has(item.id)
      || (item.supported !== false && item.recipe?.every(ingredient => needed.has(ingredient)))) ? [item.icon] : []);
    void preloadAcademyIcons(icons);
  }, [catalog, startingItems, startingUnits, goals, loot, armories]);
  if (catalog.length === 0 || roster.length === 0) return null;
  const champions = roster.map(({ id }) => ({ id, label: name(id) })).sort((a, b) => a.label.localeCompare(b.label));
  const items = catalog.filter(item => item.supported !== false).map(item => ({ id: item.id, label: tx(item.nameEn, item.name) }))
    .sort((a, b) => a.label.localeCompare(b.label));
  const equipment = items.filter(option => catalog.some(item => option.id === item.id && item.category !== 'consumable'));
  const rewards = TRAINING_LOOT.map(orb => ({ id: orb.id, label: tx(orb.labelEn ?? orb.label, orb.label) }));
  const armoryOptions = TRAINING_ARMORIES.map(armory => ({ id: armory.id, label: tx(armory.labelEn ?? armory.label, armory.label) }));
  const targetOptions = champions.filter(champion => draft.targetIds.includes(champion.id));
  const choose = <K extends keyof RealisticDraft>(key: K, value: RealisticDraft[K]) => {
    setError('');
    setDraft(current => ({ ...current, [key]: value }));
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    try { onStart(buildRealisticScenario(rules, roster, catalog, draft), false); }
    catch { setError(tx('Check the targets, starting units and equipment.', 'Kiểm tra tướng mục tiêu, tướng đầu lượt và trang bị.')); }
  };
  const starOptions = stars.map(value => ({ id: String(value), label: `${value}★` }));

  return <section className="ra-realistic" aria-labelledby="ra-realistic-title">
    <h2 id="ra-realistic-title">{tx('Realistic Roll Down', 'Roll thực chiến')}</h2>
    <p>{tx('Roll, open loot and equip your units under a timer. The item bench sits to the left of your board.',
      'Roll, mở cầu và gắn đồ trong thời gian giới hạn. Kho trang bị nằm bên trái sân đấu.')}</p>
    <form onSubmit={submit}>
      <div className="ra-realistic-presets" aria-label={tx('Practice scenarios', 'Kịch bản luyện tập')}>
        {REALISTIC_PRESETS.map(preset => <button type="button" key={preset.id} data-realistic-preset={preset.id}
          aria-pressed={selected === preset.id} onClick={() => { setSelected(preset.id); setDraft(realisticDraft(preset)); setError(''); }}>
          {tx(preset.en, preset.vi)}
        </button>)}
      </div>
      <div className="ra-realistic-summary">
        <span>{tx('Level {level} · {gold} gold · {seconds}s', 'Cấp {level} · {gold} vàng · {seconds}s', {
          level: draft.level, gold: draft.gold, seconds: draft.seconds,
        })}</span>
        <button type="submit" className="btn-primary" data-realistic-start disabled={disabled}>
          {tx('Start realistic roll down', 'Bắt đầu roll thực chiến')}
        </button>
      </div>
      <details>
        <summary>{tx('Customize scenario', 'Tùy chỉnh kịch bản')}</summary>
        <div className="ra-realistic-fields">
          <label>{tx('Starting level', 'Cấp khởi đầu')}<input type="number" min={rules.minLevel} max={rules.maxLevel}
            value={Number.isNaN(draft.level) ? '' : draft.level} onChange={event => choose('level', event.target.valueAsNumber)} required /></label>
          <label>{tx('Starting gold', 'Vàng khởi đầu')}<input type="number" min={0} max={999}
            value={Number.isNaN(draft.gold) ? '' : draft.gold} onChange={event => choose('gold', event.target.valueAsNumber)} required /></label>
          <label>{tx('Timer (seconds)', 'Thời gian (giây)')}<input type="number" min={1} max={300}
            value={Number.isNaN(draft.seconds) ? '' : draft.seconds} onChange={event => choose('seconds', event.target.valueAsNumber)} required /></label>
          <label>{tx('Random seed', 'Seed ngẫu nhiên')}<input value={draft.seed} maxLength={128}
            onChange={event => choose('seed', event.target.value)} required /></label>
          <label>{tx('Difficulty', 'Độ khó')}
            <Choice label={tx('Difficulty', 'Độ khó')} values={[
              { id: 'easy', label: tx('Easy', 'Dễ') }, { id: 'standard', label: tx('Standard', 'Chuẩn') }, { id: 'hard', label: tx('Hard', 'Khó') },
            ]} value={draft.difficulty} onChange={value => choose('difficulty', value as RealisticDraft['difficulty'])} />
          </label>
          <label>{tx('Shared pool opponents', 'Đối thủ trong bể chung')}
            <Choice label={tx('Shared pool opponents', 'Đối thủ trong bể chung')} values={[
              { id: 'free', label: tx('Solo', 'Luyện một mình') }, { id: 'realistic', label: tx('Mixed lobby', 'Đối thủ đa dạng') },
              { id: 'contested', label: tx('Target contesters', 'Đối thủ tranh bài') }, { id: 'dynamic', label: tx('Timed roll downs', 'Đối thủ roll theo thời gian') },
            ]} value={draft.lobby} onChange={value => choose('lobby', value as RealisticDraft['lobby'])} />
          </label>
          {draft.lobby !== 'free' && <label>{tx('Opponents contesting your targets', 'Số đối thủ tranh tướng mục tiêu')}<input type="number" min={0} max={7}
            value={Number.isNaN(draft.opponentCount) ? '' : draft.opponentCount} onChange={event => choose('opponentCount', event.target.valueAsNumber)} required /></label>}
          <label>{tx('Target stars', 'Số sao mục tiêu')}<Choice label={tx('Target stars', 'Số sao mục tiêu')}
            values={starOptions} value={String(draft.targetStars)} onChange={value => choose('targetStars', Number(value) as AcademyStars)} /></label>
        </div>
        <Rows title={tx('Target champions', 'Tướng mục tiêu')} values={draft.targetIds} limit={6} addValue={champions[0].id}
          set={next => setDraft(current => ({ ...current, targetIds: next, equipment: current.equipment.filter(goal => next.includes(goal.championId)) }))}
          render={(value, change) => <Choice label={tx('Target champion', 'Tướng mục tiêu')} values={champions} value={value} onChange={change} />} />
        <Rows title={tx('Starting board and bench', 'Sân và hàng chờ khởi đầu')} values={draft.startingUnits} limit={16}
          addValue={{ championId: champions[0].id, zone: 'bench', stars: 1 }} set={next => choose('startingUnits', next)}
          render={(value, change) => <>
            <Choice label={tx('Starting champion', 'Tướng khởi đầu')} values={champions} value={value.championId} onChange={championId => change({ ...value, championId })} />
            <Choice label={tx('Starting stars', 'Sao khởi đầu')} values={starOptions} value={String(value.stars)} onChange={stars => change({ ...value, stars: Number(stars) as AcademyStars })} />
            <Choice label={tx('Starting position', 'Vị trí khởi đầu')} values={[{ id: 'board', label: tx('Board', 'Sân') }, { id: 'bench', label: tx('Bench', 'Hàng chờ') }]}
              value={value.zone} onChange={zone => change({ ...value, zone: zone as 'board' | 'bench' })} />
            <Choice label={tx('Starting equipped item', 'Trang bị đang mang')} values={[{ id: '', label: tx('No equipment', 'Trống') }, ...equipment]}
              value={value.itemId ?? ''} onChange={itemId => change({ ...value, itemId })} />
          </>} />
        <Rows title={tx('Starting items', 'Đồ trong kho khởi đầu')} values={draft.startingItems} limit={20} addValue={items[0].id}
          set={next => choose('startingItems', next)} render={(value, change) => <Choice label={tx('Starting item', 'Đồ khởi đầu')} values={items} value={value} onChange={change} />} />
        <Rows title={tx('Training rewards', 'Phần thưởng luyện tập')} values={draft.loot} limit={8} addValue={rewards[0].id}
          set={next => choose('loot', next)} render={(value, change) => <Choice label={tx('Training reward', 'Phần thưởng luyện tập')} values={rewards} value={value} onChange={change} />} />
        <Rows title={tx('Practice armories', 'Rương chọn đồ luyện tập')} values={armories ?? []} limit={6} addValue={armoryOptions[0].id}
          set={next => choose('armories', next)} render={(value, change) => <Choice label={tx('Practice armory', 'Rương chọn đồ luyện tập')} values={armoryOptions} value={value} onChange={change} />} />
        {targetOptions.length > 0 && <Rows title={tx('Target equipment', 'Trang bị mục tiêu')} values={draft.equipment} limit={12}
          addValue={{ championId: targetOptions[0].id, itemId: equipment[0].id }} set={next => choose('equipment', next)}
          render={(value, change) => <>
            <Choice label={tx('Equipment target', 'Tướng nhận trang bị mục tiêu')} values={targetOptions} value={value.championId} onChange={championId => change({ ...value, championId })} />
            <Choice label={tx('Target item', 'Đồ mục tiêu')} values={equipment} value={value.itemId} onChange={itemId => change({ ...value, itemId })} />
          </>} />}
      </details>
      {error && <p className="ra-error" role="alert">{error}</p>}
    </form>
  </section>;
}
