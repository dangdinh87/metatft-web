import { useId, useState } from 'react';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import type { EmblemLabel, EmblemRequest, EmblemRules, EmblemStrategy } from '../../lib/emblem-lab/types';
import { LEVELS, STRATEGIES, strategyName } from './emblem-presentation';

function normalized(text: string) {
  return text.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/đ/g, 'd');
}

function Icon({ entry }: { entry?: EmblemLabel }) {
  return entry?.icon ? <img src={entry.icon} alt="" width={24} height={24} loading="lazy" /> : null;
}

function AddList({ title, entries, selected, change, limit }: {
  title: string;
  entries: readonly EmblemLabel[];
  selected: readonly string[];
  change: (ids: string[]) => void;
  limit: number;
}) {
  const { locName } = useLanguage();
  return <div className="eml-field">
    <label>{title}
      <select value="" disabled={selected.length >= limit} onChange={(event) => {
        if (event.target.value) change([...selected, event.target.value]);
      }}>
        <option value="">{tx('Add…', 'Thêm…')}</option>
        {entries.map((entry) => <option key={entry.id} value={entry.id}>{locName(entry)}</option>)}
      </select>
    </label>
    {selected.length > 0 && <div className="eml-pills">
      {selected.map((id, index) => {
        const entry = entries.find((candidate) => candidate.id === id);
        const name = entry ? locName(entry) : id;
        return <button type="button" key={`${id}-${index}`} onClick={() => change(selected.filter((_, i) => i !== index))}
          aria-label={tx('Remove {name}', 'Xóa {name}', { name })}><Icon entry={entry} />{name}<span aria-hidden="true">×</span></button>;
      })}
    </div>}
  </div>;
}

