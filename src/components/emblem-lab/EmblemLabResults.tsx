import { useState } from 'react';
import { HexBoard } from '../common/HexBoard';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import type { EmblemLabel, EmblemPlan, EmblemResponse, EmblemRules, EmblemStrategy } from '../../lib/emblem-lab/types';
import type { BoardUnit } from '../../types/tft';
import { issueText, planBoard, provenanceName, reasonText, STRATEGIES, strategyName, unusedText } from './emblem-presentation';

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
  const title = seed ? locName(seed) : tx('Explored lineup', 'Đội hình khám phá');
  const sample = plan.provenance.ranked;
  const activeTraits = plan.traits.filter((trait) => trait.active > 0);
  const scoreRows = [
    [tx('Core strength', 'Sức mạnh khung'), plan.score.meta],
    [tx('Breakpoints', 'Mốc tộc/hệ'), plan.score.trait],
    [tx('Emblem value', 'Giá trị ấn'), plan.score.emblem],
    [tx('Carry and tank', 'Chủ lực và tanker'), plan.score.balance],
    [tx('Achievability', 'Khả năng hoàn thiện'), plan.score.achievability],
  ] as const;
  return <article className="eml-plan" data-emblem-plan={plan.id}>
    <header>
      <div>
        <h3>{title}</h3>
        <p>{tx('Level {level}', 'Cấp {level}', { level: plan.level })} · {provenanceName(plan.provenance.kind)}</p>
      </div>
      <div className="eml-score" title={tx('Heuristic score, 0–100', 'Điểm thuật toán, 0–100')}>
        <strong>{plan.score.total.toFixed(1)}</strong><span>/100</span>
      </div>
    </header>
    <HexBoard units={board} compact animateUnits={false} />
    <div className="eml-roles">
      <span>{tx('Carry', 'Chủ lực')} <b>{named(plan.carryId ? units.get(plan.carryId) : undefined)}</b></span>
      <span>{tx('Main tank', 'Tanker chính')} <b>{named(plan.tankId ? units.get(plan.tankId) : undefined)}</b></span>
    </div>
    <div className="eml-traits" aria-label={tx('Active traits', 'Tộc/hệ kích hoạt')}>
      {activeTraits.map(({ traitId, count, active, baseline, next }) => <span key={traitId} data-improved={active > baseline}
        title={next ? tx('{n} units for next tier', '{n} tướng để tới mốc sau', { n: next }) : undefined}>
        <LabelIcon entry={traits.get(traitId)} />{named(traits.get(traitId))} <b>{count}{count !== active ? ` / ${active}` : ''}</b>
      </span>)}
    </div>
    <div className="eml-loadouts">
      {plan.units.filter((unit) => unit.emblemIds.length || unit.itemIds.length || unit.suggestedItemIds.length).map((unit) => {
        const equipped = [...unit.emblemIds, ...unit.itemIds];
        return <div key={unit.unitId}>
          <strong>{named(units.get(unit.unitId))}</strong>
          {equipped.length > 0 && <div aria-label={tx('Assigned items', 'Trang bị đã gắn')}>
            {equipped.map((id, index) => <span key={`${id}-${index}`} title={named(equipment.get(id))}>
              <LabelIcon entry={equipment.get(id)} />{named(equipment.get(id))}
            </span>)}
          </div>}
          {unit.suggestedItemIds.length > 0 && <div className="eml-suggested">
            <small>{tx('Suggested', 'Gợi ý')}</small>
            {unit.suggestedItemIds.map((id, index) => <span key={`${id}-${index}`} title={named(equipment.get(id))}>
              <LabelIcon entry={equipment.get(id)} />{named(equipment.get(id))}
            </span>)}
          </div>}
        </div>;
      })}
    </div>
    {plan.unusedEmblems.length > 0 && <ul className="eml-notes">
      {plan.unusedEmblems.map((item, index) => <li key={`${item.id}-${index}`}>
        <b>{equipment.has(item.id) ? named(equipment.get(item.id)) : item.id}</b> · {unusedText(item.reason)}
      </li>)}
    </ul>}
    {plan.unusedItemIds.length > 0 && <p className="eml-muted">
      {tx('Owned items still free', 'Trang bị còn lại')} · {plan.unusedItemIds.map((id) => named(equipment.get(id))).join(', ')}
    </p>}
    <div className="eml-plan-footer">
      <p>{plan.reasons.map(reasonText).join(' · ')}</p>
      <p>{sample && plan.provenance.kind === 'ranked'
        ? tx('{n} observed boards · {region} · {rank} · {patch}', '{n} bàn đã quan sát · {region} · {rank} · {patch}', {
          n: sample.sample, region: sample.region, rank: sample.rank, patch: sample.patch,
        })
        : tx('Mechanic-based estimate · no verified Ranked sample for this board', 'Ước tính theo cơ chế · chưa có mẫu Ranked đã xác minh cho bàn này')}</p>
      {plan.units.map(({ unitId }) => units.get(unitId)).filter((unit) => unit?.unlockCondition).map((unit) => unit &&
        <p key={unit.id}>{locName(unit)} · {locDesc({ desc: unit.unlockCondition ?? '', descEn: unit.unlockConditionEn })}</p>)}
      <details>
        <summary>{tx('Score breakdown', 'Chi tiết điểm')}</summary>
        <dl>{scoreRows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value.toFixed(1)}</dd></div>)}</dl>
      </details>
      <button type="button" className="eml-secondary" onClick={() => openBuilder(board, title)}>
        {tx('Open in Team Builder', 'Mở trong Xếp bài')}
      </button>
    </div>
  </article>;
}

