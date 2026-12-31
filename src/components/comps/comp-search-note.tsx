import React from 'react';
import { augmentById, champById, itemById, traitById } from '../../data/gameData';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { suitsEveryComp } from '../../lib/any-comp-picks';
import { ChampionImage } from '../common/ChampionImage';
import { EntityLink } from '../common/EntityLink';
import { ExternalLinkIcon } from '../common/ui-icons';
import type { DetailEntityKind } from '../details/detailTypes';
import { isOutsidePage, isPageName, matchPages } from '../palette-pages';
import { openPage, useSitePages } from '../use-site-pages';
import { matchNotes, type CompMatch, type MatchNote, type QueryNeed, type UnitPlace } from './comp-query';
import type { SearchRow } from './comp-search-board';

/** Ways to play, in the words of the row's own badges */
function playLabel(key: string): string {
  const roll = /^style:roll(\d)$/.exec(key)?.[1];
  if (roll) return tx('Reroll at level {n}', 'Reroll ở Cấp {n}', { n: roll });
  const cost = /^cost:(\d)$/.exec(key)?.[1];
  if (cost) return tx('{n}-cost carry', 'Chủ lực {n} vàng', { n: cost });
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
    case 'dmg:ap': return 'AP';
    case 'dmg:ad': return 'AD';
    case 'strong': return tx('Tier A and up', 'Bậc A trở lên');
    case 'top1': return tx('Often top 1', 'Hay top 1');
    case 'top4': return tx('Often top 4', 'Hay top 4');
    case 'early': return tx('Early game', 'Đầu game');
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
  // "Hộp Mù", "Hộp Mù+" and "Hộp Mù++" are one thing to the player who typed the first
  const names = [...new Set(need.concepts.map((c) => (need.concepts.length > 1 ? label(c.key).replace(/\++$/, '') : label(c.key))))];
  return names.length > 3 ? `${names.slice(0, 2).join(' / ')}…` : names.join(' / ');
};

/** "Yunara + Ấn Jazz": what the box was understood to ask for */
export function useNeedsLabel(): (needs: readonly QueryNeed[]) => string {
  const label = useConceptLabel();
  return (needs) => needs.map((n) => needLabel(n, label)).join(' + ');
}

/** Things the numbers cannot say, or say inside a comp: what a list of comps alone would leave out. */
export function searchHint(needs: readonly QueryNeed[], counter: boolean): string | null {
  if (counter) return tx('We have no data yet on which comps beat which.', 'Web chưa có số liệu đội nào khắc chế đội nào.');
  if (needs.some((n) => n.concepts.some((c) => c.key === 'early'))) return tx('Open a comp and pick the Early game tab to see its first boards.', 'Mở một đội rồi chọn tab Đầu game để xem đội hình đầu trận.');
  return null;
}

/**
 * The line over the list, only when the rows alone would leave a doubt: a misspelt word read as a name, words left
 * aside, something every comp can use, or no comp with everything asked.
 */
