import type { SiteLang } from '../seo/site-config';

/** Names side by side as the language writes a list: "、" in Japanese and Traditional Chinese, ", " elsewhere */
export function joinNames(names: readonly string[], locale: SiteLang): string {
  return names.join(locale === 'ja' || locale === 'zh-tw' ? '、' : ', ');
}
