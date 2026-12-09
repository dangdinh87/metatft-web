import { useMemo, useState } from 'react';
import { makeEmblemRules, canonicalEmblemLabItemId } from '../../lib/emblem-lab/catalog';
import type { EmblemRequest, EmblemRules, EmblemStrategy } from '../../lib/emblem-lab/types';
import { tx } from '../../lib/i18n/tx';
import { useActiveSetNumber } from '../../lib/sets/use-active-set';
import type { BoardUnit } from '../../types/tft';
import { useUnlocked } from '../set19/use-unlocked';
import { EmblemLabControls } from './EmblemLabControls';
import { EmblemLabResults } from './EmblemLabResults';
import { useEmblemSearch } from './use-emblem-search';
import './emblem-lab.css';

type OpenBuilder = (units: BoardUnit[], title?: string) => void;

function Planner({ rules, openBuilder }: { rules: EmblemRules; openBuilder: OpenBuilder }) {
  const { unlocked } = useUnlocked();
  const [prefill] = useState(() => {
    const params = typeof window === 'undefined' ? new URLSearchParams() : new URLSearchParams(window.location.search);
    const emblems = params.getAll('emblem').slice(0, 24).map((id) => canonicalEmblemLabItemId(rules.setNumber, id));
    const verified = new Set(rules.emblems.map((entry) => entry.id));
    const accepted = emblems.filter((id) => verified.has(id));
    return { accepted, skipped: emblems.length - accepted.length };
  });
  const [request, setRequest] = useState<EmblemRequest>(() => ({
    emblemIds: prefill.accepted,
    level: 8,
    mode: 'v2',
    includeProgression: true,
    unlockedUnitIds: rules.units.filter((unit) => unit.unlockCondition && unlocked.has(unit.id)).map((unit) => unit.id),
  }));
  const { state, search, reset, cancel } = useEmblemSearch();
  const [strategy, chooseStrategy] = useState<EmblemStrategy>('overall');
  const update = (patch: Partial<EmblemRequest>) => {
    reset();
    setRequest((previous) => ({ ...previous, ...patch }));
  };
  const progress = state.phase === 'running' ? state.progress : undefined;
  return <>
    {prefill.skipped > 0 && <p className="eml-issues eml-prefill" role="status">{tx(
      '{n} linked emblems are outside the verified catalog.',
      '{n} ấn trong đường dẫn nằm ngoài danh mục đã xác minh.', { n: prefill.skipped },
    )}</p>}
    <div className="eml-workspace">
      <EmblemLabControls rules={rules} request={request} update={update} strategy={strategy} chooseStrategy={chooseStrategy} busy={state.phase === 'running'}
        onSubmit={() => search(rules, request)} onCancel={cancel} />
      <section className="eml-output" aria-busy={state.phase === 'running'}>
        {state.phase === 'ready' ? <EmblemLabResults key={strategy} result={state.result} rules={rules} strategy={strategy} openBuilder={openBuilder} />
          : <div className="eml-empty">
            {state.phase === 'running' ? <>
              <h2 role="status">{progress?.phase === 'progression' ? tx('Planning the level path…', 'Đang lập lộ trình theo cấp…')
                : tx('Searching for legal lineups…', 'Đang tìm đội hình hợp lệ…')}</h2>
              <progress aria-label={tx('Search progress', 'Tiến độ tìm kiếm')}
                value={progress?.maximum ? progress.visited : undefined} max={progress?.maximum || 1} />
            </> : <>
              <h2 role="status">{state.phase === 'cancelled' ? tx('Search cancelled', 'Đã hủy tìm kiếm')
                : state.phase === 'error' ? tx('Search could not finish', 'Chưa hoàn tất tìm kiếm')
                  : tx('Build around your emblems', 'Xếp đội hình từ các ấn đang có')}</h2>
              <p>{state.phase === 'error' ? tx('Try quick search or a lower compute budget.', 'Thử chế độ tìm nhanh hoặc giảm ngân sách tính toán.')
                : tx('Add emblems, then find holders, trait breakpoints and a lineup for your level.',
                  'Thêm ấn để tìm tướng cầm ấn, mốc tộc/hệ và đội hình theo cấp.')}</p>
            </>}
          </div>}
      </section>
    </div>
  </>;
}

export default function EmblemLabPage({ onOpenInBuilder }: { onOpenInBuilder: OpenBuilder }) {
  const setNumber = useActiveSetNumber();
  const rules = useMemo(() => makeEmblemRules(setNumber), [setNumber]);
  return <section className="eml-page" data-emblem-lab>
    <header className="eml-header">
      <div>
        <h1 className="font-tft-display">{tx('Emblem Lab', 'Xếp bài theo ấn')}</h1>
        <p>{tx('Plan a lineup before the match. Compare emblem holders, trait tiers and level paths.',
          'Lập đội hình trước trận. So sánh người cầm ấn, mốc tộc/hệ và lộ trình lên cấp.')}</p>
      </div>
      {rules && <span className="eml-scope">{tx('Set {set} · {patch}', 'Mùa {set} · {patch}', { set: rules.setNumber, patch: rules.patch })}</span>}
    </header>
    {rules ? <>
      <Planner key={rules.rulesVersion} rules={rules} openBuilder={onOpenInBuilder} />
      <details className="eml-data">
        <summary>{tx('Data and scoring', 'Dữ liệu và cách tính điểm')}</summary>
        <p>{tx('Uses the catalog snapshot for this patch, editorial guides and mechanic-based equipment roles. Conditional traits and quest rewards outside the verified count model are excluded.',
          'Dùng danh mục tĩnh theo bản cập nhật, đội hình hướng dẫn và vai trò trang bị theo cơ chế. Các tộc/hệ có điều kiện và phần thưởng nhiệm vụ ngoài mô hình đếm đã xác minh được loại ra.')}</p>
        <p>{tx('The score ranks plans on this search. Ranked data appears only for an exact, verified board and cohort.',
          'Điểm dùng để xếp các phương án trong lượt tìm kiếm. Chỉ hiển thị Ranked khi xác minh được đúng cấu hình bàn và phạm vi mẫu.')}</p>
      </details>
    </> : <p className="eml-empty">{tx('This set or patch has no verified ruleset yet.',
      'Chưa có bộ luật đã xác minh cho mùa hoặc bản cập nhật này.')}</p>}
  </section>;
}
