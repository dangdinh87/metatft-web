/** Tóm tắt Meta TFT on the home page (home-meta-guide.ts). Run: npm run test:home-meta-guide */
import test from 'node:test';
import assert from 'node:assert/strict';
import { homeMetaGuide } from '../src/lib/seo/home-meta-guide';
import type { MetaComp } from '../src/types/tft';

/** VN2 Vàng+, 24/12/2026 12:20 (44 comps, 11,723 games): the numbers behind the owner's screenshot */
const VN2 = [
  {"id": "s19-heavenscale19-xayah19-leona19", "name": "Cổ Phong Xayah Miss Fortune", "tier": "S", "avgPlace": 4.01, "top4Rate": 58.2, "winRate": 20.5, "pickRate": 2.32, "gamesSampled": 2200, "difficulty": "Khó", "playstyle": "Fast 9", "contested": "Thấp"},
  {"id": "s19-ionicspark19-jazz19-jinx19", "name": "Ionic Spark Jazz Jinx", "tier": "S", "avgPlace": 4.07, "top4Rate": 58.3, "winRate": 15, "pickRate": 5.91, "gamesSampled": 5457, "difficulty": "Trung bình", "playstyle": "Fast 8", "contested": "Trung bình"},
  {"id": "s19-renegade19-juggernaut19-graves19", "name": "Ngoại Đạo Qiyana", "tier": "S", "avgPlace": 4.1, "top4Rate": 58.4, "winRate": 12.7, "pickRate": 5.08, "gamesSampled": 4653, "difficulty": "Trung bình", "playstyle": "Slow Roll 6", "contested": "Trung bình"},
  {"id": "s19-pentakill19-demonvision19-kayle19", "name": "Pentakill Kayle", "tier": "S", "avgPlace": 4.12, "top4Rate": 58.6, "winRate": 10, "pickRate": 5.35, "gamesSampled": 4989, "difficulty": "Trung bình", "playstyle": "Fast 8", "contested": "Trung bình"},
  {"id": "s19-illbeats19-demonvision19-draven19", "name": "Illbeats Draven", "tier": "S", "avgPlace": 4.19, "top4Rate": 55.3, "winRate": 17.2, "pickRate": 6.78, "gamesSampled": 6261, "difficulty": "Dễ", "playstyle": "Slow Roll 7", "contested": "Cao"},
  {"id": "s19-pentakill19-kayle19", "name": "Pentakill Mordekaiser", "tier": "A", "avgPlace": 4.31, "top4Rate": 52.6, "winRate": 14.9, "pickRate": 5.27, "gamesSampled": 5027, "difficulty": "Trung bình", "playstyle": "Fast 8", "contested": "Trung bình"},
  {"id": "s19-bodyguard19-jax19", "name": "Vệ Sĩ Jax", "tier": "A", "avgPlace": 4.35, "top4Rate": 52.8, "winRate": 17.5, "pickRate": 6.73, "gamesSampled": 6282, "difficulty": "Dễ", "playstyle": "Slow Roll 6", "contested": "Cao"},
  {"id": "s19-juggernaut19-oceansong19-graves19", "name": "Dũng Sĩ Vayne", "tier": "A", "avgPlace": 4.35, "top4Rate": 54.8, "winRate": 9.3, "pickRate": 6.57, "gamesSampled": 6148, "difficulty": "Trung bình", "playstyle": "Fast 8", "contested": "Cao"},
  {"id": "s19-virtuosos19-jhin19-vladimir19", "name": "Cổ Điển Jhin", "tier": "A", "avgPlace": 4.38, "top4Rate": 51.5, "winRate": 14.6, "pickRate": 7.01, "gamesSampled": 6697, "difficulty": "Trung bình", "playstyle": "Fast 8", "contested": "Cao"},
  {"id": "s19-prodigy19-malzahar19-leona19", "name": "Phi Thường Malzahar Leona", "tier": "B", "avgPlace": 3.63, "top4Rate": 64.3, "winRate": 25.7, "pickRate": 0.59, "gamesSampled": 564, "difficulty": "Trung bình", "playstyle": "Slow Roll 7", "contested": "Thấp"},
  {"id": "live-hero-lillia--bodyguard", "name": "Vệ Sĩ Lillia", "tier": "B", "avgPlace": 4.14, "top4Rate": 61.6, "winRate": 10.7, "pickRate": 0.06, "gamesSampled": 60, "difficulty": "Trung bình", "playstyle": "Slow Roll 5", "contested": "Thấp"},
  {"id": "s19-ionicspark19-heavenscale19-xayah19", "name": "Ionic Spark Xayah", "tier": "B", "avgPlace": 4.39, "top4Rate": 54.2, "winRate": 9.1, "pickRate": 0.55, "gamesSampled": 514, "difficulty": "Trung bình", "playstyle": "Fast 8", "contested": "Thấp"},
  {"id": "s19-truedamage19-yasuo19-akali-truedamage19", "name": "True Damage Senna", "tier": "B", "avgPlace": 4.44, "top4Rate": 50.3, "winRate": 14.8, "pickRate": 3.34, "gamesSampled": 3063, "difficulty": "Trung bình", "playstyle": "Slow Roll 7", "contested": "Trung bình"},
  {"id": "s19-oceansong19-zac19-taliyah19", "name": "Beach Pop Taliyah", "tier": "B", "avgPlace": 4.47, "top4Rate": 52.3, "winRate": 9.6, "pickRate": 1.31, "gamesSampled": 1224, "difficulty": "Trung bình", "playstyle": "Fast 8", "contested": "Thấp"},
  {"id": "s19-mosher19-viego19", "name": "Đồ Tể Viego", "tier": "B", "avgPlace": 4.48, "top4Rate": 50.3, "winRate": 7.8, "pickRate": 0.86, "gamesSampled": 842, "difficulty": "Dễ", "playstyle": "Slow Roll 7", "contested": "Thấp"},
  {"id": "s19-oceansong19-zac19-syndra19", "name": "Beach Pop Ashe", "tier": "B", "avgPlace": 4.51, "top4Rate": 50.9, "winRate": 7, "pickRate": 2.35, "gamesSampled": 2250, "difficulty": "Trung bình", "playstyle": "Slow Roll 6", "contested": "Thấp"},
  {"id": "live-hero-elise", "name": "Ionic Spark Elise", "tier": "B", "avgPlace": 4.52, "top4Rate": 50.3, "winRate": 4.6, "pickRate": 0.1, "gamesSampled": 100, "difficulty": "Trung bình", "playstyle": "Slow Roll 5", "contested": "Thấp"},
  {"id": "s19-ionicspark19-jinx19-briar19", "name": "Ionic Spark Jinx", "tier": "B", "avgPlace": 4.52, "top4Rate": 48.3, "winRate": 11.9, "pickRate": 3.06, "gamesSampled": 2923, "difficulty": "Trung bình", "playstyle": "Fast 8", "contested": "Trung bình"},
  {"id": "live-hero-kennen", "name": "Vệ Sĩ Kennen", "tier": "B", "avgPlace": 4.53, "top4Rate": 47.7, "winRate": 14.4, "pickRate": 0.15, "gamesSampled": 138, "difficulty": "Trung bình", "playstyle": "Slow Roll 5", "contested": "Thấp"},
  {"id": "live-hero-renekton--swiftstriker", "name": "Tốc Kích Renekton", "tier": "B", "avgPlace": 4.66, "top4Rate": 48.6, "winRate": 5.1, "pickRate": 0.12, "gamesSampled": 112, "difficulty": "Trung bình", "playstyle": "Slow Roll 6", "contested": "Thấp"},
  {"id": "live-hero-sett", "name": "Heartsteel Sett", "tier": "B", "avgPlace": 4.71, "top4Rate": 43.8, "winRate": 5.7, "pickRate": 0.16, "gamesSampled": 151, "difficulty": "Trung bình", "playstyle": "Slow Roll 5", "contested": "Thấp"},
  {"id": "s19-heartsteel19-aphelios19", "name": "Heartsteel Aphelios", "tier": "C", "avgPlace": 4.65, "top4Rate": 46.4, "winRate": 10.4, "pickRate": 7.98, "gamesSampled": 7528, "difficulty": "Trung bình", "playstyle": "Fast 8", "contested": "Cao"},
  {"id": "s19-trickshot19-pentakill19-draven19", "name": "Xạ Thuật Sư Draven", "tier": "C", "avgPlace": 4.77, "top4Rate": 46.3, "winRate": 11.8, "pickRate": 0.21, "gamesSampled": 188, "difficulty": "Dễ", "playstyle": "Slow Roll 7", "contested": "Thấp"},
  {"id": "live-hero-renekton--oceansong", "name": "Beach Pop Renekton", "tier": "C", "avgPlace": 4.81, "top4Rate": 41.3, "winRate": 4.5, "pickRate": 0.13, "gamesSampled": 122, "difficulty": "Trung bình", "playstyle": "Slow Roll 6", "contested": "Thấp"},
  {"id": "live-hero-olaf", "name": "Dũng Sĩ Olaf", "tier": "C", "avgPlace": 4.8, "top4Rate": 43.6, "winRate": 4.2, "pickRate": 0.16, "gamesSampled": 145, "difficulty": "Trung bình", "playstyle": "Slow Roll 5", "contested": "Thấp"},
  {"id": "s19-swiftstriker19-jazz19-zeri19", "name": "Tốc Kích Zeri", "tier": "C", "avgPlace": 4.76, "top4Rate": 42.7, "winRate": 16.7, "pickRate": 2.96, "gamesSampled": 2854, "difficulty": "Khó", "playstyle": "Fast 9", "contested": "Thấp"},
  {"id": "s19-prodigy19-malzahar19-braum19", "name": "Phi Thường Malzahar Braum", "tier": "C", "avgPlace": 4.77, "top4Rate": 44.8, "winRate": 8.3, "pickRate": 1.55, "gamesSampled": 1455, "difficulty": "Trung bình", "playstyle": "Slow Roll 7", "contested": "Thấp"},
  {"id": "s19-glitterbomb19-kobuko19", "name": "Hyperpop Seraphine", "tier": "C", "avgPlace": 4.77, "top4Rate": 44.3, "winRate": 12.2, "pickRate": 2.06, "gamesSampled": 1970, "difficulty": "Trung bình", "playstyle": "Slow Roll 5", "contested": "Thấp"},
  {"id": "s19-heavenscale19-xayah19-galio19", "name": "Cổ Phong Xayah Yuumi", "tier": "C", "avgPlace": 4.78, "top4Rate": 42.7, "winRate": 14.1, "pickRate": 1.22, "gamesSampled": 1120, "difficulty": "Trung bình", "playstyle": "Fast 8", "contested": "Thấp"},
  {"id": "s19-kda19-trickshot19-kaisa19", "name": "K/DA Kai'Sa", "tier": "C", "avgPlace": 4.82, "top4Rate": 45.1, "winRate": 12.4, "pickRate": 0.36, "gamesSampled": 329, "difficulty": "Dễ", "playstyle": "Slow Roll 7", "contested": "Thấp"},
  {"id": "s19-sp-ionicspark19-gwen19-vi19", "name": "Ionic Spark Zeri", "tier": "C", "avgPlace": 4.92, "top4Rate": 43.1, "winRate": 6.9, "pickRate": 0.09, "gamesSampled": 91, "difficulty": "Khó", "playstyle": "Fast 9", "contested": "Thấp"},
  {"id": "live-hero-annie", "name": "Du Dương Annie", "tier": "C", "avgPlace": 4.85, "top4Rate": 44.6, "winRate": 3.3, "pickRate": 0.26, "gamesSampled": 229, "difficulty": "Trung bình", "playstyle": "Slow Roll 6", "contested": "Thấp"},
  {"id": "s19-encore19-heartsteel19-ezreal19", "name": "Encore Ahri", "tier": "C", "avgPlace": 4.84, "top4Rate": 42.9, "winRate": 10.5, "pickRate": 7.58, "gamesSampled": 6949, "difficulty": "Trung bình", "playstyle": "Fast 8", "contested": "Cao"},
  {"id": "s19-oceansong19-graves19", "name": "Beach Pop Graves", "tier": "C", "avgPlace": 5.12, "top4Rate": 41, "winRate": 1, "pickRate": 0.06, "gamesSampled": 63, "difficulty": "Trung bình", "playstyle": "Fast 8", "contested": "Thấp"},
  {"id": "live-hero-lillia--kda", "name": "K/DA Lillia", "tier": "C", "avgPlace": 5.42, "top4Rate": 35.6, "winRate": 3.4, "pickRate": 0.07, "gamesSampled": 64, "difficulty": "Trung bình", "playstyle": "Slow Roll 5", "contested": "Thấp"},
  {"id": "live-alistar19_uniquetrait-alistar", "name": "Đồng Quê Aurora", "tier": "D", "avgPlace": 4.98, "top4Rate": 41.9, "winRate": 6.6, "pickRate": 2.47, "gamesSampled": 2291, "difficulty": "Trung bình", "playstyle": "Fast 8", "contested": "Thấp"},
  {"id": "s19-kda19-neeko19", "name": "K/DA Neeko", "tier": "D", "avgPlace": 4.99, "top4Rate": 41.5, "winRate": 10.5, "pickRate": 1.22, "gamesSampled": 1156, "difficulty": "Trung bình", "playstyle": "Slow Roll 5", "contested": "Thấp"},
  {"id": "live-amumu19_uniquetrait-bard", "name": "Emo Bard", "tier": "D", "avgPlace": 5.05, "top4Rate": 37.9, "winRate": 5.3, "pickRate": 0.36, "gamesSampled": 334, "difficulty": "Trung bình", "playstyle": "Slow Roll 7", "contested": "Thấp"},
  {"id": "s19-frontman19-renekton19", "name": "Hát Chính Renekton Thresh", "tier": "D", "avgPlace": 5.02, "top4Rate": 41, "winRate": 7.8, "pickRate": 1.19, "gamesSampled": 1087, "difficulty": "Dễ", "playstyle": "Slow Roll 6", "contested": "Thấp"},
  {"id": "live-hero-renekton--frontman", "name": "Hát Chính Renekton Shyvana", "tier": "D", "avgPlace": 5.25, "top4Rate": 35.7, "winRate": 4.9, "pickRate": 0.27, "gamesSampled": 262, "difficulty": "Trung bình", "playstyle": "Slow Roll 6", "contested": "Thấp"},
  {"id": "s19-ionicspark19-jinx19-elise19", "name": "Ionic Spark Briar", "tier": "D", "avgPlace": 5.64, "top4Rate": 27.1, "winRate": 2.6, "pickRate": 0.09, "gamesSampled": 75, "difficulty": "Khó", "playstyle": "Fast 9", "contested": "Thấp"},
  {"id": "s19-heartsteel19-alune19", "name": "Heartsteel Alune", "tier": "D", "avgPlace": 5.27, "top4Rate": 37.1, "winRate": 8.3, "pickRate": 1.62, "gamesSampled": 1558, "difficulty": "Trung bình", "playstyle": "Fast 8", "contested": "Thấp"},
  {"id": "s19-heartsteel19-ezreal19", "name": "Heartsteel Lucian", "tier": "D", "avgPlace": 5.32, "top4Rate": 34.6, "winRate": 6.1, "pickRate": 0.57, "gamesSampled": 559, "difficulty": "Dễ", "playstyle": "Slow Roll 6", "contested": "Thấp"},
  {"id": "s19-mosher19-heartsteel19-katarina19", "name": "Đồ Tể Katarina", "tier": "D", "avgPlace": 6.24, "top4Rate": 22.9, "winRate": 0, "pickRate": 0.06, "gamesSampled": 58, "difficulty": "Dễ", "playstyle": "Slow Roll 5", "contested": "Thấp"},
] as unknown as MetaComp[];

