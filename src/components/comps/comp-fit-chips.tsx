/** How well a tier list row fits what the player picked: held items ("Rất hợp") and traits ("2/3"). */
import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { champById, itemById, traitById } from '../../data/gameData';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import type { CompItemFit } from './comp-item-signals';
import type { CompTraitFit } from './comp-trait-filter';

const ITEM_FIT_LABEL: Record<CompItemFit['level'], () => string> = {
  core: () => tx('Core', 'Rất hợp'),
  good: () => tx('Good', 'Hợp'),
  ok: () => tx('Okay', 'Tạm'),
};
const ItemIcon: React.FC<{ src: string }> = ({ src }) => (
  <img src={src} alt="" width={16} height={16} className="w-4 h-4 rounded-[3px] object-cover" />
);
/** Small round face of the unit wearing an item, beside that item's icon on the chip. */
const WearerFace: React.FC<{ champId: string }> = ({ champId }) => {
  const champ = champById.get(champId);
  if (!champ) return null;
  return <img src={champ.squareIcon} alt="" width={16} height={16} className="w-4 h-4 rounded-full object-cover ring-1 ring-black/40" />;
};

/**
 * "Rất hợp / Hợp / Tạm" for the held items, with the items this comp uses. A picked component shows what the
 * comp builds from it ("Chảo → Ấn Đồ Tể"): a bare Frying Pan beside Jhin said nothing (owner 11/12/2026).
 * Vietnamese only: "Cốt lõi" reads like Lõi (augments) to VN players, so the English keys stay as they were.
 */
export const ItemFitChip: React.FC<{ fit: CompItemFit }> = ({ fit }) => {
  const { locName } = useLanguage();
  const groups = fit.hits
    .map((id) => ({
      item: itemById.get(id),
      made: (fit.builds[id] ?? []).map((b) => itemById.get(b)).filter((i): i is NonNullable<typeof i> => Boolean(i)),
    }))
    .filter((g): g is { item: NonNullable<typeof g.item>; made: typeof g.made } => Boolean(g.item))
    .slice(0, 2);
  // The item that ends up on a unit: what the component builds, or the picked full item itself
  const worn = (g: (typeof groups)[number]) => (g.made.length ? g.made : [g.item]);
  const wearer = (itemId: string) => fit.wearers[itemId]?.[0];
  const champName = (champId: string) => {
    const c = champById.get(champId);
    return c ? locName(c) : '';
  };
  // "Chảo Vàng → Ấn Đồ Tể (Lucian), Ấn Hitmaker (Smeech)" for the tooltip
  const withWearers = (items: Array<(typeof groups)[number]['item']>) =>
    items
      .map((m) => {
        const names = (fit.wearers[m.apiName] ?? []).map(champName).filter(Boolean);
        return names.length ? `${locName(m)} (${names.join(', ')})` : locName(m);
      })
      .join(', ');
  const list = groups.map((g) => (g.made.length ? `${locName(g.item)} → ${withWearers(g.made)}` : withWearers([g.item]))).join(' · ');
  // A single worn item: the wearer's name fits on the chip; otherwise faces only (tooltip has the names)
  const pairs = groups.flatMap(worn);
  const single = pairs.length === 1 ? pairs[0] : null;
  const singleWearer = single ? wearer(single.apiName) : undefined;
  return (
    <motion.span
      initial={{ opacity: 0, scale: 0.8 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ type: 'spring', stiffness: 460, damping: 28 }}
      className={`h-6 pl-2 pr-1 rounded-[4px] inline-flex items-center gap-1.5 font-semibold whitespace-nowrap text-[12px] ${
        fit.level === 'core' ? 'bg-[#D4A853]/[0.18] text-[#E9C86F]' : fit.level === 'good' ? 'bg-[#10B981]/[0.14] text-[#6EE7B7]' : 'bg-white/[0.06] text-[#C9CDD4]'
      }`}
      title={tx('Uses {list}', 'Dùng {list}', { list })}
    >
      {ITEM_FIT_LABEL[fit.level]()}
      {groups.map((g) => (
        <span key={g.item.apiName} className="inline-flex items-center gap-0.5">
          <ItemIcon src={g.item.icon} />
          {g.made.length > 0 && <span aria-hidden className="text-[11px] opacity-70">→</span>}
          {g.made.map((m) => (
            <ItemIcon key={m.apiName} src={m.icon} />
          ))}
          {!single &&
            worn(g).map((m) => {
              const who = wearer(m.apiName);
              return who ? <WearerFace key={`w-${m.apiName}`} champId={who} /> : null;
            })}
        </span>
      ))}
      {single && singleWearer && (
        <span className="inline-flex items-center gap-1 pr-1 font-medium">
          <WearerFace champId={singleWearer} />
          {champName(singleWearer)}
        </span>
      )}
      {/* Snapshot built before holders were counted: the built item's name, as before */}
      {single && !singleWearer && groups[0].made.length === 1 && <span className="pr-1 font-medium">{locName(single)}</span>}
    </motion.span>
  );
};

/**
 * "2/3": how many picked traits this comp plays (their crests are ticked on the row itself); "· Ấn" when
 * its build already uses one of their emblems. The chip springs in, the count rolls when it changes,
 * and a full match (every picked trait) gets one brass sheen across the chip.
 */
export const TraitFitChip: React.FC<{ fit: CompTraitFit }> = ({ fit }) => {
  const { locName } = useLanguage();
  const names = fit.hits.map((id) => traitById.get(id)).filter((t): t is NonNullable<typeof t> => Boolean(t));
  const full = fit.hits.length === fit.total;
  return (
    <motion.span
      initial={{ opacity: 0, scale: 0.8 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ type: 'spring', stiffness: 460, damping: 28 }}
      className={`relative overflow-hidden h-6 px-2 rounded-[4px] inline-flex items-center gap-1 font-semibold whitespace-nowrap transition-colors duration-300 ${
        full ? 'bg-[#D4A853]/[0.18] text-[#E9C86F]' : 'bg-white/[0.06] text-[#C9CDD4]'
      }`}
      title={tx('Plays {list}', 'Chơi {list}', { list: names.map((t) => locName(t)).join(', ') })}
    >
      <span className="relative inline-flex overflow-hidden">
        <AnimatePresence initial={false} mode="popLayout">
          <motion.span
            key={`${fit.hits.length}/${fit.total}`}
            className="font-mono-num text-[12px]"
            initial={{ y: 10, opacity: 0 }}
            animate={{ y: 0, opacity: 1, transition: { duration: 0.22, ease: [0.23, 1, 0.32, 1] } }}
            exit={{ y: -10, opacity: 0, transition: { duration: 0.14 } }}
          >
            {fit.hits.length}/{fit.total}
          </motion.span>
        </AnimatePresence>
      </span>
      {fit.emblemHits.length > 0 && <span className="text-[12px]">· {tx('Emblem', 'Ấn')}</span>}
      {full && (
        // One sweep per full match (keyed by the pick count, so a new full match sweeps again)
        <motion.span
          key={`sheen-${fit.total}`}
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-[#F3D88E]/45 to-transparent"
          initial={{ x: '-120%' }}
          animate={{ x: '260%' }}
          transition={{ duration: 0.85, delay: 0.25, ease: [0.4, 0, 0.2, 1] }}
        />
      )}
    </motion.span>
  );
};
