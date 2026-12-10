import { useState } from 'react';
import { TftSelect } from '../primitives/TftSelect';
import { TftSearchInput } from '../primitives/TftSearchInput';
import { emblemUnitAvailability } from '../../lib/emblem-lab/availability';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { txViEn } from '../../lib/i18n/tx';
import type { EmblemLabel, EmblemRequest, EmblemRules, EmblemStrategy, EmblemUnit } from '../../lib/emblem-lab/types';
import { availableEmblemStrategies } from '../../lib/emblem-lab/url-state';
import { LEVELS, strategyName } from './emblem-presentation';

function normalized(text: string) {
  return text.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/đ/g, 'd').replace(/[^\p{Letter}\p{Number}]/gu, '');
}

function Icon({ entry }: { entry?: EmblemLabel }) {
  return entry?.icon ? <img src={entry.icon} alt="" width={24} height={24} loading="lazy" /> : null;
}

function AddList<T extends EmblemLabel>({ title, entries, selected, change, limit, unavailable, allowCopies }: {
  title: string;
  entries: readonly T[];
  selected: readonly string[];
  change: (ids: string[]) => void;
  limit: number;
  unavailable?: (entry: T) => string | undefined;
  allowCopies?: boolean;
}) {
  const { locName } = useLanguage();
  return <div className="eml-field">
    <span>{title}</span>
    <TftSelect value="" ariaLabel={title} size="sm" className="w-full"
      disabled={selected.length >= limit}
      onChange={(id) => { if (id) change([...selected, id]); }}
      options={[
        { value: '', label: txViEn('Add…', 'Thêm…') },
        ...entries.map((entry) => {
          const description = unavailable?.(entry);
          return { value: entry.id, label: locName(entry), icon: <Icon entry={entry} />, description,
            disabled: Boolean(description || (!allowCopies && selected.includes(entry.id))) };
        }),
      ]} />
    {selected.length > 0 && <div className="eml-pills">
      {selected.map((id, index) => {
        const entry = entries.find((candidate) => candidate.id === id);
        const name = entry ? locName(entry) : id;
        return <button type="button" key={`${id}-${index}`} onClick={() => change(selected.filter((_, i) => i !== index))}
          aria-label={txViEn('Remove {name}', 'Xóa {name}', { name })}><Icon entry={entry} />{name}<span aria-hidden="true">×</span></button>;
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
  const needle = normalized(query.trim());
  const owned = request.emblemIds;
  const emblems = rules.emblems.filter((entry) => normalized(`${locName(entry)} ${entry.nameEn ?? ''} ${entry.name}`).includes(needle));
  const sortedUnits = [...rules.units].sort((a, b) => locName(a).localeCompare(locName(b)));
  const unlocked = request.unlockedUnitIds ?? [];
  const strategies = availableEmblemStrategies(rules, request.mode);
  const unitRestriction = (unit: EmblemUnit) => {
    switch (emblemUnitAvailability(unit, request, request.level)) {
      case 'minimum-level': return txViEn('Requires level {level}', 'Yêu cầu cấp {level}', { level: unit.requiredLevel ?? request.level });
      case 'locked': return txViEn('Confirm the unlock first', 'Xác nhận đã mở khóa trước');
      case 'shop': return txViEn('Unavailable in this shop. Confirm ownership below.', 'Không xuất hiện ở shop cấp này. Xác nhận sở hữu bên dưới.');
      case 'excluded': return txViEn('Excluded from this plan', 'Đã loại khỏi kế hoạch');
      case 'board-space': return txViEn('Exceeds board capacity', 'Vượt sức chứa đội hình');
      default: return undefined;
    }
  };
  const requiredRestriction = (unit: EmblemUnit) => unitRestriction(unit)
    ?? (unit.uniqueGroup && sortedUnits.some(other => other.id !== unit.id
      && other.uniqueGroup === unit.uniqueGroup && request.requiredUnitIds?.includes(other.id))
      ? txViEn('Another form is already required', 'Đã chọn dạng khác của tướng này') : undefined);
  const counts = new Map<string, number>();
  for (const id of owned) counts.set(id, (counts.get(id) ?? 0) + 1);
  const budgetLimit = request.level * 3;

  return <form className="eml-controls" onSubmit={(event) => { event.preventDefault(); if (!busy) onSubmit(); }}>
    <section>
      <h2>{txViEn('Your emblems', 'Ấn đang có')} <small>{owned.length}</small></h2>
      <TftSearchInput type="search" size="sm" value={query} onChange={setQuery}
        aria-label={txViEn('Search emblems', 'Tìm ấn')} placeholder={txViEn('Search emblems', 'Tìm theo tên ấn')} />
      <div className="eml-options" role="group" aria-label={txViEn('Available emblems', 'Danh sách ấn')}>
        {emblems.map((entry) => {
          const count = counts.get(entry.id) ?? 0;
          const name = locName(entry);
          return <button type="button" key={entry.id} data-emblem-option={entry.id} title={name}
            aria-label={txViEn('Add {name} ({n} owned)', 'Thêm {name} (đang có {n})', { name, n: count })} data-selected={count > 0}
            disabled={owned.length >= budgetLimit} onClick={() => update({ emblemIds: [...owned, entry.id] })}>
            <Icon entry={entry} /><span>{name}</span><b aria-hidden="true">{count ? `×${count}` : '+'}</b>
          </button>;
        })}
        {!emblems.length && <p>{txViEn('No matching emblems.', 'Không tìm thấy ấn phù hợp.')}</p>}
      </div>
      {owned.length > 0 && <div className="eml-pills" data-emblem-owned>
        {[...counts].map(([id, count]) => {
          const entry = rules.emblems.find((item) => item.id === id);
          const name = entry ? locName(entry) : id;
          return <button type="button" key={id} aria-label={txViEn('Remove one {name} ({n} owned)', 'Bỏ một {name} (đang có {n})', { name, n: count })}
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
      <h2>{txViEn('Target level', 'Cấp mục tiêu')}</h2>
      <div className="eml-levels" role="group" aria-label={txViEn('Target level', 'Cấp mục tiêu')}>
        {LEVELS.map((level) => <button key={level} type="button" aria-pressed={request.level === level}
          onClick={() => update({ level })}>{level}</button>)}
      </div>
      <div className="eml-field">
        <span>{txViEn('Optimization goal', 'Mục tiêu tối ưu')}</span>
        <TftSelect value={strategy} ariaLabel={txViEn('Optimization goal', 'Mục tiêu tối ưu')} size="sm" className="w-full"
          onChange={chooseStrategy} options={strategies.map(value => ({ value, label: strategyName(value) }))} />
      </div>
      <div className="eml-field">
        <span>{txViEn('Search mode', 'Cách tìm')}</span>
        <TftSelect<'v1' | 'v2'> value={request.mode ?? 'v2'} ariaLabel={txViEn('Search mode', 'Cách tìm')} size="sm" className="w-full"
          onChange={(mode) => update({ mode })} options={[
            { value: 'v2', label: txViEn('Optimize and explore', 'Tối ưu và khám phá') },
            { value: 'v1', label: txViEn('Quick guide search', 'Tìm nhanh từ đội hình mẫu') },
          ]} />
      </div>
      <label className="eml-check"><input type="checkbox" checked={Boolean(request.includeProgression)}
        onChange={(event) => update({ includeProgression: event.target.checked })} />
        {txViEn('Include a level 5–10 plan', 'Kèm lộ trình cấp 5–10')}
      </label>
    </section>

    <details className="eml-advanced">
      <summary>{txViEn('Champions, items and unlocks', 'Tướng, trang bị và mở khóa')}</summary>
      <AddList title={txViEn('Required champions', 'Tướng phải giữ')} entries={sortedUnits}
        selected={request.requiredUnitIds ?? []} limit={10} unavailable={requiredRestriction} change={(requiredUnitIds) => update({ requiredUnitIds })} />
      <AddList title={txViEn('Excluded champions', 'Tướng loại trừ')} entries={sortedUnits} selected={request.excludedUnitIds ?? []}
        limit={rules.units.length} unavailable={unit => request.requiredUnitIds?.includes(unit.id) ? txViEn('Required by this plan', 'Phải giữ trong kế hoạch') : undefined}
        change={(excludedUnitIds) => update({ excludedUnitIds })} />
      <AddList title={txViEn('Owned equipment', 'Trang bị đang có')} entries={rules.items} selected={request.itemIds ?? []}
        limit={budgetLimit} allowCopies change={(itemIds) => update({ itemIds })} />
      <AddList title={txViEn('Already-owned champions', 'Tướng đã sở hữu')} entries={sortedUnits} selected={request.ownedUnitIds ?? []}
        limit={15} change={(ownedUnitIds) => update({ ownedUnitIds })} />
      <p className="eml-muted">{txViEn('Confirm a champion you already own to include them outside the normal shop odds. Unlock and level requirements still apply.',
        'Xác nhận tướng bạn đang có để dùng ngoài tỉ lệ shop. Điều kiện mở khóa và cấp độ vẫn áp dụng.')}</p>
      <div className="eml-field">
        <span>{txViEn('Preferred carry', 'Chủ lực mong muốn')}</span>
        <TftSelect value={request.preferredCarryId ?? ''} ariaLabel={txViEn('Preferred carry', 'Chủ lực mong muốn')} size="sm" className="w-full"
          onChange={(id) => update({ preferredCarryId: id || undefined })} options={[
            { value: '', label: txViEn('Any carry', 'Tự chọn chủ lực') },
            ...sortedUnits.filter(unit => unit.role === 'carry' || unit.role === 'fighter').map(unit => {
              const description = unitRestriction(unit);
              return { value: unit.id, label: locName(unit), icon: <Icon entry={unit} />, description, disabled: Boolean(description) };
            }),
          ]} />
      </div>
      {sortedUnits.some((unit) => unit.unlockCondition) && <details>
        <summary>{txViEn('Unlocked in this plan', 'Tướng đã mở khóa trong kế hoạch')}</summary>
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
        {txViEn('Lower compute budget', 'Giảm ngân sách tính toán')}
      </label>
    </details>
    <div className="eml-actions">
      <button type="submit" className="btn-primary" disabled={owned.length === 0} aria-disabled={busy} data-emblem-search>
        {busy ? txViEn('Searching…', 'Đang tìm…') : txViEn('Find teams', 'Tìm đội hình')}
      </button>
      {busy && <button type="button" className="eml-secondary" onClick={onCancel}>{txViEn('Cancel', 'Hủy')}</button>}
    </div>
  </form>;
}
