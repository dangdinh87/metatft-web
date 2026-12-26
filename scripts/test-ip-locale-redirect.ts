/** First-visit IP language move (audit 10/12/2026 P2-31). Run: npm run test:ip-locale */
import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultRegionForVisitor, ipLocaleRedirectUrl, ipLocaleTarget, readsVietnamese, type IpLocaleInput } from '../src/lib/geo/ip-locale-redirect';

const base: IpLocaleInput = {
  pathname: '/comps/s19-demonvision19-vayne19-locke19',
  search: '',
  savedLang: null,
  country: 'JP',
  languages: ['ja-JP', 'en-US'],
  userAgent: 'Mozilla/5.0 (iPhone) Safari/604.1',
};

test('a visitor in Japan with a Japanese browser still moves to /ja', () => {
  assert.equal(ipLocaleTarget(base), 'ja');
  assert.equal(
    ipLocaleRedirectUrl('https://metatft.cc/comps/s19-demonvision19-vayne19-locke19?region=VN2', base),
    'https://metatft.cc/ja/comps/s19-demonvision19-vayne19-locke19?region=VN2'
  );
});

test('a browser that reads Vietnamese is never moved, wherever the IP is', () => {
  assert.equal(ipLocaleTarget({ ...base, languages: ['ja-JP', 'vi-VN'] }), null);
  assert.equal(ipLocaleTarget({ ...base, languages: ['vi'] }), null);
  assert.equal(ipLocaleTarget({ ...base, country: 'US', languages: ['en-US', 'vi'] }), null);
});

test('a Zalo webview set to Vietnamese is never moved, even with a Japanese phone language', () => {
  const zalo = 'Mozilla/5.0 (Linux; Android 14) Chrome/120 Mobile Safari/537.36 Zalo android/12100566 ZaloTheme/light ZaloLanguage/vn';
  assert.equal(readsVietnamese(['ja-JP'], zalo), true);
  assert.equal(ipLocaleTarget({ ...base, userAgent: zalo }), null);
});

test('explicit choices and prefixed URLs win; unknown country or blocked storage stays', () => {
  assert.equal(ipLocaleTarget({ ...base, savedLang: 'vi' }), null);
  assert.equal(ipLocaleTarget({ ...base, savedLang: undefined }), null);
  assert.equal(ipLocaleTarget({ ...base, search: '?lang=en' }), null);
  assert.equal(ipLocaleTarget({ ...base, pathname: '/en/comps' }), null);
  assert.equal(ipLocaleTarget({ ...base, country: null }), null);
  assert.equal(ipLocaleTarget({ ...base, country: 'VN' }), null);
});

test('a Vietnamese reader in Vietnam who lands on /en goes to the Vietnamese page', () => {
  const google: IpLocaleInput = { ...base, pathname: '/en', country: 'VN', languages: ['vi-VN', 'en-US'] };
  assert.equal(ipLocaleTarget(google), 'vi');
  assert.equal(ipLocaleRedirectUrl('https://metatft.cc/en/champions/ahri?utm_source=x', { ...google, pathname: '/en/champions/ahri' }), 'https://metatft.cc/champions/ahri?utm_source=x');
  // Picked English, asked for a language, blocked storage: stays
  assert.equal(ipLocaleTarget({ ...google, savedLang: 'en' }), null);
  assert.equal(ipLocaleTarget({ ...google, search: '?lang=en' }), null);
  assert.equal(ipLocaleTarget({ ...google, savedLang: undefined }), null);
  // A foreigner in Vietnam, a Vietnamese reader abroad, a crawler (no country)
  assert.equal(ipLocaleTarget({ ...google, languages: ['en-US'] }), null);
  assert.equal(ipLocaleTarget({ ...google, country: 'US' }), null);
  assert.equal(ipLocaleTarget({ ...google, country: null }), null);
});

test('readsVietnamese does not match look-alike tags', () => {
  assert.equal(readsVietnamese(['vo', 'en-VI'], 'Mozilla/5.0'), false);
  assert.equal(readsVietnamese([], 'ZaloLanguage/en'), false);
});

test('a visitor with no saved server: Vietnamese readers get VN2 wherever they are, others the IP server', () => {
  assert.equal(defaultRegionForVisitor('JP', ['ja-JP', 'vi-VN'], 'Mozilla/5.0'), 'VN2');
  const zalo = 'Mozilla/5.0 (Linux; Android 14) Chrome/120 Mobile Safari/537.36 Zalo android/12100566 ZaloLanguage/vn';
  assert.equal(defaultRegionForVisitor('JP', ['ja-JP'], zalo), 'VN2');
  assert.equal(defaultRegionForVisitor('JP', ['ja-JP'], 'Mozilla/5.0'), 'JP1');
  assert.equal(defaultRegionForVisitor(null, ['en-US'], 'Mozilla/5.0'), 'VN2');
});
