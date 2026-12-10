import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { getObservedLivePatch, onLivePatchChange } from '../../data/gameData';
import { isAfterSetPatch } from '../../data/set19-verified-rules';
import { SETS } from '../../data/set-registry';
import { eligibleUnit } from '../../lib/emblem-lab/availability';
import { makeEmblemRules, canonicalEmblemLabItemId } from '../../lib/emblem-lab/catalog';
import type { EmblemRequest, EmblemRules, EmblemStrategy } from '../../lib/emblem-lab/types';
import { availableEmblemStrategies, parseEmblemPlannerInput, writeEmblemPlannerInput } from '../../lib/emblem-lab/url-state';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { txViEn } from '../../lib/i18n/tx';
import { EMBLEM_LAB_LABEL } from '../../lib/seo/emblem-lab-link';
import { EMBLEM_LAB_SEO } from '../../lib/seo/emblem-lab-seo';
import { useActiveSetNumber } from '../../lib/sets/use-active-set';
import type { BoardUnit } from '../../types/tft';
import { TacticalStateView } from '../primitives/TacticalStateView';
import { useUnlocked } from '../set19/use-unlocked';
import { EmblemLabControls } from './EmblemLabControls';
import { EmblemLabResults } from './EmblemLabResults';
import { useEmblemSearch } from './use-emblem-search';
import './emblem-lab.css';

type OpenBuilder = (units: BoardUnit[], title?: string) => void;

function subscribeHistory(callback: () => void) {
  window.addEventListener('popstate', callback);
  return () => window.removeEventListener('popstate', callback);
}

function urlSet() {
  const set = new URLSearchParams(window.location.search).get('set');
  return set && /^\d{1,2}$/.test(set) ? Number(set) : null;
}

