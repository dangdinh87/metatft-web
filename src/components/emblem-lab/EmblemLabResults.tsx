import { useState } from 'react';
import { HexBoard } from '../common/HexBoard';
import { TraitBadge } from '../common/TraitBadge';
import { TftSelect } from '../primitives/TftSelect';
import { TacticalStateView } from '../primitives/TacticalStateView';
import { traitById } from '../../data/gameData';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { txViEn } from '../../lib/i18n/tx';
import type { EmblemLabel, EmblemLevel, EmblemPlan, EmblemResponse, EmblemRules, EmblemStrategy } from '../../lib/emblem-lab/types';
import { EMBLEM_STRATEGIES } from '../../lib/emblem-lab/url-state';
import type { BoardUnit } from '../../types/tft';
import { issueText, LEVELS, missingStepText, planBoard, provenanceName, reasonText, roleChangeText, strategyName, unusedText } from './emblem-presentation';

function LabelIcon({ entry }: { entry?: EmblemLabel }) {
  return entry?.icon ? <img src={entry.icon} width={20} height={20} alt="" loading="lazy" /> : null;
}

function ResultPlan({ plan, rules, openBuilder }: {
  plan: EmblemPlan;
  rules: EmblemRules;
  openBuilder: (units: BoardUnit[], title?: string) => void;
}) {
  const { locName, locDesc } = useLanguage();
  const board = planBoard(plan);
  const units = new Map(rules.units.map((unit) => [unit.id, unit]));
  const traits = new Map(rules.traits.map((trait) => [trait.id, trait]));
  const equipment = new Map([...rules.emblems, ...rules.items].map((item) => [item.id, item]));
  const named = (entry?: EmblemLabel) => entry ? locName(entry) : '—';
  const seed = rules.seeds.find((entry) => entry.id === plan.provenance.seedId);
  const sample = plan.provenance.ranked;
  const emblemTraits = new Set(plan.emblemValues.map(placed => rules.emblems.find(emblem => emblem.id === placed.id)?.traitId));
  const visibleTraits = plan.traits.filter(trait => trait.active > 0 || emblemTraits.has(trait.traitId));
  // A seed's name ("Rock Vayne Swain") names its carries. A variant that dropped one of them must not
  // keep that name, so it is titled from its own board (top active trait + carry) and credits the seed below.
  const onBoard = new Set(plan.units.map(unit => unit.unitId));
  const seedFits = !!seed && (seed.carryIds ?? []).every(id => onBoard.has(id));
  const topTrait = [...plan.traits].filter(trait => trait.active > 0).sort((a, b) => b.active - a.active || b.count - a.count)[0];
  const titleParts: (EmblemLabel | undefined)[] = [topTrait && traits.get(topTrait.traitId), plan.carryId ? units.get(plan.carryId) : undefined];
  const ownTitle = titleParts.filter((entry): entry is EmblemLabel => !!entry).map(entry => locName(entry)).join(' ');
  const title = seedFits ? locName(seed) : ownTitle || (seed ? locName(seed) : txViEn('Explored lineup', 'Đội hình khám phá'));
  const credit = seed && !seedFits ? ` · ${locName(seed)}` : '';
  const scoreRows = [
    [txViEn('Core strength', 'Sức mạnh khung'), plan.score.meta],
    [txViEn('Breakpoints', 'Mốc tộc/hệ'), plan.score.trait],
    [txViEn('Emblem value', 'Giá trị ấn'), plan.score.emblem],
    [txViEn('Carry and tank', 'Chủ lực và tanker'), plan.score.balance],
    [txViEn('Achievability', 'Khả năng hoàn thiện'), plan.score.achievability],
  ] as const;
  return <article className="eml-plan" data-emblem-plan={plan.id}>
    <header>
      <div>
        <h3>{title}</h3>
        <p>{txViEn('Level {level}', 'Cấp {level}', { level: plan.level })} · {provenanceName(plan.provenance.kind)}{credit}</p>
      </div>
      <div className="eml-score" title={txViEn('Heuristic score, 0–100', 'Điểm thuật toán, 0–100')}>
        <strong>{plan.score.total.toFixed(1)}</strong><span>/100</span>
      </div>
    </header>
    <HexBoard units={board} compact animateUnits={false} />
    <div className="eml-roles">
      <span>{txViEn('Carry', 'Chủ lực')} <b>{named(plan.carryId ? units.get(plan.carryId) : undefined)}</b></span>
      <span>{txViEn('Main tank', 'Tanker chính')} <b>{named(plan.tankId ? units.get(plan.tankId) : undefined)}</b></span>
    </div>
    <div className="eml-traits" role="group" aria-label={txViEn('Trait breakpoints', 'Mốc tộc/hệ')}>
      {visibleTraits.map(({ traitId, count, active, baseline, next }) => {
        const trait = traitById.get(traitId);
        const tier = traits.get(traitId)?.breakpoints.find(entry => entry.count === active && !entry.questOnly);
        return trait && <div key={traitId} data-improved={active > baseline}>
          <TraitBadge activeTrait={{ trait, count, currentMin: active, style: tier?.style ?? 0, nextBreakpoint: next }} />
        </div>;
      })}
    </div>
    <div className="eml-loadouts">
      {plan.units.filter((unit) => unit.emblemIds.length || unit.itemIds.length || unit.suggestedItemIds.length).map((unit) => {
        const equipped = [...unit.emblemIds, ...unit.itemIds];
        return <div key={unit.unitId}>
          <strong>{named(units.get(unit.unitId))}</strong>
          {equipped.length > 0 && <div>
            {equipped.map((id, index) => <span key={`${id}-${index}`} title={named(equipment.get(id))}>
              <LabelIcon entry={equipment.get(id)} />{named(equipment.get(id))}
            </span>)}
          </div>}
          {unit.suggestedItemIds.length > 0 && <div className="eml-suggested">
            <small>{txViEn('Suggested', 'Gợi ý')}</small>
            {unit.suggestedItemIds.map((id, index) => <span key={`${id}-${index}`} title={named(equipment.get(id))}>
              <LabelIcon entry={equipment.get(id)} />{named(equipment.get(id))}
            </span>)}
          </div>}
        </div>;
      })}
    </div>
    {plan.emblemGain === 0 && !plan.emblemValues.some(value => value.value === 'direct-effect')
      && <p className="eml-muted">{txViEn('This lineup has no additional verified emblem benefit under the current constraints.',
        'Đội hình này chưa tận dụng thêm được hiệu ứng ấn đã xác minh với các ràng buộc hiện tại.')}</p>}
    {plan.emblemValues.length > 0 && <ul className="eml-emblem-values">
      {plan.emblemValues.map(({ id, unitId, value }, index) => {
        const emblem = rules.emblems.find(entry => entry.id === id);
        return <li key={`${unitId}-${id}-${index}`} data-emblem-value={value}>
          <b>{named(emblem)}</b> · {named(units.get(unitId))} · {value === 'breakpoint' ? txViEn('Reaches a trait breakpoint', 'Đạt thêm mốc tộc/hệ')
            : value === 'direct-effect' ? locDesc({ desc: emblem?.directEffect ?? '', descEn: emblem?.directEffectEn })
              : txViEn('Assigned without an additional verified benefit', 'Gắn được nhưng chưa có thêm lợi ích đã xác minh')}
        </li>;
      })}
    </ul>}
    {plan.unusedEmblems.length > 0 && <ul className="eml-notice">
      {plan.unusedEmblems.map((item, index) => <li key={`${item.id}-${index}`}>
        <b>{equipment.has(item.id) ? named(equipment.get(item.id)) : item.id}</b> · {unusedText(item.reason)}
      </li>)}
    </ul>}
    {plan.unusedItemIds.length > 0 && <p className="eml-muted">
      {txViEn('Owned items still free', 'Trang bị còn lại')} · {plan.unusedItemIds.map((id) => named(equipment.get(id))).join(', ')}
    </p>}
    <div className="eml-plan-footer">
      <p>{plan.reasons.map(reasonText).join(' · ')}</p>
      <p>{sample && plan.provenance.kind === 'ranked'
        ? txViEn('{n} observed boards · {region} · {rank} · {patch}', '{n} bàn đã quan sát · {region} · {rank} · {patch}', {
          n: sample.sample, region: sample.region, rank: sample.rank, patch: sample.patch,
        })
        : txViEn('Mechanic-based estimate · no verified Ranked sample for this board', 'Ước tính theo cơ chế · chưa có mẫu Ranked đã xác minh cho bàn này')}</p>
      {plan.units.map(({ unitId }) => units.get(unitId)).filter((unit) => unit?.unlockCondition).map((unit) => unit &&
        <p key={unit.id}>{locName(unit)} · {locDesc({ desc: unit.unlockCondition ?? '', descEn: unit.unlockConditionEn })}</p>)}
      <details>
        <summary>{txViEn('Score breakdown', 'Chi tiết điểm')}</summary>
        <dl>{scoreRows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value.toFixed(1)}</dd></div>)}</dl>
      </details>
      <button type="button" className="eml-secondary" onClick={() => openBuilder(board, title)}>
        {txViEn('Open in Team Builder', 'Mở trong Xếp bài')}
      </button>
    </div>
  </article>;
}

