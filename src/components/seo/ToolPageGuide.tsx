import React from 'react';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { toolPageGuide, type ToolGuideKey } from '../../lib/seo/tool-page-guides';

/** The guide under a tool page: the same text the server renders (tool-page-guides.ts). Nothing outside vi/en. */
const ToolPageGuide: React.FC<{ page: ToolGuideKey }> = ({ page }) => {
  const { locale } = useLanguage();
  const guide = toolPageGuide(locale, page);
  if (!guide) return null;
  return (
    <section className="mt-10 max-w-[760px] border-t border-white/[0.06] pt-6">
      {guide.sections.map((s) => (
        <div key={s.heading} className="mb-5">
          <h2 className="text-[15px] font-semibold text-[#E4E7EC]">{s.heading}</h2>
          <p className="mt-1.5 text-[13px] leading-relaxed text-[#9CA3AF]">{s.text}</p>
        </div>
      ))}
      <h2 className="text-[15px] font-semibold text-[#E4E7EC]">{guide.faqHeading}</h2>
      <dl className="mt-3 grid gap-4">
        {guide.faq.map((f) => (
          <div key={f.question}>
            <dt className="text-[13px] font-medium text-[#E4E7EC]">{f.question}</dt>
            <dd className="mt-1 text-[13px] leading-relaxed text-[#9CA3AF]">{f.answer}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
};

export default ToolPageGuide;