const guide = homeMetaGuide(VN2, '19.2', 19)!;
const pick = (label: string) => guide.picks.find((p) => p.label === label)!;

test('a comp under 1% of boards (B on the tier list) never takes a "best" card', () => {
  for (const label of ['Hạng TB tốt nhất', 'Top 4 nhiều nhất', 'Top 1 nhiều nhất']) {
    assert.ok(pick(label).comp.pickRate >= 1, `${label}: ${pick(label).comp.name} ${pick(label).comp.pickRate}%`);
  }
  assert.equal(pick('Hạng TB tốt nhất').comp.name, 'Cổ Phong Xayah Miss Fortune');
  assert.equal(pick('Top 4 nhiều nhất').comp.name, 'Pentakill Kayle');
  assert.equal(pick('Top 1 nhiều nhất').comp.name, 'Cổ Phong Xayah Miss Fortune');
  assert.match(guide.faq[1].answer, /^Cổ Phong Xayah Miss Fortune có hạng TB tốt nhất: 4\.01/);
});

test('the most played comp says its tier; the summary names every S comp it counts', () => {
  const popular = pick('Được chơi nhiều nhất');
  assert.equal(popular.comp.name, 'Heartsteel Aphelios');
  assert.equal(popular.note, 'Bậc C · TB 4.65');
  assert.match(guide.summary, /5 đội bậc S và 4 đội bậc A/);
  assert.match(guide.summary, /Illbeats Draven/);
});
