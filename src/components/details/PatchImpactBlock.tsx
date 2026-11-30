import { ChampionImage } from '../common/ChampionImage';
import React, { useEffect, useMemo, useState } from 'react';
import { champById } from '../../data/gameData';
import { META_COMPS } from '../../data/metaComps';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { fetchPatchImpact } from '../../lib/stats/insights-client';
import type { PatchImpact, PatchMover } from '../../lib/stats/insights-types';
import { EntityLink } from '../common/EntityLink';
import { PlaceDelta } from '../primitives/PlaceDelta';
import { TftSegmented } from '../primitives/TftSegmented';
import { deltaColor, placeColor } from './detail-ui';

/**
 * "Tác động của bản cập nhật": the champions and comps whose average place moved most between a
 * patch and the one before it, measured from ranked games. Renders nothing while loading, when the
 * numbers are missing, or when too few entities moved beyond noise (the server decides that).
 */

type Kind = 'units' | 'comps';

const MoverRow: React.FC<{ kind: Kind; mover: PatchMover }> = ({ kind, mover }) => {
  const { locName } = useLanguage();
  const champ = kind === 'units' ? champById.get(mover.id) : undefined;
  const comp = kind === 'comps' ? META_COMPS.find((c) => c.id === mover.id) : undefined;
  const name = champ ? locName(champ) : comp ? locName(comp) : '';
  if (!name) return null;

  return (
    <li>
      <EntityLink
        kind={kind === 'units' ? 'unit' : 'comp'}
        id={mover.id}
        className="flex items-center gap-2.5 py-2 text-[13px] hover:bg-white/[0.03]"
      >
        {champ && (
          <ChampionImage
            championId={champ.apiName}
            kind="square"
            alt=""
            loading="lazy"
            className="h-7 w-7 shrink-0 rounded-[5px] object-cover"
          />
        )}
        <span className="min-w-0 flex-1 truncate font-medium text-[#F3F4F6]">{name}</span>
        <span className="flex items-center gap-1 font-mono-num text-[12px] text-[#9CA3AF]">
          {mover.prevAvgPlace.toFixed(2)}
          <span aria-hidden="true">→</span>
          <span className="font-semibold" style={{ color: placeColor(mover.avgPlace) }}>
            {mover.avgPlace.toFixed(2)}
          </span>
        </span>
        <span className="w-14 text-right text-[12px] font-semibold" style={{ color: deltaColor(mover.delta) }}>
          <PlaceDelta delta={mover.delta} />
        </span>
      </EntityLink>
    </li>
  );
};

const MoverColumn: React.FC<{ title: string; kind: Kind; movers: PatchMover[] }> = ({ title, kind, movers }) => {
  const rows = movers.filter((m) => (kind === 'units' ? champById.has(m.id) : META_COMPS.some((c) => c.id === m.id)));
  if (rows.length === 0) return null;
  return (
    <div className="min-w-0">
      <h3 className="pb-1.5 text-[12px] font-semibold text-[#E5E7EB] border-b border-white/[0.06]">{title}</h3>
      <ul className="divide-y divide-white/[0.06]">
        {rows.map((m) => (
          <MoverRow key={m.id} kind={kind} mover={m} />
        ))}
      </ul>
    </div>
  );
};

export const PatchImpactBlock: React.FC<{ patch: string }> = ({ patch }) => {
  const [impact, setImpact] = useState<PatchImpact | null>(null);
  const [kind, setKind] = useState<Kind | null>(null);

  useEffect(() => {
    let alive = true;
    setImpact(null);
    fetchPatchImpact(patch).then((d) => alive && setImpact(d));
    return () => {
      alive = false;
    };
  }, [patch]);

  const visible = useMemo(() => {
    if (!impact) return { units: false, comps: false };
    const has = (kindKey: Kind) =>
      [...impact[kindKey].risers, ...impact[kindKey].fallers].some((m) =>
        kindKey === 'units' ? champById.has(m.id) : META_COMPS.some((c) => c.id === m.id)
      );
    return { units: has('units'), comps: has('comps') };
  }, [impact]);

  if (!impact || (!visible.units && !visible.comps)) return null;
  const active: Kind = kind && visible[kind] ? kind : visible.units ? 'units' : 'comps';
  const movers = impact[active];

  return (
    <section className="mt-10 border-t border-white/[0.06] pt-5" aria-labelledby="patch-impact">
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
        <div className="min-w-0">
          <h2 id="patch-impact" className="text-[13px] font-semibold text-[#E4E7EC]">
            {tx('Patch impact', 'Tác động của bản cập nhật')}
          </h2>
          <p className="mt-1 text-[12px] leading-snug text-[#8B919C]">
            {tx(
              'Average place in ranked games on patch {p} against patch {q}.',
              'Hạng trung bình trong ván xếp hạng ở bản {p} so với bản {q}.',
              { p: impact.patch, q: impact.prevPatch }
            )}
          </p>
        </div>
        {visible.units && visible.comps && (
          <TftSegmented<Kind>
            size="xs"
            ariaLabel={tx('Show', 'Hiển thị')}
            value={active}
            onChange={setKind}
            options={[
              { value: 'units', label: tx('Champions', 'Tướng') },
              { value: 'comps', label: tx('Comps', 'Đội hình') },
            ]}
          />
        )}
      </div>

      <div className="mt-3 grid grid-cols-1 gap-x-8 gap-y-5 md:grid-cols-2">
        <MoverColumn title={tx('Placing higher', 'Hạng tốt hơn')} kind={active} movers={movers.risers} />
        <MoverColumn title={tx('Placing lower', 'Hạng kém hơn')} kind={active} movers={movers.fallers} />
      </div>
    </section>
  );
};
