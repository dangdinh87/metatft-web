import { useMemo } from 'react';
import { supportsEmblemLab } from '../data/set19-verified-rules';
import { useLanguage } from '../lib/i18n/LanguageContext';
import { useActiveSetNumber } from '../lib/sets/use-active-set';
import { track } from '../lib/track';
import { openSitePath } from '../lib/ui/follow-site-link';
import { useIsPhone } from '../lib/ui/use-is-phone';
import { isOutsidePage, sitePages, type PalettePage } from './palette-pages';
import { useShopAccVisible } from './support/shop-acc-banner';

/** The pages both search boxes know, in the page's language and for this visitor */
export function useSitePages(): PalettePage[] {
  const { locale } = useLanguage();
  const setNumber = useActiveSetNumber();
  const isPhone = useIsPhone();
  const shop = useShopAccVisible();
  return useMemo(() => sitePages({ locale, setNumber, emblemLab: supportsEmblemLab(setNumber), isPhone, shop }), [locale, setNumber, isPhone, shop]);
}

export function openPage(page: PalettePage): void {
  if (!isOutsidePage(page)) return openSitePath(page.href);
  track('shop_open', { place: 'search' });
  window.open(page.href, '_blank', 'noopener');
}