function Planner({ rules, openBuilder }: { rules: EmblemRules; openBuilder: OpenBuilder }) {
  const { unlocked } = useUnlocked();
  const { locName } = useLanguage();
  const read = useCallback(() => parseEmblemPlannerInput(
    typeof window === 'undefined' ? '' : window.location.search,
    rules, [...unlocked], id => canonicalEmblemLabItemId(rules.setNumber, id),
  ), [rules, unlocked]);
  const [input, setInput] = useState(read);
  const [inputNotice, setInputNotice] = useState('');
  const [shareStatus, setShareStatus] = useState('');
  const { request, strategy } = input;
  const { state, search, reset, cancel } = useEmblemSearch();
  useEffect(() => subscribeHistory(() => {
    setInput(read());
    setInputNotice('');
    reset();
  }), [read, reset]);

  function syncInput(nextRequest: EmblemRequest, nextStrategy: EmblemStrategy) {
    const next = { request: nextRequest, strategy: nextStrategy };
    const url = writeEmblemPlannerInput(new URL(window.location.href), next, rules);
    window.history.replaceState(window.history.state, '', url);
    setInput(previous => ({ ...previous, ...next, ignoredEmblems: 0, rulesChanged: false, queryTooLong: false }));
    setShareStatus('');
  }

  function update(patch: Partial<EmblemRequest>) {
    const next = { ...request, ...patch };
    const allowed = new Set(rules.units.filter(unit => eligibleUnit(unit, next, next.level)).map(unit => unit.id));
    const carry = next.preferredCarryId;
    const required = next.requiredUnitIds ?? [];
    const invalid = [...new Set([...required, ...(carry ? [carry] : [])].filter(id => !allowed.has(id)))];
    next.requiredUnitIds = required.filter(id => allowed.has(id));
    if (carry && !allowed.has(carry)) next.preferredCarryId = undefined;
    const nextStrategy = availableEmblemStrategies(rules, next.mode).includes(strategy) ? strategy : 'overall';
    if (invalid.length) {
      const names = invalid.map(id => {
        const unit = rules.units.find(entry => entry.id === id);
        return unit ? locName(unit) : id;
      });
      setInputNotice(txViEn('Removed unavailable champion selections: {names}.', 'Đã bỏ lựa chọn tướng không còn hợp lệ: {names}.', { names: names.join(', ') }));
    } else if (nextStrategy !== strategy) {
      setInputNotice(txViEn('The selected goal requires explore mode. Switched to Best overall.', 'Mục tiêu đã chọn cần chế độ khám phá. Đã chuyển sang Tổng thể.'));
    } else setInputNotice('');
    reset();
    syncInput(next, nextStrategy);
  }

  async function share() {
    const url = writeEmblemPlannerInput(new URL(window.location.href), input, rules);
    try {
      await navigator.clipboard.writeText(url.href);
      setShareStatus(txViEn('Link copied.', 'Đã chép liên kết.'));
    } catch {
      setShareStatus(txViEn('Copy the link from the address bar.', 'Chép liên kết từ thanh địa chỉ.'));
      window.history.replaceState(window.history.state, '', url);
    }
  }

  function submit() {
    syncInput(request, strategy);
    search(rules, request);
  }

  const progress = state.phase === 'running' ? state.progress : undefined;
  const loadingTitle = progress?.phase === 'progression'
    ? txViEn('Planning the level path…', 'Đang lập lộ trình theo cấp…')
    : txViEn('Searching for legal lineups…', 'Đang tìm đội hình hợp lệ…');
  const error = state.phase === 'worker-unavailable'
    ? txViEn('The search module could not load.', 'Chưa tải được mô-đun tìm kiếm.')
    : state.phase === 'timed-out'
      ? txViEn('The search exceeded its time limit.', 'Lượt tìm kiếm vượt thời gian cho phép.')
      : state.phase === 'algorithm-error'
        ? txViEn('The search encountered an error.', 'Lượt tìm kiếm gặp lỗi.')
        : undefined;

  return <>
    {input.ignoredEmblems > 0 && <p className="eml-notice eml-prefill" role="status">
      {input.ignoredEmblems === 1 ? txViEn('One linked emblem is outside the verified catalog.', 'Một ấn trong đường dẫn nằm ngoài danh mục đã xác minh.')
        : txViEn('{n} linked emblems are outside the verified catalog.', '{n} ấn trong đường dẫn nằm ngoài danh mục đã xác minh.', { n: input.ignoredEmblems })}
    </p>}
    {input.rulesChanged && <p className="eml-notice" role="status">{txViEn('This link used an earlier rules version. Results may change with the current rules.',
      'Liên kết dùng phiên bản luật khác. Kết quả có thể thay đổi theo bộ luật hiện tại.')}</p>}
    {input.queryTooLong && <p className="eml-notice" role="status">{txViEn('The linked planner input is too long. Create a new plan to continue.',
      'Dữ liệu trong đường dẫn quá dài. Tạo cấu hình mới để tiếp tục.')}</p>}
    <p className={inputNotice ? 'eml-notice' : 'sr-only'} aria-live="polite">{inputNotice}</p>
    <div className="eml-workspace">
      <div>
        <EmblemLabControls rules={rules} request={request} update={update} strategy={strategy}
          chooseStrategy={next => syncInput(request, next)} busy={state.phase === 'running'}
          onSubmit={submit} onCancel={cancel} />
        <div className="eml-share">
          <button type="button" className="eml-secondary" onClick={() => void share()}>{txViEn('Copy plan link', 'Chép liên kết')}</button>
          <span aria-live="polite">{shareStatus}</span>
        </div>
      </div>
      <div>
        <p className="sr-only" aria-live="polite">{state.phase === 'running' ? loadingTitle
          : state.phase === 'ready' ? txViEn('{n} lineups returned.', 'Tìm được {n} đội hình.', { n: state.result.plans.length }) : ''}</p>
        <section className="eml-output" aria-busy={state.phase === 'running'}>
          {state.phase === 'ready' ? <EmblemLabResults key={strategy} result={state.result} rules={rules} strategy={strategy}
            chooseStrategy={next => syncInput(request, next)} includeProgression={Boolean(request.includeProgression)} openBuilder={openBuilder} />
            : state.phase === 'running' ? <div className="eml-empty">
              <p>{loadingTitle}</p>
              <progress aria-label={txViEn('Search progress', 'Tiến độ tìm kiếm')}
                value={progress?.maximum ? progress.visited : undefined} max={progress?.maximum || 1} />
            </div>
            : <TacticalStateView variant={error ? 'unavailable' : 'empty-search'}
              title={error ?? (state.phase === 'cancelled' ? txViEn('Search cancelled', 'Đã hủy tìm kiếm')
                : txViEn('Build around your emblems', 'Xếp đội hình từ các ấn đang có'))}
              subtitle={state.phase === 'worker-unavailable'
                ? txViEn('Reload the page to fetch the current module. Your input is in the URL.', 'Tải lại trang để lấy mô-đun hiện tại. Cấu hình đã được lưu trong đường dẫn.')
                : state.phase === 'timed-out' ? txViEn('Try quick search or simplify the constraints.', 'Thử tìm nhanh hoặc giảm số ràng buộc.')
                  : error ? txViEn('Try again with the current input.', 'Thử lại với cấu hình hiện tại.')
                    : txViEn('Add emblems to find holders, trait tiers and a lineup for your level.', 'Thêm ấn để tìm tướng cầm ấn, mốc tộc/hệ và đội hình theo cấp.')}
              actionLabel={state.phase === 'worker-unavailable' ? txViEn('Reload page', 'Tải lại trang') : error ? txViEn('Retry', 'Thử lại') : undefined}
              onAction={state.phase === 'worker-unavailable' ? () => window.location.reload() : error ? submit : undefined} />}
        </section>
      </div>
    </div>
  </>;
}

