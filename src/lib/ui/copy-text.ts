/**
 * Copy text and report whether it really landed on the clipboard, so a button only says "Copied"
 * when it is true. The async Clipboard API fails over plain HTTP, in in-app webviews (Zalo, Facebook)
 * or when permission is denied; then fall back to a hidden textarea + execCommand('copy').
 *
 * When both fail, the text opens in a small sheet, selected, for the reader to copy by hand (audit
 * 10/12/2026 P3-28: "Chép mã game" failed silently in webviews, the button just did nothing).
 */
import { tx } from '../i18n/tx';

/** How long a copy button says "Đã chép" before it reads "Chép …" again (about 2 s: Primer, Chrome's copy-button guide) */
export const COPIED_MS = 2000;

export interface CopyTextOptions {
  /** Shown when the copy fails; `false` = say nothing (the caller handles it). Default: the manual-copy sheet. */
  onFail?: ((text: string) => void) | false;
}

export async function copyText(text: string, options: CopyTextOptions = {}): Promise<boolean> {
  const ok = await tryCopy(text);
  if (!ok) {
    const onFail = options.onFail ?? showManualCopySheet;
    if (onFail) onFail(text);
  }
  return ok;
}

async function tryCopy(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fall through to the legacy path
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '-1000px';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

const SHEET_ID = 'manual-copy-sheet';

/**
 * The text in a read-only field, already selected, with one line of help and a close button. Plain DOM
 * (no React) so every copy button gets it. Esc, the close button or a tap outside closes it; focus
 * returns to the button that opened it.
 */
export function showManualCopySheet(text: string): void {
  if (typeof document === 'undefined' || !document.body) return;
  document.getElementById(SHEET_ID)?.remove();
  const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;

  const backdrop = document.createElement('div');
  backdrop.id = SHEET_ID;
  backdrop.style.cssText =
    'position:fixed;inset:0;z-index:10000;display:flex;align-items:flex-end;justify-content:center;padding:12px;background:rgba(0,0,0,0.55)';

  const sheet = document.createElement('div');
  sheet.setAttribute('role', 'dialog');
  sheet.setAttribute('aria-modal', 'true');
  const titleId = `${SHEET_ID}-title`;
  sheet.setAttribute('aria-labelledby', titleId);
  sheet.style.cssText =
    'width:100%;max-width:440px;margin-bottom:max(0px,env(safe-area-inset-bottom));background:#181B22;border:1px solid rgba(255,255,255,0.08);border-radius:10px;padding:14px;color:#D1D5DB;font-size:13px;line-height:1.45';

  const title = document.createElement('p');
  title.id = titleId;
  title.style.cssText = 'margin:0 0 8px;color:#F3F4F6;font-weight:600;font-size:14px';
  title.textContent = tx('Copy it yourself', 'Chép thủ công');

  const help = document.createElement('p');
  help.style.cssText = 'margin:0 0 10px;color:#9CA3AF';
  help.textContent = tx(
    'This browser blocked automatic copying. The text is selected: press and hold (or Ctrl/⌘+C) to copy it.',
    'Trình duyệt này chặn chép tự động. Đoạn chữ đã được chọn sẵn: nhấn giữ (hoặc Ctrl/⌘+C) để chép.'
  );

  const field = document.createElement('textarea');
  field.readOnly = true;
  field.value = text;
  field.rows = Math.min(4, Math.max(1, Math.ceil(text.length / 44)));
  field.setAttribute('aria-label', tx('Text to copy', 'Đoạn chữ cần chép'));
  field.style.cssText =
    'display:block;width:100%;box-sizing:border-box;resize:none;background:#111318;color:#F3F4F6;border:1px solid rgba(255,255,255,0.14);border-radius:8px;padding:8px 10px;font:12px/1.5 "JetBrains Mono",ui-monospace,monospace;word-break:break-all';

  const close = document.createElement('button');
  close.type = 'button';
  close.textContent = tx('Close', 'Đóng');
  close.style.cssText =
    'margin-top:10px;height:36px;padding:0 14px;border-radius:8px;border:1px solid rgba(255,255,255,0.14);background:#1F222B;color:#F3F4F6;font:inherit;font-weight:600;cursor:pointer';

  const selectAll = () => {
    field.focus();
    field.select();
    field.setSelectionRange(0, field.value.length); // iOS ignores select() on read-only fields
  };
  const dismiss = () => {
    document.removeEventListener('keydown', onKey, true);
    backdrop.remove();
    opener?.focus?.();
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      dismiss();
    } else if (e.key === 'Tab') {
      // Two focusable controls: keep focus inside the sheet
      e.preventDefault();
      (document.activeElement === field ? close : field).focus();
    }
  };
  close.addEventListener('click', dismiss);
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) dismiss();
  });
  field.addEventListener('focus', () => field.select());
  document.addEventListener('keydown', onKey, true);

  // appendChild, not append: the Worker's typecheck reaches this file too, and its types give append another signature
  for (const el of [title, help, field, close]) sheet.appendChild(el);
  backdrop.appendChild(sheet);
  document.body.appendChild(backdrop);
  selectAll();
}
