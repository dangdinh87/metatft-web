/**
 * The large view of one tactician, arena, boom or portal from the "Vũ trụ ĐTCL" collection (owner 21/12/2026: "phải click vào
 * được chứ", then "UI gì xấu z"): the art on the left, beside it the rarity gem and name, the content-type glyph with
 * the kind or arena series, the release month, the whole description and, for an item with levels (Little Legend
 * stars, evolving booms), a picture per level to switch between. Stacks on phones. Same modal pattern as
 * ReportToTelegramModal: portaled, background inert, Escape or a click outside closes it.
 */
import React, { useEffect, useId, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { useInertBackground } from '../../lib/ui/use-inert-background';
import { CloseIcon } from '../common/ui-icons';
import { ContentIcon, RARITIES, RarityGem, isRarity, type ContentKind } from './collection-ui';
import { KIND_LABEL, sinceLabel, type CollectionKind, type CosmeticEntry } from './cosmetics-data';

const CONTENT: Record<CollectionKind, { icon: ContentKind; label: () => string }> = {
  tacticians: { icon: 'tactician', label: () => tx('Tactician', 'Linh thú') },
  arenas: { icon: 'arena', label: () => tx('Arena', 'Sân đấu') },
  booms: { icon: 'boom', label: () => tx('Boom', 'Chưởng lực') },
  portals: { icon: 'portal', label: () => tx('Portal', 'Cổng dịch chuyển') },
};

export const CosmeticDetailDialog: React.FC<{ entry: CosmeticEntry; which: CollectionKind; onClose: () => void }> = ({ entry, which, onClose }) => {
  const { lang } = useLanguage();
  const vi = lang === 'vi';
  const titleId = useId();
  const reduceMotion = useReducedMotion();
  const [level, setLevel] = useState(0);
  const picture = entry.levelIcons?.[level] || entry.iconLarge || entry.icon;
  const desc = vi ? entry.desc : entry.descEn || entry.desc;
  const rarity = isRarity(entry.rarity) ? entry.rarity : null;
  const kindLabel = entry.kind ? KIND_LABEL[entry.kind as keyof typeof KIND_LABEL]?.() : CONTENT[which].label();
  const series = vi ? entry.series : entry.seriesEn || entry.series;
  const levelWord = which === 'booms' ? tx('Level', 'Cấp') : tx('Star level', 'Cấp sao');

  useInertBackground(true);
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  return createPortal(
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1, transition: { duration: 0.15, ease: 'easeOut' } }}
      className="fixed inset-0 z-[60] flex items-end justify-center bg-black/70 p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] sm:items-center"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <motion.div
        initial={reduceMotion ? false : { scale: 0.97 }}
        animate={{ scale: 1, transition: { duration: 0.15, ease: 'easeOut' } }}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="relative flex max-h-[calc(100dvh-24px)] w-full max-w-[860px] flex-col overflow-hidden rounded-[12px] border border-white/[0.08] bg-[#15181F] sm:flex-row"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label={tx('Close', 'Đóng')}
          className="absolute right-2 top-2 z-10 grid size-8 cursor-pointer place-items-center rounded-[8px] bg-black/40 text-[#D1D5DB] transition-colors hover:bg-black/60 hover:text-white"
        >
          <CloseIcon className="size-4" />
        </button>

        <div className="aspect-square w-full shrink-0 bg-[#0F1218] sm:w-[440px]">
          {picture ? (
            <img src={picture} alt="" decoding="async" className="h-full w-full object-cover" />
          ) : (
            <span className="grid h-full w-full place-items-center text-[13px] text-[#848B98]">{tx('No picture yet', 'Chưa có ảnh')}</span>
          )}
        </div>

        <div className="flex min-w-0 flex-1 flex-col overflow-y-auto p-5">
          {rarity && (
            <div className="flex items-center gap-2">
              <RarityGem rarity={rarity} className="size-9" title={false} />
              <span className="text-[13px] font-semibold" style={{ color: RARITIES[rarity].color }}>
                {RARITIES[rarity].label()}
              </span>
            </div>
          )}
          <h2 id={titleId} className="mt-2 pr-8 text-[22px] font-bold leading-tight text-[#F3F4F6]">
            {vi ? entry.name : entry.nameEn || entry.name}
          </h2>

          <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-[13px]">
            <dt className="text-[#848B98]">{tx('Type', 'Loại')}</dt>
            <dd className="flex items-center gap-1.5 text-[#E5E7EB]">
              <ContentIcon kind={CONTENT[which].icon} className="size-4 text-[#E9C86F]" />
              {kindLabel}
            </dd>
            {series && (
              <>
                <dt className="text-[#848B98]">{tx('Series', 'Dòng')}</dt>
                <dd className="text-[#E5E7EB]">{series}</dd>
              </>
            )}
            {entry.since && (
              <>
                <dt className="text-[#848B98]">{tx('Released', 'Ra mắt')}</dt>
                <dd className="font-mono-num text-[#E5E7EB]">{sinceLabel(entry.since)}</dd>
              </>
            )}
          </dl>

          {desc && <p className="mt-4 text-[14px] leading-relaxed text-[#C9CED6]">{desc}</p>}

          {entry.levelIcons && entry.levelIcons.length > 1 && (
            <div className="mt-auto pt-5">
              <div className="mb-2 text-[12px] text-[#848B98]">{levelWord}</div>
              <div className="flex gap-2" role="group" aria-label={levelWord}>
                {entry.levelIcons.map((src, i) => (
                  <button
                    key={src}
                    type="button"
                    onClick={() => setLevel(i)}
                    aria-pressed={level === i}
                    aria-label={`${levelWord} ${i + 1}`}
                    className={`relative overflow-hidden rounded-[8px] border-2 transition-colors ${
                      level === i ? 'border-[#E9C86F]' : 'border-transparent opacity-70 hover:opacity-100'
                    }`}
                  >
                    <img src={src} alt="" loading="lazy" className="size-16 object-cover" />
                    <span className="absolute inset-x-0 bottom-0 bg-black/60 py-0.5 text-center text-[11px] font-semibold text-[#FFE08A]">
                      {which === 'booms' ? i + 1 : '★'.repeat(i + 1)}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </motion.div>
    </motion.div>,
    document.body
  );
};
