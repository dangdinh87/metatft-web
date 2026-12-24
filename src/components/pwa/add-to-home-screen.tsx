/**
 * "Thêm vào màn hình chính" on phones: a row in the tab bar's "Thêm" sheet, a one-time strip above the bar for
 * returning visitors, and the step-by-step sheet both open. Android Chrome skips the steps: its own install dialog
 * opens on tap. Nothing renders once the site runs from its icon. Rules: lib/pwa/install-guide.ts.
 *
 * Preview any variant on any device: `?a2hs=ios27|ios26|ios-chrome|ios|android|samsung|in-app` (also shows the strip at once).
 */
import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { MobileSheet } from '../common/mobile-sheet';
import { CheckIcon, CloseIcon, CopyIcon } from '../common/ui-icons';
import { recordShopAccVisit } from '../support/shop-acc-banner';
import { INSTALL_GUIDES, installGuideFor, shouldInviteInstall, type InstallGuide } from '../../lib/pwa/install-guide';
import { shouldShowShopAcc } from '../../lib/shop-acc-banner-rules';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { COPIED_MS, copyText } from '../../lib/ui/copy-text';
import { track } from '../../lib/track';

/** Chrome's install event (not in lib.dom) */
interface InstallPromptEvent extends Event {
  prompt: () => Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const ASKED_KEY = 'metatft:install-asked';
const LAUNCHED_KEY = 'metatft:icon-launch';
/** Let the visitor read first */
const INVITE_AFTER_MS = 8_000;

// The event can fire before React mounts, so it is caught at module load and kept until used
let promptEvent: InstallPromptEvent | null = null;
let installedNow = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

function runsFromIcon(): boolean {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function markAsked(): void {
  try {
    window.localStorage.setItem(ASKED_KEY, '1');
  } catch {
    /* storage blocked: alreadyAsked() is true there, so the strip never shows */
  }
}
function alreadyAsked(): boolean {
  try {
    return window.localStorage.getItem(ASKED_KEY) === '1';
  } catch {
    return true;
  }
}

/** Opened from the home screen icon: once per sitting. The only sign of an install Safari gives. */
function trackLaunch(): void {
  try {
    if (!runsFromIcon() || window.sessionStorage.getItem(LAUNCHED_KEY)) return;
    window.sessionStorage.setItem(LAUNCHED_KEY, '1');
    track('a2hs_launch');
  } catch {
    /* storage blocked: not counted */
  }
}

if (typeof window !== 'undefined') {
  trackLaunch();
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); // our strip and row replace Chrome's own banner
    promptEvent = e as InstallPromptEvent;
    emit();
  });
  window.addEventListener('appinstalled', () => {
    promptEvent = null;
    installedNow = true;
    track('a2hs_installed');
    markAsked();
    emit();
  });
}

function forcedGuide(): InstallGuide | null {
  const wanted = new URLSearchParams(window.location.search).get('a2hs');
  return INSTALL_GUIDES.find((g) => g === wanted) ?? null;
}

export interface AddToHome {
  /** null = offer nothing (desktop, or already running from the icon) */
  guide: InstallGuide | null;
  sheetOpen: boolean;
  /** Install dialog when the browser has one, otherwise the steps */
  start: (from: 'strip' | 'menu') => void;
  /** Tapping adds it right away (Android install dialog) instead of opening the steps */
  oneTap: boolean;
  closeSheet: () => void;
  forced: boolean;
}

export function useAddToHome(): AddToHome {
  const installed = useSyncExternalStore(subscribe, () => installedNow);
  const hasPrompt = useSyncExternalStore(subscribe, () => promptEvent !== null);
  const [forced] = useState(forcedGuide);
  const [detected] = useState(() => (runsFromIcon() ? null : installGuideFor(navigator.userAgent)));
  const [sheetOpen, setSheetOpen] = useState(false);
  const start = (from: 'strip' | 'menu') => {
    const event = promptEvent;
    track(from === 'strip' ? 'a2hs_click_strip' : 'a2hs_click_menu', { item: event && !forced ? 'one_tap' : 'steps' });
    if (!event || forced) return setSheetOpen(true);
    promptEvent = null; // one use only; Chrome fires a new event if the visitor declines
    emit();
    event
      .prompt()
      .then(({ outcome }) => outcome === 'dismissed' && track('a2hs_declined'))
      .catch(() => setSheetOpen(true));
  };
  return {
    guide: forced ?? (installed ? null : detected),
    sheetOpen,
    start,
    oneTap: hasPrompt && !forced,
    closeSheet: () => setSheetOpen(false),
    forced: forced !== null,
  };
}

