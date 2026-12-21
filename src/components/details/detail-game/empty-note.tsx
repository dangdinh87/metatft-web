/**
 * A panel's "no numbers here" state (owner 21/12/2026 on Tactician's Cape: "ko có thì làm style cho user hiểu chứ"):
 * a dashed box with an info mark and one plain sentence saying why, so an empty panel never reads as a broken page.
 */
import React from 'react';

export const EmptyNote: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="flex items-start gap-2.5 rounded-[10px] border border-dashed border-white/[0.12] bg-white/[0.02] px-3.5 py-3">
    <svg aria-hidden="true" viewBox="0 0 20 20" className="mt-0.5 h-4 w-4 shrink-0 text-[#8B919C]" fill="none" stroke="currentColor" strokeWidth="1.6">
      <circle cx="10" cy="10" r="7.5" />
      <path d="M10 9v4.5M10 6.5v.01" strokeLinecap="round" />
    </svg>
    <p className="text-[13px] leading-relaxed text-[#AEB4BE]">{children}</p>
  </div>
);