export default function EmblemLabPage({ onOpenInBuilder }: { onOpenInBuilder: OpenBuilder }) {
  const { locale } = useLanguage();
  const activeSet = useActiveSetNumber();
  const requestedSet = useSyncExternalStore(subscribeHistory, urlSet, () => null);
  const setNumber = requestedSet ?? activeSet;
  const rules = useMemo(() => makeEmblemRules(setNumber), [setNumber]);
  const observedLivePatch = useSyncExternalStore(onLivePatchChange, getObservedLivePatch, () => null);
  const livePatch = observedLivePatch ?? SETS.find(set => set.setNumber === setNumber && set.status === 'live')?.patch;
  const stale = rules && isAfterSetPatch(livePatch, rules.patch);
  const localeCopy = EMBLEM_LAB_SEO[locale];
  return <section className="eml-page" data-emblem-lab>
    <header className="eml-header">
      <div>
        <h1 className="font-tft-display">{EMBLEM_LAB_LABEL[locale]}</h1>
        <p>{localeCopy.interfaceNote ? localeCopy.description : txViEn('Plan a lineup before the match. Compare emblem holders, trait tiers and level paths.',
          'Lập đội hình trước trận. So sánh người cầm ấn, mốc tộc/hệ và lộ trình lên cấp.')}</p>
      </div>
      {rules && <span className="eml-scope">{txViEn('Set {set} · verified {patch}', 'Mùa {set} · đã đối chiếu {patch}', { set: rules.setNumber, patch: rules.patch })}</span>}
    </header>
    {localeCopy.interfaceNote && <p className="eml-notice mt-3">{localeCopy.interfaceNote}</p>}
    {stale && <p className="eml-notice" role="status">{txViEn('Live patch {live} is newer than the verified {verified} rules. Plans still use {verified}.',
      'Bản Live {live} mới hơn bộ luật đã đối chiếu {verified}. Phương án vẫn dùng luật {verified}.', { live: livePatch ?? '', verified: rules.patch })}</p>}
    {rules ? <>
      <Planner key={rules.rulesVersion} rules={rules} openBuilder={onOpenInBuilder} />
      <details className="eml-data">
        <summary>{txViEn('Data and scoring', 'Dữ liệu và cách tính điểm')}</summary>
        <p>{txViEn('Uses the catalog snapshot for the verified rules, editorial guides and mechanic-based equipment roles. Conditional traits and quest rewards outside the verified count model are excluded.',
          'Dùng danh mục theo bộ luật đã đối chiếu, đội hình hướng dẫn và vai trò trang bị theo cơ chế. Các tộc/hệ có điều kiện và phần thưởng nhiệm vụ ngoài mô hình đã xác minh được loại ra.')}</p>
        <p>{txViEn('The score ranks plans on this search. Ranked data appears only for an exact, verified board and cohort.',
          'Điểm dùng để xếp các phương án trong lượt tìm kiếm. Chỉ hiển thị Ranked khi xác minh được đúng cấu hình bàn và phạm vi mẫu.')}</p>
      </details>
    </> : <TacticalStateView variant="unavailable"
      title={txViEn('No verified rules for this set', 'Chưa có bộ luật đã xác minh cho mùa này')}
      subtitle={txViEn('The planner needs a matching set and verified data snapshot before it can suggest legal lineups.',
        'Công cụ cần đúng mùa và danh mục đã xác minh để đề xuất đội hình hợp lệ.')} />}
  </section>;
}