/* ---- Glyphs drawn like the buttons the reader has to find (not site icons) ---- */
const Glyph: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="size-[22px]" aria-hidden="true">
    {children}
  </svg>
);
const LinesGlyph = () => <Glyph><path d="M4 7h16M4 12h16M4 17h10" /></Glyph>;
const DotsGlyph = ({ vertical = false }: { vertical?: boolean }) => (
  <Glyph>
    {[5, 12, 19].map((p) => (
      <circle key={p} cx={vertical ? 12 : p} cy={vertical ? p : 12} r="1.3" fill="currentColor" />
    ))}
  </Glyph>
);
const ShareGlyph = () => <Glyph><path d="M12 15V3.5M8 7l4-3.8L16 7M8 10.5H6.5A1.5 1.5 0 0 0 5 12v7a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 19v-7a1.5 1.5 0 0 0-1.5-1.5H16" /></Glyph>;
const AddGlyph = () => <Glyph><rect x="4" y="4" width="16" height="16" rx="4" /><path d="M12 8.5v7M8.5 12h7" /></Glyph>;
const PhoneGlyph = () => <Glyph><rect x="6.5" y="3" width="11" height="18" rx="2.5" /><path d="M12 8v6M9.5 11.5 12 14l2.5-2.5" /></Glyph>;
const BrowserGlyph = () => <Glyph><circle cx="12" cy="12" r="8.5" /><path d="m15.5 8.5-2 5-5 2 2-5z" /></Glyph>;
const InstallGlyph = () => <Glyph><path d="M10.5 4.5H5.5A1.5 1.5 0 0 0 4 6v9a1.5 1.5 0 0 0 1.5 1.5h13A1.5 1.5 0 0 0 20 15v-1.5M9 20h6M16 4v7M13 8.2l3 3 3-3" /></Glyph>;
const ViewMoreGlyph = () => <Glyph><circle cx="12" cy="12" r="9" fill="currentColor" fillOpacity=".18" stroke="none" /><path d="m8 10.5 4 4 4-4" /></Glyph>;

/** The button to tap, drawn like it looks on the phone: icon, and its label word for word */
const Key: React.FC<{ glyph?: React.ReactNode; label?: string; name?: string }> = ({ glyph, label, name }) => (
  <span className="mx-0.5 inline-flex h-7 max-w-full items-center gap-1.5 whitespace-nowrap rounded-[7px] bg-[#2B303B] px-2 align-middle text-[14px] font-semibold text-[#F8FAFC] [&_svg]:size-[17px] [&_svg]:shrink-0">
    {glyph}
    {label}
    {name && <span className="sr-only">{name}</span>}
  </span>
);

interface Step {
  /** Copy with a {btn} slot for the button (none = plain text) */
  text: string;
  btn: React.ReactNode;
  note?: string;
}

