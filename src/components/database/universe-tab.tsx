/**
 * "Vũ trụ ĐTCL" on the database page: tacticians, arenas, booms, portals, game modes (the rank ladder was dropped 21/12/2026). The art ships at 512px but was
 * shown at 48px (arenas cropped to 64×48), ranks came in English and alphabetical, modes were one all-caps line
 * each (owner 21/12/2026: "phần này còn đơn giản qá"). Now: the ranks as a ladder in game order with their division
 * rule, and the permanent game modes as cards that say what each one is.
 *
 * Tacticians, arenas, booms and portals (teleport skins, 31/12/2026) are the whole collection, newest first (cosmetics-collection.tsx): the set
 * dataset's lists were the first 60 of every tactician / arena ever made, copied over from Set 18, shown as "Set 19
 * collection" (owner 21/12: "linh thú là sao, data cũ qá"). Long-closed event queues are dropped for the same reason.
 */
import React, { useEffect, useState } from 'react';
import { tftData } from '../../data/gameData';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { ContentIcon, GameTabs, type GameTab } from './collection-ui';
import { CosmeticsCollection } from './cosmetics-collection';
import { loadCosmetics, type CollectionKind, type CosmeticsData } from './cosmetics-data';

/** 'encounters' are the set's opening portals (Kỳ ngộ), 'portals' the teleport skins (Cổng dịch chuyển) */
type UniverseSection = 'encounters' | CollectionKind | 'queues';


/** Riot ships some mode names in ALL CAPS ("XÚC XẮC SIÊU TỐC"): sentence case, keeping the proper nouns. */
const PROPER_NOUNS: Record<string, string> = { choncc: 'Choncc', 'k.o.': 'K.O.', ao: 'Ao', shin: 'Shin', pengu: 'Pengu' };
function queueLabel(name: string): string {
  if (name !== name.toLocaleUpperCase('vi')) return name;
  const words = name.toLocaleLowerCase('vi').split(' ').map((w) => PROPER_NOUNS[w] ?? w);
  const text = words.join(' ');
  return text.charAt(0).toLocaleUpperCase('vi') + text.slice(1);
}

type QueueKind = 'ranked' | 'normal' | 'learn' | 'event';
/** What a mode is, from Riot's queue type: core modes get a line, the rest are rotating events. */
function queueInfo(queueType: string, icon: string): { kind: QueueKind; desc: string } {
  // Event modes can ride the normal queue type (Lunar New Year "Thần Tài Gõ Cửa"): only the plain normal icon is the core mode
  if (queueType === 'NORMAL_TFT' && !/ModeIcon_Normal\b/.test(icon)) return queueInfo('EVENT', icon);
  switch (queueType) {
    case 'RANKED_TFT':
      return { kind: 'ranked', desc: tx('8 players; placements win or lose LP.', '8 người; thứ hạng mỗi trận cộng hoặc trừ LP.') };
    case 'NORMAL_TFT':
      return { kind: 'normal', desc: tx('8 players, no rank at stake.', '8 người, không tính điểm xếp hạng.') };
    case 'RANKED_TFT_TURBO':
      return { kind: 'ranked', desc: tx('A shorter, faster game with its own ladder.', 'Trận rút gọn, nhịp nhanh, có bảng xếp hạng riêng.') };
    case 'RANKED_TFT_DOUBLE_UP':
      return { kind: 'ranked', desc: tx('Four teams of two sharing one health bar.', '4 đội 2 người, chung một thanh máu.') };
    case 'TUTORIAL_TFT':
      return { kind: 'learn', desc: tx('A guided first game for new players.', 'Trận hướng dẫn cho người mới.') };
    case 'PVE_PUZZLE_TFT':
      return { kind: 'event', desc: tx('Puzzles against the computer.', 'Giải đố đấu với máy.') };
    default:
      return { kind: 'event', desc: tx('Event mode, open for a limited time.', 'Chế độ sự kiện, chỉ mở theo đợt.') };
  }
}
const KIND_ORDER: QueueKind[] = ['ranked', 'normal', 'event', 'learn'];
const KIND_TAG: Record<QueueKind, { label: () => string; cls: string }> = {
  ranked: { label: () => tx('Ranked', 'Xếp hạng'), cls: 'bg-[#F5A623]/[0.16] text-[#F5C451]' },
  normal: { label: () => tx('Normal', 'Thường'), cls: 'bg-white/[0.08] text-[#D1D5DB]' },
  event: { label: () => tx('Event', 'Sự kiện'), cls: 'bg-[#A855F7]/[0.18] text-[#D8B4FE]' },
  learn: { label: () => tx('Tutorial', 'Hướng dẫn'), cls: 'bg-[#38BDF8]/[0.14] text-[#7DD3FC]' },
};

/* ---------------- MODES ---------------- */

