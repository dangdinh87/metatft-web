/**
 * Links in Choncc's answers, as the widget shows them. On the 129 answers of 20/12–26/12/2026, 18 had one that was dead,
 * went to the wrong page or was left as raw text: a comp id that is on no list, a bài dị opened as a comp page, an
 * augment name leading to /stats, "(/traits/x)" written after the name, a closing "]" where ")" belongs.
 * Run: npm run test:assistant-links
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { OFFBEAT_COMPS } from '../src/data/metaComps';
import { tftData } from '../src/data/gameData';
import { answerPlainText, repairAnswerLinks } from '../src/lib/assistant/answer-links';
import type { MetaComp } from '../src/types/tft';

(globalThis as unknown as { window: unknown }).window = { location: { pathname: '/' } };

const COMPS = [
  { id: 's19-illbeats19-demonvision19-draven19', name: 'Illbeats Draven', nameEn: 'Illbeats Draven' },
  { id: 's19-heartsteel19-aphelios19', name: 'Heartsteel Aphelios', nameEn: 'Heartsteel Aphelios' },
  { id: 'live-hero-olaf', name: 'Dũng Sĩ Olaf', nameEn: 'Juggernaut Olaf' },
] as MetaComp[];
const fix = (text: string, opts: { live?: boolean } = {}) =>
  repairAnswerLinks(text, { comps: COMPS, live: opts.live ?? true });

test('a bài dị opens its row of /bai-di, whichever way the model wrote it', () => {
  const id = OFFBEAT_COMPS[0].id;
  assert.equal(fix(`[Bài này](/comps/${id})`), `[Bài này](/bai-di?comp=${id})`);
  assert.equal(fix(`[Bài này](/?comp=${id})`), `[Bài này](/bai-di?comp=${id})`);
  // One taken off the page: the page itself, never an error
  assert.equal(fix('[Bài này](/comps/baidi-khong-con-nua)'), '[Bài này](/bai-di)');
});

test('?comp= with a comp of the tier list is its page, and /comps is the tier list', () => {
  assert.equal(fix('[Xem](/?comp=live-hero-olaf)'), '[Xem](/comps/live-hero-olaf)');
  assert.equal(fix('[Bảng xếp hạng](/comps)'), '[Bảng xếp hạng](/)');
});

test('a label that is a name goes to the page of that name', () => {
  const augment = tftData.augments.find((a) => a.nameEn === "He's Electric!" || a.apiName === 'DA_Kennen19_HeroAugment')!;
  assert.match(fix(`[${augment.name}](/stats)`), /\]\(\/augments\/[a-z0-9-]+\)$/);
  assert.equal(fix('[Vô Cực Kiếm](/items/blue-buff)'), '[Vô Cực Kiếm](/items/infinity-edge)');
  assert.equal(fix('[Ấn Đồ Tể](/traits/slayer)'), '[Ấn Đồ Tể](/items/slayer-emblem)');
  // The right page, and labels that are no name, stay
  assert.equal(fix('[Heartsteel](/traits/heartsteel)'), '[Heartsteel](/traits/heartsteel)');
  assert.equal(fix('[Xem thống kê](/stats)'), '[Xem thống kê](/stats)');
  // A trait name on a comp link means the comp
  assert.equal(fix('[Heartsteel](/comps/s19-heartsteel19-aphelios19)'), '[Heartsteel](/comps/s19-heartsteel19-aphelios19)');
});

test('link syntax written wrong is put right', () => {
  assert.equal(fix('Cầm [Bùa Xanh](/items/blue-buff] là đẹp'), 'Cầm [Bùa Xanh](/items/blue-buff) là đẹp');
  assert.equal(fix('Cầm [Bùa Xanh] (/items/blue-buff) là đẹp'), 'Cầm [Bùa Xanh](/items/blue-buff) là đẹp');
});

test('a path written after a name becomes the link on the name; a path after anything else goes', () => {
  assert.equal(fix('Thêm Heartsteel (/traits/heartsteel) nữa'), 'Thêm [Heartsteel](/traits/heartsteel) nữa');
  assert.equal(fix('Thêm Ahri /champions/ahri nữa'), 'Thêm [Ahri](/champions/ahri) nữa');
  assert.equal(fix('Thêm tộc này (/traits/heartsteel) nữa'), 'Thêm tộc này nữa');
  // Not a path
  assert.equal(fix('Tỉ lệ 1/2, lên 8/9 đều được'), 'Tỉ lệ 1/2, lên 8/9 đều được');
  assert.equal(fix('AP/AD đều ổn (4/5 vàng)'), 'AP/AD đều ổn (4/5 vàng)');
});

test('a name written twice, plain then linked in brackets, is one link', () => {
  const ahri = '[Ahri](/champions/ahri)';
  const jinx = '[Jinx](/champions/jinx)';
  assert.equal(fix(`Đưa cho Ahri (${ahri}) nhé`), `Đưa cho ${ahri} nhé`);
  assert.equal(fix(`Đưa cho **Ahri** (${ahri}) nhé`), `Đưa cho **${ahri}** nhé`);
  assert.equal(fix(`Đưa cho ${ahri} (${ahri}) nhé`), `Đưa cho ${ahri} nhé`);
  // What else the brackets hold stays in them
  assert.equal(fix(`Đưa cho Ahri (${ahri}, hạng B) hoặc Jinx (${jinx} ở hàng cuối).`), `Đưa cho ${ahri} (hạng B) hoặc ${jinx} (ở hàng cuối).`);
  // Brackets the model never closed
  assert.equal(fix(`Đưa cho Ahri (${ahri}, hạng B, trong ${jinx}. Không có thì Jinx (${jinx} nhé!\nHết (thật)`), `Đưa cho ${ahri}, hạng B, trong ${jinx}. Không có thì ${jinx} nhé!\nHết (thật)`);
  // Another name in the brackets is no repeat
  for (const same of [`Chủ lực (${ahri}) đứng cuối`, `Jinx (${ahri} thay được)`, `${jinx} (cùng ${ahri})`, `(${ahri})`]) assert.equal(fix(same), same);
});

test('a comp id on no list: the one it misspells, else no link', () => {
  assert.equal(fix('[Xem đội hình →](/comps/s19-illbeats-demonvision-draven)'), '[Xem đội hình →](/comps/s19-illbeats19-demonvision19-draven19)');
  assert.equal(fix('Chơi [Đồng Quê Garen](/comps/s19-dongque19-garen19) đi'), 'Chơi Đồng Quê Garen đi');
  // "View comp" alone says nothing without its link
  assert.equal(fix('Chơi bài này.\n[Xem đội hình →](/comps/s19-dongque19-garen19)'), 'Chơi bài này.');
  assert.equal(fix('- Bài A, hạng S. [View comp →](/comps/s19-dongque19-garen19)'), '- Bài A, hạng S.');
  // The bundled list says nothing about which comps are live
  assert.equal(fix('[Xem](/comps/s19-dongque19-garen19)', { live: false }), '[Xem](/comps/s19-dongque19-garen19)');
});

test('the id of a comp folded into another opens (and shows the card of) the one it is in now', () => {
  const comps = [{ ...COMPS[2], mergedIds: ['live-hero-olaf--cu'] }] as MetaComp[];
  assert.equal(repairAnswerLinks('[Xem](/comps/live-hero-olaf--cu)', { comps, live: true }), '[Xem](/comps/live-hero-olaf)');
});

test('the comp the text names still wins over the id', () => {
  assert.equal(fix('- **Illbeats Draven** [Xem đội hình →](/comps/s19-dongque19-garen19)'), '- **Illbeats Draven** [Xem đội hình →](/comps/s19-illbeats19-demonvision19-draven19)');
});

test('other sites and made-up pages are no links', () => {
  assert.equal(fix('Xem [bài viết này](https://example.com/abc) nhé'), 'Xem bài viết này nhé');
  assert.equal(fix('Xem [Tạo Vật](items/artifact) nhé'), 'Xem Tạo Vật nhé');
  assert.equal(fix('Xem [Vô Cực Kiếm](https://example.com/abc) nhé'), 'Xem [Vô Cực Kiếm](/items/infinity-edge) nhé');
  assert.equal(fix('[Lên 9](https://metaTFT.cc/comps)'), '[Lên 9](/)');
});

test('a link still being written shows its label only', () => {
  for (const cut of ['Chơi [Illbeats Draven', 'Chơi [Illbeats Draven]', 'Chơi [Illbeats Draven](', 'Chơi [Illbeats Draven](/comps/s19-illb'])
    assert.equal(fix(cut), 'Chơi Illbeats Draven', cut);
  // An answer cut off there too
  assert.equal(fix('Chơi [Illbeats Draven](/comps/s19-illb'), 'Chơi Illbeats Draven');
  assert.equal(fix('Chơi Illbeats Draven ['), 'Chơi Illbeats Draven');
  assert.equal(fix('Thêm Heartsteel (/trai'), 'Thêm Heartsteel');
});

test('copied text has no markdown, and comps keep a full address', () => {
  assert.equal(
    answerPlainText('**Illbeats Draven**, cầm [Vô Cực Kiếm](/items/infinity-edge).\n[Xem đội hình →](/comps/s19-illbeats19-demonvision19-draven19)'),
    'Illbeats Draven, cầm Vô Cực Kiếm.\nXem đội hình: https://metatft.cc/comps/s19-illbeats19-demonvision19-draven19'
  );
});

test('copied text gives the address of a comp once: "Xem đội hình" after its name adds nothing', () => {
  const comp = '/comps/s19-illbeats19-demonvision19-draven19';
  const url = `https://metatft.cc${comp}`;
  assert.equal(
    answerPlainText(`- [Illbeats Draven](${comp}) (hạng A). [Xem đội hình →](${comp})\n- [Dũng Sĩ Olaf](/comps/live-hero-olaf)`),
    `- Illbeats Draven: ${url} (hạng A).\n- Dũng Sĩ Olaf: https://metatft.cc/comps/live-hero-olaf`
  );
  assert.equal(answerPlainText(`[Illbeats Draven](${comp}) mạnh.\n\n[Xem đội hình →](${comp})`), `Illbeats Draven: ${url} mạnh.`);
});
