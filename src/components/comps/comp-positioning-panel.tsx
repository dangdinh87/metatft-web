/**
 * "Gợi ý xếp vị trí" tab, Blitz-style (Định 08/12/2026: "lo user dễ dùng nhất, style tham khảo Blitz"):
 *  - left: the boards to pick from, one clickable row each (label, what it is for, a strip of its units), the
 *    viewed one filled; under them the level-9 add-ons. No written "Lưu ý xếp vị trí": it was one of 4 canned
 *    sentences chosen by the carry's range, not drawn from any board (dropped 08/12, Định);
 *  - right: the big hex board with "Đổi góc" on its corner and one compact line of the active traits under it.
 * Replaces: a two-button phase toggle, a 2-column trait list taller than the board, a separate "Khung đầu
 * trận" block (that IS the early board) and a collapsed tip.
 */
import React from 'react';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import type { ActiveTrait, BoardUnit, Champion } from '../../types/tft';
import { ChampPortrait } from '../common/ChampPortrait';
import { HexBoard } from '../common/HexBoard';
import { TraitBadge } from '../common/TraitBadge';
import { MirrorIcon } from '../common/ui-icons';
import { DrawerSectionTitle } from './comp-list-ui';

export type BoardPhase = 'late' | 'early';

interface CompPositioningPanelProps {
  phase: BoardPhase;
  onPhaseChange: (phase: BoardPhase) => void;
  mirrored: boolean;
  onToggleMirror: () => void;
  /** The board on screen (phase + mirror already applied) */
  board: BoardUnit[];
  finalUnits: BoardUnit[];
  earlyUnits: BoardUnit[];
  activeSynergies: ActiveTrait[];
  lv9CapUnits: { champ: Champion; sharedTrait?: string; level?: number }[];
  /** The add-on units were read from real higher-level boards, not picked by trait or by hand */
  capFromBoards: boolean;
}

const UnitStrip: React.FC<{ units: BoardUnit[] }> = ({ units }) => (
  <span className="flex flex-wrap items-center gap-1">
    {units.map((u) => (
      <ChampPortrait key={`${u.champId}-${u.row}-${u.col}`} champId={u.champId} size="xs" link={false} />
    ))}
  </span>
);

export const CompPositioningPanel: React.FC<CompPositioningPanelProps> = ({
  phase,
  onPhaseChange,
  mirrored,
  onToggleMirror,
  board,
  finalUnits,
  earlyUnits,
  activeSynergies,
  lv9CapUnits,
  capFromBoards,
}) => {
  const { locName } = useLanguage();
  const options: { key: BoardPhase; title: string; sub: string; units: BoardUnit[] }[] = [
    {
      key: 'early',
      title: tx('Early game · Stage 2–3', 'Đầu game · giai đoạn 2–3'),
      sub: tx('Keep HP, park the carry items here', 'Để giữ máu, tướng tạm cầm đồ giùm chủ lực'),
      units: earlyUnits,
    },
    {
      key: 'late',
      title: tx('Final board · {n} units', 'Đội hình cuối · {n} tướng', { n: finalUnits.length }),
      sub: tx('Where every unit stands at the end', 'Vị trí đứng khi đã đủ đội hình'),
      units: finalUnits,
    },
  ].filter((o) => o.units.length > 0) as { key: BoardPhase; title: string; sub: string; units: BoardUnit[] }[];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] gap-6 p-4 sm:p-5">
      {/* LEFT: pick a board, then how to stand */}
      <div className="space-y-5 min-w-0">
        <section className="space-y-2.5">
          <DrawerSectionTitle>{tx('Boards', 'Chọn bàn')}</DrawerSectionTitle>
          <div className="flex flex-col gap-1.5">
            {options.map((o) => {
              const active = o.key === phase;
              return (
                <button
                  key={o.key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onPhaseChange(o.key)}
                  className={`w-full text-left rounded-[10px] px-3 py-2.5 transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-white/50 ${
                    active ? 'bg-[#262A34]' : 'bg-[#181B22] hover:bg-[#1F222B]'
                  }`}
                >
                  <span className="flex items-baseline justify-between gap-3">
                    <span className="text-[13px] font-semibold text-[#F3F4F6]">{o.title}</span>
                    <span className={`text-[11px] ${active ? 'text-[#F5C451]' : 'text-[#8B919C]'}`}>
                      {active ? tx('Showing', 'Đang xem') : tx('View board', 'Xem bàn')}
                    </span>
                  </span>
                  <span className="mt-0.5 block text-[12px] text-[#8B919C]">{o.sub}</span>
                  <span className="mt-2 block">
                    <UnitStrip units={o.units} />
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {lv9CapUnits.length > 0 && (
          <section className="space-y-2">
            <DrawerSectionTitle note={capFromBoards ? tx('seen on real high-level boards', 'theo các trận lên cấp cao hơn') : undefined}>
              {tx('Add when you level up', 'Thêm khi lên cấp')}
            </DrawerSectionTitle>
            <div className="flex flex-wrap gap-2">
              {lv9CapUnits.map(({ champ, sharedTrait, level }) => (
                <span key={champ.apiName} className="inline-flex items-center gap-2 rounded-[8px] bg-[#181B22] pl-1 pr-3 py-1">
                  <ChampPortrait champId={champ.apiName} size="xs" link={false} />
                  <span className="min-w-0">
                    <span className="block text-[12px] font-semibold text-[#E5E7EB] leading-tight">
                      {level ? <span className="font-normal text-[#8B919C]">{tx('Lv {lv}', 'Cấp {lv}', { lv: level })} · </span> : null}
                      {locName(champ)}
                    </span>
                    {sharedTrait && <span className="block text-[11px] text-[#D4A853] leading-tight">+{sharedTrait}</span>}
                  </span>
                </span>
              ))}
            </div>
          </section>
        )}
      </div>

      {/* RIGHT: the board, mirror on its corner, the active traits in one line under it */}
      <div className="space-y-2.5 min-w-0">
        <div className="flex items-center justify-between gap-2">
          <DrawerSectionTitle>
            {phase === 'early' ? tx('Early game board', 'Bàn đầu game') : tx('Final board', 'Bàn cuối game')}
          </DrawerSectionTitle>
          <button
            type="button"
            onClick={onToggleMirror}
            aria-pressed={mirrored}
            title={tx('Mirror for the other side of the board', 'Đổi sang góc bên kia của bàn')}
            className={`h-7 px-2.5 rounded-[6px] text-[12px] font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
              mirrored ? 'bg-white/[0.10] text-white' : 'text-[#CBD5E1] hover:bg-white/[0.06]'
            }`}
          >
            <MirrorIcon className="w-3.5 h-3.5 shrink-0" />
            {tx('Mirror', 'Đổi góc')}
          </button>
        </div>
        <div className="flex justify-center">
          <HexBoard units={board} />
        </div>
        {phase === 'late' && activeSynergies.length > 0 && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 pt-1">
            {activeSynergies.map((syn) => (
              <TraitBadge key={syn.trait.apiName} activeTrait={syn} mini />
            ))}
          </div>
        )}
        {phase === 'early' && (
          <p className="text-[12px] text-[#8B919C]">
            {tx(
              'The item icons sit on the unit that holds the carry items until the carry arrives.',
              'Tướng đang cầm đồ chỉ giữ tạm: có chủ lực rồi thì chuyển đồ sang.'
            )}
          </p>
        )}
      </div>
    </div>
  );
};