function stepsFor(guide: InstallGuide): Step[] {
  const share = <Key glyph={<ShareGlyph />} label={tx('Share', 'Chia sẻ')} />;
  const tapShare: Step = { text: tx('Tap {btn} in the menu', 'Chạm {btn} trong menu'), btn: share };
  const viewMore: Step = {
    text: tx('Tap {btn}, the last button in the row', 'Chạm {btn} ở cuối hàng nút'),
    btn: <Key glyph={<ViewMoreGlyph />} label={tx('View More', 'Xem thêm')} />,
    note: tx('On some iPhones it reads More (⋯).', 'Có máy ghi là Thêm (⋯).'),
  };
  const addToHome: Step = {
    text: tx('Choose {btn}', 'Chọn {btn}'),
    btn: <Key glyph={<AddGlyph />} label={tx('Add to Home Screen', 'Thêm vào Màn hình chính')} />,
  };
  const confirm: Step = { text: tx('Tap {btn} in the top right corner', 'Chạm {btn} ở góc trên bên phải'), btn: <Key label={tx('Add', 'Thêm')} /> };
  const shareInView = tx('If you already see the Share button, tap it and go to step 3.', 'Nếu thấy sẵn nút Chia sẻ, chạm nút đó rồi sang bước 3.');
  const menu = tx('Menu', 'Menu');
  switch (guide) {
    case 'ios27':
      return [
        { text: tx('Tap {btn} at the left end of the address bar', 'Chạm {btn} ở đầu thanh địa chỉ'), btn: <Key glyph={<LinesGlyph />} name={menu} />, note: shareInView },
        tapShare, viewMore, addToHome, confirm,
      ];
    case 'ios26':
      return [
        { text: tx('Tap {btn} to the right of the address bar', 'Chạm {btn} bên phải thanh địa chỉ'), btn: <Key glyph={<DotsGlyph />} name={menu} />, note: shareInView },
        tapShare, viewMore, addToHome, confirm,
      ];
    case 'ios-chrome':
      return [{ text: tx('Tap {btn} to the right of the address bar', 'Chạm {btn} bên phải thanh địa chỉ'), btn: share }, viewMore, addToHome, confirm];
    case 'ios':
      return [
        { text: tx('Tap {btn} in the toolbar', 'Chạm {btn} trên thanh công cụ'), btn: share },
        { ...addToHome, text: tx('Scroll down and choose {btn}', 'Cuộn xuống, chọn {btn}') },
        confirm,
      ];
    case 'android':
      return [
        { text: tx('Tap {btn} to the right of the address bar', 'Chạm {btn} bên phải thanh địa chỉ'), btn: <Key glyph={<DotsGlyph vertical />} name={menu} /> },
        { text: tx('Choose {btn}', 'Chọn {btn}'), btn: <Key glyph={<InstallGlyph />} label={tx('Install and create shortcut', 'Cài đặt và tạo lối tắt')} /> },
        { text: tx('Tap {btn}', 'Chạm {btn}'), btn: <Key label={tx('Install', 'Cài đặt')} /> },
      ];
    case 'samsung':
      return [
        { text: tx('Tap {btn} in the bottom right corner', 'Chạm {btn} ở góc dưới bên phải'), btn: <Key glyph={<LinesGlyph />} name={menu} /> },
        // Described, not quoted: Samsung's Vietnamese labels are not confirmed
        { text: tx('Choose to add the page to the home screen', 'Chọn mục thêm trang vào màn hình chính'), btn: null },
      ];
    case 'in-app':
      return [
        { text: tx('Tap {btn} in the corner of the screen', 'Chạm {btn} ở góc màn hình'), btn: <Key glyph={<DotsGlyph />} name={menu} /> },
        {
          text: tx('Choose {btn}', 'Chọn {btn}'),
          btn: <Key glyph={<BrowserGlyph />} label={tx('Open in browser', 'Mở trong trình duyệt')} />,
          note: tx('Or copy the link below and paste it into Safari or Chrome.', 'Hoặc chép link bên dưới rồi dán vào Safari, Chrome.'),
        },
        {
          text: tx('In the browser, open {btn} in the bottom bar and choose Add to home screen', 'Trong trình duyệt, mở {btn} ở thanh dưới cùng rồi chọn Thêm vào màn hình chính'),
          btn: <Key label={tx('More', 'Thêm')} />,
        },
      ];
  }
}

const StepText: React.FC<{ step: Step }> = ({ step }) => {
  const [before, after = ''] = step.text.split('{btn}');
  return <>{before}{step.btn}{after}</>;
};

const SiteAppIcon: React.FC<{ className: string }> = ({ className }) => (
  <img src="/apple-touch-icon.png" alt="" width={180} height={180} className={`shrink-0 ring-1 ring-white/[0.1] ${className}`} />
);

const CopyLinkButton: React.FC = () => {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const t = window.setTimeout(() => setCopied(false), COPIED_MS);
    return () => window.clearTimeout(t);
  }, [copied]);
  return (
    <button
      type="button"
      onClick={() => void copyText(`${window.location.origin}/`).then(setCopied)}
      className="inline-flex w-full h-11 items-center justify-center gap-2 rounded-[8px] bg-[#262A34] text-[14px] font-semibold text-[#E4E7EC] active:bg-[#2E333E] cursor-pointer transition-colors"
    >
      {copied ? <CheckIcon className="size-4" /> : <CopyIcon className="size-4" />}
      {copied ? tx('Copied', 'Đã chép') : tx('Copy link', 'Chép link')}
    </button>
  );
};