const QueueCards: React.FC = () => {
  // Permanent modes only: the queue list also carries long-closed events (Pengu party, Lunar revival…)
  const queues = [...(tftData.queues || [])]
    .map((q) => ({ ...q, ...queueInfo(q.queueType, q.icon ?? '') }))
    .filter((q) => q.kind !== 'event')
    .sort((a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) || a.id - b.id);
  return (
    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
      {queues.map((q) => (
        <div key={q.id} className="flex items-start gap-3 rounded-[10px] border border-white/[0.07] bg-[#15181F] px-3 py-3">
          {q.icon && (
            <img
              src={q.icon}
              alt=""
              loading="lazy"
              onError={(e) => (e.currentTarget.style.visibility = 'hidden')}
              className="h-11 w-11 shrink-0 object-contain"
            />
          )}
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[14px] font-semibold text-[#F3F4F6]">{queueLabel(q.name)}</span>
              <span className={`inline-flex h-5 items-center rounded-[5px] px-1.5 text-[11px] font-semibold ${KIND_TAG[q.kind].cls}`}>
                {KIND_TAG[q.kind].label()}
              </span>
            </div>
            <p className="mt-1 text-[12.5px] leading-snug text-[#AEB4BE]">{q.desc}</p>
          </div>
        </div>
      ))}
    </div>
  );
};

/* ---------------- ENCOUNTERS (sets that have them) ---------------- */

const EncounterCards: React.FC = () => {
  const { locName, locDesc } = useLanguage();
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {(tftData.portals || []).map((p) => (
        <div key={p.apiName} className="flex items-start gap-3 rounded-[10px] border border-white/[0.07] bg-[#15181F] px-3 py-3">
          {p.icon && <img src={p.icon} alt="" loading="lazy" className="h-11 w-11 shrink-0 rounded-[6px] object-cover" />}
          <div className="min-w-0">
            <div className="text-[14px] font-semibold text-[#F3F4F6]">{locName(p)}</div>
            <p className="mt-1 text-[12.5px] leading-snug text-[#AEB4BE]">{locDesc(p)}</p>
          </div>
        </div>
      ))}
    </div>
  );
};

/* ---------------- TAB ---------------- */

export const UniverseTab: React.FC = () => {
  const encounterCount = tftData.portals?.length ?? 0;
  const [section, setSection] = useState<UniverseSection>(encounterCount > 0 ? 'encounters' : 'tacticians');
  const modeCount = (tftData.queues || []).filter((q) => queueInfo(q.queueType, q.icon ?? '').kind !== 'event').length;
  // Counts for the collection tabs: the same lazy chunk the collection opens with (fetched once)
  const [counts, setCounts] = useState<Pick<CosmeticsData, CollectionKind> | null>(null);
  useEffect(() => {
    let alive = true;
    loadCosmetics().then((d) => alive && setCounts(d), () => {});
    return () => {
      alive = false;
    };
  }, []);
  const rankedIcon = tftData.queues?.find((q) => q.queueType === 'RANKED_TFT')?.icon;
  const glyph = 'size-4';

  // The client's own glyphs: content-type icons for the collection, the ranked queue icon for modes; no rank ladder
  // (owner 21/12/2026: "bỏ bậc xếp hạng") (owner 21/12: "dùng các icon thể hiện cho linh thú, sàn... giống trong game")
  const tabs: GameTab<UniverseSection>[] = [
    ...(encounterCount > 0 ? [{ value: 'encounters' as const, label: tx('Encounters', 'Kỳ ngộ'), count: encounterCount }] : []),
    { value: 'tacticians', label: tx('Tacticians', 'Linh thú'), icon: <ContentIcon kind="tactician" className={glyph} />, count: counts?.tacticians.length },
    { value: 'arenas', label: tx('Arenas', 'Sân đấu'), icon: <ContentIcon kind="arena" className={glyph} />, count: counts?.arenas.length },
    { value: 'booms', label: tx('Booms', 'Chưởng lực'), icon: <ContentIcon kind="boom" className={glyph} />, count: counts?.booms.length },
    { value: 'portals', label: tx('Portals', 'Cổng dịch chuyển'), icon: <ContentIcon kind="portal" className={glyph} />, count: counts?.portals.length },
    {
      value: 'queues',
      label: tx('Game modes', 'Chế độ chơi'),
      icon: rankedIcon ? <img src={rankedIcon} alt="" className={`${glyph} object-contain opacity-80`} /> : undefined,
      count: modeCount,
    },
  ];

  return (
    <div className="space-y-3">
      <GameTabs<UniverseSection> value={section} tabs={tabs} onChange={setSection} ariaLabel={tx('Universe sections', 'Mục vũ trụ ĐTCL')} />
      {section === 'encounters' && <EncounterCards />}
      {section === 'tacticians' && <CosmeticsCollection which="tacticians" />}
      {section === 'arenas' && <CosmeticsCollection which="arenas" />}
      {section === 'booms' && <CosmeticsCollection which="booms" />}
      {section === 'portals' && <CosmeticsCollection which="portals" />}
      {section === 'queues' && <QueueCards />}
    </div>
  );
};