export function EmblemLabResults({ result, rules, strategy, openBuilder }: {
  result: EmblemResponse;
  rules: EmblemRules;
  strategy: EmblemStrategy;
  openBuilder: (units: BoardUnit[], title?: string) => void;
}) {
  const { locName } = useLanguage();
  const [selected, select] = useState('');
  const [comparison, compare] = useState('');
  const [stepLevel, chooseStep] = useState<number | undefined>();
  const step = result.progression.find((entry) => entry.level === stepLevel);
  const preferred = result.strategies[strategy] ?? result.strategies.overall;
  const main = step?.plan ?? result.plans.find((plan) => plan.id === (selected || preferred)) ?? result.plans[0];
  const alternative = result.plans.find((plan) => plan.id === comparison && plan.id !== main?.id);
  const canonicalName = (id: string, records: readonly EmblemLabel[]) => {
    const entry = records.find((candidate) => candidate.id === id);
    return entry ? locName(entry) : id;
  };
  const label = (plan: EmblemPlan, index: number) => tx('Plan {index} · {score} pts', 'Phương án {index} · {score} điểm', {
    index: index + 1, score: plan.score.total.toFixed(1),
  });
  return <div className="eml-results" aria-label={tx('Team recommendations', 'Đội hình đề xuất')} data-emblem-results>
    <header className="eml-results-head">
      <h2>{tx('Team recommendations', 'Đội hình đề xuất')}</h2>
      {main && <span>{tx('{n} valid plans', '{n} phương án hợp lệ', { n: result.plans.length })}</span>}
    </header>
    {result.issues.length > 0 && <ul className="eml-issues" role="status">{result.issues.map((issue) =>
      <li key={issue.code}>{issueText(issue.code)}</li>)}</ul>}
    {!main && <p className="eml-empty">{tx('Try a higher level or adjust the constraints.', 'Thử tăng cấp hoặc thay đổi ràng buộc.')}</p>}
    {main && <>
      <div className="eml-strategies" role="group" aria-label={tx('Pick a strategy', 'Chọn mục tiêu tối ưu')}>
        {STRATEGIES.filter((strategy) => result.strategies[strategy]).map((strategy) => <button key={strategy} type="button"
          aria-pressed={!step && main.id === result.strategies[strategy]} onClick={() => { select(result.strategies[strategy] ?? ''); chooseStep(undefined); }}>
          {strategyName(strategy)}
        </button>)}
      </div>
      {result.plans.length > 1 && <div className="eml-plan-select">
        <label>{tx('Lineup', 'Đội hình')}<select value={step ? '' : main.id}
          onChange={(event) => { select(event.target.value); chooseStep(undefined); }}>
          {step && <option value="">{tx('Progression step', 'Bước phát triển')}</option>}
          {result.plans.map((plan, index) => <option key={plan.id} value={plan.id}>{label(plan, index)}</option>)}
        </select></label>
        <label>{tx('Compare with', 'So sánh với')}<select value={alternative?.id ?? ''}
          onChange={(event) => compare(event.target.value)}>
          <option value="">{tx('No comparison', 'Chọn phương án khác')}</option>
          {result.plans.map((plan, index) => plan.id !== main.id && <option key={plan.id} value={plan.id}>{label(plan, index)}</option>)}
        </select></label>
      </div>}
      {result.progression.length > 0 && <section className="eml-progression">
        <h3>{tx('Level progression', 'Lộ trình theo cấp')}</h3>
        <div className="eml-levels" role="group" aria-label={tx('Level progression', 'Lộ trình theo cấp')}>
          {result.progression.map((entry) => <button key={entry.level} type="button" aria-pressed={stepLevel === entry.level}
            onClick={() => chooseStep(stepLevel === entry.level ? undefined : entry.level)}>{entry.level}</button>)}
        </div>
        {step && <div className="eml-step">
          {step.addedUnitIds.length > 0 && <p>{tx('Add', 'Thêm')} · {step.addedUnitIds.map((id) => canonicalName(id, rules.units)).join(', ')}</p>}
          {step.removedUnitIds.length > 0 && <p>{tx('Replace', 'Thay ra')} · {step.removedUnitIds.map((id) => canonicalName(id, rules.units)).join(', ')}</p>}
          {step.traitChanges.length > 0 && <p>{step.traitChanges.map(({ traitId, from, to }) =>
            `${canonicalName(traitId, rules.traits)} ${from} → ${to}`).join(' · ')}</p>}
        </div>}
      </section>}
      <div className="eml-plan-grid" data-compare={Boolean(alternative)}>
        <ResultPlan plan={main} rules={rules} openBuilder={openBuilder} />
        {alternative && <ResultPlan plan={alternative} rules={rules} openBuilder={openBuilder} />}
      </div>
    </>}
  </div>;
}
