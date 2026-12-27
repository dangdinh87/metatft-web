import React from 'react';
import { augmentById, champById, itemById, traitById } from '../../data/gameData';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { ChampionImage } from '../common/ChampionImage';
import { matchNotes, type CompMatch, type MatchNote, type QueryNeed, type UnitPlace } from './comp-query';
import type { SearchRow } from './comp-search-board';

/** Ways to play, in the words of the row's own badges */
function playLabel(key: string): string {
  const roll = /^style:roll(\d)$/.exec(key)?.[1];
  if (roll) return tx('Reroll at level {n}', 'Reroll ở Cấp {n}', { n: roll });
  if (key.startsWith('tier:')) return tx('Tier {t}', 'Bậc {t}', { t: key.slice(5) });
  switch (key) {
    case 'style:fast8': return 'Fast 8';
    case 'style:fast9': return 'Fast 9';
    case 'style:fast': return 'Fast 8 / Fast 9';
    case 'style:roll': return 'Reroll';
    case 'easy': return tx('Easy', 'Dễ');
    case 'hard': return tx('Hard', 'Khó');
    case 'open': return tx('Uncontested', 'Ít người chơi');
    case 'crowded': return tx('Contested', 'Nhiều người chơi');
    case 'hero': return tx('Hero Augment', 'Lõi Anh Hùng');
    case 'offbeat': return tx('Offbeat comps', 'Bài dị');
    case 'exodia': return 'Exodia';
    default: return key;
  }
}

/** Display name of a concept key ("unit:…", "emblem:…", "style:roll") */
export function useConceptLabel(): (key: string) => string {
  const { locName } = useLanguage();
  return (key) => {
    const at = key.indexOf(':');
    const [kind, id] = [key.slice(0, at), key.slice(at + 1)];
    if (kind === 'unit') return locName(champById.get(id)) || id;
    if (kind === 'trait') return locName(traitById.get(id)) || id;
    if (kind === 'item' || kind === 'emblem' || kind === 'component') return locName(itemById.get(id)) || id;
    if (kind === 'augment') return locName(augmentById.get(id)) || id;
    if (kind === 'hero') return tx('{name} Hero Augment', 'Lõi {name}', { name: locName(champById.get(id)) });
    return playLabel(key);
  };
}

/** One name per need, or the first few when a word stands for several ("kiem") */
const needLabel = (need: QueryNeed, label: (key: string) => string): string => {
  const names = [...new Set(need.concepts.map((c) => label(c.key)))];
  return names.length > 3 ? `${names.slice(0, 2).join(' / ')}…` : names.join(' / ');
};

/** "Yunara + Ấn Jazz": what the box was understood to ask for */
export function useNeedsLabel(): (needs: readonly QueryNeed[]) => string {
  const label = useConceptLabel();
  return (needs) => needs.map((n) => needLabel(n, label)).join(' + ');
}

/**
 * The line over the list, only when the rows alone would leave a doubt: a misspelt word read as a name, words left
 * aside, or no comp with everything asked.
 */
export const CompSearchNote: React.FC<{ needs: readonly QueryNeed[]; partial: boolean; leftOut: boolean }> = ({ needs, partial, leftOut }) => {
  const all = useNeedsLabel();
  if (needs.length === 0 || (!partial && !leftOut && !needs.some((n) => n.guessed))) return null;
  // The names go in bold wherever each language puts them in the sentence
  const at = '\n';
  const [before, after] = (
    partial
      ? tx('No comp has all of {names}. These are the closest.', 'Chưa có đội hình nào đủ {names}. Đây là các đội gần nhất.', { names: at })
      : tx('Searching for {names}', 'Đang tìm {names}', { names: at })
  ).split(at);
  return (
    <p role="status" className="px-1 pb-1 text-[12.5px] text-[#9CA3AF]">
      {before}
      <span className="font-semibold text-[#E5E7EB]">{all(needs)}</span>
      {after}
    </p>
  );
};

export function placeLabel(where: UnitPlace): string {
  if (where === 'early') return tx('Early game', 'Đầu game');
  if (where === 'option') return tx('Can add', 'Có thể thêm');
  return tx('Level {n}', 'Cấp {n}', { n: where });
}

const noteText = (note: MatchNote): string =>
  note.kind === 'missing' ? tx('Missing', 'Thiếu') : placeLabel(note.kind === 'level' ? note.level ?? 0 : note.kind);

/**
 * On a found row: the level of the board it draws when that is not the comp's usual one, and what the comp lacks. A unit
 * beside the lineup is labelled there; phones have no labels over the lineup, so its chip stays.
 */
export const SearchMatchChips: React.FC<{ match: CompMatch; row?: SearchRow }> = ({ match, row }) => {
  const label = useConceptLabel();
  const notes = matchNotes(match, new Set(row?.board?.units.map((u) => `unit:${u.champId}`)));
  return (
    <>
      {row?.board && (
        <span className="h-6 px-2 rounded-[4px] inline-flex items-center text-[12px] font-semibold whitespace-nowrap bg-[#D4A853]/[0.18] text-[#E9C86F]">
          {tx('Level {level} board', 'Bàn Cấp {level}', { level: row.board.level })}
        </span>
      )}
      {notes.map((note) => {
        const units = note.keys.filter((k) => k.startsWith('unit:')).map((k) => k.slice(5));
        const names = note.keys.map(label).join(', ');
        const pictured = units.length === note.keys.length;
        return (
          <span
            key={`${note.kind}${note.level ?? ''}`}
            title={`${noteText(note)}: ${names}`}
            className={`h-6 px-2 rounded-[4px] inline-flex min-w-0 items-center gap-1.5 text-[12px] font-semibold whitespace-nowrap ${
              note.kind === 'missing' ? '' : 'sm:hidden'
            } ${
              note.kind === 'missing' ? 'bg-white/[0.06] text-[#9CA3AF]' : 'bg-[#D4A853]/[0.18] text-[#E9C86F]'
            }`}
          >
            {noteText(note)}
            {pictured ? (
              <span className="inline-flex gap-0.5">
                {units.map((id) => (
                  <ChampionImage key={id} championId={id} kind="portrait" alt={label(`unit:${id}`)} className="h-[18px] w-[18px] rounded-[3px] object-cover" />
                ))}
              </span>
            ) : (
              <span className="truncate font-medium">{names}</span>
            )}
          </span>
        );
      })}
    </>
  );
};