export const CompSearchNote: React.FC<{ needs: readonly QueryNeed[]; partial: boolean; leftOut: boolean; counter: boolean }> = ({ needs, partial, leftOut, counter }) => {
  const all = useNeedsLabel();
  const anyComp = needs.length > 0 && needs.every((n) => n.concepts.every((c) => suitsEveryComp(c.key)));
  const hint = searchHint(needs, counter);
  if (hint && !partial) {
    return (
      <p role="status" className="px-1 pb-1 text-[12.5px] text-[#9CA3AF]">
        {hint}
        {counter && needs.length > 0 && <> {tx('These comps play {names}.', 'Đây là các đội có {names}.', { names: all(needs) })}</>}
      </p>
    );
  }
  if (needs.length === 0 || (!partial && !leftOut && !anyComp && !needs.some((n) => n.guessed))) return null;
  // The names go in bold wherever each language puts them in the sentence
  const at = '\n';
  const [before, after] = (
    partial
      ? tx('No comp has all of {names}. These are the closest.', 'Chưa có đội hình nào đủ {names}. Đây là các đội gần nhất.', { names: at })
      : anyComp
        ? tx('Any comp can use {names}. These are the strongest right now.', 'Đội nào cũng dùng được {names}. Đây là các đội mạnh nhất hiện tại.', { names: at })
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

/** Pages of what the search named; a word that stands for several things ("kiem") has none */
export function pagesNamed(needs: readonly QueryNeed[]): Array<{ key: string; kind: DetailEntityKind; id: string; icon?: string }> {
  return needs.flatMap((n): ReturnType<typeof pagesNamed> => {
    if (n.concepts.length !== 1) return [];
    const { key } = n.concepts[0];
    const at = key.indexOf(':');
    const [kind, id] = [key.slice(0, at), key.slice(at + 1)];
    if (kind === 'item' || kind === 'emblem' || kind === 'component') return [{ key, kind: 'item', id, icon: itemById.get(id)?.icon }];
    if (kind === 'augment') return [{ key, kind: 'augment', id, icon: augmentById.get(id)?.icon }];
    if (kind === 'hero') return [{ key, kind: 'augment', id: `${id}_HeroAugment`, icon: augmentById.get(`${id}_HeroAugment`)?.icon }];
    if (kind === 'unit') return [{ key, kind: 'unit', id, icon: champById.get(id)?.squareIcon }];
    if (kind === 'trait') return [{ key, kind: 'trait', id, icon: traitById.get(id)?.icon }];
    return [];
  });
}

/**
 * What the search named and no comp uses: its own page still says what it does and who holds it. An empty list used to
 * end there.
 */
export const NamedPages: React.FC<{ needs: readonly QueryNeed[] }> = ({ needs }) => {
  const label = useConceptLabel();
  const pages = pagesNamed(needs);
  if (pages.length === 0) return null;
  return (
    <div className="mt-3 flex flex-wrap justify-center gap-2">
      {pages.slice(0, 3).map((p) => (
        <EntityLink
          key={p.key}
          kind={p.kind}
          id={p.id}
          className="inline-flex h-10 items-center gap-2 rounded-[8px] bg-white/[0.06] pl-1.5 pr-3 text-[13px] font-semibold text-[#E5E7EB] transition-colors hover:bg-white/[0.1]"
        >
          {p.icon && <img src={p.icon} alt="" width={28} height={28} className="h-7 w-7 rounded-[5px] object-cover" />}
          {tx('See {name}', 'Xem {name}', { name: label(p.key) })}
        </EntityLink>
      ))}
    </div>
  );
};

const PAGE_CHIP =
  'inline-flex h-10 items-center gap-2 rounded-[8px] bg-white/[0.06] px-3 text-[13px] font-semibold text-[#E5E7EB] transition-colors hover:bg-white/[0.1] cursor-pointer';

/**
 * "bảng xếp hạng", "tỉ lệ roll" typed into the comp list's box: no comp, but the site has the page. `named`: only a
 * page called exactly that (the list still shows its comps).
 */
export const SitePagesFound: React.FC<{ query: string; named?: boolean; className?: string }> = ({ query, named = false, className = '' }) => {
  const site = useSitePages();
  const pages = (named ? site.filter((p) => isPageName(p, query)) : matchPages(site, query)).filter((p) => p.id !== 'comps').slice(0, 3);
  if (pages.length === 0) return null;
  return (
    <div className={`flex flex-wrap gap-2 ${className}`}>
      {pages.map((page) => (
        <button key={page.id} type="button" onClick={() => openPage(page)} className={PAGE_CHIP}>
          {tx('Open {name}', 'Mở {name}', { name: page.title })}
          {isOutsidePage(page) && <ExternalLinkIcon className="h-3.5 w-3.5 text-[#848B98]" />}
        </button>
      ))}
    </div>
  );
};

/** An item the drawn build lacks, and the unit the comp's boards put it on */
const HeldChip: React.FC<{ itemKey: string; holder?: string }> = ({ itemKey, holder }) => {
  const label = useConceptLabel();
  const icon = itemById.get(itemKey.slice(itemKey.indexOf(':') + 1))?.icon;
  const who = holder ? label(`unit:${holder}`) : undefined;
  return (
    <span
      title={who ? `${label(itemKey)}: ${who}` : label(itemKey)}
      className="h-6 min-w-0 pl-1 pr-2 rounded-[4px] inline-flex items-center gap-1.5 text-[12px] font-semibold whitespace-nowrap bg-[#D4A853]/[0.18] text-[#E9C86F]"
    >
      {icon && <img src={icon} alt={label(itemKey)} width={18} height={18} className="h-[18px] w-[18px] rounded-[3px] object-cover" />}
      {holder && <ChampionImage championId={holder} kind="portrait" alt="" className="h-[18px] w-[18px] rounded-[3px] object-cover" />}
      <span className="truncate">{who ?? label(itemKey)}</span>
    </span>
  );
};

const noteText = (note: MatchNote): string =>
  note.kind === 'missing' ? tx('Missing', 'Thiếu') : placeLabel(note.kind === 'level' ? note.level ?? 0 : note.kind === 'early' ? 'early' : 'option');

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
        if (note.kind === 'held') return <HeldChip key={`held-${note.keys[0]}`} itemKey={note.keys[0]} holder={note.holder} />;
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
