import { useState, type ReactNode } from 'react';
import { tx } from '../../lib/i18n/tx';
import { copyText } from '../../lib/ui/copy-text';
import { useIsPhone } from '../../lib/ui/use-is-phone';

/**
 * Roll Academy is desktop-only for now: on a phone the page shows a short note instead of the game
 * (the game itself never mounts, so no audio, key handlers or heavy art load on mobile).
 */
export function RollAcademyPhoneGate({ homeHref, children }: { homeHref: string; children: ReactNode }) {
  const isPhone = useIsPhone();
  const [copied, setCopied] = useState(false);
  if (!isPhone) return <>{children}</>;

  const copyLink = async () => {
    const ok = await copyText(window.location.href);
    setCopied(ok);
    if (ok) window.setTimeout(() => setCopied(false), 2000);
  };

  return (
    <section className="mx-auto max-w-md px-4 py-16 text-center">
      <h1 className="text-[22px] font-bold text-[#F8FAFC]">{tx('Roll Academy', 'Luyện roll')}</h1>
      <p className="mt-3 text-[14px] leading-relaxed text-[#A9AFBB]">
        {tx(
          'Roll Academy needs a computer screen for now. Open this page on a PC or laptop to practise.',
          'Luyện roll hiện chỉ chơi được trên máy tính. Mở trang này trên PC hoặc laptop để tập nhé.'
        )}
      </p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
        <button
          type="button"
          onClick={copyLink}
          className="h-9 px-4 rounded-[8px] bg-[#1F222B] hover:bg-[#262A34] text-[13px] font-semibold text-[#E5E7EB] cursor-pointer"
        >
          {copied ? tx('Link copied', 'Đã chép link') : tx('Copy link', 'Chép link')}
        </button>
        <a href={homeHref} className="btn-primary h-9 px-4 text-[13px]">
          {tx('Browse comps', 'Xem đội hình')}
        </a>
      </div>
    </section>
  );
}