export function EmblemLabControls({ rules, request, update, strategy, chooseStrategy, busy, onSubmit, onCancel }: {
  rules: EmblemRules;
  request: EmblemRequest;
  update: (patch: Partial<EmblemRequest>) => void;
  strategy: EmblemStrategy;
  chooseStrategy: (strategy: EmblemStrategy) => void;
  busy: boolean;
  onSubmit: () => void;
  onCancel: () => void;
}) {
  const { locName, locDesc } = useLanguage();
  const [query, setQuery] = useState('');
  const searchId = useId();
  const needle = normalized(query.trim());
  const owned = request.emblemIds;
  const emblems = rules.emblems.filter((entry) => normalized(`${locName(entry)} ${entry.nameEn ?? ''} ${entry.name}`).includes(needle));
  const names = new Map(rules.units.map((unit) => [unit.id, unit]));
  const sortedUnits = [...rules.units].sort((a, b) => locName(a).localeCompare(locName(b)));
  const unlocked = request.unlockedUnitIds ?? [];
  const eligibleUnits = sortedUnits.filter((unit) => !unit.unlockCondition || unlocked.includes(unit.id));
  const selectedNames = (ids: readonly string[] = []) => ids.map((id) => names.get(id)).filter((unit) => unit !== undefined);
  const counts = new Map<string, number>();
  for (const id of owned) counts.set(id, (counts.get(id) ?? 0) + 1);
  const budgetLimit = request.level * 3;

  return <form className="eml-controls" onSubmit={(event) => { event.preventDefault(); onSubmit(); }}>
    <section>
      <h2>{tx('Your emblems', 'Ấn đang có')} <small>{owned.length}</small></h2>
      <label htmlFor={searchId} className="sr-only">{tx('Search emblems', 'Tìm ấn')}</label>
      <input id={searchId} type="search" value={query} onChange={(event) => setQuery(event.target.value)}
        placeholder={tx('Search emblems', 'Tìm theo tên ấn')} />
      <div className="eml-options" aria-label={tx('Available emblems', 'Danh sách ấn')}>
        {emblems.map((entry) => {
          const count = counts.get(entry.id) ?? 0;
          const name = locName(entry);
          return <button type="button" key={entry.id} data-emblem-option={entry.id} title={name}
            aria-label={tx('Add {name}', 'Thêm {name}', { name })} data-selected={count > 0}
            disabled={owned.length >= budgetLimit} onClick={() => update({ emblemIds: [...owned, entry.id] })}>
            <Icon entry={entry} /><span>{name}</span><b aria-hidden="true">{count ? `×${count}` : '+'}</b>
          </button>;
        })}
        {!emblems.length && <p>{tx('No matching emblems.', 'Không tìm thấy ấn phù hợp.')}</p>}
      </div>
      {owned.length > 0 && <div className="eml-pills" data-emblem-owned>
        {[...counts].map(([id, count]) => {
          const entry = rules.emblems.find((item) => item.id === id);
          const name = entry ? locName(entry) : id;
          return <button type="button" key={id} aria-label={tx('Remove one {name}', 'Bỏ một {name}', { name })}
            onClick={() => {
              const index = owned.indexOf(id);
              update({ emblemIds: owned.filter((_, i) => i !== index) });
            }}>
            <Icon entry={entry} />{name} <b>×{count}</b><span aria-hidden="true">−</span>
          </button>;
        })}
      </div>}
    </section>

    <section>
      <h2>{tx('Target level', 'Cấp mục tiêu')}</h2>
      <div className="eml-levels" role="group" aria-label={tx('Target level', 'Cấp mục tiêu')}>
        {LEVELS.map((level) => <button key={level} type="button" aria-pressed={request.level === level}
          onClick={() => update({ level })}>{level}</button>)}
      </div>
      <div className="eml-field">
        <label>{tx('Optimization goal', 'Mục tiêu tối ưu')}
          <select value={strategy} onChange={(event) => {
            const next = STRATEGIES.find((entry) => entry === event.target.value);
            if (next) chooseStrategy(next);
          }}>
            {STRATEGIES.map((entry) => <option key={entry} value={entry}>{strategyName(entry)}</option>)}
          </select>
        </label>
      </div>
      <div className="eml-field">
        <label>{tx('Search mode', 'Cách tìm')}
          <select value={request.mode ?? 'v2'} onChange={(event) => update({ mode: event.target.value === 'v1' ? 'v1' : 'v2' })}>
            <option value="v2">{tx('Optimize and explore', 'Tối ưu và khám phá')}</option>
            <option value="v1">{tx('Quick guide search', 'Tìm nhanh từ đội hình mẫu')}</option>
          </select>
        </label>
      </div>
      <label className="eml-check"><input type="checkbox" checked={Boolean(request.includeProgression)}
        onChange={(event) => update({ includeProgression: event.target.checked })} />
        {tx('Include a level 5–10 plan', 'Kèm lộ trình cấp 5–10')}
      </label>
    </section>

    <details className="eml-advanced">
      <summary>{tx('Champions, items and unlocks', 'Tướng, trang bị và mở khóa')}</summary>
      <AddList title={tx('Required champions', 'Tướng phải giữ')} entries={[...eligibleUnits, ...selectedNames(request.requiredUnitIds).filter((unit) => !eligibleUnits.includes(unit))]}
        selected={request.requiredUnitIds ?? []} limit={10} change={(ids) => update({ requiredUnitIds: [...new Set(ids)] })} />
      <AddList title={tx('Excluded champions', 'Tướng loại trừ')} entries={sortedUnits} selected={request.excludedUnitIds ?? []}
        limit={rules.units.length} change={(ids) => update({ excludedUnitIds: [...new Set(ids)] })} />
      <AddList title={tx('Owned equipment', 'Trang bị đang có')} entries={rules.items} selected={request.itemIds ?? []}
        limit={budgetLimit} change={(ids) => update({ itemIds: ids })} />
      <div className="eml-field">
        <label>{tx('Preferred carry', 'Chủ lực mong muốn')}
          <select value={request.preferredCarryId ?? ''} onChange={(event) => update({ preferredCarryId: event.target.value || undefined })}>
            <option value="">{tx('Any carry', 'Tự chọn chủ lực')}</option>
            {eligibleUnits.filter((unit) => unit.role === 'carry' || unit.role === 'fighter').map((unit) => <option value={unit.id} key={unit.id}>{locName(unit)}</option>)}
          </select>
        </label>
      </div>
      {sortedUnits.some((unit) => unit.unlockCondition) && <details>
        <summary>{tx('Unlocked in this plan', 'Tướng đã mở khóa trong kế hoạch')}</summary>
        <div className="eml-unlocks">
          {sortedUnits.filter((unit) => unit.unlockCondition).map((unit) => <label key={unit.id}>
            <input type="checkbox" checked={unlocked.includes(unit.id)} onChange={(event) => {
              update({ unlockedUnitIds: event.target.checked ? [...unlocked, unit.id] : unlocked.filter((id) => id !== unit.id) });
            }} />
            <span>{locName(unit)}<small>{locDesc({ desc: unit.unlockCondition ?? '', descEn: unit.unlockConditionEn })}</small></span>
          </label>)}
        </div>
      </details>}
      <label className="eml-check"><input type="checkbox" checked={request.budget === 'low'}
        onChange={(event) => update({ budget: event.target.checked ? 'low' : 'standard' })} />
        {tx('Lower compute budget', 'Giảm ngân sách tính toán')}
      </label>
    </details>
    <div className="eml-actions">
      <button type="submit" className="btn-primary" disabled={busy || owned.length === 0} data-emblem-search>
        {tx('Find teams', 'Tìm đội hình')}
      </button>
      {busy && <button type="button" className="eml-secondary" onClick={onCancel}>{tx('Cancel', 'Hủy')}</button>}
    </div>
  </form>;
}