export function EmblemLabResults({ result, rules, strategy, chooseStrategy, includeProgression, openBuilder }: {
  result: EmblemResponse;
  rules: EmblemRules;
  strategy: EmblemStrategy;
  chooseStrategy: (value: EmblemStrategy) => void;
  includeProgression: boolean;
  openBuilder: (units: BoardUnit[], title?: string) => void;
}) {
  const { locName } = useLanguage();
  const [selected, select] = useState('');
  const [comparison, compare] = useState('');
  const [stepLevel, chooseStep] = useState<EmblemLevel>();
  const preferred = result.strategies[strategy];
  const anchor = result.plans.find(plan => plan.id === (selected || preferred));
  const path = anchor ? result.progressions[anchor.id] : undefined;
  const step = path?.steps.find(entry => entry.level === stepLevel);
  const unavailable = path?.missing.find(entry => entry.level === stepLevel);
  const main = step?.plan ?? anchor;
  const alternative = result.plans.find(plan => plan.id === comparison && plan.id !== anchor?.id);
  const canonicalName = (id: string, records: readonly EmblemLabel[]) => {
    const entry = records.find((candidate) => candidate.id === id);
    return entry ? locName(entry) : id;
  };
  const label = (plan: EmblemPlan, index: number) => txViEn('Plan {index} · {score} pts', 'Phương án {index} · {score} điểm', {
    index: index + 1, score: plan.score.total.toFixed(1),
  });
  const options = result.plans.map((plan, index) => ({ value: plan.id, label: label(plan, index) }));
  const roleChanges = step ? [
    [txViEn('Carry', 'Chủ lực'), step.carryChange],
    [txViEn('Main tank', 'Đỡ đòn chính'), step.tankChange],
  ] as const : [];
  const issues = result.issues.filter(issue => issue.code !== 'progression-incomplete');
  const viewNoPlan = !main && result.plans.length === 0;
  return <div className="eml-results" data-emblem-results>
    <header className="eml-results-head">
      <h2>{txViEn('Team recommendations', 'Đội hình đề xuất')}</h2>
      {main && <span>{txViEn('{n} valid plans', '{n} phương án hợp lệ', { n: result.plans.length })}</span>}
    </header>
    {issues.length > 0 && <ul className="eml-notice">{issues.map((issue, index) =>
      <li key={`${issue.code}-${index}`}>{issueText(issue, (issue.ids ?? []).map(id => canonicalName(id, rules.units)).join(', '))}</li>)}</ul>}
    {viewNoPlan && <TacticalStateView variant="empty-search"
      title={result.budget.status === 'completed' && !result.budget.reserveReached ? txViEn('No lineup to show', 'Chưa có đội hình để hiển thị')
        : txViEn('Search ended before finding a valid lineup', 'Lượt tìm kết thúc trước khi có đội hình hợp lệ')}
      subtitle={txViEn('Review the requirements or try a different search mode.', 'Kiểm tra ràng buộc hoặc thử chế độ tìm khác.')} />}
    {!viewNoPlan && <>
      <div className="eml-strategies" role="group" aria-label={txViEn('Pick a strategy', 'Chọn mục tiêu tối ưu')}>
        {EMBLEM_STRATEGIES.filter(value => result.strategies[value]).map(value => <button key={value} type="button"
          aria-pressed={value === strategy} onClick={() => { select(''); chooseStep(undefined); chooseStrategy(value); }}>
          {strategyName(value)}
        </button>)}
      </div>
      {!main && <TacticalStateView variant="empty-search"
        title={txViEn('No result for {strategy}', 'Chưa có phương án cho {strategy}', { strategy: strategyName(strategy) })}
        subtitle={txViEn('Choose another goal or adjust your inputs.', 'Chọn mục tiêu khác hoặc đổi cấu hình.')} />}
      {anchor && result.plans.length > 1 && <div className="eml-plan-select">
        <div><span>{txViEn('Lineup', 'Đội hình')}</span>
          <TftSelect size="sm" className="w-full" ariaLabel={txViEn('Lineup', 'Đội hình')}
            value={anchor.id} options={options}
            onChange={(id) => { select(id); chooseStep(undefined); if (id === comparison) compare(''); }} />
        </div>
        <div><span>{txViEn('Compare with', 'So sánh với')}</span>
          <TftSelect size="sm" className="w-full" ariaLabel={txViEn('Compare with', 'So sánh với')}
            value={alternative?.id ?? ''} onChange={compare}
            options={[{ value: '', label: txViEn('No comparison', 'Chọn phương án khác') }, ...options.filter(option => option.value !== anchor.id)]} />
        </div>
      </div>}
      {anchor && includeProgression && <section className="eml-progression" data-progression-plan={anchor.id}>
        <h3>{txViEn('Level progression for plan {n}', 'Lộ trình của phương án {n}', { n: result.plans.indexOf(anchor) + 1 })}</h3>
        <div className="eml-levels" role="group" aria-label={txViEn('Level progression', 'Lộ trình theo cấp')}>
          {LEVELS.map(level => <button key={level} type="button" aria-pressed={(stepLevel ?? anchor.level) === level}
            data-missing={!path?.steps.some(entry => entry.level === level)}
            onClick={() => chooseStep(level)}>{level}</button>)}
        </div>
        {!path && <p>{txViEn('No progression was generated in this search.', 'Lượt tìm chưa dựng được lộ trình.')}</p>}
        {unavailable && <p className="eml-muted" role="status">{missingStepText(unavailable.reason)}</p>}
        {step && <div className="eml-step">
          {step.keptUnitIds.length > 0 && <p>{txViEn('Keep', 'Giữ')} · {step.keptUnitIds.map(id => canonicalName(id, rules.units)).join(', ')}</p>}
          {step.addedUnitIds.length > 0 && <p>{txViEn('Add', 'Thêm')} · {step.addedUnitIds.map(id => canonicalName(id, rules.units)).join(', ')}</p>}
          {step.removedUnitIds.length > 0 && <p>{txViEn('Sell', 'Bán')} · {step.removedUnitIds.map(id => canonicalName(id, rules.units)).join(', ')}</p>}
          {step.releasedEquipment.map(holder => <p key={holder.unitId}>{txViEn('Selling {unit} frees {items}.', 'Bán {unit} để thu lại {items}.', {
            unit: canonicalName(holder.unitId, rules.units),
            items: [...holder.emblemIds, ...holder.itemIds].map(id => canonicalName(id, [...rules.emblems, ...rules.items])).join(', '),
          })}</p>)}
          {roleChanges.map(([role, change]) => change && <p key={role}>{role} · {canonicalName(change.from, rules.units)} → {change.to
            ? canonicalName(change.to, rules.units) : '—'} · {roleChangeText(change.reason)}</p>)}
          {step.traitChanges.length > 0 && <p>{step.traitChanges.map(({ traitId, from, to }) =>
            `${canonicalName(traitId, rules.traits)} ${from} → ${to}`).join(' · ')}</p>}
          {step.traitChanges.some(({ from, to }) => from > to)
            && <p>{txViEn('This step trades trait tiers to continue the selected path while keeping equipment on retained champions.',
              'Bước này đánh đổi mốc tộc/hệ để tiếp tục lộ trình đã chọn và giữ trang bị trên tướng còn lại.')}</p>}
        </div>}
      </section>}
      {main && !unavailable && <div className="eml-plan-grid" data-compare={Boolean(alternative)}>
        <ResultPlan plan={main} rules={rules} openBuilder={openBuilder} />
        {alternative && <ResultPlan plan={alternative} rules={rules} openBuilder={openBuilder} />}
      </div>}
    </>}
  </div>;
}