export const AddToHomeSheet: React.FC<{ a2h: AddToHome }> = ({ a2h }) => {
  if (!a2h.guide) return null;
  return (
    <MobileSheet
      open={a2h.sheetOpen}
      onClose={a2h.closeSheet}
      title={tx('Add to home screen', 'Thêm vào màn hình chính')}
      footer={a2h.guide === 'in-app' ? <CopyLinkButton /> : undefined}
    >
      <div className="flex items-center gap-3 pt-1 pb-4">
        <SiteAppIcon className="size-12 rounded-[11px]" />
        <p className="text-[14px] leading-snug text-[#C9CDD4]">
          {a2h.guide === 'in-app'
            ? tx('This app cannot add icons to the home screen. Open MetaTFT.cc in your browser first.', 'Ứng dụng này không thêm được biểu tượng. Hãy mở MetaTFT.cc bằng trình duyệt trước.')
            : tx('A MetaTFT.cc icon on your home screen, for quick access.', 'Biểu tượng MetaTFT.cc sẽ nằm trên màn hình chính để bạn truy cập nhanh.')}
        </p>
      </div>
      <ol className="flex flex-col gap-3.5 pb-2">
        {stepsFor(a2h.guide).map((s, i) => (
          <li key={i} className="flex items-start gap-3">
            <span aria-hidden="true" className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-white/[0.08] text-[13px] font-semibold text-[#E4E7EC]">
              {i + 1}
            </span>
            <span className="min-w-0">
              <span className="block text-[15px] leading-7 text-[#E4E7EC]"><StepText step={s} /></span>
              {s.note && <span className="mt-0.5 block text-[13px] leading-snug text-[#9CA3AF]">{s.note}</span>}
            </span>
          </li>
        ))}
      </ol>
    </MobileSheet>
  );
};

/** Row of the "Thêm" sheet: same shape as its links */
export const AddToHomeRow: React.FC<{ onClick: () => void }> = ({ onClick }) => (
  <button
    type="button"
    onClick={onClick}
    className="flex w-[calc(100%+8px)] items-center gap-3 h-12 px-3 -mx-1 rounded-[8px] font-tft-display text-[16px] font-medium text-left text-[#D1D5DB] active:bg-white/[0.06] cursor-pointer transition-colors"
  >
    <span className="inline-flex size-5 opacity-80 [&>*]:!size-5"><PhoneGlyph /></span>
    <span className="flex-1 min-w-0 truncate">{tx('Add to home screen', 'Thêm vào màn hình chính')}</span>
  </button>
);

/** One-time strip sitting on the tab bar; `enabled` = the visitor is on the tier list with nothing open */
export const AddToHomeStrip: React.FC<{ a2h: AddToHome; enabled: boolean }> = ({ a2h, enabled }) => {
  const { locale } = useLanguage();
  const reduce = useReducedMotion();
  const [open, setOpen] = useState(false);
  const { guide, forced } = a2h;

  useEffect(() => {
    if (open || !enabled || !guide || !window.matchMedia('(max-width: 767px)').matches) return;
    const memory = recordShopAccVisit();
    const due = shouldInviteInstall({
      guide,
      installed: false,
      visits: memory?.visits ?? 0,
      alreadyAsked: alreadyAsked(),
      otherPromptDue: memory !== null && shouldShowShopAcc({ locale, memory, now: Date.now() }),
    });
    if (!forced && !due) return;
    const t = window.setTimeout(() => {
      if (!forced) {
        if (document.querySelector('[aria-modal="true"]')) return; // busy: try again next visit
        markAsked();
      }
      track('a2hs_show');
      setOpen(true);
    }, forced ? 600 : INVITE_AFTER_MS);
    return () => window.clearTimeout(t);
  }, [open, enabled, guide, forced, locale]);

  const visible = open && enabled && guide !== null;
  // Floating controls and the page end lift above the strip (index.css)
  useEffect(() => {
    if (!visible) return;
    const root = document.documentElement;
    root.classList.add('has-install-strip');
    return () => root.classList.remove('has-install-strip');
  }, [visible]);

  return createPortal(
    <AnimatePresence>
      {visible && (
        <motion.aside
          key="install-strip"
          aria-label={tx('Add to home screen', 'Thêm vào màn hình chính')}
          initial={reduce ? { opacity: 0 } : { y: '100%', opacity: 0 }}
          animate={{ y: 0, opacity: 1, transition: { duration: 0.24, ease: [0.23, 1, 0.32, 1] } }}
          exit={reduce ? { opacity: 0 } : { y: '100%', opacity: 0, transition: { duration: 0.16 } }}
          // z-39: slides out from behind the tab bar (z-40)
          className="md:hidden fixed inset-x-0 bottom-[calc(57px+env(safe-area-inset-bottom))] z-[39] h-16 bg-[#1A1D24] border-t border-white/[0.08]"
        >
          <div className="flex h-full max-w-[560px] mx-auto items-center gap-3 pl-4 pr-1.5">
            <SiteAppIcon className="size-10 rounded-[9px]" />
            <p className="flex-1 min-w-0 text-[14px] font-semibold leading-snug text-balance text-[#F3F4F6]">
              {tx('Add MetaTFT.cc to your home screen', 'Thêm MetaTFT.cc vào màn hình chính')}
            </p>
            <button type="button" onClick={() => { setOpen(false); a2h.start('strip'); }} className="btn-primary h-9 shrink-0 px-4 text-[13px]">
              {a2h.oneTap ? tx('Add', 'Thêm') : tx('See how', 'Xem cách')}
            </button>
            <button
              type="button"
              onClick={() => {
                track('a2hs_close');
                setOpen(false);
              }}
              aria-label={tx('Close', 'Đóng')}
              className="touch-hit grid size-9 shrink-0 place-items-center rounded-[8px] text-[#9CA3AF] active:bg-white/[0.06] cursor-pointer"
            >
              <CloseIcon className="size-4" />
            </button>
          </div>
        </motion.aside>
      )}
    </AnimatePresence>,
    document.body
  );
};
